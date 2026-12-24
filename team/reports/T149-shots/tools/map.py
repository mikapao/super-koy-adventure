# T149: draws team/reports/T149-shots/sN-3-overview.png from tools/map-data.json (map.mjs). Top view, north up.
# grey = path, red = challenge zones (movers' paths, rollers, wind, hop / stair / tight pieces, gap ends) with the 6 m keep-off ring,
# blue rings = checkpoints / signs / key / gate (7 m) and the spawn (10 m), dots = walkers (pink gummy, mint cupcake, orange candy corn) with their patrol.
import json, sys, math
from PIL import Image, ImageDraw, ImageFont
out = sys.argv[1] if len(sys.argv) > 1 else "team/reports/T149-shots"
data = json.load(open(out + "/tools/map-data.json"))
COL = {"gummy": (255, 95, 132), "cupcake": (60, 190, 160), "candycorn": (255, 150, 40)}
for n, d in data.items():
    xs = [p[0] for p in d["rail"]] + [w["c"][0] for w in d["walkers"]]
    zs = [p[1] for p in d["rail"]] + [w["c"][1] for w in d["walkers"]]
    x0, x1, z0, z1 = min(xs) - 25, max(xs) + 25, min(zs) - 25, max(zs) + 25
    W = 1688; s = W / (x1 - x0); H = int((z1 - z0) * s) + 80
    if H > 2400: s = 2340 / (z1 - z0); H = 2400; W = int((x1 - x0) * s)
    img = Image.new("RGB", (W, H), (250, 247, 242)); dr = ImageDraw.Draw(img, "RGBA")
    P = lambda x, z: ((x - x0) * s, 60 + (z1 - z) * s)
    for zp in d["zones"]: dr.polygon([P(*q) for q in zp], outline=(120, 90, 200, 255), fill=(150, 120, 230, 30))
    for rb in d["ribbons"]:
        pts = [P(*q) for q in rb["pts"]]
        if len(pts) > 1: dr.line(pts, fill=(205, 200, 195, 255), width=max(2, int(rb["w"] * s)))
    for so in d["solids"]:
        cx, cy = P(*so["c"])
        r = so.get("r", math.hypot(so.get("w", 1), so.get("d", 1)) / 2) * s
        dr.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(205, 200, 195, 255))
    for h in d["hazards"]:
        a, b = P(*h["a"]), P(*h["b"]); r6 = (h["pad"] + 6) * s; rp = h["pad"] * s
        for c in (a, b): dr.ellipse([c[0] - r6, c[1] - r6, c[0] + r6, c[1] + r6], outline=(230, 60, 60, 40), width=1)
        dr.line([a, b], fill=(220, 50, 50, 110), width=max(2, int(rp)))
        for c in (a, b): dr.ellipse([c[0] - rp, c[1] - rp, c[0] + rp, c[1] + rp], fill=(220, 50, 50, 60))
    dr.line([P(*q) for q in d["rail"]], fill=(110, 110, 110, 255), width=1)
    for k in d["keep"]:
        c = P(*k["c"]); r = k["r"] * s
        dr.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], outline=(60, 110, 230, 255), width=2)
        dr.ellipse([c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4], fill=(60, 110, 230, 255))
    for w in d["walkers"]:
        col = COL[w["kind"]]
        dr.line([P(*q) for q in w["patrol"]], fill=col + (255,), width=4)
        c = P(*w["c"]); r = max(6, 0.6 * s)
        dr.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=col + (255,), outline=(40, 30, 40, 255), width=2)
    counts = {}
    for w in d["walkers"]: counts[w["kind"]] = counts.get(w["kind"], 0) + 1
    try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
    except Exception: font = ImageFont.load_default()
    dr.text((12, 4), f"S{n} {d['name']}: {len(d['walkers'])} walkers {counts}", fill=(30, 30, 30), font=font)
    dr.text((12, 30), "red = challenges (+ 6 m rings), blue = CP / sign / key / gate 7 m, spawn 10 m, purple = camera zone; dots = walkers + patrol", fill=(60, 60, 60), font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 15))
    img.save(f"{out}/s{n}-3-overview.png")
    print("wrote", f"s{n}-3-overview.png", img.size)
