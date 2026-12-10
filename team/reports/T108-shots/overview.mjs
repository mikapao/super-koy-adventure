// T108 pass 2: top-down overview of the assembled snow.json (rail coloured by section, checkpoints, start, goal, height in the legend) as an SVG,
// rendered to PNG with headless Chrome. Compare with team/plans/snow-mountain-sketch.png. CHROME=... TMPDIR=/tmp/ska node team/reports/T108-shots/overview.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { assembleStage } from "../../../src/world/assemble.js";
import { closestOnRail } from "../../../src/logic/rail.js";
const s = assembleStage(JSON.parse(readFileSync(new URL("../../../public/stages/snow.json", import.meta.url), "utf8")));
const R = s.rail.map((p) => [p.x, p.y || 0, p.z]);
const cuts = s.checkpoints.map((c) => closestOnRail(R, c).t);
const names = ["1 Frozen Lake", "2 Cliff Climb", "3 Sled Run", "4 Windy Bridges", "5 Ice Cave"], cols = ["#2f7fe0", "#555", "#18a070", "#d05a30", "#6a55d0"];
const xs = R.map((p) => p[0]), zs = R.map((p) => p[2]);
const x0 = Math.min(...xs) - 40, x1 = Math.max(...xs) + 40, z0 = Math.min(...zs) - 40, z1 = Math.max(...zs) + 40;
const W = 1400, k = W / (x1 - x0), H = Math.round((z1 - z0) * k);
const X = (x) => ((x - x0) * k).toFixed(1), Y = (z) => ((z1 - z) * k).toFixed(1);
let cum = 0, seg = 0, pts = [[]];
for (let i = 0; i < R.length; i++) {
  if (i) cum += Math.hypot(R[i][0] - R[i - 1][0], R[i][2] - R[i - 1][2]);
  const b = Math.min(4, cuts.filter((c) => cum >= c).length);
  if (!pts[b]) pts[b] = [];
  pts[b].push(`${X(R[i][0])},${Y(R[i][2])}`);
}
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 60}" viewBox="0 0 ${W} ${H + 60}"><rect width="100%" height="100%" fill="#f4f6fb"/>`;
pts.forEach((p, i) => { if (p) svg += `<polyline points="${p.join(" ")}" fill="none" stroke="${cols[i]}" stroke-width="5" stroke-linejoin="round"/>`; });
s.checkpoints.forEach((c, i) => { svg += `<circle cx="${X(c.x)}" cy="${Y(c.z)}" r="10" fill="#f0a020" stroke="#333"/><text x="${+X(c.x) + 14}" y="${+Y(c.z) - 8}" font-size="18">cp${i + 1} (y ${c.y.toFixed(0)} m)</text>`; });
svg += `<circle cx="${X(R[0][0])}" cy="${Y(R[0][2])}" r="10" fill="#333"/><text x="${+X(R[0][0]) + 14}" y="${+Y(R[0][2]) + 20}" font-size="18">start</text>`;
svg += `<rect x="${+X(s.goal.x) - 8}" y="${+Y(s.goal.z) - 8}" width="16" height="16" fill="#5040c0"/><text x="${+X(s.goal.x) + 14}" y="${+Y(s.goal.z) + 20}" font-size="18">goal</text>`;
names.forEach((n, i) => { svg += `<text x="20" y="${H + 20 + i * 0}" font-size="0"></text>`; });
svg += `<text x="20" y="${H + 30}" font-size="18" fill="#222">${names.map((n, i) => `<tspan fill="${cols[i]}">${n}</tspan>`).join("   ")}   |   north up, ${Math.round(x1 - x0)} x ${Math.round(z1 - z0)} m, heights 0 / +55 / -31 m</text></svg>`;
const out = new URL("./overview.svg", import.meta.url).pathname;
writeFileSync(out, svg);
execFileSync(process.env.CHROME, ["--headless=new", "--no-sandbox", `--user-data-dir=${process.env.TMPDIR}/ov`, `--screenshot=${out.replace(".svg", ".png")}`, `--window-size=${W},${H + 60}`, "file://" + out], { stdio: "ignore" });
console.log("ok", W, H);
