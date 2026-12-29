#!/usr/bin/env python3
"""3D-print case for the LoRa receiver (Raspberry Pi + RAK5146 + LESOWN 8.8" 1920x480 touch).

Desk-wedge look from DESK-REMOTE's "SK" design: 60-degree front face, a kick at the foot that is
square to the front face, a top falling 30 degrees to the rear, wood-colour side frames, dot grille.

Construction (2026-12-17): two side frames + four printed panels bolted to them with M3 screws.
  Front  - front face + kick in one piece (they meet at 90 degrees, so it prints face down with no
           supports); screen window, front dot grille, monitor slot rails.
  Shield - plate behind the front grille so the parts do not show through it; slides in along X into 45-deg grooves on the front panel (no screws).
  Bottom - standoffs for the Pi + the two walls of the terminal bay, slotted for the terminal plate.
  Top    - two ribs with three cable-tie seats between them for a rod antenna inside the case.
  Rear   - rear dot grille, fan seat, the open window of the terminal bay and a ledge that holds the deck's rear edge down.
  RearMod - terminal plate (USB-C, 12 V DC jack), a flat plate dropped into the bay's slots 43 mm inside the rear face; the deck holds it down.
  Deck   - lid of the terminal bay; carries the RAK USB board and the 12 V -> 5 V converter.
  Cap    - cover of the terminal bay with two cable slots, flush with the rear panel; two spring arms click into grooves in the bay walls.
Panels meet at rounded corners (CORNER_R); one panel owns each whole arc and the next starts with a square
cut where it ends, so every panel prints outer face down: front = top, foot and kick/bottom, bottom = lower
rear, rear = upper rear. At the top the front panel also takes FRONT_WRAP mm of the top face, so no seam shows
from the front. Each panel ends in a groove cut in
the frame and carries tabs with heat-set inserts; screws come in from outside the frame. Ribs on
the inside stiffen the panels where there are no parts.

usage: ~/.venvs/build123d/bin/python build_case.py [params.json] [outdir]
"""
import json, math, os, sys
from build123d import (Align, Axis, Box, Cylinder, Cone, Circle, Polygon, Pos, Plane, Rectangle, Compound, Face, Wire, Vector,
                       extrude, loft, export_stl, export_step)

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "params.json")))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)
g = P.get
warn = []
SINK = 0.5   # tabs/ribs sink this far into the panel face; faces that only touch do not fuse (floating pieces, found 2026-12-17)

T, WIN, R = g("T"), g("W_IN"), g("CORNER_R")
th, ka, ta = (math.radians(g(k)) for k in ("THETA", "KICK_ANG", "TOP_ANG"))
U = (math.cos(th), math.sin(th))            # along the front face, up and back (Y, Z)
V = (math.sin(th), -math.cos(th))           # into the case, normal to the front face
KZ = g("KICK_Y") * math.tan(ka)
FOOT = (0.0, KZ)


def F(s, n):
    """front-face coords (s along the outer face from the sharp foot, n inward) -> (Y, Z)"""
    return (FOOT[0] + s * U[0] + n * V[0], FOOT[1] + s * U[1] + n * V[1])


def SN(y, z):
    dy, dz = y - FOOT[0], z - FOOT[1]
    return dy * U[0] + dz * U[1], dy * V[0] + dz * V[1]


# ---- sharp outer profile, CCW in (Y right, Z up). corner i = OUTER[i], segment k = OUTER[k] -> OUTER[k+1]
P2 = F(g("FACE_L"), 0)
P3 = (P2[0] + g("TOP_L") * math.cos(ta), P2[1] - g("TOP_L") * math.sin(ta))
OUTER = [(g("KICK_Y"), 0.0), (P3[0], 0.0), P3, P2, FOOT]
SEG = {"bottom": 0, "rear": 1, "top": 2, "front": 3, "kick": 4}
DEPTH, HEIGHT = P3[0], P2[1]
N = len(OUTER)


def unit(a):
    l = math.hypot(*a)
    return (a[0] / l, a[1] / l)


def offset_poly(pts, d):
    """offset a convex CCW polygon inward by d (negative = outward), sharp corners"""
    lines = []
    for i in range(len(pts)):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
        nx, ny = unit((-(y1 - y0), x1 - x0))
        lines.append(((x0 + nx * d, y0 + ny * d), (x1 - x0, y1 - y0)))
    out = []
    for i in range(len(pts)):
        (a, da), (b, db) = lines[i - 1], lines[i]
        den = da[0] * db[1] - da[1] * db[0]
        t = ((b[0] - a[0]) * db[1] - (b[1] - a[1]) * db[0]) / den
        out.append((a[0] + da[0] * t, a[1] + da[1] * t))
    return out


INNER = offset_poly(OUTER, T)                # sharp inner corners; straight inner faces lie on these lines


def corner_arcs(pts, r):
    """for each corner of a convex CCW polygon: arc centre, start/end angles (outward normals of the
    incoming/outgoing edges) and the radius r, so the arc is tangent to both edges"""
    arcs = []
    for i in range(len(pts)):
        a, c, b = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
        d1, d2 = unit((c[0] - a[0], c[1] - a[1])), unit((b[0] - c[0], b[1] - c[1]))
        n1, n2 = (d1[1], -d1[0]), (d2[1], -d2[0])           # outward normals
        alpha = math.pi - math.acos(max(-1, min(1, d1[0] * d2[0] + d1[1] * d2[1])))
        bis = unit((-d1[0] + d2[0], -d1[1] + d2[1]))
        dist = r / math.sin(alpha / 2)
        ctr = (c[0] + bis[0] * dist, c[1] + bis[1] * dist)
        a0, a1 = math.atan2(n1[1], n1[0]), math.atan2(n2[1], n2[0])
        while a1 < a0:
            a1 += 2 * math.pi
        arcs.append((ctr, a0, a1))
    return arcs


ARCS = corner_arcs(OUTER, R)
RI = max(R - T, 0.3)
AN, BED_R = g("ARC_N"), g("BED_R")


def arc_pts(i, r, t0, t1):
    """points on corner i's arc (shared centre) at radius r, from fraction t0 to t1 of the sweep"""
    ctr, a0, a1 = ARCS[i]
    k = max(2, int(AN * abs(t1 - t0)) + 1)
    return [(ctr[0] + r * math.cos(a0 + (a1 - a0) * (t0 + (t1 - t0) * j / (k - 1))),
             ctr[1] + r * math.sin(a0 + (a1 - a0) * (t0 + (t1 - t0) * j / (k - 1)))) for j in range(k)]


def rounded(r):
    """full rounded outline at radius r around the shared corner centres"""
    pts = []
    for i in range(N):
        pts += arc_pts(i, r, 0, 1)
    return pts


INNER_R = rounded(RI)


WRAP = g("FRONT_WRAP")


def edge_pt(i, r, w):
    """point w mm before corner i's arc start, along the incoming edge, at radius r"""
    ctr, a0, _ = ARCS[i]
    p, c = OUTER[(i - 1) % N], OUTER[i]
    d = unit((c[0] - p[0], c[1] - p[1]))
    return (ctr[0] + r * math.cos(a0) - d[0] * w, ctr[1] + r * math.sin(a0) - d[1] * w)


