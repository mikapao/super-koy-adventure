# T137 (copy of the T136 tool): draws the S2 top view from topview.mjs output (north up, x east). Usage: python3 topview.py in.json out.png [scale px/m]
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); S = float(sys.argv[3]) if len(sys.argv) > 3 else 4
xs = [p[0] for p in d["rail"]]; zs = [p[1] for p in d["rail"]]
x0, x1, z0, z1 = min(xs) - 60, max(xs) + 60, min(zs) - 60, max(zs) + 60
W, H = int((x1 - x0) * S), int((z1 - z0) * S)
im = Image.new("RGB", (W, H), (250, 225, 230)); dr = ImageDraw.Draw(im)
X = lambda x: (x - x0) * S; Y = lambda z: (z1 - z) * S
tris = sorted(d["tris"], key=lambda t: max(p[1] for p in t[0]))
for P, c in tris:
    if all(p[0] < x0 or p[0] > x1 for p in P) or all(p[2] < z0 or p[2] > z1 for p in P): continue
    dr.polygon([(X(p[0]), Y(p[2])) for p in P], fill=tuple(c))
for r in d["path"]:
    dr.line([(X(x), Y(z)) for x, z in r["pts"]], fill=(90, 60, 80), width=max(1, int(S * 0.3)))
dr.line([(X(x), Y(z)) for x, z in d["rail"]], fill=(210, 40, 70), width=1)
for x, z in d["gems"]: dr.ellipse([X(x) - 4, Y(z) - 4, X(x) + 4, Y(z) + 4], fill=(246, 196, 69), outline=(120, 80, 20))
im.save(sys.argv[2]); print(W, H)
