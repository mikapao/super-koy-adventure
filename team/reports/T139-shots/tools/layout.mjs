// T139: dumps the S4 layout (top view) for layout.py: ribbons, beat pieces, movers (t = 0), pits, the courtyard, signs, gems, and the approved
// map's own polyline (team/plans/dessert-spoke-maps.html walk(), SPOKES[3]) to compare with.
// Run from the repo root: node team/reports/T139-shots/tools/layout.mjs > /tmp/ska/s4-layout.json && python3 team/reports/T139-shots/tools/layout.py /tmp/ska/s4-layout.json out.png
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createRibbon, ribbonPointAt } from "../../../../src/world/ribbon.js";
import { platformAt } from "../../../../src/logic/movers.js";
const json = JSON.parse(readFileSync("public/stages/candy-s4.json", "utf8"));
const st = assembleStage(json);
const html = readFileSync("team/plans/dessert-spoke-maps.html", "utf8");
const SPOKES = new Function(html.slice(html.indexOf("const SPOKES = ["), html.indexOf("const esc =")) + "; return SPOKES;")();
const walk = new Function(html.slice(html.indexOf("function walk(sp)"), html.indexOf("function drops(W)")) + "; return walk;")();
const W = walk(SPOKES[3]);
const ribbons = st.pieces.filter((p) => p.type === "ribbon").map((p) => { const g = createRibbon(p); const L = [], R = []; for (let s = 0; s <= g.length + 1e-6; s += 0.5) { const q = ribbonPointAt(g, Math.min(s, g.length)); L.push([q.x - q.tz * g.hw, q.z + q.tx * g.hw]); R.push([q.x + q.tz * g.hw, q.z - q.tx * g.hw]); } return { poly: [...L, ...R.reverse()], y: p.elev[0], choc: !!p.choc }; });
const tag = (p) => p.ruin || (p.sign ? "sign" : p.wall ? "wall" : "");
const solids = st.pieces.filter((p) => p.type !== "ribbon").map((p) => p.type === "disc" ? { disc: [p.x, p.z, p.r], y: p.y + p.h / 2, tag: tag(p) } : { box: [p.x, p.z, p.w, p.d, p.yaw || 0], y: p.y + p.h / 2, tag: tag(p) });
const movers = st.movers.map((m) => { const p = platformAt(m, 0); return { box: [p.x, p.z, m.w, m.d, m.yaw || 0], y: p.y, look: m.look }; });
const R = json.ruins;
process.stdout.write(JSON.stringify({ ribbons, solids, movers, pits: R.pits.map((p) => ({ pts: p.pts.map((q) => [q[0], q[2]]), hw: p.hw })), court: R.court.pts.map((q) => [q[0], q[2]]), courtHw: R.court.hw,
  signs: json.signs.map((s) => [s.x, s.z]), gems: json.gems.map((g) => [g.x, g.z]), rail: st.rail.map((p) => [p.x, p.z]), map: W.pts.map((p) => [p.x, p.z]), cps: st.checkpoints.map((c) => [c.x, c.z]), goal: [st.goal.x, st.goal.z] }));