def bed_arc(i, d=0.0):
    """outer corner i. Every panel prints outer face down, so a plain R arc would start almost flat on the bed and sag
    (user's print, 2026-12-29), and a plain 45 deg start shows a sharp line (user). Roll up to 45 deg on BED_R, then
    one large arc, tangent at both ends, to where the R arc ends. Corner 0 (kick to bottom, 30 deg) keeps the R arc:
    the kick prints standing up. d: offset outward, so the frame groove and lip follow the same curve"""
    _, a0, a1 = ARCS[i]
    S, q, r = a1 - a0, math.pi / 4, BED_R
    if i == SEG["bottom"] or S < 0.9:   # too shallow a corner to reach 45 deg
        return arc_pts(i, R + d, 0, 1)
    out, C = i == SEG["front"], OUTER[i]   # out: the bed face leaves this corner
    o = OUTER[(i + 1 if out else i - 1) % N]
    e = unit((C[0] - o[0], C[1] - o[1]))                    # along the bed face to the corner
    n = (e[1], -e[0]) if out else (-e[1], e[0])             # inward = up from the bed
    te = R * math.tan(S / 2)
    rb = (te * math.sin(S) - r * (1 - math.cos(q))) / (math.cos(q) - math.cos(S))
    s = r * math.sin(q) + rb * (math.sin(S) - math.sin(q)) - te * math.cos(S)
    pts = [(r * math.sin(f) - s, r * (1 - math.cos(f)), f) for f in (q * j / 5 for j in range(5))]
    pts += [(r * math.sin(q) + rb * (math.sin(f) - math.sin(q)) - s, r * (1 - math.cos(q)) + rb * (math.cos(q) - math.cos(f)), f)
            for f in (q + (S - q) * j / AN for j in range(AN + 1))]
    pts = [(x + d * math.sin(f), z - d * math.cos(f)) for x, z, f in pts]
    pts = [(C[0] + x * e[0] + z * n[0], C[1] + x * e[1] + z * n[1]) for x, z in pts]
    return pts[::-1] if out else pts


def outline(d):
    """body outline pushed out d mm from the panels' outer faces"""
    return [p for i in range(N) for p in bed_arc(i, d)]


def panel_poly(segs, take=None, give=None):
    """2D panel region for a run of consecutive segments. A panel owns the whole arc at its last corner; the next
    panel starts with a square cut where that arc ends. Outer side bed_arc, inner side radius R - T.
    take: the first corner's whole arc plus `take` mm of the incoming edge (front panel wraps the top corner);
    give: stop `give` mm before the last corner's arc (top panel)"""
    def side(r, arc):
        c0 = segs[0]
        pts = [arc(c0)[-1]] if take is None else ([edge_pt(c0, r, take)] if take > 0.01 else []) + arc(c0)
        for k in segs:
            c = (k + 1) % N
            pts += [edge_pt(c, r, give)] if give is not None and k == segs[-1] else arc(c)
        return pts
    return side(R, bed_arc) + side(RI, lambda i: arc_pts(i, RI, 0, 1))[::-1]


def inside(pt, poly, m=0.0):
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 1e-9:
            continue
        if ((x1 - x0) * (pt[1] - y0) - (y1 - y0) * (pt[0] - x0)) / L < m:
            return False
    return True


def seg_frame(k):
    """inner-face frame of segment k: start point (sharp inner corner), unit direction, inward normal,
    and the straight part of the inner face (w range) between the two corner arcs"""
    a, b = INNER[k], INNER[(k + 1) % N]
    e = unit((b[0] - a[0], b[1] - a[1]))
    nrm = (-e[1], e[0])
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    def tan_off(i):
        ctr, a0, a1 = ARCS[i]
        return RI / math.tan((math.pi - (a1 - a0)) / 2)
    # the top panel's straight part is shorter by what the front panel wraps
    return a, e, nrm, L, tan_off(k), L - tan_off((k + 1) % N) - (WRAP if k == SEG["top"] else 0.0)


def at(k, w, h=0.0):
    a, e, nrm, *_ = seg_frame(k)
    return (a[0] + e[0] * w + nrm[0] * h, a[1] + e[1] * w + nrm[1] * h)


def local_box(k, x0, x1, pt, along, inward):
    """box spanning X x0..x1, centred on (Y,Z) point pt, size `along` the face and `inward` normal to it"""
    _, e, nrm, *_ = seg_frame(k)
    return Plane(origin=((x0 + x1) / 2, pt[0], pt[1]), x_dir=(1, 0, 0), z_dir=(0, nrm[0], nrm[1])) * Box(x1 - x0, along, inward)


def sk(pts):
    return Polygon(*pts, align=None)


REAR_IN = P3[0] - T

# ---- monitor slot (on the front panel, face coords) ----
S0 = g("MON_S0"); MT = g("MON_T") + g("MON_FIT"); S1 = S0 + g("MON_H") + g("MON_FIT")
RW, LW, LT = g("RAIL_W"), g("LIP_W"), g("LIP_T")
rail_lo = [F(S0 - RW, T - 0.5), F(S0, T - 0.5), F(S0, T + MT), F(S0 + LW, T + MT), F(S0 + LW, T + MT + LT), F(S0 - RW, T + MT + LT)]
rail_hi = [F(S1 + RW, T - 0.5), F(S1, T - 0.5), F(S1, T + MT), F(S1 - LW, T + MT), F(S1 - LW, T + MT + LT), F(S1 + RW, T + MT + LT)]
for poly, nm in ((rail_lo, "아래"), (rail_hi, "위")):
    if not all(inside(p, INNER_R, -0.6) for p in poly):
        warn.append(f"{nm} 모니터 레일이 몸통 안쪽을 벗어남")
s_front_in0 = SN(*INNER[4])[0]                 # s of the sharp inner foot corner
_, _, _, _, fw0, fw1 = seg_frame(SEG["front"])  # front face straight part, measured from INNER[3] (top) downward


def front_s_ok(s, half):
    """is [s-half, s+half] on the straight inner front face?"""
    a, e, nrm, L, w0, w1 = seg_frame(SEG["front"])
    # front segment runs from the top corner (w=0) down to the foot (w=L); convert s -> w
    w = SN(*a)[0] - s
    return w0 <= w - half and w + half <= w1


# ---- tabs (bolt points) ----
TL, TH, TTk = g("TAB_L"), g("TAB_H"), g("TAB_T")
TABS = {"front": [], "bottom": [], "rear": [], "top": []}
for name in ("bottom", "rear", "top"):
    k = SEG[name]
    _, _, _, L, w0, w1 = seg_frame(k)
    for f in g("TABS_W")[name]:
        w = w0 + (w1 - w0) * f
        if w - TL / 2 < w0 or w + TL / 2 > w1:
            warn.append(f"{ {'bottom': '바닥판', 'rear': '뒷판', 'top': '위판'}[name]} 탭(w {w:.1f})이 둥근 모서리에 걸림")
        TABS[name].append((k, at(k, w), at(k, w, TH / 2)))
