"""Build the review assets: one GLB with the routed board inside the printed case (+ battery block),
3D renders, schematic SVG. Run with ~/.venvs/build123d/bin/python after make_fab.py."""
import os, json, shutil, subprocess, numpy as np, trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
FAB, OUT = os.path.join(HERE, "..", "fab"), os.path.join(HERE, "..", "review")
os.makedirs(OUT, exist_ok=True)
P = json.load(open(os.path.join(ROOT, "case-pcb", "params.json")))
S = json.load(open(os.path.join(ROOT, "case-pcb", "out", "summary.json")))
z_pcb = S["z"]["pcb_bottom"]

scene = trimesh.Scene()
# case coordinates (mm, z up) -> glTF (y up): (x, y, z) -> (x, z, -y)
CASE2GL = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)

# board GLB from kicad-cli: metres, y up, KiCad x/y in x/z; board bottom at y=0
board = trimesh.load(os.path.join(FAB, "c6l-tx.glb"))
B = np.diag([1000.0, 1000.0, 1000.0, 1.0]); B[:3, 3] = [-100.0, z_pcb, -166.0]
scene.graph.update(frame_from=scene.graph.base_frame, frame_to="PCB", matrix=B)
for node in board.graph.nodes_geometry:
    T, g = board.graph[node]
    scene.add_geometry(board.geometry[g], node_name="pcb_" + node, parent_node_name="PCB", transform=T)

for name in ("Shell", "Plate"):
    m = trimesh.load(os.path.join(ROOT, "case-pcb", "out", name + ".stl"))
    scene.add_geometry(m, node_name=name, geom_name=name, transform=CASE2GL)

bat = trimesh.creation.box(extents=(P["BAT_L"], P["BAT_W"], P["BAT_T"]))
bat.apply_translation((P["BAT_CX"], P["BAT_CY"], P["PLATE_T"] + P["BAT_T"] / 2))
scene.add_geometry(bat, node_name="Battery", geom_name="Battery", transform=CASE2GL)

scene.export(os.path.join(OUT, "assembly.glb"))
print("assembly.glb", round(os.path.getsize(os.path.join(OUT, "assembly.glb")) / 1e6, 1), "MB")

# ---- page data: checks, BOM, renders, schematic ----
import csv, re
for f in ("three.module.min.js", "OrbitControls.js"):              # same three.js r170 as the case viewer
    shutil.copy(os.path.join(ROOT, "case", "vendor", f), OUT)
for f in ("render-top.png", "render-bottom.png", "render-top-iso.png"):
    shutil.copy(os.path.join(FAB, f), OUT)
svg = open(os.path.join(FAB, "c6l-tx.svg"), encoding="utf-8").read()
svg = re.sub(r"<!DOCTYPE[^>]*>\s*", "", svg, count=1)          # artifact hosting refuses DTDs in XML files
open(os.path.join(OUT, "schematic.svg"), "w", encoding="utf-8").write(svg)
drc = json.load(open(os.path.join(FAB, "drc.json")))
data = {
    "summary": json.load(open(os.path.join(FAB, "summary.json"))),
    "drc_warnings": [{"type": v["type"], "text": " / ".join(i["description"] for i in v["items"])} for v in drc["violations"]],
    "bom": list(csv.DictReader(open(os.path.join(HERE, "..", "bom.csv")))),
    "case": {"outer_mm": S["outer_mm"], "z": S["z"], "screws": S["screws"], "tact_protrusion_mm": S["tact_protrusion_mm"]},
}
json.dump(data, open(os.path.join(OUT, "data.json"), "w"), ensure_ascii=False, indent=1)
print("data.json", len(data["bom"]), "BOM lines")

# ---- glTF JSON copy with the binary chunk embedded (artifact pages serve .json, not .glb) ----
import struct, base64
raw = open(os.path.join(OUT, "assembly.glb"), "rb").read()
assert raw[:4] == b"glTF"
off, js, binchunk = 12, None, None
while off < len(raw):
    ln, typ = struct.unpack_from("<I4s", raw, off); body = raw[off + 8: off + 8 + ln]; off += 8 + ln
    if typ == b"JSON": js = json.loads(body)
    elif typ == b"BIN\x00": binchunk = body
js["buffers"][0]["uri"] = "data:application/octet-stream;base64," + base64.b64encode(binchunk).decode()
json.dump(js, open(os.path.join(OUT, "assembly.gltf.json"), "w"), separators=(",", ":"))
print("assembly.gltf.json", round(os.path.getsize(os.path.join(OUT, "assembly.gltf.json")) / 1e6, 1), "MB")
