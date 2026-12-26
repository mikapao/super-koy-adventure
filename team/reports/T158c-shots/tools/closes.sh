#!/bin/bash
# T158c: lit close-ups of the head (candy.json light): right profile, 3/4 front-right, front, left profile -> $1/close-*.png
OUT=$1; shift
T=$(dirname "$0")
for spec in "right:-Math.PI/2" "q45:-0.7854" "front:0" "left:Math.PI/2" "q315:0.7854"; do
  n=${spec%%:*}; y=${spec#*:}
  CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska SCALE=2 EVAL="window.__closeup={yaw:$y,tilt:0.08,half:0.6,cy:1.27}; $(cat $T/closeup.js)" timeout 300 node $T/shoot.mjs $OUT/$n "view=lit&props=${PROPS:-none}=close-$n" | grep -v ": ok $"
done
python3 - "$OUT" <<'PY'
import sys
from PIL import Image
d=sys.argv[1]; ims=[Image.open(f"{d}/{n}/close-{n}.png").convert("RGB").crop((700,60,1990,1500)) for n in ["right","q45","front","q315","left"]]
o=Image.new("RGB",(1290*5,1440)); [o.paste(im,(k*1290,0)) for k,im in enumerate(ims)]; o.resize((1290*5//3,480)).save(f"{d}/closes.jpg",quality=88)
PY