for s in g("TABS_W")["front_s"]:
    # the upper tab may sit in the top corner: that corner and WRAP mm of the top face are one body with the front panel.
    # its end must stay inside the wall (1 mm from the outer face) and under the wrapped part
    if not front_s_ok(s, TL / 2) and not (s > S1 and inside(F(s + TL / 2, T - SINK), outline(-1)) and T + TH <= R + WRAP):
        warn.append(f"앞판 탭(s {s})이 둥근 모서리에 걸림")
    if S0 - RW - 1 < s + TL / 2 and s - TL / 2 < S1 + RW + 1:
        warn.append(f"앞판 탭(s {s})이 모니터 슬롯과 겹침 — 모니터가 못 들어감")
    TABS["front"].append((SEG["front"], F(s, T), F(s, T + TH / 2)))
BOLTS = [b for v in TABS.values() for (_, _, b) in v]
if g("GUSSET_L") > 0 and TL - 2 * g("GUSSET_T") < g("INSERT_HOLE") + 3:
    warn.append(f"거싯 사이({TL - 2 * g('GUSSET_T'):.1f}mm)가 좁아 인서트를 박기 어려움")


def tab_solids(name):
    out = []
    for k, p_face, p_bolt in TABS[name]:
        _, e, nrm, *_ = seg_frame(k)
        h = (TH - SINK) / 2
        ctr = (p_face[0] + nrm[0] * h, p_face[1] + nrm[1] * h)
        for x0, x1 in ((0, TTk), (WIN - TTk, WIN)):
            t = local_box(k, x0, x1, ctr, TL, TH + SINK)
            t = t.cut(Plane(origin=((x0 + x1) / 2, p_bolt[0], p_bolt[1]), z_dir=(1, 0, 0)) * Cylinder(g("INSERT_HOLE") / 2, TTk + 0.2))
            out.append(t)
    # gussets: two triangular webs at the tab ends, running GUSSET_L along X from the tab's inner face;
    # the middle stays open so the insert can be pressed in from inside
    GL, GT = g("GUSSET_L"), g("GUSSET_T")
    if GL > 0:
        for k, p_face, p_bolt in TABS[name]:
            _, e, nrm, *_ = seg_frame(k)
            for xa, sg in ((TTk, 1), (WIN - TTk, -1)):
                for side in (-1, 1):
                    c = (p_face[0] + e[0] * side * (TL - GT) / 2, p_face[1] + e[1] * side * (TL - GT) / 2)
                    def wp(t, hf, d=-GT / 2):
                        x = xa + sg * (GL * t - 0.5 * (1 - t))
                        h = -SINK + (TH + SINK) * (1 - t) * hf
                        return Vector(x, c[0] + nrm[0] * h + e[0] * d, c[1] + nrm[1] * h + e[1] * d)
                    face = Face(Wire.make_polygon([wp(0, 0), wp(0, 1), wp(1, 0)], close=True))
                    out.append(extrude(face, amount=GT, dir=(0, e[0], e[1])))
    return out


# ---- terminal bay + boards ----
# The connectors sit TB_DEPTH inside the rear face, so plugged-in plugs do not stick out of the case (user, 2026-12-29). A flat terminal plate drops
# into slots in two walls on the bottom panel; the board deck is the lid that holds it down. Lift the plate out to turn the connector nuts
Z_FLOOR = T
PI_Y_REAR = REAR_IN - g("PI_REAR_GAP")
TW, TS, TF = g("TB_WALL"), g("TB_SLOT"), g("TB_FIT")
tx0 = g("TB_X0"); ti0 = tx0 + TW; ti1 = ti0 + g("TB_W"); tx1 = ti1 + TW   # wall outer / inner X
tzc = Z_FLOOR + g("TB_H")                                                # bay ceiling = underside of the deck
py1 = P3[0] - g("TB_DEPTH"); py0 = py1 - g("TB_PT")                       # plate outer / inner face
zDk, yDk = tzc + g("DECK_T"), REAR_IN - g("DECK_GAP")
dkS = min(yDk - max(g("RAK_D"), g("BUCK_D")) - 3, py0 - TF - 3.5)          # deck screws, in front of the boards
dky0, dky1 = dkS - 3.5, REAR_IN - 0.2
dkx1 = max(tx1, g("RAK_X") + g("RAK_W") + 2, g("BUCK_X") + g("BUCK_W") + 2)
BOARDS = [("파이", g("PI_X"), g("PI_W"), g("PI_D"), g("PI_H_ABOVE"), g("PI_HOLES"), Z_FLOOR, PI_Y_REAR),
          ("RAK 보드", g("RAK_X"), g("RAK_W"), g("RAK_D"), g("RAK_H_ABOVE"), g("RAK_HOLES_GUESS"), zDk, yDk),
          ("12V→5V 변환기", g("BUCK_X"), g("BUCK_W"), g("BUCK_D"), g("BUCK_H_ABOVE"), g("BUCK_HOLES_GUESS"), zDk, yDk)]

# ---- ribs ----
RT, RH, RK = g("RIB_T"), g("RIB_H"), g("RIB_KEEP")
RX0, RX1 = TTk + 1.5, WIN - TTk - 1.5


def ycyl(x, y0, y1, z, r):
    """cylinder along Y from y0 to y1"""
    lo, hi = min(y0, y1), max(y0, y1)
    return Plane(origin=(x, (lo + hi) / 2, z), z_dir=(0, 1, 0)) * Cylinder(r, hi - lo)


def kbox(x0, x1, y0, y1, z0, z1):
    return Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * Box(x1 - x0, y1 - y0, z1 - z0)


# ---------------- panels ----------------
G_, GF = g("GROOVE"), g("GROOVE_FIT")


def panel_base(segs, take=None, give=None):
    prof = sk(panel_poly(segs, take, give))
    return Pos(-G_, 0, 0) * extrude(Plane.YZ * prof, WIN + 2 * G_, dir=(1, 0, 0))


gd, gp = g("GRILLE_D"), g("GRILLE_P")
rowp = gp * math.sqrt(3) / 2
cnt = {}

# front (+ kick)
# ---------------- seam laps + two bolts per seam ----------------
# panel A runs a thin lap (LAP_T) past the seam under panel B's inner face, so no gap shows; insert bosses on
# the lap, M3 countersunk bolts from outside B. Rounded outlines at different radii share point order, so one
# parameter u along the outline gives matching points at every radius.
LT_, LF, LAPR, LBH = g("LAP_T"), g("LAP_FIT"), 5.0, g("LAP_BOSS_H")
r_top, r_bot = RI - LF, RI - LF - LT_
if r_bot < 0.3:
    warn.append(f"판 모서리 R 이 작아 겹침판이 안 들어감 (안쪽 R {RI:.1f} − 틈 − 두께 < 0.3)")
_CR = {}


def contour(r):
    r = max(r, 0.2)
    if r not in _CR:
        _CR[r] = rounded(r)
    return _CR[r]


NC = len(contour(RI))
KA = max(2, int(AN) + 1)


def cpt(C, u):
    i = math.floor(u); f = u - i
    a, b = C[i % NC], C[(i + 1) % NC]
    return (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)


def seg_len(C, i):
    a, b = C[i % NC], C[(i + 1) % NC]
    return math.hypot(b[0] - a[0], b[1] - a[1])


