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
# SK 색: 몸통 #E8E4DA, 너도밤나무 옆판
COL = {"Shell": (0.91, 0.89, 0.85), "CheekL": (0.80, 0.62, 0.42), "CheekR": (0.80, 0.62, 0.42),
       "Tray": (0.55, 0.55, 0.58), "ref_monitor": (0.08, 0.08, 0.10), "ref_pi": (0.15, 0.55, 0.25),
       "ref_rak": (0.20, 0.35, 0.75), "ref_antenna": (0.12, 0.12, 0.12)}


def load(name, d=(0, 0, 0)):
    v = mesh.Mesh.from_file(os.path.join(OUT, name + ".stl")).vectors.copy()
    return v + np.array(d)


def draw(ax, parts, elev, azim, title, light=(-0.3, -0.8, 0.6)):
    L = np.array(light) / np.linalg.norm(light)
    allv = []
    for name, v in parts:
        n = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
        nn = np.linalg.norm(n, axis=1, keepdims=True)
        n = n / np.where(nn == 0, 1, nn)
        shade = 0.45 + 0.55 * np.clip(np.abs(n @ L), 0, 1)
        fc = np.clip(np.array(COL[name])[None, :] * shade[:, None], 0, 1)
        ax.add_collection3d(Poly3DCollection(v, facecolors=fc, edgecolors="none", linewidths=0))
        allv.append(v.reshape(-1, 3))
    a = np.vstack(allv)
    lo, hi = a.min(0), a.max(0)
    c, r = (lo + hi) / 2, (hi - lo).max() / 2
    ax.set_xlim(c[0] - r, c[0] + r); ax.set_ylim(c[1] - r, c[1] + r); ax.set_zlim(c[2] - r, c[2] + r)
    ax.set_box_aspect((1, 1, 1)); ax.view_init(elev=elev, azim=azim); ax.set_axis_off()
    ax.set_title(title, fontsize=11)


body = ["Shell", "CheekL", "CheekR"]
fig = plt.figure(figsize=(15, 10), dpi=110)
ax = fig.add_subplot(2, 2, 1, projection="3d")
draw(ax, [(n, load(n)) for n in body + ["ref_monitor"]], 22, -125, "앞 (화면은 참고 형상)")
ax = fig.add_subplot(2, 2, 2, projection="3d")
draw(ax, [(n, load(n)) for n in body + ["ref_antenna"]], 25, -55 + 180, "뒤 (USB-C 전원·SMA 안테나·환기 그릴)")
ax = fig.add_subplot(2, 2, 3, projection="3d")
W = S["outer_mm"]["W"]
draw(ax, [("Shell", load("Shell")), ("CheekL", load("CheekL", (-60, 0, 0))), ("CheekR", load("CheekR", (60, 0, 0))),
          ("Tray", load("Tray", (0, 0, -45))), ("ref_pi", load("ref_pi", (0, 0, -45))), ("ref_rak", load("ref_rak", (0, 0, -45))),
          ("ref_monitor", load("ref_monitor", (0, -40, 25)))], 20, -120, "분해: 옆판 / 몸통 / 모니터 / 트레이+파이+RAK")
ax = fig.add_subplot(2, 2, 4, projection="3d")
draw(ax, [(n, load(n)) for n in ["Shell", "Tray", "ref_monitor", "ref_pi", "ref_rak"]], 0, 0, "옆 단면 쪽(옆판 뺌)")
o = S["outer_mm"]
fig.suptitle(f"LoRa 수신기 케이스 (SK 스타일)  -  외곽 {o['W']} x {o['D']} x {o['H']} mm, 경고 {len(S['warnings'])}개", fontsize=13)
plt.tight_layout()
fig.savefig(os.path.join(OUT, "preview.png"))
print("wrote", os.path.join(OUT, "preview.png"))
