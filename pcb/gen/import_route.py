"""Import the Freerouting session into the board, fill zones, save. Run with the system python (pcbnew)."""
import os, sys
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(HERE, "..", "c6l-tx.kicad_pcb")
SES = os.path.join(HERE, "..", "route", "c6l-tx.ses")
b = pcbnew.LoadBoard(PCB)
USB = ("USB_DP", "USB_DN")
pre = [t.Duplicate() for t in b.GetTracks() if t.GetNetname() in USB]      # routed first by usb_first.py
assert pcbnew.ImportSpecctraSES(b, SES), "SES import failed"
if not any(t.GetNetname() in USB for t in b.GetTracks()):                   # the session left the protected wires out
    for t in pre:
        b.Add(t)

# 4 layers: the two inner layers are unbroken GND planes (routing stays on the outer layers)
b.SetCopperLayerCount(4)
src = next(z for z in b.Zones() if not z.GetIsRuleArea() and z.GetNetname() == "GND")
for layer in (pcbnew.In1_Cu, pcbnew.In2_Cu):
    z = src.Duplicate(False); z.SetLayer(layer); b.Add(z)
for t in b.GetTracks():                                  # Freerouting sometimes leaves 0.125 mm stubs
    if t.GetClass() == "PCB_TRACK" and t.GetWidth() < pcbnew.FromMM(0.15):
        t.SetWidth(pcbnew.FromMM(0.15))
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