def advance(C, u, ln, d):
    for _ in range(4 * NC):
        i = math.floor(u) if d > 0 else math.ceil(u) - 1
        l = seg_len(C, i)
        if l < 1e-9:
            u = i + 1 if d > 0 else i
            continue
        rest = (i + 1 - u) * l if d > 0 else (u - i) * l
        if rest >= ln:
            return u + d * ln / l
        ln -= rest
        u = i + 1 if d > 0 else i
    return u


def sub_path(C, ua, ub):
    o = [cpt(C, ua)]
    j = math.floor(ua) + 1
    while j < ub - 1e-9:
        o.append(cpt(C, j)); j += 1
    o.append(cpt(C, ub))
    return o


def band(r0, r1, u_root, u_tip, d):
    """strip r0..r1. At the root the inner side starts later by its depth, i.e. a 45 deg slope: on the front panel the
    lap root used to be a 2 mm flat ledge in mid-air"""
    ur = advance(contour(r0), u_root, RI - r0, d)
    p = lambda C, a, b: sub_path(C, a, b) if d > 0 else sub_path(C, b, a)[::-1]
    return p(contour(r1), u_root, u_tip) + p(contour(r0), ur, u_tip)[::-1]


def prism_x(pts, x0, x1):
    return Pos(x0, 0, 0) * extrude(Plane.YZ * sk(pts), x1 - x0, dir=(1, 0, 0))


def cyl_ab(a, b, r1, r2=None):
    d = Vector(*b) - Vector(*a); m = (Vector(*a) + Vector(*b)) * 0.5
    pl = Plane(origin=m, z_dir=d.normalized())
    return pl * (Cylinder(r1, d.length) if r2 is None else Cone(r1, r2, d.length))


_Cw = contour(RI); _iw = SEG["front"] * KA - 1
wrap_u = _iw + max(0.0, 1 - WRAP / max(seg_len(_Cw, _iw), 1e-9))
GLx = g("GUSSET_L")
LX0 = TTk + max(GLx, 0) + 1; LX1 = WIN - LX0
SEAMS = [("앞·바닥", "front", "bottom", 0 * KA + KA - 1, 1, (g("LAP_BOLT_X0"), g("LAP_BOLT_X1"))),
         ("바닥·뒤", "bottom", "rear", 1 * KA + KA - 1, 1, (g("LAP_RB_X0"), g("LAP_RB_X1"))),   # no lap across the terminal bay: its walls close the seam there
         ("뒤·위", "rear", "top", 2 * KA + KA - 1, 1, (g("LAP_BOLT_X0"), g("LAP_BOLT_X1"))),
         ("앞·위", "front", "top", wrap_u, -1, (g("LAP_BOLT_X0"), g("LAP_BOLT_X1")))]
lap_add = {k: [] for k in ("front", "bottom", "rear", "top")}
lap_cut = {k: [] for k in lap_add}
top_keep = []
csd = (g("LAP_CSK_D") - g("SCREW_CLR")) / 2
if csd > T - 0.8:
    warn.append(f"접시머리 자리(깊이 {csd:.1f}mm)가 판 두께에 비해 깊음")
for nm, A, B, u, d, xs in SEAMS:
    Ct = contour(r_top)
    u_end, u_root = advance(Ct, u, g("LAP_L"), d), advance(Ct, u, LAPR, -d)
    tongue, root = band(r_bot, r_top, u_root, u_end, d), band(r_top - 0.3, RI + SINK, advance(Ct, u_root, SINK, -d), u, d)   # root starts SINK earlier so the lap's thin start touches the panel
    spans = [(a, b) for a, b in ([(LX0, tx0 - 0.5), (tx1 + 0.5, LX1)] if nm == "바닥·뒤" else [(LX0, LX1)]) if b - a > 5]
    for a, b in spans:
        lap_add[A] += [prism_x(tongue, a, b), prism_x(root, a, b)]
    ub = advance(Ct, u, g("LAP_BOLT_OFF"), d)
    Ci = contour(RI); i = math.floor(ub)
    tv = unit((Ci[(i + 1) % NC][0] - Ci[i % NC][0], Ci[(i + 1) % NC][1] - Ci[i % NC][1]))
    nrm = (-tv[1], tv[0]); p0 = cpt(Ci, ub)
    Pn = lambda dd: (p0[0] + nrm[0] * dd, p0[1] + nrm[1] * dd)
    tip = Pn(LF + LT_ + LBH)
    if B == "top":   # rib keepout along the panel: a world-axis box left the tilted top panel's rib hanging by a sliver (2026-12-29)
        aB, eB, nB, *_ = seg_frame(SEG[B])
        ws = [(p[0] - aB[0]) * eB[0] + (p[1] - aB[1]) * eB[1] for p in [*tongue, tip]]
        hs = [(p[0] - aB[0]) * nB[0] + (p[1] - aB[1]) * nB[1] for p in [*tongue, tip]]
        k0, k1, h0, h1 = min(ws) - RK, max(ws) + RK, min(hs) - RK, max(hs) + RK
        top_keep.append(local_box(SEG[B], LX0 - RK, LX1 + RK, at(SEG[B], (k0 + k1) / 2, (h0 + h1) / 2), k1 - k0, h1 - h0))
    for x in xs:
        if not any(a <= x - g("LAP_BOSS_D") / 2 and x + g("LAP_BOSS_D") / 2 <= b for a, b in spans):
            warn.append(f"{nm} 이음 볼트(X {x})가 겹침판 밖")
        a3 = lambda dd: (x, *Pn(dd))
        lap_add[A].append(cyl_ab(a3(LF + LT_ - 0.5), a3(LF + LT_ + LBH), g("LAP_BOSS_D") / 2))
        lap_cut[A].append(cyl_ab(a3(LF - 0.2), a3(LF + LT_ + LBH + 0.2), g("INSERT_HOLE") / 2))
        lap_cut[B].append(cyl_ab(a3(-T - 0.5), a3(LF + 0.1), g("SCREW_CLR") / 2))
        lap_cut[B].append(cyl_ab(a3(-T - 0.01), a3(-T + csd), g("LAP_CSK_D") / 2, g("SCREW_CLR") / 2))

def grille_xs(row):
    """hole X positions of a grille row, mirrored about the case centre (starting from the left margin left rows 1-2 mm off; user, 2026-12-29)"""
    h, o = WIN / 2 - g("GRILLE_X_M"), gp / 2 if row % 2 else 0
    n = math.floor((h - o) / gp + 1e-9)
    return [WIN / 2 + o + gp * j for j in range(n, -n - (2 if row % 2 else 1), -1)] if n >= 0 else []


front = panel_base([SEG["front"], SEG["kick"]], take=WRAP)
for l_ in lap_add["front"]:
    front = front + l_
for rail in (rail_lo, rail_hi):   # rails only between the frames (0..W_IN) — the frame is solid outside its groove
    front = front + extrude(Plane.YZ * (sk(rail) & sk(OUTER)), WIN, dir=(1, 0, 0))
for t in tab_solids("front"):
    front = front + t
