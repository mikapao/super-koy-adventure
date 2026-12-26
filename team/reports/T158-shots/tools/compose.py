# T158: the shots and sheets from the raw viewer renders (tools/shoot.mjs -> raw/*.png, 1344 x 756):
#   team/art/puppupping-qa.jpg: 1. the owner's sheet, 2. the model at the drawing's size (?model=puppupping&view=sheet&fit=sheet, outlines 1:1),
#                               3. the model at its true 2.15 m (?model=puppupping&view=sheet, the prompt's QA stage, metric lines);
#   passes.jpg: the top rows (front / 3-4 / right / back-3-4 + the wand) of pass 1, pass 2 and pass 3-4, stacked;
#   every other raw render as a jpg next to this folder's tools/ (raw/ is deleted afterwards by the caller).
# usage: python3 tools/compose.py   (from team/reports/T158-shots)
import glob, json, os
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__)) + "/.."
art = os.path.abspath(here + "/../../art")
raw = here + "/raw"
def lab(im, txt, y=6):
    d = ImageDraw.Draw(im); d.rectangle((8, y, 12 + 7 * len(txt), y + 16), fill=(247, 243, 236)); d.text((12, y + 2), txt, fill=(120, 40, 40))
# the QA sheet
rows = [Image.open(f"{art}/puppupping-ref.jpg").convert("RGB")]
for n in ("sheet-fit", "sheet"): rows.append(Image.open(f"{raw}/{n}.png").convert("RGB").resize(rows[0].size, Image.LANCZOS))
W, H = rows[0].size
im = Image.new("RGB", (W, H * 3 + 12), (60, 56, 52))
for i, r in enumerate(rows): im.paste(r, (0, i * (H + 6)))
for i, t in enumerate(["OWNER SHEET (team/art/puppupping-ref.jpg)", "T158 MODEL AT THE DRAWING'S SIZE (x1.158: outline compare)", "T158 MODEL AT ITS TRUE 2.15 M (prompt QA stage, metric lines 0 / 1 / 2 / 2.5 m)"]): lab(im, t, i * (H + 6) + 6)
im.resize((int(W * 0.8), int(im.height * 0.8)), Image.LANCZOS).save(f"{art}/puppupping-qa.jpg", quality=82, optimize=True)
# the pass montage (the tri counts from the viewer's pass log)
import re
logs = [l for f in sorted(glob.glob(f"{raw}/results*.json")) for v in json.load(open(f)).values() for l in v["logs"]]
tris = {int(m.group(1)): int(m.group(2)) for l in logs for m in [re.search(r"pass (\d): (\d+) tris", l)] if m}
pct = lambda p: f"{tris.get(p, 0):,} tris = {round(tris.get(p, 0) / 25)} % of 2,500"
strips = []
for n, t in (("sheet-pass1", f"PASS 1 - MASSING BLOCKOUT (grey, {pct(1)})"), ("sheet-pass2", f"PASS 2 - SECONDARY FORMS (grey, {pct(2)})"), ("sheet", f"PASS 3 / 4 - PALETTE + ATLAS, QA FIX LOOP ({pct(4)})")):
    s = Image.open(f"{raw}/{n}.png").convert("RGB").crop((0, 80, 1344, 390)); lab(s, t); strips.append(s)
m = Image.new("RGB", (1344, 310 * 3 + 8), (60, 56, 52))
for i, s in enumerate(strips): m.paste(s, (0, i * 314))
m.save(f"{here}/passes.jpg", quality=82, optimize=True)
for p in glob.glob(f"{raw}/*.png"):
    Image.open(p).convert("RGB").save(f"{here}/{os.path.basename(p)[:-4]}.jpg", quality=84, optimize=True)
res = {}
for p in sorted(glob.glob(f"{raw}/results*.json")): res.update(json.load(open(p)))
for v in res.values(): v["logs"] = [l for l in v["logs"] if "T158" in l or "EXC" in l or "rror" in l]
json.dump(res, open(f"{here}/results.json", "w"), indent=1)
print("ok", len(res), "renders")
