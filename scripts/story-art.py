#!/usr/bin/env python3
# Linux / Ubuntu twin of scripts/story-art.ps1 (2026-12-11): makes the 1920-wide web copies of the story pictures:
# public/keyarts/<name>.jpeg -> <name>-1920.jpg (originals are never touched). Run from the repo root:
#   python3 scripts/story-art.py          (add --force to remake copies that already exist)
# Every <name>.jpeg / .jpg / .png in public/keyarts that has no -1920 copy yet is converted (JPEG quality 82).
import sys
from pathlib import Path
from PIL import Image

force = "--force" in sys.argv
d = Path("public/keyarts")
for src in sorted(d.iterdir()):
    if src.suffix.lower() not in (".jpeg", ".jpg", ".png") or src.stem.endswith("-1920"):
        continue
    out = d / f"{src.stem}-1920.jpg"
    if out.exists() and not force:
        continue
    im = Image.open(src).convert("RGB")
    h = round(im.height * 1920 / im.width)
    im.resize((1920, h), Image.LANCZOS).save(out, "JPEG", quality=82, optimize=True)
    print("made", out)
