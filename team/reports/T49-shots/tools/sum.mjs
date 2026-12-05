import { readFileSync } from "node:fs";
for (const f of process.argv.slice(2)) {
  const t = readFileSync(f, "utf8"); const i = t.indexOf("{");
  let r; try { r = JSON.parse(t.slice(i)); } catch (e) { console.log(f, "BAD", t.slice(0, 400)); continue; }
  console.log(`${r.label}: load ${r.loadMs} ms, links total ${r.totalLinks}, up to first frame ${r.linksUpToFirstFrame}, AFTER first frame ${r.afterFirstFrame}, walked ${r.walked} m, maxGap ${r.maxFrameGapMs}`);
  const skip = /^(CUSTOM\w*|SPECULARTERM|LIGHT\d|DIRLIGHT\d|HEMILIGHT\d|NORMAL|NUM_SAMPLES|UV1|IMAGEPROCESSINGPOSTPROCESS|MAINUV1|DIFFUSEDIRECTUV|PREPASS\w*|SCENE_MRT_COUNT|ALPHAFRESNEL|SHADOWPCF\d|SHADOWMEDIUMQUALITY\d|SHADOWLOWQUALITY\d|WEBGL2|EMISSIVEDIRECTUV|SHADOW\d|SHADOWS|FOG|SEETHROUGH|NEARSHADOW)$/;
  for (const a of r.after) { const [h, rest = ""] = a.split(" ", 2) && [a.slice(0, a.indexOf(" ")), a.slice(a.indexOf(" ") + 1)]; const [defs, stack = ""] = rest.split(" @ "); const d = defs.split(","); console.log("   ", h, "defs:", d.filter((x) => !skip.test(x)).join(","), "| has:", d.filter((x) => /^(SHADOWS|FOG|SEETHROUGH|NEARSHADOW|INSTANCES)$/.test(x)).join(","), "|", stack.split(" < ").slice(0, 6).join(" < ").slice(0, 400)); }
  for (const s of r.samples) console.log("   @", s.at, s.stats);
  for (const l of r.logs) if (!/vite|Babylon.js v/.test(l)) console.log("   log", l);
}
