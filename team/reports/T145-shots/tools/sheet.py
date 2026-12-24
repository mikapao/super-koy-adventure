# T145: polluted | clean sheet of the river views (after/*.png vs after/*-clean.png), plus the phone shot and the owner's intro 04 / 07.
#   python3 tools/sheet.py   (run in team/reports/T145-shots)
from PIL import Image, ImageDraw
names = ["r1-bridge-west", "r2-bridge-east", "r3-courtyard", "r4-tier2", "r5-waterfall", "r6-bank-close", "r7-tier3", "r8-portal-up", "hub-1-courtyard"]
W, H = 844, 390
rows = [(f"after/{n}.png", f"after/{n}-clean.png", n) for n in names] + [("after-phone/hub-1-courtyard.png", "after/hub-1-courtyard-low.png", "phone (left) / gfx low (right): hub-1")]
sheet = Image.new("RGB", (2 * W, len(rows) * (H + 22) + H + 22), (30, 30, 30))
d = ImageDraw.Draw(sheet)
y = 0
for a, b, label in rows:
    for k, f in enumerate([a, b]):
        sheet.paste(Image.open(f).convert("RGB").resize((W, H)), (k * W, y + 22))
    d.text((6, y + 5), f"{label}: polluted (left) | clean (right)" if "phone" not in label else label, fill=(255, 255, 255))
    y += H + 22
for k, f in enumerate(["../../../public/keyarts/dessert-town-intro04-1920.jpg", "../../../public/keyarts/dessert-town-intro07-1920.jpg"]):
    im = Image.open(f).convert("RGB"); im = im.resize((W, int(im.height * W / im.width))).crop((0, 0, W, H))
    sheet.paste(im, (k * W, y + 22))
d.text((6, y + 5), "owner key art: intro 04 (left) | intro 07 (right)", fill=(255, 255, 255))
sheet.save("polluted-clean.jpg", quality=82)
print("polluted-clean.jpg", sheet.size)
