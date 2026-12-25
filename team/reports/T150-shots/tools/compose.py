# T150: the QA sheet per resident (team/art/dessert-npc-<type>-qa.jpg), 3 rows of 1344 x 756 each, scaled to 75 %:
#   1. the owner's turnaround sheet; 2. the model at the drawing's size (?model=resident&view=sheet&fit=sheet: the outlines compare 1:1);
#   3. the model at its true height on the prompt's QA stage (?model=resident&view=sheet: metric lines 0.0 / 0.5 / 1.0 / 1.5 m).
# usage: python3 compose.py <render dir with <type>-fit.png and <type>.png> <out dir> [types]
import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
types = sys.argv[3].split(",") if len(sys.argv) > 3 else ["baker", "guard", "messenger", "elder", "child"]
art = __file__.rsplit("/team/", 1)[0] + "/team/art"
for t in types:
    rows = [Image.open(f"{art}/dessert-npc-{t}-sheet.jpg").convert("RGB")]
    rows.append(Image.open(f"{src}/{t}-fit.png").convert("RGB").resize(rows[0].size, Image.LANCZOS))
    rows.append(Image.open(f"{src}/{t}.png").convert("RGB").resize(rows[0].size, Image.LANCZOS))
    W, H = rows[0].size
    im = Image.new("RGB", (W, H * 3 + 12), (60, 56, 52))
    for i, r in enumerate(rows): im.paste(r, (0, i * (H + 6)))
    d = ImageDraw.Draw(im)
    for i, txt in enumerate(["OWNER SHEET", "T150 MODEL AT THE DRAWING'S SIZE (outline compare)", "T150 MODEL AT ITS TRUE HEIGHT (prompt QA stage, metric lines)"]):
        d.text((12, i * (H + 6) + 6), txt, fill=(120, 60, 40))
    im = im.resize((int(W * 0.75), int(im.height * 0.75)), Image.LANCZOS)
    im.save(f"{out}/dessert-npc-{t}-qa.jpg", quality=80, optimize=True)
    print("saved", t)
