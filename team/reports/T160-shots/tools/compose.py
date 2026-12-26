# T160: the shots from the raw viewer renders (tools/shoot.mjs -> RAW/*.png, SCALE=2):
#   team/art/puppupping-poses.jpg  the pose contact sheet (view=poses: every pose front + 3/4, labelled)
#   poses.jpg                      the same, here
#   strips.jpg                     throw / bat / laugh / dizzy, six frames each (view=strip&pose=..., 3/4), cropped to the figures
#   copies4.jpg                    copies=4&pose=pose: the Act 1 look (4 of her, the same pose, 2 materials)
#   lit-pull.jpg, lit-friendly.jpg the lit 3/4 views (candy.json hub light, Mikoy for scale)
# usage: python3 tools/compose.py RAW
import os, sys, shutil
from PIL import Image, ImageChops
here = os.path.dirname(os.path.abspath(__file__)) + "/.."
art = os.path.abspath(here + "/../../art")
raw = sys.argv[1]
def jpg(src, dst, q=86):
    Image.open(f"{raw}/{src}.png").convert("RGB").save(dst, quality=q, optimize=True)
jpg("poses", f"{art}/puppupping-poses.jpg")
jpg("poses", f"{here}/poses.jpg")
jpg("copies4", f"{here}/copies4.jpg")
jpg("lit-pull", f"{here}/lit-pull.jpg")
jpg("lit-friendly", f"{here}/lit-friendly.jpg")
rows = []
for n in ["throw", "bat", "laugh", "dizzy"]:
    im = Image.open(f"{raw}/strip-{n}.png").convert("RGB")
    bg = Image.new("RGB", im.size, im.getpixel((4, 4)))
    box = ImageChops.difference(im, bg).convert("L").point(lambda v: 255 if v > 12 else 0).getbbox()
    rows.append(im.crop((0, max(0, box[1] - 10), im.width, min(im.height, box[3] + 10))))
W = max(r.width for r in rows); H = sum(r.height for r in rows) + 8 * (len(rows) - 1)
out = Image.new("RGB", (W, H), (60, 56, 52)); y = 0
for r in rows: out.paste(r, (0, y)); y += r.height + 8
out.save(f"{here}/strips.jpg", quality=86, optimize=True)
if os.path.exists(f"{raw}/results.json"): shutil.copy(f"{raw}/results.json", f"{here}/results.json")
print("ok", W, H)
