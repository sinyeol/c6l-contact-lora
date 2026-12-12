"""Fabrication outputs for JLCPCB from the routed board: Gerbers + drill (zip), JLC BOM + CPL, STEP, GLB,
schematic PDF, DRC/ERC reports. Run after route.sh (system python; needs kicad-cli)."""
import os, csv, subprocess, zipfile, glob, shutil, json, collections
import circuit as CI

HERE = os.path.dirname(os.path.abspath(__file__))
PCB_DIR = os.path.join(HERE, "..")
FAB = os.path.join(PCB_DIR, "fab")
PCB = os.path.join(PCB_DIR, "c6l-tx.kicad_pcb")
SCH = os.path.join(PCB_DIR, "c6l-tx.kicad_sch")
ENV = dict(os.environ, KICAD10_3DMODEL_DIR=os.path.expanduser("~/.local/share/kicad-3dmodels"))
NOT_JLC = {"DS1"} | {p["ref"] for p in CI.PARTS if not p["lcsc"]}   # hand-soldered OLED module / solder holes, test pads


def kc(*args):
    r = subprocess.run(["kicad-cli", *args], env=ENV, capture_output=True, text=True)
    if r.returncode not in (0, 5):   # 5 = DRC/ERC found violations (report still written)
        raise SystemExit(r.stdout + r.stderr)
    return r


# ---- no copper on any layer under the Wi-Fi chip antenna (DRC does not see a missing keep-out layer) ----
import pcbnew
_b = pcbnew.LoadBoard(PCB)
_ko = next(z for z in _b.Zones() if z.GetIsRuleArea() and z.GetZoneName() == "WiFi antenna keep-out")
_c = _ko.GetBoundingBox().Centre()
for _z in _b.Zones():
    if not _z.GetIsRuleArea():
        for _l in _z.GetLayerSet().Seq():
            assert not _z.GetFilledPolysList(_l).Contains(_c), f"copper under the antenna on {_b.GetLayerName(_l)}"
assert len(list(_ko.GetLayerSet().Seq())) == _b.GetCopperLayerCount(), "antenna keep-out does not cover every copper layer"

shutil.rmtree(FAB, ignore_errors=True)
os.makedirs(os.path.join(FAB, "gerber"))

# ---- Gerbers + drill -> zip ----
g = os.path.join(FAB, "gerber")
kc("pcb", "export", "gerbers", "--layers", "F.Cu,In1.Cu,In2.Cu,B.Cu,F.Paste,B.Paste,F.Silkscreen,B.Silkscreen,F.Mask,B.Mask,Edge.Cuts",
   "--subtract-soldermask", "-o", g + "/", PCB)
kc("pcb", "export", "drill", "--format", "excellon", "--excellon-units", "mm", "--excellon-separate-th",
   "--generate-map", "--map-format", "gerberx2", "-o", g + "/", PCB)
