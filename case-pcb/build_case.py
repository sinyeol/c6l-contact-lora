#!/usr/bin/env python3
"""3D-print case for the custom C6 LoRa PCB.

Two printed parts that slip into each other at a seam (SEAM_Z):
  Shell  - top + tall walls down to the seam, plus an inner-half tongue (LIP_T x LIP_H)
           below it (printed upside down, top face on the bed)
  Plate  - floor + short walls up to the seam, inner half rebated to take the tongue
Four M2 machine screws go up from under the floor, through the plate standoffs and
the PCB holes, into heat-set inserts in bosses hanging from the lid: one set of screws clamps the PCB between
standoffs and bosses and holds both halves together. The battery lies on the floor.

usage: python3 build_case.py [params.json] [outdir]
"""
import json, math, sys, os
from build123d import (Box, Cylinder, Location, Pos, Rot, Axis, Plane, Rectangle,
                       RectangleRounded, loft, extrude, Sketch, Part, Compound,
                       export_stl, export_step, fillet, Edge, Select, GeomType)

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "params.json")))
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)
g = P.get

BW, BH, PT = g("BOARD_W"), g("BOARD_H"), g("PCB_T")
W, C, RO = g("WALL"), g("CLR"), g("R_OUT")
LT, PLT, FIT = g("LID_T"), g("PLATE_T"), g("FIT")
SEAM, LH, LTK = g("SEAM_Z"), g("LIP_H"), g("LIP_T")

# ---- Z stack (z=0 = underside of case) ----
Z_PCB_BOT = PLT + g("BAT_T") + g("BAT_GAP") + g("BACK_H")   # back-side parts sit between battery and PCB
Z_PCB_TOP = Z_PCB_BOT + PT
Z_LID_IN = Z_PCB_TOP + g("OLED_TOP") + g("OLED_GAP")   # gap: header soldering tolerance must not load the glass
Z_TOP = Z_LID_IN + LT

# ---- XY ----
IX0, IY0, IX1, IY1 = -C, -C, BW + C, BH + C   # inner cavity
OX0, OY0, OX1, OY1 = IX0 - W, IY0 - W, IX1 + W, IY1 + W
OW, OH = OX1 - OX0, OY1 - OY0
CX, CY = (OX0 + OX1) / 2, (OY0 + OY1) / 2
RI = max(RO - W, 0.5)


def ring(d, z0, z1):
    """solid rounded box = inner cavity grown outward by d (d=W gives the outer skin)"""
    return rbox(IX0 - d, IY0 - d, IX1 + d, IY1 + d, z0, z1, RI + d)

warn = []


def rbox(x0, y0, x1, y1, z0, z1, r):
    """box with vertical corner radius r"""
    sk = RectangleRounded(x1 - x0, y1 - y0, r) if r > 0 else Rectangle(x1 - x0, y1 - y0)
    return Pos((x0 + x1) / 2, (y0 + y1) / 2, z0) * extrude(sk, z1 - z0)


def cyl(x, y, z0, z1, d):
    return Pos(x, y, (z0 + z1) / 2) * Cylinder(d / 2, z1 - z0)


def slot_y(cx, cz, w, h, y0, y1):
    """stadium hole in a wall normal to Y (long axis X)"""
    r = min(w, h) / 2
    L = y1 - y0
    part = Pos(cx, (y0 + y1) / 2, cz) * Box(max(w - 2 * r, 0.01), L, h)
    for s in (-1, 1):
        part += Pos(cx + s * (w / 2 - r), (y0 + y1) / 2, cz) * (Rot(90, 0, 0) * Cylinder(r, L))
    return part


# ================= SHELL =================
shell = rbox(OX0, OY0, OX1, OY1, SEAM, Z_TOP, RO)
try:
    top_edges = shell.edges().group_by(Axis.Z)[-1]
    shell = fillet(top_edges, g("TOP_R"))
except Exception as e:
    warn.append(f"top fillet skipped: {e}")
shell += ring(LTK - FIT, SEAM - LH + 0.1, SEAM + 0.01)        # tongue (inner half of the wall)
shell -= rbox(IX0, IY0, IX1, IY1, SEAM - LH - 1, Z_LID_IN, RI)