gs0, gs1 = g("FRONT_GRILLE_S")
# measured (user, 2026-12-21): monitor bezel left 3 / right 8 / top-bottom 4 → LCD is off-centre; the window (LCD) stays centred in the case and the monitor shifts
sc = S0 + g("MON_FIT") / 2 + g("MON_H") / 2
lcd_w, lcd_h = g("MON_W") - g("MON_BZ_L") - g("MON_BZ_R"), g("MON_H") - 2 * g("MON_BZ_TB")
MX0 = WIN / 2 - g("MON_BZ_L") - lcd_w / 2
MX1 = MX0 + g("MON_W")
aw, ah = lcd_w + 2 * g("WIN_M"), lcd_h + 2 * g("WIN_M")
# frame plug (user, 2026-12-21 "both ends must be closed"): fills the whole slot end section with 0.2 clearance
STOP_BLK = [F(S0 + 0.2, T + 0.2), F(S1 - 0.2, T + 0.2), F(S1 - 0.2, T + MT - 0.2), F(S0 + 0.2, T + MT - 0.2)]
zdir = (0, -V[0], -V[1])


def face_plane(s, n, x):
    y, z = F(s, n)
    return Plane(origin=(x, y, z), x_dir=(1, 0, 0), z_dir=zdir)


cuts = [loft([face_plane(sc, T + 0.05, WIN / 2) * Rectangle(aw, ah),
              face_plane(sc, -0.05, WIN / 2) * Rectangle(aw + 2 * (T + 0.1), ah + 2 * (T + 0.1))], ruled=True)]
s, row, cnt["front"] = gs0, 0, 0
while s <= gs1 + 1e-6:
    for x in grille_xs(row):
        y, z = F(s, T / 2)
        cuts.append(Plane(origin=(x, y, z), z_dir=(0, V[0], V[1])) * Cylinder(gd / 2, T + 1)); cnt["front"] += 1
    s += rowp; row += 1
# front grille shield (user, 2026-12-27 "the parts show through the grille"): a plate SHIELD_GAP behind the front panel's inner face
# hides the grille. The lower monitor rail closes the top; the bottom stays open so air from the grille turns under the plate.
# Slide-in slots (user, 2026-12-27 "make it a slot fit"): no screws — the plate's top and bottom edges sit in grooves on the front panel and the
# plate slides in along X from the open side (right frame off); closing the frame stops it. It has to pass over the front tabs, so gap > TAB_H.
# Top groove hangs on the rail wall (full width); bottom groove = 3 short blocks (air passes between). The plate's back edges and the groove
# roofs are 45 deg, so there is no flat overhang and the front panel (face on the bed) still prints without support.
SG, SF, ST = g("SHIELD_GAP"), g("SHIELD_FIT"), g("SHIELD_T"); sh_n0 = T + SG; sh_n1 = sh_n0 + ST
sh_s0, sh_s1 = gs0 - gd / 2 - g("SHIELD_OV"), S0 - RW - SF - 0.3
sh_k = max(min(ST - 0.4, 1.6), 0.4); sh_x0 = 0.5; c2 = SF * math.sqrt(2); LIPH, HW = 1.5, 2.0
g_top, g_bot = gs1 + gd / 2 + 0.3, gs0 - gd / 2 - 0.3


def dedup(pts):
    out = []
    for p_ in pts:
        if not out or math.hypot(p_[0] - out[-1][0], p_[1] - out[-1][1]) > 1e-6:
            out.append(p_)
    return out if math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) > 1e-6 else out[:-1]


sh_sn = [(sh_s0, sh_n0), (sh_s1, sh_n0), (sh_s1, sh_n1 - sh_k), (sh_s1 - sh_k, sh_n1), (sh_s0 + sh_k, sh_n1), (sh_s0, sh_n1 - sh_k)]
shield = prism_x([F(*p_) for p_ in sh_sn], sh_x0, WIN - sh_x0) & prism_x(contour(RI - 0.3), -1, WIN + 1)
kT = sh_s1 + sh_n1 - sh_k + c2; mT = kT - sh_n1 - SF; fT = max(mT - 2, g_top)
hold_top = [(fT, T - SINK), (S0 - RW + 0.5, T - SINK), (S0 - RW + 0.5, sh_n1 + LIPH), (mT, sh_n1 + LIPH), (mT, sh_n1 + SF), (sh_s1 + SF, kT - sh_s1 - SF),
            (sh_s1 + SF, sh_n0 - SF), (mT - 2, sh_n0 - SF), (mT - 2, T + 0.5 + fT - (mT - 2)), (fT, T + 0.5)]
kB = sh_n1 - sh_k - sh_s0 + c2; mB = sh_n1 + SF - kB; fB = min(mB + 2, g_bot)
hold_bot = [(sh_s0 - SF - HW, T - SINK), (fB, T - SINK), (fB, T + 0.5), (mB + 2, T + 0.5 + (mB + 2 - fB)), (mB + 2, sh_n0 - SF), (sh_s0 - SF, sh_n0 - SF),
            (sh_s0 - SF, sh_s0 - SF + kB), (mB, sh_n1 + SF), (mB, sh_n1 + LIPH), (sh_s0 - SF - HW, sh_n1 + LIPH)]
front = front + (prism_x(dedup([F(*p_) for p_ in hold_top]), LX0, WIN - LX0) & prism_x(OUTER, -1, WIN + 1))
for x in (WIN / 6, WIN / 2, WIN * 5 / 6):
    front = front + prism_x(dedup([F(*p_) for p_ in hold_bot]), x - 5, x + 5)
if sh_s1 < gs1 + gd / 2 + 1:
    warn.append("가림판이 그릴 위쪽 구멍을 다 못 가림 — 모니터 레일이 그릴에 너무 가까움")
if SG < g("TAB_H") + 0.5:
    warn.append(f"가림판이 앞판 탭 위로 못 지나감 — 옆으로 밀어 넣을 수 없음 (띄움 {SG} < 탭 높이 {g('TAB_H')} + 0.5)")
if sh_s0 - SF - HW < T + 1:
    warn.append("가림판 아래 홈이 발끝 벽에 붙어 공기 길이 막힘 — 그릴을 올리거나 가림판 아래 길이를 줄일 것")
if sh_n1 + LIPH > T + MT + LT:
    warn.append("가림판 위 홈이 모니터 레일보다 뒤로 튀어나옴 — 띄움을 줄일 것")
front = front.cut(*cuts, *lap_cut["front"])

# bottom
kb = SEG["bottom"]
bottom = panel_base([kb])
for t in tab_solids("bottom"):
    bottom = bottom + t
for l_ in lap_add["bottom"]:
    bottom = bottom + l_
deck = kbox(tx0, dkx1, dky0, dky1, tzc, zDk)
for name, x0, w, d, hgt, holes, z0, yR in BOARDS:
    for hx, hy in holes:
        x, y = x0 + hx, yR - hy
        so = Pos(x, y, z0 + g("SO_H") / 2 - 0.25) * Cylinder(g("SO_D") / 2, g("SO_H") + 0.5)
        so = so.cut(Pos(x, y, z0 + g("SO_H") / 2) * Cylinder(g("SO_HOLE") / 2, g("SO_H") + 1))
        if z0 == Z_FLOOR:
            bottom = bottom + so
            if not (TTk + 2 < x < WIN - TTk - 2):
                warn.append(f"{name} 기둥(X {x:.1f})이 판 끝 탭과 가까움")
        else:
            deck = deck + so
            if not (tx0 + g("SO_D") / 2 <= x <= dkx1 - g("SO_D") / 2):
                warn.append(f"{name} 기둥(X {x:.1f})이 선반 밖")
