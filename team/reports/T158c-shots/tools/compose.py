# T158c: the shots from the raw renders (tools/shoot.mjs -> RAW/...; the raw renders are deleted afterwards):
#   compare.jpg        sheet | T158b | T158c for all 8 views (the body, props none), at the drawing's size;
#   compare-heads.jpg  the same, the heads only;
#   closeups.jpg       lit close-ups of the head (candy.json light): right profile, 3/4 front-right, front, 3/4 front-left, left profile;
#   lit-mikoy.jpg      the lit view (candy.json light) with Mikoy (1.2 m) beside her for scale; mikoy.jpg the QA stage version;
#   sheet.jpg, sheet-fit.jpg, pivot.jpg: the viewer shots; team/art/puppupping-qa.jpg: owner sheet / drawing size / true 2.15 m;
#   results.json: per render the warm-up, the shader links after the warm-up and at the shot (0 compiles in play), draws, errors.
# usage: python3 tools/compose.py RAW   (RAW/t158b, RAW/final, RAW/sheet, RAW/cl)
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
K_OLD, K_NEW = 0.8634538, float(json.load(open(f"{raw}/scale.json"))["scale"])
def rowsFor(top, bot, half):
    R, T = [], []
    for i in range(0, 8, 2):
        r, t = [], []
        for v in V[i:i + 2]:
            r += [refCrop(v, top, bot, half), modelCrop(f"{raw}/t158b/{v}.png", top, bot, half, K_OLD), modelCrop(f"{raw}/final/{v}.png", top, bot, half, K_NEW)]
            t += [f"SHEET {NAME[v]}", f"T158b {NAME[v]}", f"T158c {NAME[v]}"]
        R.append(r); T.append(t)
    return R, T
R, T = rowsFor(2.55, -0.05, 1.2); grid(R, T, "compare.jpg", 420)
R, T = rowsFor(2.55, 0.85, 0.85); grid(R, T, "compare-heads.jpg", 380)
# lit close-ups
names = ["right", "q45", "front", "q315", "left"]
ims = [Image.open(f"{raw}/cl/{n}/close-{n}.png").convert("RGB").crop((640, 0, 2048, 1512)) for n in names]
o = Image.new("RGB", (1408 * 5 + 24, 1512), (60, 56, 52))
for k, im in enumerate(ims): o.paste(im, (k * 1414, 0))
o = o.resize((o.width // 2, o.height // 2), Image.LANCZOS)
for k, n in enumerate(names): lab(o, f"T158c lit close-up {NAME[n]} (candy.json light)", 6, k * 707 + 6)
o.save(f"{here}/closeups.jpg", quality=86, optimize=True)
# the QA sheet
qa = [ref] + [Image.open(f"{raw}/sheet/{n}.png").convert("RGB").resize(ref.size, Image.LANCZOS) for n in ("sheet-fit", "sheet")]
W, H = ref.size
im = Image.new("RGB", (W, H * 3 + 12), (60, 56, 52))
for i, r in enumerate(qa): im.paste(r, (0, i * (H + 6)))
for i, t in enumerate(["OWNER SHEET (team/art/puppupping-ref.jpg)", "T158c MODEL AT THE DRAWING'S SIZE (outline compare)", "T158c MODEL AT ITS TRUE 2.15 M (prompt QA stage, metric lines 0 / 1 / 2 / 2.5 m)"]): lab(im, t, i * (H + 6) + 6)
im.resize((int(W * 0.8), int(im.height * 0.8)), Image.LANCZOS).save(f"{art}/puppupping-qa.jpg", quality=82, optimize=True)
for n, out in (("sheet", "sheet"), ("sheet-fit", "sheet-fit"), ("pivot", "pivot"), ("lit", "lit-mikoy"), ("mikoy", "mikoy")):
    Image.open(f"{raw}/sheet/{n}.png").convert("RGB").save(f"{here}/{out}.jpg", quality=84, optimize=True)
res = {}
for p in ("final/results.json", "sheet/results.json") + tuple(f"cl/{n}/results.json" for n in names):
    for k, v in json.load(open(f"{raw}/{p}")).items():
        v["logs"] = [l for l in v["logs"] if "T158" in l or "EXC" in l or "rror" in l]; res[p.split("/")[0] + "/" + k] = v
json.dump(res, open(f"{here}/results.json", "w"), indent=1)
print("ok", len(res), "renders")
