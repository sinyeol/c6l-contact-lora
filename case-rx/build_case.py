#!/usr/bin/env python3
"""3D-print case for the LoRa receiver (Raspberry Pi + RAK5146 + LESOWN 8.8" 1920x480 touch).

Desk-wedge look taken from DESK-REMOTE's "SK" design: a light body bent around a 60-degree front
face, a short 30-degree kick at the foot, a top that falls 30 degrees to the rear, beech cheeks on
both sides and a dot grille.

Parts (all printable on an X1C, 256 mm):
  Shell   - the side profile (Y-Z) pushed along X: walls, monitor slot rails, tray rails and four
            screw tubes are all part of the profile, so it prints standing on one open end with no
            supports. Screen window, dot grilles, USB-C and SMA holes are cut afterwards.
  CheekL/R- flat side plates (wood-look PLA), outline = profile grown by CHEEK_LIP, counterbored
            M3 holes into heat-set inserts at both ends of each screw tube.
  Tray    - flat plate with standoffs for the Pi and the RAK USB board; slides in under the rails.
Assembly: Pi/RAK on the tray -> cables (monitor cables plug into its driver board from behind) ->
slide tray and monitor in from one open side -> screw both cheeks on.

usage: ~/.venvs/build123d/bin/python build_case.py [params.json] [outdir]
"""
import json, math, os, sys
from build123d import (Box, Cylinder, Circle, Polygon, Pos, Plane, Rectangle, Compound,
                       extrude, loft, export_stl, export_step)

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "params.json")))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)
g = P.get
warn = []

T, WIN = g("T"), g("W_IN")
th, ka, ta = (math.radians(g(k)) for k in ("THETA", "KICK_ANG", "TOP_ANG"))
U = (math.cos(th), math.sin(th))            # along the front face, up and back (Y, Z)
V = (math.sin(th), -math.cos(th))           # into the case, normal to the front face
KZ = g("KICK_Y") * math.tan(ka)
FOOT = (0.0, KZ)


def F(s, n):
    """front-face coords (s along the face from the foot, n inward) -> (Y, Z)"""
    return (FOOT[0] + s * U[0] + n * V[0], FOOT[1] + s * U[1] + n * V[1])


def SN(y, z):
    dy, dz = y - FOOT[0], z - FOOT[1]
    return dy * U[0] + dz * U[1], dy * V[0] + dz * V[1]


# ---- outer profile, CCW in (Y right, Z up) ----
P2 = F(g("FACE_L"), 0)
P3 = (P2[0] + g("TOP_L") * math.cos(ta), P2[1] - g("TOP_L") * math.sin(ta))
OUTER = [(g("KICK_Y"), 0.0), (P3[0], 0.0), P3, P2, FOOT]
DEPTH, HEIGHT = P3[0], P2[1]


def offset_poly(pts, d):
    """offset a convex CCW polygon inward by d (negative = outward), sharp corners"""
    n = len(pts)
    lines = []
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        L = math.hypot(x1 - x0, y1 - y0)
        nx, ny = -(y1 - y0) / L, (x1 - x0) / L       # inward normal for CCW
        lines.append(((x0 + nx * d, y0 + ny * d), (x1 - x0, y1 - y0)))
    out = []
    for i in range(n):
        (a, da), (b, db) = lines[i - 1], lines[i]
        den = da[0] * db[1] - da[1] * db[0]
        t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den
        out.append((a[0] + da[0] * t, a[1] + da[1] * t))
    return out


INNER = offset_poly(OUTER, T)
REAR_IN = P3[0] - T


def inside(pt, poly, m=0.0):
    """point inside convex CCW polygon with margin m"""
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        L = math.hypot(x1 - x0, y1 - y0)
        if ((x1 - x0) * (pt[1] - y0) - (y1 - y0) * (pt[0] - x0)) / L < m:
            return False
    return True


def corner_boss(i, r):
    n = len(INNER)
    c, a, b = INNER[i], INNER[i - 1], INNER[(i + 1) % n]
    e1 = ((a[0] - c[0]), (a[1] - c[1])); e2 = ((b[0] - c[0]), (b[1] - c[1]))
    l1, l2 = math.hypot(*e1), math.hypot(*e2)
    e1 = (e1[0] / l1, e1[1] / l1); e2 = (e2[0] / l2, e2[1] / l2)
    alpha = math.acos(max(-1, min(1, e1[0] * e2[0] + e1[1] * e2[1])))
    bx, by = e1[0] + e2[0], e1[1] + e2[1]
    bl = math.hypot(bx, by)
    d = r / math.sin(alpha / 2)
    return (c[0] + bx / bl * d, c[1] + by / bl * d)


