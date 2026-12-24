// T143: writes the "naturalLight" block of the Dessert Town stage files (right after their "light" block; the rest of each file unchanged).
//   node set-natural.mjs     (the values below; a stage's own entry in PER_STAGE is merged over BASE)
// The spoke files are made by team/reports/T136..T140-shots/tools/make-sN.mjs: run this again after regenerating one.
import { readFileSync, writeFileSync } from "node:fs";
const BASE = {
  sunColor: "#FFE4C8", sunIntensity: 0.52,
  sky: "#F5ECFF", ground: "#FAD3B6", hemiIntensity: 0.42,
  rimDir: [0.35, -0.45, 0.82], rimColor: "#DCE3FF", rimIntensity: 0.16,
  selfLight: 0.78, dapple: false,
  shadow: { darkness: 0.62, quality: "high", size: 18, ahead: 3.5, decorCasters: 6, bias: 0.0015, normalBias: 0.025 },
};
const PER_STAGE = { candy: {}, "candy-s1": {}, "candy-s2": {}, "candy-s3": {}, "candy-s4": {}, "candy-s5": {} };
const fmt = (o) => JSON.stringify(o).replace(/":/g, "\": ").replace(/,"/g, ", \"").replace(/\{"/g, "{ \"").replace(/\}/g, " }").replace(/,(-?\d)/g, ", $1");
for (const [id, own] of Object.entries(PER_STAGE)) {
  const file = new URL(`../../../../public/stages/${id}.json`, import.meta.url);
  let s = readFileSync(file, "utf8");
  const block = { ...BASE, ...own, shadow: { ...BASE.shadow, ...(own.shadow || {}) } };
  s = s.replace(/\n\s*"naturalLight"\s*:\s*\{[^\n]*\},?(?=\n)/, ""); // the old block (one line)
  const m = /\n(\s*)"light"\s*:\s*\{[^{}]*\},/.exec(s);
  if (!m) throw new Error(`${id}: no light block`);
  s = s.slice(0, m.index + m[0].length) + `\n${m[1]}"naturalLight": ${fmt(block)},` + s.slice(m.index + m[0].length);
  JSON.parse(s);
  writeFileSync(file, s);
  console.log(id, "naturalLight set");
}