with zipfile.ZipFile(os.path.join(FAB, "c6l-tx-gerber.zip"), "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(glob.glob(g + "/*")):
        z.write(f, os.path.basename(f))

# ---- JLC BOM (from circuit.py, the same source as the board) ----
groups = collections.OrderedDict()
for p in CI.PARTS:
    if p["ref"] in NOT_JLC or not p["lcsc"]:
        continue
    k = (p["value"], p["fp"].split(":")[1], p["lcsc"])
    groups.setdefault(k, []).append(p["ref"])
with open(os.path.join(FAB, "c6l-tx-bom-jlc.csv"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["Comment", "Designator", "Footprint", "LCSC Part #"])
    for (val, fp, lcsc), refs in groups.items():
        w.writerow([val, ",".join(refs), fp, lcsc])

# ---- purchasing BOM (../bom.csv): every part incl. hand-soldered ones, notes kept by LCSC number ----
old_notes = {}
bom_path = os.path.join(PCB_DIR, "bom.csv")
if os.path.exists(bom_path):
    for r in csv.DictReader(open(bom_path)):
        if r.get("LCSC Part #") and r.get("Note"):
            old_notes.setdefault(r["LCSC Part #"], r["Note"])
EXTRA_NOTES = {"C16581": "RPROG 2.2k = about 0.5 A", "C492408": "1x9 header for the OLED module, hand solder",
               "C25804": "pull-ups: IO8 strap, OLED CS2, EN, chip selects, contacts; VBUS bleed (Basic)",
               "C25803": "VBUS sense, Q2 gate, latch, battery divider (Basic)",
               "C21190": "LEDs, contact series, DW01A CS, VSW discharge (Basic)",
               "C4190": "TP4056 RPROG, about 0.5 A (Basic)", "C22935": "KILL hold (Basic)",
               "C20917": "KILL + VSW discharge (Basic)", "C37704": "power button OR, KILL hold diode",
               "C22775": "DW01A VCC filter, KILL series (Basic)", "C19702": "X5R 10V bulk (Basic)",
               "C5139767": "hand solder on J4 (1x9 header)"}
allg = collections.OrderedDict()
for p in CI.PARTS:
    if not p["lcsc"]:
        continue
    allg.setdefault((p["value"], p["fp"].split(":")[1], p["lcsc"], "Top" if p["side"] == "F" else "Bottom"), []).append(p["ref"])
with open(bom_path, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["Comment", "Designator", "Footprint", "LCSC Part #", "Side", "Note"])
    for (val, fp, lcsc, side), refs in allg.items():
        note = EXTRA_NOTES.get(lcsc) or old_notes.get(lcsc, "")
        if refs[0] in NOT_JLC and "not in JLC assembly" not in note:
            note = (note + "; " if note else "") + "not in JLC assembly"
        w.writerow([val, ",".join(refs), fp, lcsc, side, note])
    w.writerow(["Pin header 1x9 2.54", "J4", "PinHeader_1x09_P2.54_Vertical", "C492408", "Top", EXTRA_NOTES["C492408"]])

# ---- JLC CPL from the KiCad position file ----
pos = os.path.join(FAB, "pos.csv")
kc("pcb", "export", "pos", "--format", "csv", "--units", "mm", "--side", "both", "--use-drill-file-origin", "-o", pos, PCB)
rows = list(csv.DictReader(open(pos)))
with open(os.path.join(FAB, "c6l-tx-cpl-jlc.csv"), "w", newline="") as f:
    w = csv.writer(f); w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
    for r in rows:
        if r["Ref"] in NOT_JLC:
            continue
        w.writerow([r["Ref"], r["PosX"] + "mm", r["PosY"] + "mm", "Top" if r["Side"] == "top" else "Bottom", r["Rot"]])
os.remove(pos)

# ---- 3D + docs ----
kc("pcb", "export", "step", "--subst-models", "--no-dnp", "-o", os.path.join(FAB, "c6l-tx.step"), PCB)
kc("pcb", "export", "glb", "--subst-models", "-o", os.path.join(FAB, "c6l-tx.glb"), PCB)   # board + parts (copper -> renders)
for side, rot in (("top", None), ("bottom", None), ("top", "-55,0,25")):
    name = f"render-{side}{'-iso' if rot else ''}.png"
    kc("pcb", "render", "--side", side, *(["--rotate", rot] if rot else []), "--width", "1600", "--height", "1300",
       "--quality", "high", "--use-board-stackup-colors", "--background", "opaque", "--zoom", "1.05", "-o", os.path.join(FAB, name), PCB)
kc("sch", "export", "pdf", "-o", os.path.join(FAB, "c6l-tx-schematic.pdf"), SCH)
kc("sch", "export", "svg", "-o", FAB + "/", SCH)
kc("pcb", "drc", "--schematic-parity", "--refill-zones", "--format", "json", "-o", os.path.join(FAB, "drc.json"), PCB)
kc("sch", "erc", "--format", "json", "-o", os.path.join(FAB, "erc.json"), SCH)
d = json.load(open(os.path.join(FAB, "drc.json"))); e = json.load(open(os.path.join(FAB, "erc.json")))
summary = {
    "drc_errors": sum(1 for v in d["violations"] if v["severity"] == "error"),
    "drc_warnings": sorted({v["type"] for v in d["violations"] if v["severity"] == "warning"}),
    "unconnected": len(d["unconnected_items"]), "schematic_parity": len(d["schematic_parity"]),
    "erc": sum(len(s["violations"]) for s in e["sheets"]),
    "bom_lines": len(groups), "placed_parts": sum(len(v) for v in groups.values()),
}
json.dump(summary, open(os.path.join(FAB, "summary.json"), "w"), indent=1)
print(json.dumps(summary, ensure_ascii=False))
