# T136: a zoomed top view of the S1 dump around (cx, cz): python3 crop.py in.json out.png cx cz half [px/m]
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); cx, cz, h = float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]); S = float(sys.argv[6]) if len(sys.argv) > 6 else 8
x0, x1, z0, z1 = cx - h, cx + h, cz - h, cz + h
W = H = int(2 * h * S)
im = Image.new("RGB", (W, H), (250, 225, 230)); dr = ImageDraw.Draw(im)
X = lambda x: (x - x0) * S; Y = lambda z: (z1 - z) * S
tris = [t for t in d["tris"] if not (all(p[0] < x0 or p[0] > x1 for p in t[0]) or all(p[2] < z0 or p[2] > z1 for p in t[0]))]
tris.sort(key=lambda t: sum(p[1] for p in t[0]) / 3)
for P, c in tris: dr.polygon([(X(p[0]), Y(p[2])) for p in P], fill=tuple(c))
for r in d["path"]:
    hw = r["w"] / 2
    dr.line([(X(x), Y(z)) for x, z in r["pts"]], fill=(90, 60, 80), width=1)
for x, z, w, dd, yaw in d["stairs"]:
    import math
    c, s = math.cos(yaw), math.sin(yaw)
    pts = [(lx, lz) for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
    dr.polygon([(X(x + lx * c + lz * s), Y(z - lx * s + lz * c)) for lx, lz in pts], outline=(60, 60, 60))
for x, z in d["gems"]: dr.ellipse([X(x) - 4, Y(z) - 4, X(x) + 4, Y(z) + 4], fill=(246, 196, 69), outline=(120, 80, 20))
im.save(sys.argv[2])
