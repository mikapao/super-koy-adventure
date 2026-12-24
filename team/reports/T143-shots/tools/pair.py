# T143: side-by-side before / after sheets.  python3 pair.py out.jpg beforeDir afterDir name1 name2 ...   (each row: before | after)
import sys
from PIL import Image, ImageDraw
out, bdir, adir, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
W, H = 844, 390
sheet = Image.new("RGB", (W * 2, H * len(names)), "white")
d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    for j, dd in enumerate([bdir, adir]):
        try: im = Image.open(f"{dd}/{n}.png").convert("RGB").resize((W, H))
        except Exception: im = Image.new("RGB", (W, H), "grey")
        sheet.paste(im, (j * W, i * H))
        d.rectangle([j * W, i * H, j * W + 330, i * H + 22], fill="black")
        d.text((j * W + 6, i * H + 5), ("before " if j == 0 else "after ") + n, fill="white")
sheet.save(out, quality=86)
