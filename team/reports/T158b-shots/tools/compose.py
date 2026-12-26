# T158b: the shots from the raw renders (tools/shoot.mjs -> raw/...; raw/ is deleted afterwards):
#   before-after.jpg: per view (0 / 45 / 90 / 270 / 315 deg) the owner's sheet crop | T158 (before) | T158b (after), the body only (props=none);
#   before-after-heads.jpg: the same, the heads only (2x renders);
#   profile-closeup.jpg: the lit close-up of the face in profile (candy.json light), T158 | T158b, + the 3/4 close-up;
#   team/art/puppupping-qa.jpg: the owner's sheet / the model at the drawing's size / at its true 2.15 m (as T158);
#   sheet.jpg, sheet-fit.jpg, lit.jpg, pivot.jpg: the T158 viewer shots of the T158b model.
# usage: python3 tools/compose.py   (from team/reports/T158b-shots)
import json, os
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__)) + "/.."
art = os.path.abspath(here + "/../../art")
raw = here + "/raw"
ref = Image.open(f"{art}/puppupping-ref.jpg").convert("RGB")
def lab(im, txt, y=6, x=8):
    d = ImageDraw.Draw(im); d.rectangle((x, y, x + 4 + 7 * len(txt), y + 16), fill=(247, 243, 236)); d.text((x + 4, y + 2), txt, fill=(120, 40, 40))
COLS = {"front": (214, 350), "q45": (475, 350), "right": (705, 350), "left": (704, 651), "q315": (936, 651)}
NAME = {"front": "FRONT 0", "q45": "FRONT-RIGHT 45", "right": "RIGHT 90", "left": "LEFT 270", "q315": "FRONT-LEFT 315"}
ORDER = ["right", "left", "q45", "q315", "front"]
def refCrop(v, top, bot, half):  # sheet metres above the ground: top, bot (negative = below), half width
    cx, gy = COLS[v]; k = 96.5
    return ref.crop((int(cx - half * k), int(gy - top * k), int(cx + half * k), int(gy - bot * k)))
def modelCrop(path, top, bot, half, cy=1.25, s=504):  # the 2x single-view render: 504 px per metre, camera at y 1.25 (sheet metres / 1.158)
    im = Image.open(path).convert("RGB"); gy = 756 + cy * s; f = s / 1.158  # (compare at the drawing's size: the sheet's 2.49 = our 2.15)
    return im.crop((int(1344 - half * f), int(gy - top * f), int(1344 + half * f), int(gy - bot * f)))
def grid(rows, fname, cell_h, titles):
    cells = [[c.resize((int(c.width * cell_h / c.height), cell_h), Image.LANCZOS) for c in r] for r in rows]
    W = max(sum(c.width for c in r) + 6 * (len(r) - 1) for r in cells); H = len(cells) * (cell_h + 6)
    out = Image.new("RGB", (W, H), (60, 56, 52))
    for j, r in enumerate(cells):
        x = 0
        for i, c in enumerate(r):
            out.paste(c, (x, j * (cell_h + 6))); lab(out, titles[j][i], j * (cell_h + 6) + 6, x + 6); x += c.width + 6
    out.save(f"{here}/{fname}", quality=84, optimize=True)
rows, titles = [], []
for v in ORDER:
    rows.append([refCrop(v, 2.55, -0.05, 1.2), modelCrop(f"{raw}/before/{v}.png", 2.55, -0.05, 1.2), modelCrop(f"{raw}/after/{v}.png", 2.55, -0.05, 1.2)])
    titles.append([f"SHEET {NAME[v]}", f"T158 BEFORE {NAME[v]}", f"T158b AFTER {NAME[v]}"])
# two views per row (sheet | before | after, twice) to keep it readable
pairs = [rows[0] + rows[1], rows[2] + rows[3], rows[4]]; ptitles = [titles[0] + titles[1], titles[2] + titles[3], titles[4]]
grid(pairs, "before-after.jpg", 420, ptitles)
hrows = [[refCrop(v, 2.5, 0.8, 0.8), modelCrop(f"{raw}/before/{v}.png", 2.5, 0.8, 0.8), modelCrop(f"{raw}/after/{v}.png", 2.5, 0.8, 0.8)] for v in ORDER]
hp = [hrows[0] + hrows[1], hrows[2] + hrows[3], hrows[4]]
grid(hp, "before-after-heads.jpg", 380, ptitles)
# the lit close-ups
cb, ca, cq = (Image.open(f"{raw}/{p}").convert("RGB").crop((500, 0, 2200, 1512)) for p in ("before/close-right.png", "close/close-right.png", "close/close-q45.png"))
grid([[cb, ca], [cq]], "profile-closeup.jpg", 700, [["T158 BEFORE: lit profile close-up (candy.json light)", "T158b AFTER: lit profile close-up"], ["T158b AFTER: lit 3/4 close-up"]])
# the QA sheet
qa = [ref] + [Image.open(f"{raw}/sheet/{n}.png").convert("RGB").resize(ref.size, Image.LANCZOS) for n in ("sheet-fit", "sheet")]
W, H = ref.size
im = Image.new("RGB", (W, H * 3 + 12), (60, 56, 52))
for i, r in enumerate(qa): im.paste(r, (0, i * (H + 6)))
for i, t in enumerate(["OWNER SHEET (team/art/puppupping-ref.jpg)", "T158b MODEL AT THE DRAWING'S SIZE (x1.158: outline compare)", "T158b MODEL AT ITS TRUE 2.15 M (prompt QA stage, metric lines 0 / 1 / 2 / 2.5 m)"]): lab(im, t, i * (H + 6) + 6)
im.resize((int(W * 0.8), int(im.height * 0.8)), Image.LANCZOS).save(f"{art}/puppupping-qa.jpg", quality=82, optimize=True)
for n in ("sheet", "sheet-fit", "lit", "pivot"): Image.open(f"{raw}/sheet/{n}.png").convert("RGB").save(f"{here}/{n}.jpg", quality=84, optimize=True)
res = {}
for p in ("before/results-close.json", "after/results.json", "close/results-r.json", "close/results.json", "sheet/results.json"):
    for k, v in json.load(open(f"{raw}/{p}")).items():
        v["logs"] = [l for l in v["logs"] if "T158" in l or "EXC" in l or "rror" in l]; res[p.split("/")[0] + "/" + k] = v
json.dump(res, open(f"{here}/results.json", "w"), indent=1)
print("ok", len(res), "renders")