# lid bosses with an M2 heat-set insert, open end down onto the PCB (up while printing,
# so the insert is pressed in straight after the print). Each boss is tied into the corner walls.
IL = g("INSERT_L")
for (hx, hy) in g("HOLES"):
    shell += cyl(hx, hy, Z_PCB_TOP, Z_LID_IN + 0.01, g("TOP_BOSS_D"))
    cx_, cy_ = (IX0 if hx < BW / 2 else IX1), (IY0 if hy < BH / 2 else IY1)
    shell += rbox(min(hx, cx_), min(hy, cy_), max(hx, cx_), max(hy, cy_), Z_PCB_TOP, Z_LID_IN + 0.01, 0)
    shell -= cyl(hx, hy, Z_PCB_TOP - 1, Z_PCB_TOP + IL + 0.2, g("INSERT_HOLE"))
    shell -= cyl(hx, hy, Z_PCB_TOP + IL, Z_PCB_TOP + IL + g("INSERT_RELIEF"), g("SCREW_D") - 0.2)   # screw tip room

# key sleeves + holes
for (kx, ky) in g("TACTS"):
    shell += cyl(kx, ky, Z_LID_IN - g("SLEEVE_L"), Z_LID_IN + 0.01, g("SLEEVE_OD"))
    shell -= cyl(kx, ky, Z_LID_IN - g("SLEEVE_L") - 1, Z_TOP + 1, g("KEY_HOLE_D"))

# OLED window with top chamfer
ww = g("OLED_AA_W") + 2 * g("WIN_MARGIN")
wh = g("OLED_AA_H") + 2 * g("WIN_MARGIN")
ax, ay = g("OLED_AA_CX"), g("OLED_AA_CY")
ch = min(g("WIN_CHAMFER"), LT - 0.4)
zc0 = Z_TOP - ch - 0.001
shell -= Pos(ax, ay, (Z_LID_IN - 1 + zc0 + 0.01) / 2) * Box(ww, wh, zc0 + 0.01 - (Z_LID_IN - 1))
win_top = loft([Plane.XY.offset(zc0) * Pos(ax, ay) * Rectangle(ww, wh),
                Plane.XY.offset(Z_TOP + 0.3) * Pos(ax, ay) * Rectangle(ww + 2 * (ch + 0.3), wh + 2 * (ch + 0.3))])
shell -= win_top

# LED light holes
for (lx, ly) in g("LEDS"):
    shell -= cyl(lx, ly, Z_LID_IN - 1, Z_TOP + 1, g("LED_HOLE_D"))

# USB-C hole in -Y wall (+ plug overmold recess outside)
uzc = Z_PCB_TOP + g("USB_ZC")
shell -= slot_y(g("USB_X"), uzc, g("USB_HOLE_W"), g("USB_HOLE_H"), OY0 - 1, IY0 + 1)
shell -= slot_y(g("USB_X"), uzc, g("USB_PLUG_W"), g("USB_PLUG_H"), OY0 - 1, OY0 + g("USB_PLUG_DEPTH"))

# external contact wire exit
wd, wz = g("WIRE_D"), Z_PCB_TOP + g("WIRE_ZC")
side = g("WIRE_SIDE")
if side in ("-X", "+X"):
    x0 = OX0 - 1 if side == "-X" else IX1 - 1
    shell -= Pos(x0 + (W + 2) / 2, g("WIRE_POS"), wz) * (Rot(0, 90, 0) * Cylinder(wd / 2, W + 2))
else:
    y0 = OY0 - 1 if side == "-Y" else IY1 - 1
    shell -= Pos(g("WIRE_POS"), y0 + (W + 2) / 2, wz) * (Rot(90, 0, 0) * Cylinder(wd / 2, W + 2))

# antenna alignment pocket on the inner wall
aw, ah, ad = g("ANT_POCKET")
if ad > 0:
    az = g("ANT_ZC")
    aside = g("ANT_WALL")
    if aside == "+Y":
        shell -= Pos(BW / 2, IY1 + ad / 2 - 0.01, az) * Box(aw, ad + 0.02, ah)
    elif aside == "-Y":
        shell -= Pos(BW / 2, IY0 - ad / 2 + 0.01, az) * Box(aw, ad + 0.02, ah)
    elif aside == "+X":
        shell -= Pos(IX1 + ad / 2 - 0.01, BH / 2, az) * Box(ad + 0.02, aw, ah)
    else:
        shell -= Pos(IX0 - ad / 2 + 0.01, BH / 2, az) * Box(ad + 0.02, aw, ah)
    if aw > (BH if aside in ("+X", "-X") else BW) + 2 * C - 2 * RI:
        warn.append(f"antenna pocket {aw} mm longer than the straight part of the {aside} wall")

# ================= PLATE =================
plate = rbox(OX0, OY0, OX1, OY1, 0, SEAM, RO)
try:
    plate = fillet(plate.edges().group_by(Axis.Z)[0], g("TOP_R"))
