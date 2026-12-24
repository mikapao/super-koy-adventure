// T144: the shot views (the T143 hub views for the numbers + the cake wall / slide-top views).  node tools/views.mjs > tools/views.json
import { readFileSync } from "node:fs";
const P = (r, b, y) => { const a = (b * Math.PI) / 180; return [+(r * Math.cos(a)).toFixed(2), y, +(r * Math.sin(a)).toFixed(2)]; };
const t143 = JSON.parse(readFileSync(new URL("../../T143-shots/tools/views.json", import.meta.url), "utf8")).filter((v) => v.stage === "candy");
const v = (name, at, cam, look) => ({ stage: "candy", name, at, cam: [...cam, ...look] });
const start = [9, 12.3, -15.59];
const out = [...t143,
  v("t144-1-wall-courtyard", P(24, -100, 0.3), P(31, -110, 3.5), P(19, -92, 6)),
  v("t144-2-wall-close", P(20.0, -100, 0.3), P(23.0, -110, 1.7), P(19.6, -97, 1.7)),
  v("t144-3-column-close", P(12.3, -150, 12.3), P(15.6, -160, 13.8), P(11.6, -146, 13.8)),
  v("t144-4-slide-top-above", start, P(16, -80, 20), P(19.8, -60, 11.5)),
  v("t144-5-slide-top-side", start, P(28, -74, 12.6), P(20, -60, 11.4)),
  v("t144-6-slide-top-tier1", P(23, -52, 0.3), P(25.5, -48, 1.4), P(20, -60, 11)),
  v("t144-7-slide-start-koy", start, P(14, -80, 15.5), P(19.5, -60, 12)),
  v("t144-8-slide-mid-above", start, P(21.8, 4, 12.6), P(19.9, 22, 7)),
  v("t144-11-slide-top-close", start, P(23.2, -68, 14.2), P(19.9, -59, 11.8)),
  v("t144-9-slide-mid-side", start, P(26, -15, 10), P(20, 0, 8)),
  v("t144-10-runout", P(24, 105, 0.3), P(25.5, 105, 2.5), P(20.5, 85, 0.6)),
];
console.log(JSON.stringify(out, null, 1));
