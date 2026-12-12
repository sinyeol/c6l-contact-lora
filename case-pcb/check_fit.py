"""Real routed board (pcb/fab/c6l-tx.step) inside the printed case: overlaps and the smallest gaps.
Run with ~/.venvs/build123d/bin/python after build_case.py and pcb/gen/make_fab.py. Exits 1 on any overlap."""
import json, os, sys
from build123d import import_step, Pos, Box

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, "params.json")))
S = json.load(open(os.path.join(HERE, "out", "summary.json")))
NEAR = 0.3                                                   # report gaps under this
case = {n: import_step(os.path.join(HERE, "out", n + ".step")) for n in ("Shell", "Plate")}
case["Battery"] = Pos(P["BAT_CX"], P["BAT_CY"], P["PLATE_T"] + P["BAT_T"] / 2) * Box(P["BAT_L"], P["BAT_W"], P["BAT_T"])
# KiCad STEP: x, -y, board bottom at z=0, board origin (100, 166) -> case coordinates
board = Pos(-100, 166, S["z"]["pcb_bottom"]) * import_step(os.path.join(HERE, "..", "pcb", "fab", "c6l-tx.step"))

bad, near = [], []
lid = (case["Shell"] & case["Plate"])
if lid is not None and lid.volume > 0.01:
    bad.append(f"Shell x Plate overlap {lid.volume:.2f} mm3")
solids = board.solids()
# OLED header pins after trimming (not in the board STEP): 9 pins, 2.54 pitch, row y 63.79, top = glass height. Untrimmed C492408 pins reach 8.6 mm.
solids += [Pos(17.84 + 2.54 * i, 63.79, S["z"]["pcb_top"] + P["OLED_TOP"] / 2) * Box(0.64, 0.64, P["OLED_TOP"]) for i in range(9)]
pcb_body = max(solids, key=lambda s: s.bounding_box().size.X * s.bounding_box().size.Y)   # clamped by standoffs + bosses on purpose
for s in solids:
    bb = s.bounding_box(); c = bb.center()
    tag = f"part at x{c.X:.1f} y{c.Y:.1f} z{bb.min.Z:.1f}..{bb.max.Z:.1f}" if s is not pcb_body else "PCB"
    for name, body in case.items():
        cb = body.bounding_box()
        if bb.min.X > cb.max.X + NEAR or bb.max.X < cb.min.X - NEAR or bb.min.Y > cb.max.Y + NEAR or bb.max.Y < cb.min.Y - NEAR \
                or bb.min.Z > cb.max.Z + NEAR or bb.max.Z < cb.min.Z - NEAR:
            continue
        x = s & body
        v = x.volume if x is not None else 0
        if v > 0.01:
            bad.append(f"{tag} x {name}: overlap {v:.2f} mm3")
        elif s is not pcb_body:
            d = s.distance_to(body)
            if d < NEAR:
                near.append(f"{tag} - {name}: gap {d:.2f} mm")
print(len(solids), "solids checked")
print("OVERLAPS:", *(bad or ["none"]), sep="\n  ")
print(f"GAPS under {NEAR} mm:", *(near or ["none"]), sep="\n  ")
sys.exit(1 if bad else 0)
