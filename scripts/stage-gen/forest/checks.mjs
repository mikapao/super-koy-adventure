import { readFileSync } from "node:fs";
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { assembleStage } = await import(P + "src/world/assemble.js");
const { createWorld } = await import(P + "src/world/collision.js");
const cfg = JSON.parse(readFileSync("E:/Dev/project-hq/super-koy-adventure/src/config.json", "utf8"));
const json = JSON.parse(readFileSync("E:/Dev/project-hq/super-koy-adventure/public/stages/forest.json", "utf8"));
const st = assembleStage(json);
const w = createWorld({ player: cfg.player, pieces: st.pieces, movers: st.movers });
let bad = 0;
for (const g of st.gems) { const h = w.groundHeight(g.x, g.z, g.y + 1); if (!(Math.abs(h - g.y) < 0.05)) { bad++; console.log("gem off ground", g, h); } }
console.log("gems", st.gems.length, "off ground", bad);
let onWalk = 0;
for (const a of json.animals) for (const [ox, oz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) { const h = w.groundHeight(a.x + ox, a.z + oz, a.y + 3); if (h !== -Infinity && h > a.y - 1.5) { onWalk++; console.log("animal near walkable", a, h); break; } }
console.log("animals", json.animals.length, "on/next to walkable", onWalk);
const pieces = {}; st.pieces.forEach((p) => { const k = p.type + (p.side ? ":side" : p.clearing ? ":clearing" : p.bridge ? ":bridge" : p.stone ? ":stone" : ""); pieces[k] = (pieces[k] || 0) + 1; });
console.log("pieces", JSON.stringify(pieces), "movers", st.movers.length, "rollers", st.rollers.length, "checkpoints", st.checkpoints.length, "killY", st.killY);
const types = {}; json.sections.forEach((s) => types[s.type] = (types[s.type] || 0) + 1); console.log("sections", json.sections.length, JSON.stringify(types));
const mv = st.movers.map((m) => m.yaw === undefined ? "axis" : "yaw " + m.yaw.toFixed(2)); console.log("mover yaws", mv.join(", "));
