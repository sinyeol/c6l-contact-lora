"""Import the Freerouting session into the board, fill zones, save. Run with the system python (pcbnew)."""
import os, sys
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(HERE, "..", "c6l-tx.kicad_pcb")
SES = os.path.join(HERE, "..", "route", "c6l-tx.ses")
b = pcbnew.LoadBoard(PCB)
USB = ("USB_DP", "USB_DN", "USB_DP_M", "USB_DN_M")
pre = [t.Duplicate() for t in b.GetTracks() if t.GetNetname() in USB]      # routed first by usb_first.py
assert pcbnew.ImportSpecctraSES(b, SES), "SES import failed"
if not any(t.GetNetname() in USB for t in b.GetTracks()):                   # the session left the protected wires out
    for t in pre:
        b.Add(t)

# 4 layers: the two inner layers are unbroken GND planes (routing stays on the outer layers)
b.SetCopperLayerCount(4)
for z in b.Zones():                                      # keep-outs were made on a 2-layer board: no inner copper under the antenna either
    if z.GetIsRuleArea():
        z.SetLayerSet(pcbnew.LSET.AllCuMask())
src = next(z for z in b.Zones() if not z.GetIsRuleArea() and z.GetNetname() == "GND")
for layer in (pcbnew.In1_Cu, pcbnew.In2_Cu):
    z = src.Duplicate(False); z.SetLayer(layer); b.Add(z)
for t in b.GetTracks():                                  # Freerouting sometimes leaves 0.125 mm stubs
    if t.GetClass() == "PCB_TRACK" and t.GetWidth() < pcbnew.FromMM(0.15):
        t.SetWidth(pcbnew.FromMM(0.15))
L_, R_, T_, B_ = (pcbnew.FromMM(v) for v in (100, 156, 100, 166))   # board outline (the edge bounding box includes the line width)
for t in b.GetTracks():                                  # Freerouting rounds the edge clearance: slim a track that sits under 0.3 mm from the edge
    if t.GetClass() == "PCB_TRACK":
        d = min(min(p.x - L_, R_ - p.x, p.y - T_, B_ - p.y) for p in (t.GetStart(), t.GetEnd()))
        if d - t.GetWidth() // 2 < pcbnew.FromMM(0.31):
            w = 2 * (d - pcbnew.FromMM(0.31)); assert w >= pcbnew.FromMM(0.15), "track too close to the board edge"
            t.SetWidth(w)
pcbnew.ZONE_FILLER(b).Fill(b.Zones())

# GND stitching vias on a 4 mm grid wherever both GND pours have room for a via (ties islands to the planes)
gnd = [z for z in b.Zones() if not z.GetIsRuleArea() and z.GetNetname() == "GND"]
net = gnd[0].GetNet()
MM, P = pcbnew.FromMM, pcbnew.VECTOR2I
pads = [(pcbnew.ToMM(p.GetPosition().x), pcbnew.ToMM(p.GetPosition().y), max(pcbnew.ToMM(p.GetSize(pcbnew.F_Cu).x), pcbnew.ToMM(p.GetSize(pcbnew.F_Cu).y)) / 2)
        for fp in b.GetFootprints() for p in fp.Pads()]
pads += [(pcbnew.ToMM(t.GetPosition().x), pcbnew.ToMM(t.GetPosition().y), 0.3) for t in b.GetTracks() if t.GetClass() == "PCB_VIA"]   # routed GND vias are in the pour too
def room(x, y):
    if any((x - px) ** 2 + (y - py) ** 2 < (r + 0.8) ** 2 for px, py, r in pads):   # keep off pads (solid-connected ones too)
        return False
    for z in gnd:
        lay = z.GetLayer()
        for dx, dy in ((0, 0), (0.75, 0), (-0.75, 0), (0, 0.75), (0, -0.75), (0.53, 0.53), (-0.53, -0.53), (0.53, -0.53), (-0.53, 0.53)):
            if not z.HitTestFilledArea(lay, P(MM(x + dx), MM(y + dy)), 0):
                return False
    return True
n = 0
import math
segs = [(pcbnew.ToMM(t.GetStart().x), pcbnew.ToMM(t.GetStart().y), pcbnew.ToMM(t.GetEnd().x), pcbnew.ToMM(t.GetEnd().y), pcbnew.ToMM(t.GetWidth()) / 2)
        for t in b.GetTracks() if t.GetClass() == "PCB_TRACK" and t.GetNetname() != "GND"]
