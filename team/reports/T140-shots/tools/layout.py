# T140: draws the S5 top view from layout.mjs (north up: +z up, +x right): decks (wind decks dark), wind zones, beat pieces, movers, gumball
# lanes, signs, drops, checkpoints, the goal, and the approved map's polyline (grey: start at the same point).
import json, sys, math
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); out = sys.argv[2]; S = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0
pts = [p for r in d["ribbons"] for p in r["poly"]] + d["map"]
x0 = min(p[0] for p in pts) - 16; x1 = max(p[0] for p in pts) + 16; z0 = min(p[1] for p in pts) - 16; z1 = max(p[1] for p in pts) + 16
Wd, Hd = int((x1 - x0) * S), int((z1 - z0) * S)
im = Image.new("RGB", (Wd, Hd), (228, 241, 250)); dr = ImageDraw.Draw(im, "RGBA")
P = lambda p: ((p[0] - x0) * S, (z1 - p[1]) * S)
def box(x, z, w, dd, yaw):
    c, sn = math.cos(yaw), math.sin(yaw)
    return [P([x + lx * c + lz * sn, z - lx * sn + lz * c]) for lx, lz in [(-w/2, -dd/2), (w/2, -dd/2), (w/2, dd/2), (-w/2, dd/2)]]
for z in d["wind"]: dr.polygon(box(z["x"], z["z"], 2 * z["hw"], 2 * z["hl"], z["yaw"]), fill=(142, 214, 226, 120))
dr.line([P(p) for p in d["map"]], fill=(120, 120, 120, 200), width=max(1, int(1.2 * S)))
for r in d["ribbons"]: dr.polygon([P(p) for p in r["poly"]], fill=(126, 76, 53, 255) if r["wind"] else (224, 181, 122, 255), outline=(120, 80, 40, 255))
for s in d["solids"]:
    col = {"cloud": (255, 253, 248, 255), "island": (224, 181, 122, 255), "step": (201, 182, 240, 200), "arena": (240, 207, 142, 255), "sign": (200, 16, 46, 255), "gumMachine": (217, 51, 63, 255)}.get(s["tag"], (90, 90, 90, 60))
    if "disc" in s:
        x, z, r = s["disc"]; dr.ellipse([P([x - r, z + r]), P([x + r, z - r])], fill=col, outline=(150, 120, 120, 255) if s["tag"] in ("cloud", "island") else None)
    else: dr.polygon(box(*s["box"]), fill=col)
for m in d["movers"]: dr.polygon(box(*m["box"]), fill={"graham": (176, 122, 69, 255), "pinwheel": (224, 59, 75, 255), "mallow": (248, 201, 218, 255)}.get(m["look"], (0, 0, 0, 255)))
for a, b in d["rollers"]: dr.line([P(a), P(b)], fill=(217, 51, 63, 255), width=max(1, int(0.5 * S)))
dr.line([P(p) for p in d["rail"]], fill=(60, 60, 60, 160), width=1)
for g in d["gems"]: x, y = P(g); dr.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(246, 196, 69, 255))
for g in d["signs"]: x, y = P(g); dr.rectangle([x - 3, y - 3, x + 3, y + 3], fill=(200, 16, 46, 255))
for g in d["cps"]: x, y = P(g); dr.ellipse([x - 5, y - 5, x + 5, y + 5], outline=(95, 211, 224, 255), width=3)
x, y = P(d["goal"]); dr.rectangle([x - 5, y - 5, x + 5, y + 5], outline=(90, 95, 105, 255), width=3)
im.save(out); print("wrote", out, Wd, Hd)
