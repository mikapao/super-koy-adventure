#!/bin/bash
# T158d: the 3/4 views at the yaw the sheet draws them (fit.mjs DRAWN: 30 / 151.5 / 209.5 / 330.5 deg), props none, 2x -> $1/<name>.png
OUT=$1
for spec in "d30:-0.5236" "d330:-5.7683" "d151:-2.6442" "d209:-3.6565"; do
  n=${spec%%:*}; y=${spec#*:}
  CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska SCALE=2 EVAL="window.skaPuppuppingDebug.made[0].root.parent.rotation.y=$y" timeout 300 node $(dirname "$0")/shoot.mjs $OUT/$n "view=front&props=none=$n" | grep -v ": ok $"
  mv $OUT/$n/$n.png $OUT/$n.png; rm -r $OUT/$n
done
exit 0
