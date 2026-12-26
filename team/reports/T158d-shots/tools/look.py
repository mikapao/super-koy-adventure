# T158c: a quick look while fitting: sheet | ours (heads or bodies) for the views rendered by shoot.mjs into DIR (2x single views, props none).
# usage: python3 look.py DIR OUT.jpg [heads|body] [view ...]
import sys
from PIL import Image, ImageDraw
d, out, mode = sys.argv[1], sys.argv[2], sys.argv[3]
views = sys.argv[4:] or ["front", "q45", "right", "left", "q315", "back"]
ref = Image.open(__file__.rsplit("/", 1)[0] + "/../../../art/puppupping-ref.jpg").convert("RGB")
COLS = {"d30": (475, 350.24), "d330": (936, 652.29), "d151": (943, 350.24), "d209": (466, 652.29), "front": (214, 350.24), "q45": (475, 350.24), "right": (705.7, 350.24), "q135": (943, 350.24), "back": (214, 652.29), "q225": (466, 652.29), "left": (704.4, 652.29), "q315": (936, 652.29)}
PXM = 96.9
K = float(__import__("os").environ.get("K", "0.8747"))
top, bot, half = (2.55, 0.85, 0.8) if mode == "heads" else (2.55, -0.05, 1.15)
def refCrop(v):
    cx, gy = COLS[v]
    return ref.crop((int(cx - half * PXM), int(gy - top * PXM), int(cx + half * PXM), int(gy - bot * PXM)))
def modelCrop(v, s=504, cy=1.25):  # the 2x single view: 504 px per metre, camera at y 1.25 m; compare at the drawing's size (/ 0.8635)
    im = Image.open(f"{d}/{v}.png").convert("RGB"); gy = 756 + cy * s; f = s * K
    return im.crop((int(1344 - half * f), int(gy - top * f), int(1344 + half * f), int(gy - bot * f)))
H = 420
cells = []
for v in views:
    a, b = refCrop(v), modelCrop(v)
    a = a.resize((int(a.width * H / a.height), H), Image.LANCZOS); b = b.resize((int(b.width * H / b.height), H), Image.LANCZOS)
    cells.append((v, a, b))
per = 3
rows = [cells[i:i + per] for i in range(0, len(cells), per)]
W = max(sum(a.width + b.width + 12 for _, a, b in r) for r in rows)
o = Image.new("RGB", (W, len(rows) * (H + 20)), (60, 56, 52)); dr = ImageDraw.Draw(o)
for j, r in enumerate(rows):
    x = 0
    for v, a, b in r:
        y = j * (H + 20)
        o.paste(a, (x, y + 20)); o.paste(b, (x + a.width + 2, y + 20)); dr.text((x + 4, y + 4), f"{v}: sheet | ours", fill=(247, 243, 236)); x += a.width + b.width + 12
o.save(out, quality=86)
print(out)
