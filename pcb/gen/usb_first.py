"""Route USB D+/D- alone first so they take the shortest path; route.sh then routes the rest around them.
`export`: copy of the board with every other net removed -> route/usb.dsn.  `import`: copy the routed USB tracks into the real board."""
import os, sys
import pcbnew
HERE = os.path.dirname(os.path.abspath(__file__))
PCB = os.path.join(HERE, "..", "c6l-tx.kicad_pcb")
TMP = os.path.join(HERE, "..", "route", "usb.kicad_pcb")
USB = ("USB_DP", "USB_DN", "USB_DP_M", "USB_DN_M")
if sys.argv[1] == "export":
    b = pcbnew.LoadBoard(PCB)
    for fp in b.GetFootprints():
        for p in fp.Pads():
            if p.GetNetname() not in USB:
                p.SetNetCode(0)
    for z in [z for z in b.Zones() if not z.GetIsRuleArea()]:
        b.Remove(z)
    pcbnew.SaveBoard(TMP, b)
    assert pcbnew.ExportSpecctraDSN(b, os.path.join(HERE, "..", "route", "usb.dsn"))
else:
    t = pcbnew.LoadBoard(TMP)
    assert pcbnew.ImportSpecctraSES(t, os.path.join(HERE, "..", "route", "usb.ses")), "SES import failed"
    b = pcbnew.LoadBoard(PCB)
    n = 0
    for tr in t.GetTracks():
        assert tr.GetNetname() in USB
        d = tr.Duplicate(); d.SetNet(b.FindNet(tr.GetNetname())); b.Add(d); n += 1
    assert n, "no USB tracks routed"
    pcbnew.SaveBoard(PCB, b)
    print("USB pre-route items", n)
