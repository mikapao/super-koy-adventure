# T158d: writes a bangs table (screen coords: x = viewer-right; stored as model x = -screen x) into src/actors/boss/puppuppingGeo.js BANGS.
# usage: python3 set-bangs.py bangs-final.json
import re, json, sys
P=json.load(open(sys.argv[1]))
p='/home/paohaus/Projects/super-koy-adventure/src/actors/boss/puppuppingGeo.js'; s=open(p).read()
def m(pts): return "[" + ", ".join(f"[{round(-x,4)+0:g}, {y:g}]" for x,y in pts) + "]"
def t(pt): return f"[{round(-pt[0],4)+0:g}, {pt[1]:g}]"
def arr(a): return "[" + ", ".join(f"{x:g}" for x in a) + "]"
def lay(name, L, top):
  gr = (f" groove: {arr(L['groove'])}," if 'groove' in L else "") + (f" shade: {arr(L['shade'])}," if 'shade' in L else "") + (f" lipB: {L['lipB']:g}," if 'lipB' in L else "")
  return f"""  {name}: {{ top: {L.get('top',top)}, edge: -0.012,{gr}
    A: {m(L['A'])},
    B: {m(L['B'])}, tip: {t(L['tip'])},
    th: {arr(L['th'])}, lift: {arr(L['lift'])} }},"""
new=lay('violet',P['violet'],8)+"\n"+lay('magenta',P['magenta'],6)+"\n};"
s2=re.sub(r"  violet: \{ top: \d.*?\n\};", new, s, flags=re.S)
open(p,'w').write(s2)
