# T143: the before / after sheet (team/reports/T143-shots/before-after.jpg): one row per view, before | after, half size.
#   python3 sheet.py   (run in team/reports/T143-shots)
from PIL import Image, ImageDraw
ROWS = [
  ("before", "after", "hub-1-courtyard"), ("before", "after", "hub-2-plaza"), ("before", "after", "hub-6-corner"), ("before", "after", "hub-7-wafer-close"),
  ("before", "after", "candy-s1-2-mid"), ("before", "after", "candy-s1-5-side"),
  ("before", "after", "candy-s2-1-start"), ("before", "after", "candy-s2-6-wide"),
  ("before", "after", "candy-s3-2-mid"), ("before", "after", "candy-s3-4-shadow-close"),
  ("before", "after", "candy-s4-2-mid"), ("before", "after", "candy-s4-4-shadow-close"),
  ("before", "after", "candy-s5-4-shadow-close"), ("before", "after", "candy-s5-1-start"),
  ("after", "after", "candy-s3-2-mid|candy-s3-2-mid-low"),
]
W, H = 844, 390
sheet = Image.new("RGB", (W * 2, H * len(ROWS)), "white")
d = ImageDraw.Draw(sheet)
for i, (a, b, name) in enumerate(ROWS):
    names = name.split("|") if "|" in name else [name, name]
    labels = ["high (after)", "low (after)"] if "|" in name else ["before", "after"]
    for j, (dd, nn) in enumerate([(a, names[0]), (b, names[1])]):
        try: im = Image.open(f"{dd}/{nn}.png").convert("RGB").resize((W, H))
        except Exception: im = Image.new("RGB", (W, H), "grey")
        sheet.paste(im, (j * W, i * H))
        d.rectangle([j * W, i * H, j * W + 360, i * H + 22], fill="black")
        d.text((j * W + 6, i * H + 5), f"{labels[j]}  {names[0]}", fill="white")
sheet.save("before-after.jpg", quality=82)
print("before-after.jpg", sheet.size)
