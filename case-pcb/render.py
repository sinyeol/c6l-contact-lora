#!/usr/bin/env python3
"""Preview PNG from the STL files in out/ (matplotlib, no GPU)."""
import os, sys, json
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
from stl import mesh

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "out")
S = json.load(open(os.path.join(OUT, "summary.json")))

COL = {"Shell": (0.30, 0.55, 0.85), "Plate": (0.45, 0.70, 0.95), "ref_pcb": (0.15, 0.55, 0.25),
       "ref_battery": (0.75, 0.75, 0.78), "ref_oled": (0.10, 0.10, 0.12), "ref_tacts": (0.85, 0.55, 0.15),
       "ref_usbc": (0.70, 0.70, 0.70), "ref_back_parts": (0.80, 0.30, 0.30)}


def load(name, dz=0.0):
    m = mesh.Mesh.from_file(os.path.join(OUT, name + ".stl"))
    v = m.vectors.copy()
    v[:, :, 2] += dz
    return v


def draw(ax, parts, elev, azim, title, light=(0.4, -0.6, 0.8)):
    L = np.array(light) / np.linalg.norm(light)
    allv = []
    for name, v in parts:
        n = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
        nn = np.linalg.norm(n, axis=1, keepdims=True)
        n = n / np.where(nn == 0, 1, nn)
        shade = 0.35 + 0.65 * np.clip(np.abs(n @ L), 0, 1)
        base = np.array(COL[name])
        fc = np.clip(base[None, :] * shade[:, None], 0, 1)
        pc = Poly3DCollection(v, facecolors=fc, edgecolors="none", linewidths=0)
        ax.add_collection3d(pc)
        allv.append(v.reshape(-1, 3))
    a = np.vstack(allv)
    lo, hi = a.min(0), a.max(0)
    c, r = (lo + hi) / 2, (hi - lo).max() / 2
    ax.set_xlim(c[0] - r, c[0] + r); ax.set_ylim(c[1] - r, c[1] + r); ax.set_zlim(c[2] - r, c[2] + r)
    ax.set_box_aspect((1, 1, 1))
    ax.view_init(elev=elev, azim=azim)
    ax.set_axis_off()
    ax.set_title(title, fontsize=11)


refs = ["ref_pcb", "ref_battery", "ref_oled", "ref_tacts", "ref_usbc", "ref_back_parts"]
fig = plt.figure(figsize=(14, 10), dpi=110)
ax1 = fig.add_subplot(2, 2, 1, projection="3d")
draw(ax1, [("Shell", load("Shell")), ("Plate", load("Plate"))], 28, -62, "assembled (near wall = bottom wall with USB-C)")
ax2 = fig.add_subplot(2, 2, 2, projection="3d")
draw(ax2, [("Plate", load("Plate", -22))] + [(r, load(r)) for r in refs] + [("Shell", load("Shell", 30))],
     18, -60, "exploded: plate / PCB+battery+OLED+tacts / shell")
ax3 = fig.add_subplot(2, 2, 3, projection="3d")
draw(ax3, [("Shell", load("Shell"))], -55, -60, "shell from below (bosses, key sleeves, antenna pocket)",
     light=(0.3, -0.5, -0.8))
ax4 = fig.add_subplot(2, 2, 4, projection="3d")
draw(ax4, [("Shell", load("Shell")), ("Plate", load("Plate"))], 90, -90, "top view")
o = S["outer_mm"]
fig.suptitle(f"C6 LoRa PCB case  -  outer {o[0]} x {o[1]} x {o[2]} mm,  key stems +{S['tact_protrusion_mm']} mm", fontsize=13)
plt.tight_layout()
fig.savefig(os.path.join(OUT, "preview.png"))
print("wrote", os.path.join(OUT, "preview.png"))
