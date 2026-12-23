// T138: dumps the S3 layout (top view) for layout.py: ribbons, beat pieces, movers (t = 0), rollers, cupcakes, plaza, tunnel, signs, gems,
// and the approved map's own polyline (team/plans/dessert-spoke-maps.html walk(), SPOKES[2]) to compare with.
// Run from the repo root: node team/reports/T138-shots/tools/layout.mjs > /tmp/ska/s3-layout.json && python3 team/reports/T138-shots/tools/layout.py /tmp/ska/s3-layout.json out.png
import { readFileSync } from "node:fs";
import { assembleStage } from "../../../../src/world/assemble.js";
import { createRibbon, ribbonPointAt } from "../../../../src/world/ribbon.js";
import { platformAt } from "../../../../src/logic/movers.js";
const json = JSON.parse(readFileSync("public/stages/candy-s3.json", "utf8"));
const st = assembleStage(json);
const html = readFileSync("team/plans/dessert-spoke-maps.html", "utf8");
const src = html.slice(html.indexOf("const SPOKES = ["), html.indexOf("const esc ="));
const SPOKES = new Function(src + "; return SPOKES;")();
const wsrc = html.slice(html.indexOf("function walk(sp)"), html.indexOf("function drops(W)"));
const walk = new Function(wsrc + "; return walk;")();
const W = walk(SPOKES[2]);
const ribbons = st.pieces.filter((p) => p.type === "ribbon").map((p) => { const g = createRibbon(p); const L = [], R = []; for (let s = 0; s <= g.length + 1e-6; s += 0.5) { const q = ribbonPointAt(g, Math.min(s, g.length)); L.push([q.x - q.tz * g.hw, q.z + q.tx * g.hw]); R.push([q.x + q.tz * g.hw, q.z - q.tx * g.hw]); } return { poly: [...L, ...R.reverse()], y: p.elev[0], side: !!p.side }; });
const solids = st.pieces.filter((p) => p.type !== "ribbon").map((p) => p.type === "disc" ? { disc: [p.x, p.z, p.r], y: p.y + p.h / 2, tag: p.cliff || (p.sign ? "sign" : p.wall ? "wall" : "") } : { box: [p.x, p.z, p.w, p.d, p.yaw || 0], y: p.y + p.h / 2, tag: p.cliff || (p.sign ? "sign" : p.wall ? "wall" : "") });
const movers = st.movers.map((m) => { const p = platformAt(m, 0); return { box: [p.x, p.z, m.w, m.d, m.yaw || 0], y: p.y, look: m.look }; });
const rollers = (st.rollers || []).map((r) => [[r.from.x, r.from.z], [r.to.x, r.to.z]]);
const C = json.cliffs;
process.stdout.write(JSON.stringify({ ribbons, solids, movers, rollers, cupcakes: C.cupcakes, plaza: C.plaza, tunnel: C.tunnel.pts.map((p) => [p[0], p[2]]), cut: C.tunnel.cut.pts.map((p) => [p[0], p[2]]), swirl: C.swirl,
  signs: json.signs.map((s) => [s.x, s.z]), gems: json.gems.map((g) => [g.x, g.z]), rail: st.rail.map((p) => [p.x, p.z]), map: W.pts.map((p) => [p.x, p.z]), cps: st.checkpoints.map((c) => [c.x, c.z]), goal: [st.goal.x, st.goal.z] }));
