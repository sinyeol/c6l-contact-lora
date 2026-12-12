"""Generate pcb/c6l-tx.kicad_pcb (outline, holes, placed footprints with nets, GND pours, keep-outs)
from circuit.py. Routing is done afterwards by route.sh (Freerouting). Run with the system python (pcbnew)."""
import os, math
import pcbnew
from sexpr import parse, find, uq
import circuit as CI

HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(HERE, "..", "c6l-tx.kicad_pcb")
SCH = os.path.join(HERE, "..", "c6l-tx.kicad_sch")
X0, Y0 = 100.0, 100.0
W, H = CI.BOARD_W, CI.BOARD_H
MM = pcbnew.FromMM


def K(x, y):
    """case coords (y up) -> KiCad coords (y down)"""
    return pcbnew.VECTOR2I(MM(X0 + x), MM(Y0 + H - y))


def fp_lib(fpid):
    lib, name = fpid.split(":")
    path = os.path.join(HERE, "..", "lib", "c6l.pretty") if lib == "c6l" else f"/usr/share/kicad/footprints/{lib}.pretty"
    return path, name


board = pcbnew.NewBoard(PCB)
board.SetCopperLayerCount(2)

# ---- outline: rounded rectangle ----
r = CI.BOARD_R
def seg(a, b):
    s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_SEGMENT); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(MM(0.1))
    s.SetStart(K(*a)); s.SetEnd(K(*b)); board.Add(s)
def arc(c, a0):
    s = pcbnew.PCB_SHAPE(board, pcbnew.SHAPE_T_ARC); s.SetLayer(pcbnew.Edge_Cuts); s.SetWidth(MM(0.1))
    s.SetCenter(K(*c)); s.SetStart(K(c[0] + r * math.cos(math.radians(a0)), c[1] + r * math.sin(math.radians(a0))))
    s.SetArcAngleAndEnd(pcbnew.EDA_ANGLE(-90, pcbnew.DEGREES_T), True); board.Add(s)
seg((r, 0), (W - r, 0)); seg((W, r), (W, H - r)); seg((W - r, H), (r, H)); seg((0, H - r), (0, r))
arc((W - r, r), 270); arc((W - r, H - r), 0); arc((r, H - r), 90); arc((r, r), 180)

# ---- nets: taken from the schematic netlist so the board always matches it (incl. unconnected-(...) nets) ----
import subprocess, tempfile
_net = os.path.join(tempfile.mkdtemp(), "tx.net")
subprocess.run(["kicad-cli", "sch", "export", "netlist", "--format", "kicadsexpr", "-o", _net, SCH], check=True, capture_output=True)
pin_net = {}
for n in find(find(parse(open(_net).read()), "nets")[0], "net"):
    name = uq(find(n, "name")[0][1])
    for node in find(n, "node"):
        pin_net[(uq(find(node, "ref")[0][1]), uq(find(node, "pin")[0][1]))] = name
for (ref, pin), n in ((k, v) for p in CI.PARTS for k, v in (((p["ref"], pin), n) for pin, n in p["pins"].items()) if v):
    assert pin_net.get((ref, pin)) == n, f"schematic and circuit.py disagree at {ref}.{pin}: {pin_net.get((ref, pin))} vs {n}"
netinfo = {}
for n in sorted(set(pin_net.values())):
    ni = pcbnew.NETINFO_ITEM(board, n); board.Add(ni); netinfo[n] = ni

# symbol uuids from the generated schematic -> footprint paths (schematic parity)
sch = parse(open(SCH).read())
sym_uuid = {}
for s in find(sch, "symbol"):
    ref = [uq(p[2]) for p in find(s, "property") if uq(p[1]) == "Reference"]
    if ref:
        sym_uuid[ref[0]] = uq(find(s, "uuid")[0][1])


def bbox_mm(fp):
    cy = fp.GetCourtyard(pcbnew.B_CrtYd if fp.IsFlipped() else pcbnew.F_CrtYd)
    b = cy.BBox() if cy.OutlineCount() else fp.GetBoundingBox(False)
    return pcbnew.ToMM(b.GetLeft()), pcbnew.ToMM(b.GetTop()), pcbnew.ToMM(b.GetRight()), pcbnew.ToMM(b.GetBottom())