def seg_d(x, y, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0
    k = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / ((dx * dx + dy * dy) or 1)))
    return math.hypot(x - x0 - k * dx, y - y0 - k * dy)
gvias = [(pcbnew.ToMM(t.GetPosition().x), pcbnew.ToMM(t.GetPosition().y)) for t in b.GetTracks() if t.GetClass() == "PCB_VIA" and t.GetNetname() == "GND"]
def near_ok(x, y):   # beside a USB via: the inner planes are GND everywhere, so only clearance to other copper matters (DRC checks it)
    return room(x, y) or (all(math.hypot(x - px, y - py) > r + 0.55 for px, py, r in pads)
                            and all(seg_d(x, y, *sg[:4]) > sg[4] + 0.55 for sg in segs))
for t in [t for t in b.GetTracks() if t.GetClass() == "PCB_VIA" and t.GetNetname() in USB]:   # return path beside every USB layer change
    vx, vy = pcbnew.ToMM(t.GetPosition().x), pcbnew.ToMM(t.GetPosition().y)
    if any(math.hypot(gx - vx, gy - vy) <= 3.0 for gx, gy in gvias):   # shares the return via of the USB via beside it
        continue
    spot = next(((vx + r * math.cos(a), vy + r * math.sin(a)) for r in (1.2, 1.5, 1.8, 2.2, 2.6, 3.0) for a in [i * math.pi / 8 for i in range(16)]
                 if near_ok(vx + r * math.cos(a), vy + r * math.sin(a))), None)
    assert spot, f"no room for a GND via next to the USB via at {vx:.1f},{vy:.1f}"
    v = pcbnew.PCB_VIA(b); v.SetPosition(P(MM(spot[0]), MM(spot[1]))); v.SetWidth(MM(0.6)); v.SetDrill(MM(0.3)); v.SetNet(net)
    b.Add(v); pads.append((spot[0], spot[1], 0.3)); gvias.append(spot); n += 1
    print(f"USB via {vx:.1f},{vy:.1f}: GND via at {math.hypot(spot[0] - vx, spot[1] - vy):.1f} mm")
x = 102.0
while x < 154.5:
    y = 102.0
    while y < 164.5:
        if room(x, y):
            v = pcbnew.PCB_VIA(b); v.SetPosition(P(MM(x), MM(y))); v.SetWidth(MM(0.6)); v.SetDrill(MM(0.3)); v.SetNet(net)
            b.Add(v); n += 1
        y += 4.0
    x += 4.0
pcbnew.ZONE_FILLER(b).Fill(b.Zones())
print("stitching vias", n)
pcbnew.SaveBoard(PCB, b)
print("tracks", sum(1 for t in b.GetTracks() if t.GetClass() == "PCB_TRACK"), "vias", sum(1 for t in b.GetTracks() if t.GetClass() == "PCB_VIA"))

# black board, white print (pcbnew's Python has no stackup API: write the block into the file; order option at the fab too)
cu = lambda n: f'(layer "{n}" (type "copper") (thickness 0.035))'
di = lambda n, t, th: f'(layer "dielectric {n}" (type "{t}") (thickness {th}) (material "FR4") (epsilon_r 4.5) (loss_tangent 0.02))'
STACKUP = "(stackup " + " ".join([
    '(layer "F.SilkS" (type "Top Silk Screen") (color "White"))', '(layer "F.Paste" (type "Top Solder Paste"))',
    '(layer "F.Mask" (type "Top Solder Mask") (color "#0B0B0BF0") (thickness 0.01))',
    cu("F.Cu"), di(1, "prepreg", 0.1), cu("In1.Cu"), di(2, "core", 1.24), cu("In2.Cu"), di(3, "prepreg", 0.1), cu("B.Cu"),
    '(layer "B.Mask" (type "Bottom Solder Mask") (color "#0B0B0BF0") (thickness 0.01))', '(layer "B.Paste" (type "Bottom Solder Paste"))',
    '(layer "B.SilkS" (type "Bottom Silk Screen") (color "White"))', '(copper_finish "None")', '(dielectric_constraints no)']) + ")"
txt = open(PCB, encoding="utf-8").read()
assert "(stackup" not in txt and "(setup" in txt
open(PCB, "w", encoding="utf-8").write(txt.replace("(setup", "(setup\n\t\t" + STACKUP, 1))