# terminal bay walls (front ends carry the deck screws) + slot for the plate: walls TB_SLOT deep, floor 1 mm deep
dk_screws = (tx0 + TW / 2, tx1 - TW / 2)
bottom = bottom + kbox(tx0, ti0, dky0, dky1, Z_FLOOR - SINK, tzc) + kbox(ti1, tx1, dky0, dky1, Z_FLOOR - SINK, tzc)
# arms of the bay cover: thin plates along the bay walls; a round bump near the tip clicks into a vertical groove in the wall. s = towards the bay
CT, CL, CB, CR = g("CAP_ARM_T"), g("CAP_ARM_L"), g("CAP_BUMP"), g("CAP_BUMP_R")
cz0 = (Z_FLOOR + tzc) / 2 + 1 - g("CAP_ARM_H") / 2; cz1 = cz0 + g("CAP_ARM_H")
cap_arms = [(x, s, x + s * (CR - CB), dky1 - CL + 2) for x, s in ((ti0 + TF, 1), (ti1 - TF, -1))]
bottom = bottom.cut(*[Pos(cx, cy, (Z_FLOOR + tzc + 1.5) / 2) * Cylinder(CR + TF, tzc - Z_FLOOR + 0.5) for _, _, cx, cy in cap_arms])
bottom = bottom.cut(kbox(ti0 - TS, ti1 + TS, py0 - TF / 2, py1 + TF / 2, Z_FLOOR - 1, tzc + 1),
                    *[Pos(x, dkS, tzc - 3.5) * Cylinder(g("SO_HOLE") / 2, 9) for x in dk_screws], *lap_cut["bottom"])
deck = deck.cut(*[Pos(x, dkS, tzc + g("DECK_T") / 2) * Cylinder(g("DECK_CLR") / 2, g("DECK_T") + 2) for x in dk_screws])

# rear
kr = SEG["rear"]
_, _, _, _, rw0, rw1 = seg_frame(kr)
rear = panel_base([kr])
for t in tab_solids("rear") + lap_add["rear"]:
    rear = rear + t
# window of the terminal bay, open at the panel's bottom edge, + a ledge that holds the deck's rear edge down
uw, uh = g("USBC_HOLE")
holes_r = [("USB-C", g("USBC_X"), g("USBC_Z"), max(uw, g("USBC_SCREW_PITCH_GUESS") + g("USBC_SCREW_D")) / 2, uh / 2),
           ("12V DC", g("DC_X"), g("DC_Z"), g("DC_D") / 2, g("DC_D") / 2)]
gz0, gz1 = g("REAR_GRILLE_Z")
ccuts = [kbox(g("USBC_X") - uw / 2, g("USBC_X") + uw / 2, py0 - 0.5, py1 + 0.5, g("USBC_Z") - uh / 2, g("USBC_Z") + uh / 2)]
ccuts += [ycyl(g("USBC_X") + dx * g("USBC_SCREW_PITCH_GUESS") / 2, py0 - 0.5, py1 + 0.5, g("USBC_Z"), g("USBC_SCREW_D") / 2) for dx in (-1, 1)]
ccuts.append(ycyl(g("DC_X"), py0 - 0.5, py1 + 0.5, g("DC_Z"), g("DC_D") / 2))
rear = rear + kbox(tx0 + 1, dkx1 - 1, REAR_IN - 3, REAR_IN + 0.01, zDk + 0.2, zDk + 2.2)
LIP = g("CAP_LIP")   # the window is wider than the bay, so the cover stops on the bay walls and the deck edge, flush with the panel
cuts = [kbox(ti0 - LIP, ti1 + LIP, REAR_IN - 1, P3[0] + 0.5, 0, tzc + LIP)]
# fan seat (user, 2026-12-29): a 40 mm fan above the Pi, screwed from inside into blind insert holes. The pad closes the gap all round the fan
# frame so air cannot leak past it. Without a fan the holes are plain vents
FX, FZ, FH = g("FAN_X"), g("FAN_Z"), g("FAN_W") / 2
FR, YF, fp = FH - 1.25, REAR_IN - g("FAN_PAD_H"), g("FAN_GP")
FAN_BOX = (FX - FH - 1, YF - g("FAN_T"), FZ - FH - 1, FX + FH + 1, REAR_IN, FZ + FH + 1)
rear = rear + kbox(FX - FH - 1, FX + FH + 1, YF, REAR_IN + 0.01, FZ - FH - 1, FZ + FH + 1)
cuts.append(ycyl(FX, YF - 0.5, REAR_IN, FZ, FR))
cuts += [ycyl(FX + i * g("FAN_PITCH") / 2, YF - 0.1, P3[0] - 0.8, FZ + j * g("FAN_PITCH") / 2, g("INSERT_HOLE") / 2) for i in (-1, 1) for j in (-1, 1)]
cnt["fan"] = 0
fan_n = math.ceil(FH / fp) + 1
for j in range(-fan_n, fan_n + 1):
    for i in range(-fan_n, fan_n + 1):
        dx, dz = (i + (j & 1) / 2) * fp, j * fp * math.sqrt(3) / 2
        if math.hypot(dx, dz) + gd / 2 <= FR + 1e-6:
            cuts.append(ycyl(FX + dx, YF - 0.5, P3[0] + 0.5, FZ + dz, gd / 2)); cnt["fan"] += 1
yr = P3[0] - T / 2
zr, row, cnt["rear"] = gz0, 0, 0
while zr <= gz1 + 1e-6:
    for x in grille_xs(row):
        if max(abs(x - FX), abs(zr - FZ)) < FH + 1 + gd / 2 + 0.5:   # hidden by the fan pad
            continue
        cuts.append(Plane(origin=(x, yr, zr), z_dir=(0, 1, 0)) * Cylinder(gd / 2, T + 1)); cnt["rear"] += 1
    zr += rowp; row += 1
rear = rear.cut(*cuts, *lap_cut["rear"])
rz0, rz1 = at(kr, rw0)[1], at(kr, rw1)[1]
# flat thin plate (user, 2026-12-29): 8 mm solid was too thick for the jack nuts, and a rim around it left no room to turn them
rear_mod = kbox(ti0 - TS + TF, ti1 + TS - TF, py0, py1, Z_FLOOR - 1 + TF, tzc - 0.15).cut(*ccuts)
# cover of the bay (user, 2026-12-29): only cable slots, open at the bottom so it goes on and off with the cables plugged in
cap = kbox(ti0 - LIP + TF, ti1 + LIP - TF, dky1, P3[0], rz0 + TF, tzc + LIP - TF)
for x, s, cx, cy in cap_arms:
    xs, xb = sorted((x, x + s * CT)), sorted((x - s * CB, x + s * CT))
    cap = cap + kbox(*xs, dky1 - CL, dky1 + 0.5, cz0, cz1) + (Pos(cx, cy, (cz0 + cz1) / 2) * Cylinder(CR, cz1 - cz0) & kbox(*xb, 0, P3[0], 0, tzc))
    xi, y1 = x + s * (CT - 0.2), dky1 + 0.2   # 45 deg web at the arm root: the arms stand up in the print, so layers are the weak spot
    web = [(xi, y1), (xi + s * 1.7, y1), (xi, y1 - 1.7)]
    cap = cap + Pos(0, 0, cz0) * extrude(sk(web if s < 0 else web[::-1]), cz1 - cz0, dir=(0, 0, 1))