RB = g("BOSS_D") / 2
BOSSES = {"발끝": corner_boss(4, RB), "앞 위": corner_boss(3, RB), "뒤 위": corner_boss(2, RB),
          "뒤 가운데": (REAR_IN - RB, g("REAR_BOSS_Z"))}

# ---- monitor slot (face coords) ----
S0 = g("MON_S0"); MT = g("MON_T") + g("MON_FIT"); S1 = S0 + g("MON_H") + g("MON_FIT")
RW, LW, LT = g("RAIL_W"), g("LIP_W"), g("LIP_T")
rail_lo = [F(S0 - RW, T - 0.5), F(S0, T - 0.5), F(S0, T + MT), F(S0 + LW, T + MT), F(S0 + LW, T + MT + LT), F(S0 - RW, T + MT + LT)]
rail_hi = [F(S1 + RW, T - 0.5), F(S1, T - 0.5), F(S1, T + MT), F(S1 - LW, T + MT), F(S1 - LW, T + MT + LT), F(S1 + RW, T + MT + LT)]
if not inside(F(S1 + RW, T + MT + LT), INNER, 0.0):
    warn.append("위 레일이 몸통 안쪽을 벗어남 — FACE_L 을 늘리거나 MON_S0 을 내릴 것")

# ---- tray rails ----
TT, GAP, LIP, FIT = g("TRAY_T"), g("TRAY_RAIL_GAP"), g("TRAY_RAIL_LIP"), g("TRAY_FIT")
Z_LIP0 = T + TT + GAP; Z_LIP1 = Z_LIP0 + LT
Y_A = INNER[0][0] + RW + 0.5                 # front post stands on the floor just behind the kick
post = [(Y_A - RW, T - 0.5), (Y_A, T - 0.5), (Y_A, Z_LIP0), (Y_A + LIP, Z_LIP0), (Y_A + LIP, Z_LIP1), (Y_A - RW, Z_LIP1)]
rear_lip = [(REAR_IN + 0.5, Z_LIP0), (REAR_IN + 0.5, Z_LIP1), (REAR_IN - LIP, Z_LIP1), (REAR_IN - LIP, Z_LIP0)]
TRAY_Y0, TRAY_Y1 = Y_A + FIT / 2, REAR_IN - FIT / 2
Z_TRAY_TOP = T + TT
Z_BOARD = Z_TRAY_TOP + g("SO_H")
SO_Y_MIN, SO_Y_MAX = Y_A + LIP + g("SO_D") / 2 + 0.3, REAR_IN - LIP - g("SO_D") / 2 + 0.3
SO_Y_MAX -= 0.6


def sk(pts):
    return Polygon(*pts, align=None)


# ---- shell profile ----
prof = sk(OUTER) - sk(INNER)
prof = prof + (sk(rail_lo) & sk(OUTER)) + (sk(rail_hi) & sk(OUTER)) + sk(post) + sk(rear_lip)
for c in BOSSES.values():
    prof = prof + Pos(*c) * Circle(RB)
for c in BOSSES.values():
    prof = prof - Pos(*c) * Circle(g("INSERT_HOLE") / 2)
shell = extrude(Plane.YZ * prof, WIN, dir=(1, 0, 0))


def p3(y, z, x=0.0):
    return (x, y, z)


cuts = []
# screen window: active area + WIN_M, 45-degree chamfer out to the front face (active area centred: GUESS)
sc = S0 + g("MON_FIT") / 2 + g("MON_H") / 2
aw, ah = g("MON_AA_W") + 2 * g("WIN_M"), g("MON_AA_H") + 2 * g("WIN_M")
zdir = (0, -V[0], -V[1])


def face_plane(s, n, x):
    y, z = F(s, n)
    return Plane(origin=(x, y, z), x_dir=(1, 0, 0), z_dir=zdir)