def fab_bbox_mm(fp):
    lay = pcbnew.B_Fab if fp.IsFlipped() else pcbnew.F_Fab
    bs = [it.GetBoundingBox() for it in fp.GraphicalItems() if it.GetLayer() == lay and it.GetClass() == "PCB_SHAPE"]
    return (min(pcbnew.ToMM(b.GetLeft()) for b in bs), min(pcbnew.ToMM(b.GetTop()) for b in bs),
            max(pcbnew.ToMM(b.GetRight()) for b in bs), max(pcbnew.ToMM(b.GetBottom()) for b in bs))


def orient(fp, rot, side):
    fp.SetPosition(pcbnew.VECTOR2I(0, 0)); fp.SetOrientationDegrees(0)
    if fp.IsFlipped():
        fp.Flip(fp.GetPosition(), pcbnew.FLIP_DIRECTION_LEFT_RIGHT)
    fp.SetOrientationDegrees(rot)
    if side == "B":
        fp.Flip(fp.GetPosition(), pcbnew.FLIP_DIRECTION_LEFT_RIGHT)


def pad_xy(fp, num):
    ps = [p for p in fp.Pads() if p.GetNumber() == num]
    xs = [pcbnew.ToMM(p.GetPosition().x) for p in ps]; ys = [pcbnew.ToMM(p.GetPosition().y) for p in ps]
    return sum(xs) / len(xs), sum(ys) / len(ys)


def choose_rot(fp, side, score):
    best = None
    for rot in (0, 90, 180, 270):
        orient(fp, rot, side)
        sc = score(fp)
        if best is None or sc < best[0]:
            best = (sc, rot)
    orient(fp, best[1], side)
    return best[1]