cw = g("CAP_HOLE")
for _, x, z, _, _ in holes_r:
    cap = cap.cut(kbox(x - cw / 2, x + cw / 2, dky1 - 1, P3[0] + 0.5, 0, z), ycyl(x, dky1 - 1, P3[0] + 0.5, z, cw / 2))
if dky1 - CL < py1 + 5:
    warn.append("단자함이 얕아 마개 다리가 단자 판에 닿음")
for name, x, z, hx, hz in holes_r:
    if not (ti0 + 2.5 <= x - hx and x + hx <= ti1 - 2.5 and rz0 + 3 <= z - hz and z + hz <= tzc - 3):
        warn.append(f"{name} 구멍이 단자함 벽·창 가장자리에 너무 가까움")
if tx0 < LX0 or tx1 > WIN - LX0:
    warn.append("단자함이 판 끝 탭 자리에 걸림")
if zDk + 2.2 > gz0 - gd / 2 - 1:
    warn.append("선반을 누르는 턱이 뒤 그릴 줄과 겹침")
if not (rz0 < gz0 - gd / 2 and gz1 + gd / 2 < rz1):
    warn.append("뒤 그릴이 뒷판 곧은 부분 밖")

# top
kt = SEG["top"]
_, _, _, _, tw0, tw1 = seg_frame(kt)
if tw1 - tw0 < 21:
    warn.append(f"앞판이 윗면을 너무 많이 감쌈 — 위판 곧은 부분 {tw1 - tw0:.1f}mm")
top = panel_base([kt], give=WRAP)
for t in tab_solids("top") + lap_add["top"]:
    top = top + t
for f in g("RIBS_W")["top"]:   # only the top panel needs ribs: the others are far stiffer from their bent corners and rails (user, 2026-12-29)
    top = top + local_box(kt, RX0, RX1, at(kt, tw0 + (tw1 - tw0) * f, (RH - SINK) / 2), RT, RH + SINK).cut(*top_keep)
# antenna seats (user, 2026-12-29: antenna goes inside): blocks between the two ribs, a cable-tie tunnel just above the panel, a shallow cradle on top
wr = [tw0 + (tw1 - tw0) * f for f in g("RIBS_W")["top"]]
wm = (wr[0] + wr[-1]) / 2
ant_c, ant_g = at(kt, wm, RH - 1.5 + g("ANT_D") / 2), at(kt, wm, RH - 1.5 + g("ANT_D") / 2 + 1)
TL2, TWd, THt = g("TIE_L") / 2, g("TIE_W"), g("TIE_H")
for x in g("TIE_XS"):
    top = top + local_box(kt, x - TL2, x + TL2, at(kt, wm, (RH - SINK) / 2), wr[-1] - wr[0], RH + SINK).cut(*top_keep)
top = top.cut(*[local_box(kt, x - TWd / 2, x + TWd / 2, at(kt, wm, THt / 2), wr[-1] - wr[0] + RT + 2, THt) for x in g("TIE_XS")],
              *[Plane(origin=(x, *ant_g), z_dir=(1, 0, 0)) * Cylinder(g("ANT_D") / 2 + 1, 4 * TL2) for x in g("TIE_XS")], *lap_cut["top"])

# ---------------- side frames ----------------
FT, FL = g("FRAME_T"), g("FRAME_LIP")
FRAME_OUT = outline(FL)
GROOVE_RING = sk(outline(GF)) - sk(rounded(max(RI - GF, 0.2)))


# internal FPC antenna (2026-12-19): stuck upright on the left frame's inner face (vertical polarisation, away from the Pi).
# Both frames get the same shallow locating pocket so they stay mirror twins.
FA = g("FPCA_L") > 0
_ft = math.radians(g("FPCA_TILT"))
_fe, _fn, _fc = (math.sin(_ft), math.cos(_ft)), (-math.cos(_ft), math.sin(_ft)), (g("FPCA_Y"), g("FPCA_Z"))