win = loft([face_plane(sc, T + 0.05, WIN / 2) * Rectangle(aw, ah),
            face_plane(sc, -0.05, WIN / 2) * Rectangle(aw + 2 * (T + 0.1), ah + 2 * (T + 0.1))], ruled=True)
cuts.append(win)

gd, gp = g("GRILLE_D"), g("GRILLE_P")
rowp = gp * math.sqrt(3) / 2


def near_boss(y, z):
    return any(math.hypot(y - c[0], z - c[1]) < RB + gd / 2 + 1.2 for c in BOSSES.values())


nfront = nrear = 0
s, row = g("FRONT_GRILLE_S")[0], 0
while s <= g("FRONT_GRILLE_S")[1] + 1e-6:
    x = g("GRILLE_X_M") + (gp / 2 if row % 2 else 0)
    while x <= WIN - g("GRILLE_X_M") + 1e-6:
        y, z = F(s, T / 2)
        if not near_boss(y, z):
            cuts.append(Plane(origin=(x, y, z), z_dir=(0, V[0], V[1])) * Cylinder(gd / 2, T + 1)); nfront += 1
        x += gp
    s += rowp; row += 1
zr, row = g("REAR_GRILLE_Z")[0], 0
while zr <= g("REAR_GRILLE_Z")[1] + 1e-6:
    x = g("GRILLE_X_M") + (gp / 2 if row % 2 else 0)
    while x <= WIN - g("GRILLE_X_M") + 1e-6:
        if not near_boss(P3[0] - T / 2, zr):
            cuts.append(Plane(origin=(x, P3[0] - T / 2, zr), z_dir=(0, 1, 0)) * Cylinder(gd / 2, T + 1)); nrear += 1
        x += gp
    zr += rowp; row += 1

# rear: panel-mount USB-C (GUESS: slot + two M3 at USBC_SCREW_PITCH_GUESS) and SMA bulkhead
uw, uh = g("USBC_HOLE")
cuts.append(Pos(g("USBC_X"), P3[0] - T / 2, g("USBC_Z")) * Box(uw, T + 1, uh))
for dx in (-1, 1):
    cuts.append(Plane(origin=(g("USBC_X") + dx * g("USBC_SCREW_PITCH_GUESS") / 2, P3[0] - T / 2, g("USBC_Z")), z_dir=(0, 1, 0)) * Cylinder(g("USBC_SCREW_D") / 2, T + 1))
cuts.append(Plane(origin=(g("SMA_X"), P3[0] - T / 2, g("SMA_Z")), z_dir=(0, 1, 0)) * Cylinder(g("SMA_D") / 2, T + 1))
for name, z, half in (("USB-C", g("USBC_Z"), max(uh, g("USBC_SCREW_D")) / 2 + 4), ("SMA", g("SMA_Z"), g("SMA_D") / 2 + 4)):
    for bn, c in BOSSES.items():
        if abs(c[1] - z) < RB + half and c[0] > DEPTH - 15:
            warn.append(f"{name} 구멍(Z {z})이 나사관 '{bn}'(Z {c[1]:.1f})과 가까움 — 너트·커넥터 자리 부족")
    if g("REAR_GRILLE_Z")[0] - gd / 2 < z + half - 4 + 1 and z - half + 4 - 1 < g("REAR_GRILLE_Z")[1] + gd / 2:
        warn.append(f"{name} 구멍이 뒤 그릴 줄과 겹침")
    if z + half > P3[1] - T:
        warn.append(f"{name} 구멍이 뒷벽 높이를 넘음")

shell = shell.cut(*cuts)

# ---- cheeks ----
CT, CL = g("CHEEK_T"), g("CHEEK_LIP")
CHEEK_OUT = offset_poly(OUTER, -CL)


