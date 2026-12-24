# T146: the comparison sheet fountain-vs-keyart.jpg (python3 tools/sheet.py from team/reports/T146-shots)
from PIL import Image, ImageDraw
W = 844
def tile(path, label):
    im = Image.open(path).convert("RGB")
    im = im.resize((W, int(im.height * W / im.width)))
    if im.height > 390: im = im.crop((0, (im.height - 390) // 2, W, (im.height - 390) // 2 + 390))
    else:
        c = Image.new("RGB", (W, 390), (40, 30, 40)); c.paste(im, (0, (390 - im.height) // 2)); im = c
    d = ImageDraw.Draw(im); d.rectangle((0, 0, 8 * len(label) + 12, 18), fill=(0, 0, 0)); d.text((6, 3), label, fill=(255, 255, 255))
    return im
rows = [
  [("../../art/dessert-fountain-ref.jpg", "owner key art (intro 02)"), ("after/fountain-keyart.png", "T146 from the key art's camera")],
  [("before/fountain-keyart.png", "before (T134-T145 fountain)"), ("after/fountain-cup-close.png", "cup + scoops close-up")],
  [("after/fountain-side.png", "drizzle arcs from the side"), ("after/fountain-rim-koy.png", "Koy on the biscuit ring (polluted)")],
  [("after/fountain-pool-top.png", "pool polluted"), ("after/fountain-pool-top-clean.png", "pool clean (riverClean)")],
  [("before/gate-S1.png", "before: S1 post 4.3 m off"), ("after/gate-S1-glow.png", "after: S1 post beside the pillar (glow on)")],
  [("after/gate-S3.png", "after: S3"), ("after/gate-S5.png", "after: S5")],
]
sheet = Image.new("RGB", (2 * W, 390 * len(rows)), (0, 0, 0))
for r, row in enumerate(rows):
    for c, (p, l) in enumerate(row): sheet.paste(tile(p, l), (c * W, r * 390))
sheet.save("fountain-vs-keyart.jpg", quality=86)
print(sheet.size)
