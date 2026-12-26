# T158c: the 8 fit overlays (fit.mjs -> DIR/fit-<view>.png) in one picture, laid out like the sheet (top: 0 / 45 / 90 / 135, bottom: 180 / 225 / 270 / 315)
# with each view's scores from DIR/scores-<label>.json. usage: python3 montage.py DIR LABEL [OUT.jpg]
import json, sys
from PIL import Image, ImageDraw
d, label = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else f"{d}/fit-{label}.jpg"
sc = json.load(open(f"{d}/scores-{label}.json"))
V = ["front", "q45", "right", "q135", "back", "q225", "left", "q315"]
N = {"front": "FRONT 0", "q45": "FRONT-RIGHT 45", "right": "RIGHT 90", "q135": "BACK-RIGHT 135", "back": "BACK 180", "q225": "BACK-LEFT 225", "left": "LEFT 270", "q315": "FRONT-LEFT 315"}
ims = [Image.open(f"{d}/fit-{v}.png").convert("RGB") for v in V]
H = ims[0].height
W = sum(i.width for i in ims[:4]) + 18
o = Image.new("RGB", (W, 2 * H + 6 + 34), (60, 56, 52))
dr = ImageDraw.Draw(o)
for k, im in enumerate(ims):
    r = k // 4
    x = sum(i.width + 6 for i in ims[r * 4:k])
    y = 34 + r * (H + 6)
    o.paste(im, (x, y))
    s = sc["views"][V[k]]
    t = f"{N[V[k]]}  IoU {s['whole']:.3f}  head {s['head']:.3f}" + (f"  (drawn yaw {s['drawn']['whole']:.3f} / {s['drawn']['head']:.3f})" if s.get('drawn') else "")
    dr.rectangle((x + 4, y + 4, x + 8 + 6 * len(t), y + 18), fill=(247, 243, 236)); dr.text((x + 6, y + 6), t, fill=(40, 30, 30))
t = f"T158c fit {label}: {sc['tris']} tris, min IoU {sc['minWhole']:.3f} (mean {sc['meanWhole']:.3f}), head min {sc['minHead']:.3f} (mean {sc['meanHead']:.3f})   grey = both, RED = ours sticks out, GREEN = ours is missing"
dr.text((8, 10), t, fill=(247, 243, 236))
o.save(out, quality=88)
print(out)