except Exception as e:
    warn.append(f"bottom fillet skipped: {e}")
plate -= rbox(IX0, IY0, IX1, IY1, PLT, SEAM + 1, RI)
plate -= ring(LTK, SEAM - LH, SEAM + 1)                         # rebate for the tongue
for (hx, hy) in g("HOLES"):                                     # standoffs in line with the PCB holes
    plate += cyl(hx, hy, PLT - 0.01, Z_PCB_BOT, g("BOSS_D"))
    plate -= cyl(hx, hy, -1, Z_PCB_BOT + 1, g("SCREW_D"))
    plate -= cyl(hx, hy, -1, g("CB_H"), g("CB_D"))
# battery locating corners (2 mm high L-guides, BAT_GUIDE_GAP off the cell)
bx0 = g("BAT_CX") - g("BAT_L") / 2 - g("BAT_GUIDE_GAP")
bx1 = g("BAT_CX") + g("BAT_L") / 2 + g("BAT_GUIDE_GAP")
by0 = g("BAT_CY") - g("BAT_W") / 2 - g("BAT_GUIDE_GAP")
by1 = g("BAT_CY") + g("BAT_W") / 2 + g("BAT_GUIDE_GAP")
for (x, y, sx, sy) in ((bx0, by0, -1, -1), (bx1, by0, 1, -1), (bx0, by1, -1, 1), (bx1, by1, 1, 1)):
    plate += Pos(x + sx * 0.6, y - sy * 3, PLT + 1) * Box(1.2, 6, 2)
    plate += Pos(x - sx * 3, y + sy * 0.6, PLT + 1) * Box(6, 1.2, 2)

# ================= reference parts (not printed) =================
ref = {}
pcb = rbox(0, 0, BW, BH, Z_PCB_BOT, Z_PCB_TOP, 1)
for (hx, hy) in g("HOLES"):
    pcb -= cyl(hx, hy, Z_PCB_BOT - 1, Z_PCB_TOP + 1, 2.2)
ref["pcb"] = pcb
ref["battery"] = Pos(g("BAT_CX"), g("BAT_CY"), PLT + g("BAT_T") / 2) * Box(g("BAT_L"), g("BAT_W"), g("BAT_T"))
ot = g("OLED_T")
ref["oled"] = Pos(g("OLED_CX"), g("OLED_CY"), Z_PCB_TOP + g("OLED_TOP") - ot / 2) * Box(g("OLED_MOD_W"), g("OLED_MOD_H"), ot)
ref["back_parts"] = rbox(0.5, 0.5, BW - 0.5, BH - 0.5, Z_PCB_BOT - g("BACK_H") + 0.5, Z_PCB_BOT, 1)
tacts = None
for (kx, ky) in g("TACTS"):
    t = Pos(kx, ky, Z_PCB_TOP + 1.75) * Box(6, 6, 3.5)
    t += cyl(kx, ky, Z_PCB_TOP + 3.5, Z_PCB_TOP + g("TACT_H"), g("STEM_D"))
    tacts = t if tacts is None else tacts + t
ref["tacts"] = tacts
ref["usbc"] = Pos(g("USB_X"), 3.6, uzc) * Box(8.94, 7.3, 3.26)

# ================= checks =================
protr = Z_PCB_TOP + g("TACT_H") - Z_TOP
if not (1.0 <= protr <= 1.5):
    warn.append(f"tact stem protrudes {protr:.2f} mm (want 1.0-1.5): change TACT_H or OLED_TOP")
if g("OLED_TOP") - g("SLEEVE_L") < 3.5 + 0.3:  # 6x6 tact body is 3.5 high
    warn.append("key sleeve reaches the tact body: shorten SLEEVE_L")
if not (SEAM - LH + 0.1 <= g("ANT_ZC") - g("ANT_POCKET")[1] / 2 and g("ANT_ZC") + g("ANT_POCKET")[1] / 2 <= Z_LID_IN):
    warn.append("antenna pocket leaves the top part's inner wall: change ANT_ZC")
if SEAM - LH < PLT:
    warn.append("tongue reaches below the floor top: raise SEAM_Z or shorten LIP_H")
if W - LTK < 1.0 or LTK - FIT < 0.8:
    warn.append("seam wall halves thinner than 0.8-1.0 mm: change WALL/LIP_T")
if min(uzc - g("USB_PLUG_H") / 2, wz - g("WIRE_D") / 2) < SEAM:
    warn.append("USB-C or wire hole crosses the seam")
