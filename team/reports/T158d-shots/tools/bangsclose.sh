#!/bin/bash
# T158d: lit close-ups of the bangs (candy.json light): front, 3/4 front-right (30 deg, the sheet's drawn "45"), right, left, 3/4 front-left (330) -> $1/<n>/bang-<n>.png
OUT=$1; shift
T=$(dirname "$0")
for spec in "front:0" "q30:-0.5236" "right:-Math.PI/2" "left:Math.PI/2" "q330:0.5236"; do
  n=${spec%%:*}; y=${spec#*:}
  CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska SCALE=2 EVAL="window.__closeup={yaw:$y,tilt:0.08,half:0.42,cy:1.45}; $(cat $T/closeup.js)" timeout 300 node $T/shoot.mjs $OUT/$n "view=lit&props=none=bang-$n" | grep -v ": ok $"
done