import json
MODELS = json.load(open(os.path.join(HERE, "models.json")))   # from the pad-matching step (see pcb/README.md)
placed = {}
for p in CI.PARTS:
    path, name = fp_lib(p["fp"])
    fp = pcbnew.FootprintLoad(path, name)
    assert fp, p["fp"]
    fp.SetFPID(pcbnew.LIB_ID(*p["fp"].split(":")))
    if p["ref"] in MODELS:                             # stock 3D model missing from KiCad's library -> LCSC/EasyEDA model
        mo = MODELS[p["ref"]]; m = fp.Models()[0]
        m.m_Filename = "${KIPRJMOD}/lib/c6l.3dshapes/" + mo["file"]
        m.m_Offset = pcbnew.VECTOR3D(*mo["offset"]); m.m_Rotation = pcbnew.VECTOR3D(*mo["rotate"])
    fp.SetReference(p["ref"]); fp.SetValue(p["value"])
    if p["lcsc"]:
        fp.SetField("LCSC", p["lcsc"])
        fp.GetField("LCSC").SetVisible(False)
    if p["ref"] in sym_uuid:
        fp.SetPath(pcbnew.KIID_PATH("/" + sym_uuid[p["ref"]]))
    board.Add(fp)
    ref = p["ref"]
    if ref == "U1":       # antenna (marked by the footprint's own keep-out zone) to the -X edge
        def sc(f):
            z = f.Zones()[0].GetBoundingBox().GetCenter(); return pcbnew.ToMM(z.x)
        choose_rot(fp, p["side"], sc)
        for z in list(fp.Zones()):
            fp.Remove(z)                                   # replaced by a board keep-out sized for this board
        for it in list(fp.GraphicalItems()):               # courtyard drawn over the antenna clearance -> module outline
            if it.GetLayer() in (pcbnew.F_CrtYd, pcbnew.B_CrtYd):
                fp.Remove(it)
        l_, t_, r_, b_ = fab_bbox_mm(fp)
        cy_ = pcbnew.PCB_SHAPE(fp, pcbnew.SHAPE_T_RECT); cy_.SetLayer(pcbnew.B_CrtYd if fp.IsFlipped() else pcbnew.F_CrtYd)
        cy_.SetWidth(MM(0.05)); cy_.SetStart(pcbnew.VECTOR2I(MM(l_ - 0.25), MM(t_ - 0.25))); cy_.SetEnd(pcbnew.VECTOR2I(MM(r_ + 0.25), MM(b_ + 0.25)))
        fp.Add(cy_)
    elif ref == "U6":     # pad 21 (ANT, IPEX corner) to the bottom-right (case +x, -y)
        choose_rot(fp, p["side"], lambda f: -(pad_xy(f, "21")[0] + pad_xy(f, "21")[1]))
    elif ref == "J2":     # wire entry (mounting pads 3/4) towards case +y
        choose_rot(fp, p["side"], lambda f: (pad_xy(f, "3")[1] + pad_xy(f, "4")[1]) / 2 - pad_xy(f, "1")[1])
    else:
        orient(fp, p["rot"], p["side"])
    if ref == "DS1":      # pin row anchored; module mounting holes are not used on this board
        for pad in list(fp.Pads()):
            if pad.GetNumber() == "":
                fp.Remove(pad)
            elif pad.GetNumber() == "1":                   # GND pin between signal tracks: solid, not starved spokes
                pad.SetLocalZoneConnection(pcbnew.ZONE_CONNECTION_FULL)
        for i in range(len(fp.Models())):                  # module sits on the 2.5 mm header plastic (index: iteration copies)
            o = fp.Models()[i].m_Offset
            fp.Models()[i].m_Offset = pcbnew.VECTOR3D(o.x, o.y, 2.5)
        cx, cy = pad_xy(fp, "5")
        tx, ty = X0 + 28, Y0 + H - 63.79
    elif ref == "J3":     # bare solder holes: no part, no 3D body
        for i in range(len(fp.Models())):
            fp.Models()[i].m_Show = False
        cx, cy = pad_xy(fp, "2"); tx, ty = X0 + p["at"][0], Y0 + H - p["at"][1]
    if ref in ("J3", "DS1"):                               # not assembled by JLC (no part / hand-soldered module)
        fp.SetAttributes(fp.GetAttributes() | pcbnew.FP_EXCLUDE_FROM_POS_FILES | (pcbnew.FP_EXCLUDE_FROM_BOM if ref == "J3" else 0))
    elif ref == "J1":     # shell front flush with the bottom board edge
        l, t, rr, b = bbox_mm(fp)
        cx, cy = (pad_xy(fp, "A1")[0] + pad_xy(fp, "B1")[0]) / 2, 3.7
        tx, ty = X0 + p["at"][0], Y0 + H
    else:
        l, t, rr, b = fab_bbox_mm(fp) if ref == "U1" else bbox_mm(fp)   # U1 courtyard includes the antenna clearance
        cx, cy = (l + rr) / 2, (t + b) / 2
        tx, ty = X0 + p["at"][0], Y0 + H - p["at"][1]
    fp.SetPosition(pcbnew.VECTOR2I(MM(tx - cx), MM(ty - cy)))
    for pad in fp.Pads():
        n = pin_net.get((ref, pad.GetNumber()))
        if n:
            pad.SetNet(netinfo[n])
    fp.Reference().SetVisible(False)                 # refs live on the fab layers; silk stays clean
    placed[ref] = fp

# ---- mounting holes (board only) ----
for i, (hx, hy) in enumerate(CI.HOLES):
    fp = pcbnew.FootprintLoad("/usr/share/kicad/footprints/MountingHole.pretty", "MountingHole_2.2mm_M2")
    fp.SetReference(f"H{i + 1}"); fp.SetValue("M2")
    fp.SetAttributes(fp.GetAttributes() | pcbnew.FP_BOARD_ONLY | pcbnew.FP_EXCLUDE_FROM_BOM | pcbnew.FP_EXCLUDE_FROM_POS_FILES)
    fp.SetPosition(K(hx, hy)); fp.Reference().SetVisible(False)
    board.Add(fp)


def rect_poly(x0, y0, x1, y1):
    sp = pcbnew.SHAPE_POLY_SET(); sp.NewOutline()
    for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
        sp.Append(MM(X0 + x), MM(Y0 + H - y))
    return sp


