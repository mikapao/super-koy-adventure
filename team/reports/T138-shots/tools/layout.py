# T138: draws the S3 top view from layout.mjs (north up: +z up, +x right): ribbons (wafer), solids, movers, rollers (drip lanes), cupcakes,
# the summit plaza, the tunnel line, signs, drops; and the approved map's polyline (grey, dashed: start at the same point).
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]; S = float(sys.argv[3]) if len(sys.argv) > 3 else 5.0
pts = [p for r in d["ribbons"] for p in r["poly"]] + d["map"] + [[c["x"] + c["r"], c["z"] + c["r"]] for c in d["cupcakes"]] + [[c["x"] - c["r"], c["z"] - c["r"]] for c in d["cupcakes"]]
x0 = min(p[0] for p in pts) - 10; x1 = max(p[0] for p in pts) + 10; z0 = min(p[1] for p in pts) - 10; z1 = max(p[1] for p in pts) + 10
Wd, Hd = int((x1 - x0) * S), int((z1 - z0) * S)
im = Image.new("RGB", (Wd, Hd), (251, 233, 228)); dr = ImageDraw.Draw(im, "RGBA")
P = lambda p: ((p[0] - x0) * S, (z1 - p[1]) * S)
for c in d["cupcakes"]:
    dr.ellipse([P([c["x"] - c["r"], c["z"] + c["r"]]), P([c["x"] + c["r"], c["z"] - c["r"]])], fill=(244, 154, 185, 70), outline=(200, 90, 130, 255), width=2)
pl = d["plaza"]; dr.ellipse([P([pl["x"] - pl["r"], pl["z"] + pl["r"]]), P([pl["x"] + pl["r"], pl["z"] - pl["r"]])], fill=(255, 244, 224, 120), outline=(150, 100, 70, 255), width=2)
sw = d["swirl"]; dr.ellipse([P([sw["x"] - sw["r"], sw["z"] + sw["r"]]), P([sw["x"] + sw["r"], sw["z"] - sw["r"]])], fill=(255, 246, 230, 220), outline=(220, 160, 120, 255), width=2)
dr.line([P(p) for p in d["tunnel"]], fill=(107, 62, 42, 255), width=int(11.6 * S)); dr.line([P(p) for p in d["cut"]], fill=(160, 110, 80, 160), width=int(11.6 * S))
for r in d["ribbons"]:
    c = int(min(255, 150 + (r["y"] - 12) * 5)); dr.polygon([P(p) for p in r["poly"]], fill=(246, 227, 180, 255), outline=(c, 120, 60, 255))
for s in d["solids"]:
    col = {"stepLight": (255, 229, 138, 255), "ledge": (226, 179, 112, 255), "landing": (226, 179, 112, 255), "sign": (200, 16, 46, 255), "wall": (120, 120, 120, 90), "plaza": (0, 0, 0, 0)}.get(s["tag"], (150, 150, 150, 160))
    if "disc" in s:
        x, z, r = s["disc"]
        if s["tag"] != "plaza": dr.ellipse([P([x - r, z + r]), P([x + r, z - r])], fill=col)
    else:
        import math
        x, z, w, dd, yaw = s["box"]; c, sn = math.cos(yaw), math.sin(yaw)
        Q = [[x + lx * c + lz * sn, z - lx * sn + lz * c] for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
        dr.polygon([P(q) for q in Q], fill=col)
import math
for m in d["movers"]:
    x, z, w, dd, yaw = m["box"]; c, sn = math.cos(yaw), math.sin(yaw)
    Q = [[x + lx * c + lz * sn, z - lx * sn + lz * c] for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
    dr.polygon([P(q) for q in Q], fill={"liner": (248, 201, 218, 255), "wafer": (235, 196, 126, 255), "creamLift": (244, 154, 185, 255)}.get(m["look"], (255, 255, 255, 255)), outline=(80, 40, 30, 255))
for a, b in d["rollers"]: dr.line([P(a), P(b)], fill=(226, 90, 181, 255), width=3)
dr.line([P(p) for p in d["map"]], fill=(90, 90, 110, 200), width=2)
dr.line([P(p) for p in d["rail"]], fill=(59, 42, 51, 255), width=1)
for g in d["gems"]: dr.ellipse([P([g[0] - 0.6, g[1] + 0.6]), P([g[0] + 0.6, g[1] - 0.6])], fill=(95, 211, 224, 255))
for g in d["signs"]: dr.rectangle([P([g[0] - 0.6, g[1] + 0.6]), P([g[0] + 0.6, g[1] - 0.6])], fill=(200, 16, 46, 255))
for c in d["cps"]: dr.ellipse([P([c[0] - 1.2, c[1] + 1.2]), P([c[0] + 1.2, c[1] - 1.2])], outline=(30, 140, 60, 255), width=3)
g = d["goal"]; dr.rectangle([P([g[0] - 1.5, g[1] + 1.5]), P([g[0] + 1.5, g[1] - 1.5])], outline=(210, 56, 74, 255), width=3)
im.save(out); print(out, Wd, Hd)