def fpc_poly(m):
    a, b = g("FPCA_L") + 2 * m, g("FPCA_W") + 2 * m
    return [(_fc[0] + _fe[0] * a / 2 * i + _fn[0] * b / 2 * j, _fc[1] + _fe[1] * a / 2 * i + _fn[1] * b / 2 * j)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def frame(stop):
    prof = sk(FRAME_OUT)
    for b in BOLTS:
        prof = prof - Pos(*b) * Circle(g("SCREW_CLR") / 2)
    body = extrude(Plane.YZ * prof, FT, dir=(1, 0, 0))                     # X 0..FT, inner face at X=0
    body = body.cut(extrude(Plane.YZ * GROOVE_RING, G_ + 0.01, dir=(1, 0, 0)))
    for b in BOLTS:
        body = body.cut(Plane(origin=(FT - g("CBORE_DEPTH") / 2, b[0], b[1]), z_dir=(1, 0, 0)) * Cylinder(g("CBORE_D") / 2, g("CBORE_DEPTH") + 0.02))
    if stop > 0.4:
        body = body + extrude(Plane.YZ * sk(STOP_BLK), stop, dir=(-1, 0, 0))
    if FA and g("FPCA_DEPTH") > 0:
        body = body.cut(Pos(-0.1, 0, 0) * extrude(Plane.YZ * sk(fpc_poly(0.5)), g("FPCA_DEPTH") + 0.1, dir=(1, 0, 0)))
    return body


# stops differ left/right (monitor shifted so the LCD is centred) → build each frame with its own stop
frame_r = Pos(WIN, 0, 0) * frame(WIN - MX1 - g("STOP_FIT"))
frame_l = frame(MX0 - g("STOP_FIT")).mirror(Plane.YZ)

# ---------------- references ----------------
mon_c = F(sc, T + MT / 2)
ref_mon = Plane(origin=((MX0 + MX1) / 2, mon_c[0], mon_c[1]), x_dir=(1, 0, 0), z_dir=zdir) * Box(g("MON_W"), g("MON_H"), g("MON_T"))
refs = {"ref_monitor": ref_mon,
        "ref_antenna": Plane(origin=((g("TIE_XS")[0] + g("TIE_XS")[1]) / 2, *ant_c), z_dir=(1, 0, 0)) * Cylinder(g("ANT_D") / 2, g("ANT_L"))}
if FA:   # sits in the left frame's pocket (left frame = mirror of X 0..FT, so the pocket floor is at X = -FPCA_DEPTH)
    refs["ref_fpc"] = Pos(-g("FPCA_DEPTH"), 0, 0) * extrude(Plane.YZ * sk(fpc_poly(0)), 0.4, dir=(1, 0, 0))
refs["ref_fan"] = kbox(FX - FH, FX + FH, YF - g("FAN_T"), YF, FZ - FH, FZ + FH).cut(ycyl(FX, YF - g("FAN_T") - 1, YF + 1, FZ, FR))
tops = {}
for name, x0, w, d, hgt, holes, z0, yR in BOARDS:
    zb = z0 + g("SO_H")
    top_z = zb + 1.6 + hgt
    tops[name] = top_z
    refs[{"파이": "ref_pi", "RAK 보드": "ref_rak"}.get(name, "ref_buck")] = \
        Pos(x0 + w / 2, yR - d / 2, (zb + top_z) / 2) * Box(w, d, top_z - zb)

# ---------------- checks ----------------
s_lo, s_hi = S0 - RW - 1, S1 + RW + 1
n_back = T + MT + LT + g("MON_BACK_CLR")
for name, x0, w, d, hgt, holes, z0, yR in BOARDS:
    yf, yb = yR - d, yR
    for (y, z) in ((yf, tops[name]), (yb, tops[name]), (yf, z0 + g("SO_H"))):
        s_, n_ = SN(y, z)
        if s_lo < s_ < s_hi and n_ < n_back:
            warn.append(f"{name} 모서리(Y {y:.1f}, Z {z:.1f})가 모니터 뒤 {g('MON_BACK_CLR')}mm 플러그 자리에 들어감")
        if not inside((y, z), INNER_R, 0.5):
            warn.append(f"{name} 모서리(Y {y:.1f}, Z {z:.1f})가 몸통 밖")
    for b in BOLTS:
        if x0 < TTk + 1 and yf - 6 < b[0] < yb + 6 and b[1] < tops[name] + 6:
            warn.append(f"{name} 이 탭과 가까움")
for name, x0, w, d, hgt, holes, z0, yR in BOARDS:
    if x0 < FAN_BOX[3] and FAN_BOX[0] < x0 + w and FAN_BOX[1] < yR and FAN_BOX[2] < tops[name]:
        warn.append(f"{name} 이 팬 자리와 겹침")
for i in range(len(BOARDS)):
    for j in range(i + 1, len(BOARDS)):
        a, b = BOARDS[i], BOARDS[j]
        if a[1] < b[1] + b[2] + 2 and b[1] < a[1] + a[2] + 2:
            warn.append(f"{a[0]} 과 {b[0]} 이 X 로 겹침")

PARTS = {"Front": front, "Shield": shield, "Bottom": bottom, "Top": top, "Rear": rear, "RearMod": rear_mod, "Deck": deck, "Cap": cap, "FrameL": frame_l, "FrameR": frame_r}
MAIN = {"Front": SEG["front"], "Shield": SEG["front"], "Bottom": SEG["bottom"], "Top": SEG["top"], "Rear": SEG["rear"], "RearMod": SEG["rear"], "Cap": SEG["rear"]}


def print_pose(name, shp):
    """rotate a part so its outer face lies on the bed"""
    if name in MAIN:
        _, e, nrm, *_ = seg_frame(MAIN[name])
        ang = -90 - math.degrees(math.atan2(-nrm[1], -nrm[0]))
        shp = shp.rotate(Axis.X, ang)
    elif name != "Deck":   # the deck already lies on its underside
        shp = shp.rotate(Axis.Y, -90 if name == "FrameL" else 90)
    bb = shp.bounding_box()
    return Pos(-(bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2, -bb.min.Z) * shp


fit = {}
for name, shp in PARTS.items():
    if len(shp.solids()) != 1:
        warn.append(f"{name} 이 {len(shp.solids())}조각으로 나뉨 (떠 있는 탭·리브)")
    pp = print_pose(name, shp)
    bb = pp.bounding_box()
    fit[name] = [round(bb.size.X, 1), round(bb.size.Y, 1), round(bb.size.Z, 1)]
    if max(bb.size.X, bb.size.Y) > g("BED") - 4 or bb.size.Z > g("BED_H") - 4:
        warn.append(f"{name} 출력 크기 {fit[name]} 가 X1C 베드보다 큼")
    export_stl(shp, os.path.join(OUT, name + ".stl"))
    export_stl(pp, os.path.join(OUT, "print_" + name + ".stl"))
    export_step(pp, os.path.join(OUT, "print_" + name + ".step"))
for name, shp in refs.items():
    export_stl(shp, os.path.join(OUT, name + ".stl"))
export_step(Compound(children=list(PARTS.values()) + list(refs.values())), os.path.join(OUT, "Assembly_with_refs.step"))

# ---- LCD fit-test piece (user, 2026-12-21 "LCD 장착해볼수 있게"): front panel strip around the slot + left end wall with the left stop ----
# slide the monitor in from the open right end until it hits the stop → window vs LCD alignment, rail fit and lip grip can be checked without printing the whole case
_n1 = T + MT + LT
_band = sk([F(S0 - RW - 4, -1), F(S1 + RW + 4, -1), F(S1 + RW + 4, _n1 + 1), F(S0 - RW - 4, _n1 + 1)])
_wall = sk([F(S0 - RW - 4, 0), F(S1 + RW + 4, 0), F(S1 + RW + 4, _n1), F(S0 - RW - 4, _n1)])
# one piece with the panel here, so the plug sits on the panel's inner face (no 0.2 gap) — otherwise its underside floats and needs support
_blk = sk([F(S0 + 0.2, T - 0.01), F(S1 - 0.2, T - 0.01), F(S1 - 0.2, T + MT - 0.2), F(S0 + 0.2, T + MT - 0.2)])
fit_lcd = front & extrude(Plane.YZ * _band, WIN, dir=(1, 0, 0))
fit_lcd = fit_lcd + Pos(-3, 0, 0) * extrude(Plane.YZ * _wall, 3.01, dir=(1, 0, 0))
if MX0 - g("STOP_FIT") > 0.4:
    fit_lcd = fit_lcd + extrude(Plane.YZ * _blk, MX0 - g("STOP_FIT"), dir=(1, 0, 0))
if len(fit_lcd.solids()) != 1:
    warn.append(f"LCD 시험 조각이 {len(fit_lcd.solids())}조각으로 나뉨")
_pp = print_pose("Front", fit_lcd)
export_stl(_pp, os.path.join(OUT, "print_FitLCD.stl"))
export_stl(fit_lcd, os.path.join(OUT, "FitLCD.stl"))   # assembly pose, for the preview
fit_lcd_info = {"volume_cm3": round(fit_lcd.volume / 1000, 1), "print_size_mm": [round(v, 1) for v in (_pp.bounding_box().size.X, _pp.bounding_box().size.Y, _pp.bounding_box().size.Z)]}

vol = {k: round(v.volume / 1000, 1) for k, v in PARTS.items()}
summary = {
    "outer_mm": {"W": round(WIN + 2 * FT, 1), "D": round(DEPTH + FL, 1), "H": round(HEIGHT + FL, 1)},
    "corner_r": R,
    "screen_center_height": round(F(sc, 0)[1], 1),
    "print_size_mm": fit,
    "bolts_per_side": len(BOLTS),
    "board_tops_z": {k: round(v, 1) for k, v in tops.items()},
    "grille_holes": cnt,
    "volume_cm3": vol,
    "pla_g_estimate": round(sum(vol.values()) * 1.24 * 0.6, 0),
    "fit_lcd_test": fit_lcd_info,
    "warnings": warn,
}
json.dump(summary, open(os.path.join(OUT, "summary.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False, indent=1))