def cheek(x_in, outward):
    prof_c = sk(CHEEK_OUT)
    for c in BOSSES.values():
        prof_c = prof_c - Pos(*c) * Circle(g("SCREW_CLR") / 2)
    body = extrude(Plane.YZ * prof_c, CT, dir=(1, 0, 0))          # X 0..CT
    for c in BOSSES.values():
        body = body.cut(Plane(origin=(CT - g("CBORE_DEPTH") / 2, c[0], c[1]), z_dir=(1, 0, 0)) * Cylinder(g("CBORE_D") / 2, g("CBORE_DEPTH") + 0.02))
    # stop block in the monitor slot so the monitor (shorter than W_IN) stays centred behind the window
    stop = (WIN - g("MON_W")) / 2 - g("STOP_FIT")
    if stop > 0.4:
        blk = sk([F(S0 + 6, T + 1), F(S1 - 6, T + 1), F(S1 - 6, T + MT - 1), F(S0 + 6, T + MT - 1)])
        body = body + extrude(Plane.YZ * blk, stop, dir=(-1, 0, 0))
    return Pos(x_in, 0, 0) * body if outward > 0 else Pos(x_in, 0, 0) * body.mirror(Plane.YZ)


cheek_r = cheek(WIN, +1)
cheek_l = cheek(0, -1)

# ---- tray + standoffs ----
X0, X1 = g("TRAY_X0"), g("TRAY_X1")
tray = Pos((X0 + X1) / 2, (TRAY_Y0 + TRAY_Y1) / 2, T + TT / 2) * Box(X1 - X0, TRAY_Y1 - TRAY_Y0, TT)
PI_Y_REAR = REAR_IN - g("PI_REAR_GAP")


def board(x0, y_rear, holes, name):
    sos = []
    for hx, hy in holes:
        x, y = x0 + hx, y_rear - hy
        if not (SO_Y_MIN <= y <= SO_Y_MAX):
            warn.append(f"{name} 기둥(Y {y:.1f})이 트레이 레일 립 밑에 걸림 — 허용 {SO_Y_MIN:.1f}–{SO_Y_MAX:.1f}")
        if not (X0 + 3 <= x <= X1 - 3):
            warn.append(f"{name} 기둥(X {x:.1f})이 트레이 밖")
        sos.append(Pos(x, y, Z_TRAY_TOP + g("SO_H") / 2) * Cylinder(g("SO_D") / 2, g("SO_H")))
    return sos


pi_so = board(g("PI_X"), PI_Y_REAR, g("PI_HOLES"), "파이")
rak_so = board(g("RAK_X"), PI_Y_REAR, g("RAK_HOLES_GUESS"), "RAK 보드")
for so in pi_so + rak_so:
    tray = tray + so
for hx, hy in g("PI_HOLES"):
    tray = tray.cut(Pos(g("PI_X") + hx, PI_Y_REAR - hy, Z_TRAY_TOP) * Cylinder(g("SO_HOLE") / 2, 2 * g("SO_H")))
for hx, hy in g("RAK_HOLES_GUESS"):
    tray = tray.cut(Pos(g("RAK_X") + hx, PI_Y_REAR - hy, Z_TRAY_TOP) * Cylinder(g("SO_HOLE") / 2, 2 * g("SO_H")))

# ---- reference bodies (not printed) ----
mon_c = F(sc, T + MT / 2)
mon = Plane(origin=(WIN / 2, mon_c[0], mon_c[1]), x_dir=(1, 0, 0), z_dir=zdir) * Box(g("MON_W"), g("MON_H"), g("MON_T"))
pi_top = Z_BOARD + 1.6 + g("PI_H_ABOVE")
ref_pi = Pos(g("PI_X") + g("PI_W") / 2, PI_Y_REAR - g("PI_D") / 2, (Z_BOARD + pi_top) / 2) * Box(g("PI_W"), g("PI_D"), pi_top - Z_BOARD)
rak_top = Z_BOARD + 1.6 + g("RAK_H_ABOVE")
ref_rak = Pos(g("RAK_X") + g("RAK_W") / 2, PI_Y_REAR - g("RAK_D") / 2, (Z_BOARD + rak_top) / 2) * Box(g("RAK_W"), g("RAK_D"), rak_top - Z_BOARD)
ref_ant = Pos(g("SMA_X"), P3[0] + 6, g("SMA_Z") + 45) * Cylinder(5, 100)