# ---- keep-out under the MINI-1 chip antenna (both layers, to the board edge) ----
l, t, rr, b = fab_bbox_mm(placed["U1"])              # KiCad mm, module outline
ant_right = l - X0 + 5.4                              # antenna part (5.45 mm), stops before the GND pad row
ko = pcbnew.ZONE(board); ko.SetIsRuleArea(True); ko.SetLayerSet(pcbnew.LSET.AllCuMask())
ko.SetDoNotAllowTracks(True); ko.SetDoNotAllowVias(True); ko.SetDoNotAllowZoneFills(True); ko.SetDoNotAllowPads(False)
ko.SetDoNotAllowFootprints(False); ko.SetZoneName("WiFi antenna keep-out")
ko.Outline().Append(rect_poly(0, (Y0 + H - b) - 1.0, ant_right, (Y0 + H - t) + 1.0))
board.Add(ko)

# ---- no tracks/vias in a 0.7 mm ring along the edge (Freerouting rounds the 0.3 mm edge clearance) ----
ring = pcbnew.ZONE(board); ring.SetIsRuleArea(True); ring.SetLayerSet(pcbnew.LSET.AllCuMask())
ring.SetDoNotAllowTracks(True); ring.SetDoNotAllowVias(True); ring.SetDoNotAllowZoneFills(False)
ring.SetDoNotAllowPads(False); ring.SetDoNotAllowFootprints(False); ring.SetZoneName("edge ring")
E_ = 0.7
for strip in ((0, 0, W, E_), (0, H - E_, W, H), (0, 0, E_, H), (W - E_, 0, W, H)):
    ring.Outline().Append(rect_poly(*strip))
board.Add(ring)

# ---- GND pours both sides ----
for layer in (pcbnew.F_Cu, pcbnew.B_Cu):
    z = pcbnew.ZONE(board); z.SetLayer(layer); z.SetNet(netinfo["GND"]); z.SetZoneName("GND")
    z.Outline().Append(rect_poly(0, 0, W, H))
    z.SetLocalClearance(MM(0.25)); z.SetMinThickness(MM(0.25))
    z.SetPadConnection(pcbnew.ZONE_CONNECTION_FULL)   # solid: thermal spokes get starved by routing next to THT pins; z.SetThermalReliefGap(MM(0.3)); z.SetThermalReliefSpokeWidth(MM(0.4))
    board.Add(z)

# ---- silkscreen notes ----
def text(s, x, y, layer, size=1.0, mirror=False):
    t = pcbnew.PCB_TEXT(board); t.SetText(s); t.SetPosition(K(x, y)); t.SetLayer(layer)
    t.SetTextSize(pcbnew.VECTOR2I(MM(size), MM(size))); t.SetTextThickness(MM(0.15)); t.SetMirrored(mirror)
    board.Add(t)
text("CROWNY SOLUTION LORA REV.A", 28, 56.5, pcbnew.B_SilkS, 1.0, True)
text("CROWNY SOLUTION LORA REV.A", 28, 17.8, pcbnew.F_SilkS, 1.0)
x1, y1 = pad_xy(placed["J2"], "1")
text("+ BAT", x1 - X0 - 3.5, Y0 + H - y1 + 2.5, pcbnew.B_SilkS, 0.9, True)
text("C1 C2 G", 3.2, 37.5, pcbnew.F_SilkS, 0.7)

pcbnew.SaveBoard(PCB, board)
print("saved", PCB, "footprints", len(board.GetFootprints()))
for ref in ("U1", "U6", "J2", "J1", "DS1"):
    l, t, rr, b = fab_bbox_mm(placed[ref]) if ref == "U1" else bbox_mm(placed[ref])
    print(f"{ref}: case x {l - X0:.1f}..{rr - X0:.1f}, y {Y0 + H - b:.1f}..{Y0 + H - t:.1f}, rot {placed[ref].GetOrientationDegrees():.0f}, {'B' if placed[ref].IsFlipped() else 'F'}")
x21, y21 = pad_xy(placed["U6"], "21"); print(f"U6 pad21 (ANT) at case ({x21 - X0:.1f}, {Y0 + H - y21:.1f})")
