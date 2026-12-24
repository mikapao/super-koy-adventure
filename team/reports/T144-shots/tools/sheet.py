# T144: the before / after sheet (team/reports/T144-shots/before-after.jpg): one row per view, before | after.   python3 tools/sheet.py  (in T144-shots)
from PIL import Image, ImageDraw
ROWS = ["t144-1-wall-courtyard", "t144-2-wall-close", "t144-3-column-close", "t144-4-slide-top-above", "t144-11-slide-top-close", "t144-5-slide-top-side",
        "t144-6-slide-top-tier1", "t144-7-slide-start-koy", "t144-8-slide-mid-above", "t144-10-runout", "hub-2-plaza"]
W, H = 844, 390
sheet = Image.new("RGB", (W * 2, H * len(ROWS)), "white")
d = ImageDraw.Draw(sheet)
for i, name in enumerate(ROWS):
    for j, dd in enumerate(["before", "after"]):
        try: im = Image.open(f"{dd}/{name}.png").convert("RGB").resize((W, H))
        except Exception: im = Image.new("RGB", (W, H), "grey")
        sheet.paste(im, (j * W, i * H))
        d.rectangle([j * W, i * H, j * W + 330, i * H + 22], fill="black")
        d.text((j * W + 6, i * H + 5), f"{dd}  {name}", fill="white")
sheet.save("before-after.jpg", quality=82)
print("before-after.jpg", sheet.size)
