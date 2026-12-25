// T151: writes the 14 Dessert Town residents into public/stages/candy.json (hub.residents) from the hub's own landmarks (gates, the deck,
// the fountain, the cherry, the lift), then checks every route / spot with hubPlan.js hubRouteProblems and prints an ASCII map per tier.
//   node team/reports/T151-shots/tools/make-residents.mjs [--write] [--map]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { assembleHub, polar, hubResidentKeepOffs, hubRouteProblems, residentRoutePoints } from "../../../../src/world/dessert/hubPlan.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const FILE = path.join(ROOT, "public/stages/candy.json");
const json = JSON.parse(readFileSync(FILE, "utf8"));
delete json.hub.residents;
const base = assembleHub(json), hub = base.hub;
const r2 = (v) => Math.round(v * 100) / 100;
const P = (r, b) => { const p = polar(r, b); return [r2(p.x), r2(p.z)]; };
const yawDeg = (from, to) => r2((Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI);
const gate = (id) => hub.gates.find((g) => g.id === id);
// a spot beside a gate: `side` m to the gate's LEFT as she walks up (the name sign stands on the right), `back` m in from the arch
const besideGate = (id, side = 2.8, back = 1.0) => {
  const g = gate(id), u = polar(1, g.bearing), l = { x: u.z, z: -u.x }; // l = her right (the sign's side)
  return [r2(g.x - l.x * side - u.x * back), r2(g.z - l.z * side - u.z * back)];
};
const inward = (id, at) => { const g = gate(id), u = polar(1, g.bearing); return [r2(at[0] - u.x * 5), r2(at[1] - u.z * 5)]; };
const loop = (rIn, rOut, b0, b1, step = 13) => { // a racetrack: out along rIn from b0 to b1, back along rOut
  const n = Math.max(1, Math.round(Math.abs(b1 - b0) / step)), a = [], c = [];
  for (let i = 0; i <= n; i++) { const b = b0 + ((b1 - b0) * i) / n; a.push(P(rIn, b)); c.unshift(P(rOut, b)); }
  return [...a, ...c];
};
const rotate = (pts, k) => [...pts.slice(k), ...pts.slice(0, k)];
const withPause = (pts, idx, s) => pts.map((q, i) => (idx.includes(i) ? [...q, s] : q));

// --- Tier 1 (y 0) ---
const F = hub.props.fountain;
const baker = P(22.9, 21);
const table = [...P(21.25, 24), r2(90 - 24)]; // long side along the ring (local z = radial: obox yaw = 90 deg - bearing)
const sadAt = (() => { const q = polar(4.7, 118); return [r2(F.x + q.x), r2(F.z + q.z)]; })();
const kids = withPause(loop(21.9, 23.8, 122, 148), [0, 3], 1.2);
const g1 = [3.9, -27.0];
const g2 = besideGate("S2");
const m1 = withPause(loop(21.8, 23.6, -78, -24), [0, 5], 2.0);
// --- Tier 2 (y 12) ---
const D = hub.deck, n = D.frame.n, lat = D.frame.lat;
const g3 = [r2(D.top.x + n.x * 2.6 + lat.x * 3.4), r2(D.top.z + n.z * 2.6 + lat.z * 3.4)]; // (clear of the gumdrop tower, seen from the deck)
const g4 = besideGate("S3");
const m2 = withPause(loop(16.9, 18.1, 52, 128, 12.7), [0, 7], 2.0);
// --- Tier 3 (y 28) ---
const gp = hub.lift.gangplank;
const elder = [2.05, -1.95];
const g5 = P(10.0, -40);

const residents = [
  { id: "baker", type: "baker", tier: 1, spot: baker, yaw: yawDeg(baker, P(30, 19)), watch: 4, table },
  { id: "guard-1", type: "guard", tier: 1, variant: 0, spot: g1, yaw: 180, watch: 5 },
  { id: "guard-2", type: "guard", tier: 1, variant: 1, spot: g2, yaw: yawDeg(g2, inward("S2", g2)), watch: 4 },
  { id: "messenger-1", type: "messenger", tier: 1, variant: 0, speed: 0.85, route: m1 },
  { id: "child-1", type: "child", tier: 1, variant: 0, speed: 0.9, route: kids },
  { id: "child-2", type: "child", tier: 1, variant: 1, speed: 0.9, route: rotate(kids, Math.floor(kids.length / 2)) },
  { id: "child-3", type: "child", tier: 1, variant: 2, spot: P(23.7, 15.2), yaw: yawDeg(P(23.7, 15.2), baker), watch: 3 },
  { id: "child-4", type: "child", tier: 1, variant: 3, spot: sadAt, face: [r2(F.x), r2(F.z)], mood: "sad", watch: 2.5 },
  { id: "guard-3", type: "guard", tier: 2, variant: 2, spot: g3, yaw: yawDeg(g3, [stageT2().x, stageT2().z]), watch: 5 },
  { id: "guard-4", type: "guard", tier: 2, variant: 3, spot: g4, yaw: yawDeg(g4, inward("S3", g4)), watch: 4 },
  { id: "messenger-2", type: "messenger", tier: 2, variant: 1, speed: 0.8, route: m2 },
  { id: "elder", type: "elder", tier: 3, spot: elder, yaw: yawDeg(elder, [gp.x0, gp.z]), watch: 5 },
  { id: "guard-5", type: "guard", tier: 3, variant: 4, spot: g5, yaw: yawDeg(g5, [gp.x0, gp.z]), watch: 4 },
];
function stageT2() { return base.spawns.t2; }

json.hub.residents = residents;
const stage = assembleHub(json);
let bad = 0;
for (const def of stage.hub.residents) {
  const probs = hubRouteProblems(def, hubResidentKeepOffs(stage, def.tier));
  if (probs.length) { bad += probs.length; console.log(probs.join("\n")); }
}
console.log(bad ? `${bad} problems` : "all routes clear");
if (process.argv.includes("--map")) {
  for (const tier of [1, 2, 3]) {
    const R = { 1: 31, 2: 20, 3: 12.5 }[tier], s = tier === 1 ? 1 : 0.5;
    const keep = hubResidentKeepOffs(stage, tier);
    const rows = [];
    for (let z = R; z >= -R; z -= s) {
      let row = "";
      for (let x = -R; x <= R; x += s) {
        const q = [x, z];
        let ch = " ";
        const ks = keep.filter((k) => k.dist(q) <= 0);
        if (ks.some((k) => k.kind === "edge")) ch = ".";
        else if (ks.some((k) => k.kind === "solid")) ch = "#";
        else if (ks.length) ch = "~";
        for (const def of stage.hub.residents.filter((d) => d.tier === tier)) {
          const pts = residentRoutePoints(def.route, 0.5);
          if (pts.some((p) => Math.abs(p[0] - x) < s / 2 && Math.abs(p[1] - z) < s / 2)) ch = def.type[0].toUpperCase();
        }
        row += ch;
      }
      rows.push(row);
    }
    console.log(`--- tier ${tier} (north up, ${s} m per char) ---\n` + rows.join("\n"));
  }
}
if (process.argv.includes("--write")) { // text insertion: the rest of the file keeps its hand layout (one resident per line, before "killY")
  let txt = readFileSync(FILE, "utf8").replace(/\n    "residents": \[[\s\S]*?\n    \],/, "");
  const lines = residents.map((r) => "      " + JSON.stringify(r).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/,(?=[-\d])/g, ", ").replace(/\],\[/g, "], [").replace(/^\{/, "{ ").replace(/\}$/, " }"));
  txt = txt.replace(/\n    "killY"/, `\n    "residents": [\n${lines.join(",\n")}\n    ],\n    "killY"`);
  JSON.parse(txt);
  writeFileSync(FILE, txt);
  console.log("wrote", FILE);
}
