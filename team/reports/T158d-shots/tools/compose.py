# T158d (from T158c-shots/tools/compose.py): the shots from the raw renders (tools/shoot.mjs -> RAW/...; the raw renders are deleted afterwards):
#   compare.jpg        sheet | T158c | T158d for all 8 views (the body, props none), at the drawing's size;
#   compare-heads.jpg  the same, the heads only;
#   bangs-closeups.jpg lit close-ups of the bangs (candy.json light), T158c above T158d: 330 / front / 30 (the sheet's drawn 45s) / 90 / 270;
#   lit-mikoy.jpg      the lit view (candy.json light) with Mikoy (1.2 m) beside her for scale; mikoy.jpg the QA stage version;
#   sheet.jpg, sheet-fit.jpg, pivot.jpg: the viewer shots; team/art/puppupping-qa.jpg: owner sheet / drawing size / true 2.15 m;
#   results.json: per render the warm-up, the shader links after the warm-up and at the shot (0 compiles in play), draws, errors.
# usage: python3 tools/compose.py RAW   (RAW/t158c, RAW/final, RAW/sheet, RAW/cl158c, RAW/cl)
import json, os, sys
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__)) + "/.."
art = os.path.abspath(here + "/../../art")
raw = sys.argv[1]
ref = Image.open(f"{art}/puppupping-ref.jpg").convert("RGB")
def lab(im, txt, y=6, x=8):
    d = ImageDraw.Draw(im); d.rectangle((x, y, x + 4 + 6 * len(txt), y + 14), fill=(247, 243, 236)); d.text((x + 3, y + 2), txt, fill=(120, 40, 40))
COLS = {"front": (214, 350.24), "q45": (475, 350.24), "right": (705.7, 350.24), "q135": (943, 350.24), "back": (214, 652.29), "q225": (466, 652.29), "left": (704.4, 652.29), "q315": (936, 652.29)}
NAME = {"front": "FRONT 0", "q45": "FRONT-RIGHT 45", "right": "RIGHT 90", "q135": "BACK-RIGHT 135", "back": "BACK 180", "q225": "BACK-LEFT 225", "left": "LEFT 270", "q315": "FRONT-LEFT 315"}
V = ["front", "q45", "right", "q135", "back", "q225", "left", "q315"]
PXM = 96.9
def refCrop(v, top, bot, half):
    cx, gy = COLS[v]
    return ref.crop((int(cx - half * PXM), int(gy - top * PXM), int(cx + half * PXM), int(gy - bot * PXM)))
def modelCrop(path, top, bot, half, k, s=504, cy=1.25):  # the 2x single view (504 px per metre, camera at y 1.25 m); k = the model's sheet -> metre scale
    im = Image.open(path).convert("RGB"); gy = 756 + cy * s; f = s * k
    return im.crop((int(1344 - half * f), int(gy - top * f), int(1344 + half * f), int(gy - bot * f)))
def grid(rows, titles, fname, cell_h):
    cells = [[c.resize((int(c.width * cell_h / c.height), cell_h), Image.LANCZOS) for c in r] for r in rows]
    W = max(sum(c.width for c in r) + 6 * (len(r) - 1) for r in cells); H = len(cells) * (cell_h + 6)
    out = Image.new("RGB", (W, H), (60, 56, 52))
    for j, r in enumerate(cells):
        x = 0
        for i, c in enumerate(r):
            out.paste(c, (x, j * (cell_h + 6))); lab(out, titles[j][i], j * (cell_h + 6) + 6, x + 6); x += c.width + 6
    out.save(f"{here}/{fname}", quality=84, optimize=True)
K_OLD = K_NEW = 0.8746949  # (T158d keeps the T158c scale: the buns are unchanged)
def rowsFor(top, bot, half):
    R, T = [], []
    for i in range(0, 8, 2):
        r, t = [], []
        for v in V[i:i + 2]:
            r += [refCrop(v, top, bot, half), modelCrop(f"{raw}/t158c/{v}.png", top, bot, half, K_OLD), modelCrop(f"{raw}/final/{v}.png", top, bot, half, K_NEW)]
            t += [f"SHEET {NAME[v]}", f"T158c {NAME[v]}", f"T158d {NAME[v]}"]
        R.append(r); T.append(t)
    return R, T
R, T = rowsFor(2.55, -0.05, 1.2); grid(R, T, "compare.jpg", 420)
R, T = rowsFor(2.55, 0.85, 0.85); grid(R, T, "compare-heads.jpg", 380)
# lit close-ups of the bangs: T158c (top) and T158d (bottom)
names = ["q330", "front", "q30", "right", "left"]
CN = {"q330": "FRONT-LEFT 330 (drawn 315)", "front": "FRONT 0", "q30": "FRONT-RIGHT 30 (drawn 45)", "right": "RIGHT 90", "left": "LEFT 270"}
o = Image.new("RGB", (5 * 806 - 6, 2 * 612 + 6), (60, 56, 52))
for r, (d, tag) in enumerate(((f"{raw}/cl158c", "T158c"), (f"{raw}/cl", "T158d"))):
    for k, n in enumerate(names):
        im = Image.open(f"{d}/{n}/bang-{n}.png").convert("RGB").crop((344, 0, 2344, 1512)).resize((800, 605), Image.LANCZOS)
        o.paste(im, (k * 806, r * 618)); lab(o, f"{tag} {CN[n]} (candy.json light)", r * 618 + 6, k * 806 + 6)
o.save(f"{here}/bangs-closeups.jpg", quality=86, optimize=True)
# the QA sheet
qa = [ref] + [Image.open(f"{raw}/sheet/{n}.png").convert("RGB").resize(ref.size, Image.LANCZOS) for n in ("sheet-fit", "sheet")]
W, H = ref.size
im = Image.new("RGB", (W, H * 3 + 12), (60, 56, 52))
for i, r in enumerate(qa): im.paste(r, (0, i * (H + 6)))
for i, t in enumerate(["OWNER SHEET (team/art/puppupping-ref.jpg)", "T158d MODEL AT THE DRAWING'S SIZE (outline compare)", "T158d MODEL AT ITS TRUE 2.15 M (prompt QA stage, metric lines 0 / 1 / 2 / 2.5 m)"]): lab(im, t, i * (H + 6) + 6)
im.resize((int(W * 0.8), int(im.height * 0.8)), Image.LANCZOS).save(f"{art}/puppupping-qa.jpg", quality=82, optimize=True)
for n, out in (("sheet", "sheet"), ("sheet-fit", "sheet-fit"), ("pivot", "pivot"), ("lit", "lit-mikoy"), ("mikoy", "mikoy")):
    Image.open(f"{raw}/sheet/{n}.png").convert("RGB").save(f"{here}/{out}.jpg", quality=84, optimize=True)
res = {}
for p in ("final/results.json", "sheet/results.json") + tuple(f"cl/{n}/results.json" for n in names) + tuple(f"cl158c/{n}/results.json" for n in names):
    for k, v in json.load(open(f"{raw}/{p}")).items():
        v["logs"] = [l for l in v["logs"] if "T158" in l or "EXC" in l or "rror" in l]; res[p.split("/")[0] + "/" + k] = v; v["compilesAfterWarm"] = v["info"]["linksNow"] - v["info"]["linksAfterWarm"]
json.dump(res, open(f"{here}/results.json", "w"), indent=1)
print("ok", len(res), "renders")
