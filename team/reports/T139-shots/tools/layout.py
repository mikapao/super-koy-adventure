# T139: draws the S4 top view from layout.mjs (north up: +z up, +x right): pits (crumbs), the courtyard, ribbons, solids, movers, signs, drops,
# and the approved map's polyline (grey: start at the same point).
import json, sys, math
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]; S = float(sys.argv[3]) if len(sys.argv) > 3 else 4.0
pts = [p for r in d["ribbons"] for p in r["poly"]] + d["map"]
x0 = min(p[0] for p in pts) - 12; x1 = max(p[0] for p in pts) + 12; z0 = min(p[1] for p in pts) - 12; z1 = max(p[1] for p in pts) + 12
Wd, Hd = int((x1 - x0) * S), int((z1 - z0) * S)
im = Image.new("RGB", (Wd, Hd), (251, 233, 228)); dr = ImageDraw.Draw(im, "RGBA")
P = lambda p: ((p[0] - x0) * S, (z1 - p[1]) * S)
dr.line([P(p) for p in d["court"]], fill=(176, 122, 69, 140), width=int((2 * d["courtHw"] + 2.4) * S))
for p in d["pits"]: dr.line([P(q) for q in p["pts"]], fill=(231, 160, 66, 170), width=int(2 * p["hw"] * S))
for r in d["ribbons"]: dr.polygon([P(p) for p in r["poly"]], fill=(126, 76, 53, 255) if r["choc"] else (224, 181, 122, 255), outline=(120, 80, 40, 255))
for s in d["solids"]:
    col = {"tile": (216, 160, 102, 255), "rest": (205, 191, 166, 255), "pillar": (205, 191, 166, 255), "plinth": (155, 93, 229, 255), "step": (176, 122, 69, 200), "sign": (200, 16, 46, 255), "wall": (90, 90, 90, 90)}.get(s["tag"], (150, 150, 150, 160))
    if "disc" in s:
        x, z, r = s["disc"]; dr.ellipse([P([x - r, z + r]), P([x + r, z - r])], fill=col)
    else:
        x, z, w, dd, yaw = s["box"]; c, sn = math.cos(yaw), math.sin(yaw)
        Q = [[x + lx * c + lz * sn, z - lx * sn + lz * c] for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
        dr.polygon([P(q) for q in Q], fill=col)
for m in d["movers"]:
    x, z, w, dd, yaw = m["box"]; c, sn = math.cos(yaw), math.sin(yaw)
    Q = [[x + lx * c + lz * sn, z - lx * sn + lz * c] for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
    dr.polygon([P(q) for q in Q], fill={"graham": (216, 160, 102, 255), "span": (176, 122, 69, 255), "pinwheel": (224, 59, 75, 255), "biscuitSlab": (240, 207, 142, 255), "archDoor": (90, 60, 120, 255)}.get(m["look"], (255, 255, 255, 255)), outline=(60, 30, 20, 255))
dr.line([P(p) for p in d["map"]], fill=(90, 90, 110, 200), width=2)
dr.line([P(p) for p in d["rail"]], fill=(59, 42, 51, 255), width=1)
for g in d["gems"]: dr.ellipse([P([g[0] - 0.6, g[1] + 0.6]), P([g[0] + 0.6, g[1] - 0.6])], fill=(95, 211, 224, 255))
for g in d["signs"]: dr.rectangle([P([g[0] - 0.5, g[1] + 0.5]), P([g[0] + 0.5, g[1] - 0.5])], fill=(200, 16, 46, 255))
for c in d["cps"]: dr.ellipse([P([c[0] - 1.2, c[1] + 1.2]), P([c[0] + 1.2, c[1] - 1.2])], outline=(30, 140, 60, 255), width=3)
g = d["goal"]; dr.rectangle([P([g[0] - 1.5, g[1] + 1.5]), P([g[0] + 1.5, g[1] - 1.5])], outline=(210, 56, 74, 255), width=3)
im.save(out); print(out, Wd, Hd)
