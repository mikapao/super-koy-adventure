# T124: reference sheet (top) over the wolf sheet (bottom), both 1344 x 756.
#   python3 team/reports/T124-shots/compare.py <sheet.png> <out.png>
import sys
from PIL import Image
ref = Image.open("team/art/ice-wolf-ref.jpg").convert("RGB")
me = Image.open(sys.argv[1]).convert("RGB").resize(ref.size)
out = Image.new("RGB", (ref.width, ref.height * 2 + 8), (60, 60, 60))
out.paste(ref, (0, 0)); out.paste(me, (0, ref.height + 8))
out.save(sys.argv[2])