# ---- clearance checks (Y-Z) ----
s_lo, s_hi = S0 - RW - 1, S1 + RW + 1
n_back = T + MT + LT + g("MON_BACK_CLR")
for name, x0, w, d, top in (("파이", g("PI_X"), g("PI_W"), g("PI_D"), pi_top), ("RAK 보드", g("RAK_X"), g("RAK_W"), g("RAK_D"), rak_top)):
    yf, yr = PI_Y_REAR - d, PI_Y_REAR
    for (y, z) in ((yf, top), (yr, top), (yf, Z_BOARD)):
        s_, n_ = SN(y, z)
        if s_lo < s_ < s_hi and n_ < n_back:
            warn.append(f"{name} 모서리(Y {y:.1f}, Z {z:.1f})가 모니터 뒤 {g('MON_BACK_CLR')}mm 플러그 자리에 들어감(남은 {n_ - (n_back - g('MON_BACK_CLR')):.1f}mm)")
        if not inside((y, z), INNER, 0.5):
            warn.append(f"{name} 모서리(Y {y:.1f}, Z {z:.1f})가 몸통 밖")
        for bn, c in BOSSES.items():
            if c[0] - RB - 0.5 < y < c[0] + RB + 0.5 and c[1] - RB - 0.5 < z < c[1] + RB + 0.5:
                warn.append(f"{name} 이 나사관 '{bn}'과 겹침")
    if yf < SO_Y_MIN - 3.5:
        warn.append(f"{name} 앞끝(Y {yf:.1f})이 앞 레일 쪽으로 너무 나옴")
for bn, c in BOSSES.items():
    for poly, rn in ((rail_lo, "아래 모니터 레일"), (rail_hi, "위 모니터 레일")):
        if any(math.hypot(c[0] - px, c[1] - py) < RB + 0.3 for px, py in poly):
            warn.append(f"나사관 '{bn}'이 {rn}과 닿음")
    s_, n_ = SN(*c)
    if s_lo < s_ < s_hi and n_ < T + MT + LT + RB:
        warn.append(f"나사관 '{bn}'이 모니터 자리와 겹침")
    for poly, rn in ((post, "앞 트레이 레일"), (rear_lip, "뒤 트레이 레일")):
        ys, zs = [p[0] for p in poly], [p[1] for p in poly]
        dy = max(min(ys) - c[0], 0, c[0] - max(ys)); dz = max(min(zs) - c[1], 0, c[1] - max(zs))
        if math.hypot(dy, dz) < RB + 0.8:
            warn.append(f"나사관 '{bn}'이 {rn}과 {math.hypot(dy, dz) - RB:.1f}mm 로 가까움")
if WIN > g("BED_H") - 4:
    warn.append(f"몸통 길이 {WIN} 이 X1C 높이 {g('BED_H')} 에 너무 빠듯함")
for name, a, b in (("옆판", DEPTH + 2 * CL, HEIGHT + 2 * CL), ("트레이", X1 - X0, TRAY_Y1 - TRAY_Y0), ("몸통 바닥", DEPTH, HEIGHT)):
    if max(a, b) > g("BED") - 4:
        warn.append(f"{name} {a:.0f}×{b:.0f} 가 베드보다 큼")

# ---- export ----
parts = {"Shell": shell, "CheekL": cheek_l, "CheekR": cheek_r, "Tray": tray,
         "ref_monitor": mon, "ref_pi": ref_pi, "ref_rak": ref_rak, "ref_antenna": ref_ant}
for k, v in parts.items():
    export_stl(v, os.path.join(OUT, k + ".stl"))
    if not k.startswith("ref_"):
        export_step(v, os.path.join(OUT, k + ".step"))
export_step(Compound(children=list(parts.values())), os.path.join(OUT, "Assembly_with_refs.step"))

summary = {
    "outer_mm": {"W": round(WIN + 2 * CT, 1), "D": round(DEPTH + CL, 1), "H": round(HEIGHT + CL, 1)},
    "shell_profile": [[round(a, 2), round(b, 2)] for a, b in OUTER],
    "screen_center_height": round(F(sc, 0)[1], 1),
    "bosses": {k: [round(a, 2), round(b, 2)] for k, (a, b) in BOSSES.items()},
    "tray_y": [round(TRAY_Y0, 2), round(TRAY_Y1, 2)],
    "pi_top_z": round(pi_top, 1), "grille_holes": {"front": nfront, "rear": nrear},
    "volume_cm3": {k: round(v.volume / 1000, 1) for k, v in parts.items() if not k.startswith("ref_")},
    "warnings": warn,
}
json.dump(summary, open(os.path.join(OUT, "summary.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False, indent=1))