if g("KEY_HOLE_D") - g("STEM_D") < 0.4:
    warn.append("key hole clearance < 0.2 mm per side")
for (kx, ky) in g("TACTS"):
    if abs(kx - ax) < ww / 2 + g("SLEEVE_OD") / 2 and abs(ky - ay) < wh / 2 + g("SLEEVE_OD") / 2:
        warn.append(f"key at ({kx},{ky}) overlaps the OLED window")
if g("BAT_L") + 2 > BW or g("BAT_W") + 2 > BH:
    warn.append("battery bigger than board")
for (hx, hy) in g("HOLES"):
    if abs(hx - g("BAT_CX")) < g("BAT_L") / 2 + g("BOSS_D") / 2 + g("BAT_GUIDE_GAP") + 1.2 and abs(hy - g("BAT_CY")) < g("BAT_W") / 2 + g("BOSS_D") / 2 + g("BAT_GUIDE_GAP") + 1.2:
        warn.append(f"standoff at ({hx},{hy}) hits the battery or its guides")
    if abs(hx - g("OLED_CX")) < g("OLED_MOD_W") / 2 + g("TOP_BOSS_D") / 2 and abs(hy - g("OLED_CY")) < g("OLED_MOD_H") / 2 + g("TOP_BOSS_D") / 2:
        warn.append(f"lid boss at ({hx},{hy}) hits the OLED module")
for (kx, ky) in g("TACTS"):  # 6x6 tact body + 0.5 vs USB-C body 8.94 x 7.3 (pads/shell legs need the margin)
    if abs(kx - g("USB_X")) < 8.94 / 2 + 3 + 0.5 and ky - 3 < 7.3 + 0.5:
        warn.append(f"tact at ({kx},{ky}) too close to USB-C")
    if abs(kx - g("OLED_CX")) < g("OLED_MOD_W") / 2 + g("SLEEVE_OD") / 2 and abs(ky - g("OLED_CY")) < g("OLED_MOD_H") / 2 + g("SLEEVE_OD") / 2:
        warn.append(f"tact/sleeve at ({kx},{ky}) runs into the OLED module board")
if Z_LID_IN - Z_PCB_TOP < IL + g("INSERT_RELIEF") + 0.6:
    warn.append("lid boss too short for insert + screw-tip room + 0.6 roof")
if (g("TOP_BOSS_D") - g("INSERT_OD")) / 2 < 1.2:
    warn.append("insert boss wall < 1.2 mm")
screw_len = Z_PCB_TOP + IL + g("INSERT_RELIEF") - g("CB_H")     # head seat -> bottom of the tip room
std = [l for l in (12, 14, 16, 18, 20, 25) if l <= screw_len] or [12]
bite = min(g("CB_H") + std[-1] - Z_PCB_TOP, IL)                 # thread length inside the insert
if bite < 2.5:
    warn.append(f"screw engages only {bite:.1f} mm of the insert")

# ================= export =================
parts = {"Shell": shell, "Plate": plate}
info = {}
for name, prt in parts.items():
    export_stl(prt, os.path.join(OUT, f"{name}.stl"))
    export_step(prt, os.path.join(OUT, f"{name}.step"))
    info[name] = {"volume_cm3": round(prt.volume / 1000, 2), "valid": bool(prt.is_valid)}
asm = Compound(children=[shell, plate] + list(ref.values()))
export_step(asm, os.path.join(OUT, "Assembly_with_refs.step"))
for k, v in ref.items():
    export_stl(v, os.path.join(OUT, f"ref_{k}.stl"))

summary = {
    "outer_mm": [round(OW, 2), round(OH, 2), round(Z_TOP, 2)],
    "z": {"seam": SEAM, "pcb_bottom": Z_PCB_BOT, "pcb_top": Z_PCB_TOP, "lid_inside": Z_LID_IN, "top": Z_TOP},
    "tact_protrusion_mm": round(protr, 2),
    "clip_y": g("TACTS")[0][1],
    "screws": f"M2 machine screw x4 from under the floor through standoff + PCB into M2xL{IL:g}xOD{g('INSERT_OD'):g} inserts in the lid bosses, max length {screw_len:.1f} mm -> use M2x{std[-1]} (engages {bite:.1f} mm)",
    "parts": info,
    "warnings": warn,
}
json.dump(summary, open(os.path.join(OUT, "summary.json"), "w"), indent=1, ensure_ascii=False)
print(json.dumps(summary, indent=1, ensure_ascii=False))
