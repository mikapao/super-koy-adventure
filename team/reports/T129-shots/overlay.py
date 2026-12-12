# T129: draws the crystal target cylinder (cyan) and the forehead crystal point (red cross) from drive[-low].json over the dizzy shot.
#   python3 team/reports/T129-shots/overlay.py [-low]
import json, sys
from PIL import Image, ImageDraw
tag = sys.argv[1] if len(sys.argv) > 1 else ""
d = json.load(open(f"team/reports/T129-shots/drive{tag}.json"))["notes"]["proj"]
im = Image.open(f"team/reports/T129-shots/d1-dizzy-crystal-target{tag}.png").convert("RGB")
sx, sy = im.width / d["size"][0], im.height / d["size"][1]
g = ImageDraw.Draw(im)
for ring in (d["bottom"], d["top"]):
    pts = [(x * sx, y * sy) for x, y in ring]
    g.line(pts + pts[:1], fill=(0, 200, 255), width=2)
for a, b in zip(d["bottom"][::6], d["top"][::6]):
    g.line([(a[0] * sx, a[1] * sy), (b[0] * sx, b[1] * sy)], fill=(0, 200, 255), width=2)
cx, cy = d["crown"][0] * sx, d["crown"][1] * sy
g.line([(cx - 9, cy), (cx + 9, cy)], fill=(255, 0, 0), width=3); g.line([(cx, cy - 9), (cx, cy + 9)], fill=(255, 0, 0), width=3)
im.save(f"team/reports/T129-shots/d2-dizzy-crystal-target-overlay{tag}.png")
