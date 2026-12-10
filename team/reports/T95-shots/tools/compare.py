# T95: compare-<type>.png = the reference sheet on top, the 8 viewer renders below (same order: front back left right / iso1 iso2 top bottom)
import sys
from PIL import Image
root = sys.argv[1]  # .../T95-shots
art = sys.argv[2]   # team/art
types = sys.argv[3].split(",") if len(sys.argv) > 3 else ["elder_man", "elder_woman", "adult_man", "adult_woman", "child"]
sheetName = {"elder_man": "npc-elder-man", "elder_woman": "npc-elder-woman", "adult_man": "npc-adult-man", "adult_woman": "npc-adult-woman", "child": "npc-child"}
order = ["front", "back", "left", "right", "iso1", "iso2", "top", "bottom"]
TW, TH = 288, 384
for t in types:
    sheet = Image.open(f"{art}/{sheetName[t]}.jpg").convert("RGB").resize((TW * 4, TW * 4), Image.LANCZOS)
    out = Image.new("RGB", (TW * 4, TW * 4 + TH * 2), (230, 230, 230))
    out.paste(sheet, (0, 0))
    for i, v in enumerate(order):
        im = Image.open(f"{root}/views/{t}-{v}.png").convert("RGB").resize((TW, TH), Image.LANCZOS)
        out.paste(im, ((i % 4) * TW, TW * 4 + (i // 4) * TH))
    out.save(f"{root}/compare-{t}.png")
