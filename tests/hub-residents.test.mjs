// T151: the Dessert Town residents in the hub (public/stages/candy.json hub.residents, src/world/dessert/hubPlan.js hubResidentDefs /
// hubResidentKeepOffs / hubRouteProblems, src/world/dessert/hubResidents.js, the standing-spot / turn-rate options of src/logic/npcPatrol.js,
// public/story/candy-<who>[-n].txt): the owner's 13 (1 baker T1; guards 2 T1 / 2 T2 / 1 T3; messengers 1 T1 + 1 T2; 1 elder T3; 4 macaron
// children T1) with colour variants, routes clear of the rides / gates / signs / fountain / bridge, standing spots, yield + solid, talk scripts,
// the main.js wiring, and the Babylon build (draw calls, triangles, materials, off-screen freeze).
// Run: node --test tests/hub-residents.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { assembleHub, hubResidentKeepOffs, hubRouteProblems, hubResidentDefs, residentRoutePoints, RESIDENT_CLEAR, HUB_DEFAULTS } from "../src/world/dessert/hubPlan.js";
import { RESIDENT_TYPES, residentVariantCount, residentGeometry } from "../src/world/dessert/residentGeo.js";
import { NPC, createPatrol, stepPatrol, pushOut, angleDiff } from "../src/logic/npcPatrol.js";
import { parseCast, parseScript } from "../src/logic/story.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const json = JSON.parse(read("../public/stages/candy.json"));
const stage = assembleHub(json);
const hub = stage.hub, defs = hub.residents;
const keep = { 1: hubResidentKeepOffs(stage, 1), 2: hubResidentKeepOffs(stage, 2), 3: hubResidentKeepOffs(stage, 3) };
const DT = 1 / 30;
const SPEAKER = { baker: "baker", guard: "mallow_guard", messenger: "messenger", elder: "candy_elder", child: "candy_girl" };
const count = (type, tier) => defs.filter((d) => d.type === type && (tier === undefined || d.tier === tier)).length;

test("candy.json: the owner's 13 residents (1 baker T1; guards 2 T1 / 2 T2 / 1 T3; messengers 1 T1 + 1 T2; 1 elder T3; 4 children T1)", () => {
  assert.equal(defs.length, 13);
  assert.equal(count("baker", 1), 1); assert.equal(count("baker"), 1);
  assert.deepEqual([count("guard", 1), count("guard", 2), count("guard", 3), count("guard")], [2, 2, 1, 5]);
  assert.deepEqual([count("messenger", 1), count("messenger", 2), count("messenger")], [1, 1, 2]);
  assert.equal(count("elder", 3), 1); assert.equal(count("elder"), 1);
  assert.equal(count("child", 1), 4); assert.equal(count("child"), 4);
  assert.equal(new Set(defs.map((d) => d.id)).size, 13, "ids are unique");
  for (const d of defs) {
    assert.ok(RESIDENT_TYPES.includes(d.type), d.id);
    assert.equal(d.y, { 1: 0, 2: 12, 3: 28 }[d.tier], `${d.id} stands on its tier's floor`);
    assert.ok(Number.isInteger(d.variant) && d.variant >= 0 && d.variant < residentVariantCount(d.type), `${d.id} variant ${d.variant}`);
  }
  // repeated types look a little different: every guard, child and messenger wears its own colour variant
  for (const t of ["guard", "child", "messenger"]) { const v = defs.filter((d) => d.type === t).map((d) => d.variant); assert.equal(new Set(v).size, v.length, `${t} variants ${v}`); }
  // the baker has his baking table; the sad child is by the fountain; the elder by the cherry; a guard at the bridge end and one by a gate
  const baker = defs.find((d) => d.type === "baker");
  assert.ok(baker.table && baker.stand, "the baker stands at a baking table");
  const F = hub.props.fountain, p0 = (d) => d.route.points[0];
  assert.ok(Math.hypot(p0(baker).x - F.x, p0(baker).z - F.z) < 9, "the baker is near the fountain");
  const sad = defs.find((d) => d.mood === "sad");
  assert.ok(sad && sad.type === "child" && Math.hypot(p0(sad).x - F.x, p0(sad).z - F.z) < F.basinR + 2, "a sad child stands by the fountain");
  const elder = defs.find((d) => d.type === "elder"), ch = hub.cherry;
  assert.ok(Math.hypot(p0(elder).x - ch.x, p0(elder).z - ch.z) < ch.r + 2, "the elder stands by the giant cherry");
  const bridgeGuard = defs.find((d) => d.type === "guard" && d.tier === 1 && Math.abs(p0(d).z + 27) < 3 && Math.abs(p0(d).x) < 6);
  assert.ok(bridgeGuard, "a guard at the end of the entry bridge");
  for (const tier of [1, 2]) {
    const gates = hub.gates.filter((g) => g.tier === tier);
    assert.ok(defs.some((d) => d.type === "guard" && d.tier === tier && gates.some((g) => Math.hypot(p0(d).x - g.x, p0(d).z - g.z) < 4)), `a guard beside a Tier ${tier} gate`);
  }
  // 4 walkers (the messengers and two children playing tag), the others stand
  assert.deepEqual(defs.filter((d) => !d.stand).map((d) => d.type).sort(), ["child", "child", "messenger", "messenger"]);
  for (const d of defs.filter((q) => !q.stand)) assert.ok(d.route.speed >= 0.5 && d.route.speed <= 1.0, `${d.id}: calm speed ${d.route.speed}`);
});

test("routes and spots clear of the rides, gates, signs, fountain, bridge and walls (hubRouteProblems, every 0.25 m)", () => {
  for (const d of defs) assert.deepEqual(hubRouteProblems(d, keep[d.tier]), [], d.id);
});

test("hubRouteProblems really sees the keep-offs: a spot on the bridge deck, a gate trigger, the drum step, the fountain, the slide canopy, the lift door, the gangplank, a sign, off the edge", () => {
  const spot = (tier, x, z) => hubResidentDefs({ ...HUB_DEFAULTS, residents: [{ id: "x", type: "guard", tier, spot: [x, z] }] })[0];
  const bad = (tier, x, z, what) => { const p = hubRouteProblems(spot(tier, x, z), keep[tier]); assert.ok(p.some((m) => m.includes(what)), `${what}: ${p.join(" | ") || "none"}`); };
  bad(1, 0, -27.5, "bridge mouth lane");
  bad(1, 0, -40, "bridge");
  const g1 = hub.gates[0], u = { x: Math.sin(g1.goal.yaw), z: Math.cos(g1.goal.yaw) };
  bad(1, g1.x - u.x * 0.6, g1.z - u.z * 0.6, "gate S1 trigger");
  bad(1, hub.drum.stepA.x + 0.3, hub.drum.stepA.z, "drum step");
  bad(1, hub.props.fountain.x - 3.5, hub.props.fountain.z, "fountain");
  bad(2, hub.slide.canopy.x, hub.slide.canopy.z, "slide canopy");
  bad(2, hub.lift.x, hub.lift.shaft.z0 - 0.8, "lift door");
  bad(3, hub.lift.gangplank.x0 + 0.5, hub.lift.gangplank.z, "gangplank");
  bad(1, hub.signs[0].x + 0.5, hub.signs[0].z, "sign hub-s1");
  bad(1, 29.3, 0, "edge");
  // a walking loop needs the bigger clearance (1 m) from a solid: a loop brushing a lollipop trunk is reported
  const t = hub.props.trees[2];
  const loop = hubResidentDefs({ ...HUB_DEFAULTS, residents: [{ id: "w", type: "child", tier: 1, speed: 0.8, route: [[t.x - 1.0, t.z - 3], [t.x - 1.0, t.z + 3], [t.x - 3, t.z]] }] })[0];
  assert.ok(hubRouteProblems(loop, keep[1]).some((m) => m.includes("lollipop")));
  assert.equal(RESIDENT_CLEAR.walk, 1.0);
});

test("residents keep apart: every walker's loop >= 1.2 m from every other resident's spot or loop (the two children share one loop, half a lap apart)", () => {
  const pts = Object.fromEntries(defs.map((d) => [d.id, residentRoutePoints(d.route, 0.25)]));
  const gap = (a, b) => { let m = Infinity; for (const p of pts[a]) for (const q of pts[b]) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
  const tag = ["child-1", "child-2"];
  for (let i = 0; i < defs.length; i++) for (let k = i + 1; k < defs.length; k++) {
    const a = defs[i], b = defs[k];
    if (a.tier !== b.tier) continue;
    if (tag.includes(a.id) && tag.includes(b.id)) continue;
    const need = a.stand && b.stand ? 1.5 : 1.2;
    assert.ok(gap(a.id, b.id) >= need, `${a.id} / ${b.id}: ${gap(a.id, b.id).toFixed(2)} m`);
  }
  // the tag pair: same loop, same speed, starting half a lap apart: they never come closer than 1.5 m in 3 minutes
  const A = defs.find((d) => d.id === tag[0]), B = defs.find((d) => d.id === tag[1]);
  assert.deepEqual(A.route.points.map((p) => [p.x, p.z]).sort(), B.route.points.map((p) => [p.x, p.z]).sort(), "one shared loop");
  const sa = createPatrol(A.route), sb = createPatrol(B.route);
  let min = Infinity;
  for (let t = 0; t < 180; t += DT) { stepPatrol(sa, A.route, DT); stepPatrol(sb, B.route, DT); min = Math.min(min, Math.hypot(sa.x - sb.x, sa.z - sb.z)); }
  assert.ok(min >= 1.5, `closest ${min.toFixed(2)} m`); // (one waits at a corner, the other catches up a little)
  assert.ok(sa.laps >= 2 && sb.laps >= 2, `laps ${sa.laps} / ${sb.laps}`);
});

test("walkers: three minutes on their loops, moving, never leaving the loop line (<= 0.45 m: a turn cuts the corner a little, inside the 1 m clearance), turning at <= their turn rate; standing residents never move", () => {
  for (const d of defs) {
    const s = createPatrol(d.route), pts = residentRoutePoints(d.route, 0.1);
    let off = 0, maxTurn = 0, walked = 0, prevYaw = s.yaw;
    for (let t = 0; t < 180; t += DT) {
      const x0 = s.x, z0 = s.z;
      stepPatrol(s, d.route, DT);
      walked += Math.hypot(s.x - x0, s.z - z0);
      maxTurn = Math.max(maxTurn, Math.abs(angleDiff(prevYaw, s.yaw)) / DT); prevYaw = s.yaw;
      off = Math.max(off, Math.min(...pts.map((p) => Math.hypot(p[0] - s.x, p[1] - s.z))));
    }
    assert.ok(maxTurn <= d.route.turnRate + 1e-6, `${d.id}: turned ${maxTurn.toFixed(2)} rad/s`);
    if (d.stand) { assert.equal(walked, 0, d.id); assert.ok(Math.abs(angleDiff(s.yaw, d.route.yaw)) < 1e-9, `${d.id} faces its way`); }
    else { assert.ok(walked > 60, `${d.id}: walked ${walked.toFixed(1)} m`); assert.ok(off <= 0.45, `${d.id}: ${off.toFixed(2)} m off its loop`); assert.ok(s.laps >= 1, d.id); }
  }
});

test("npcPatrol options: a one-point route stands, watches Mikoy within `watch` m and turns back; turnRate slows the turns; the village default is unchanged", () => {
  const route = { id: "s", speed: 0, closed: true, points: [{ x: 0, z: 0 }], yaw: Math.PI, watch: 4, turnRate: 2.5 };
  const s = createPatrol(route);
  assert.equal(s.yaw, wrapPi(Math.PI));
  for (let t = 0; t < 2; t += DT) stepPatrol(s, route, DT, { player: { x: 3, z: 0 } });
  assert.ok(Math.abs(angleDiff(s.yaw, Math.PI / 2)) < 1e-6 && s.x === 0 && s.z === 0 && s.state === "idle", `looks at her (yaw ${s.yaw})`);
  for (let t = 0; t < 2; t += DT) stepPatrol(s, route, DT, { player: { x: 9, z: 0 } });
  assert.ok(Math.abs(angleDiff(s.yaw, Math.PI)) < 1e-6, "back to its own way when she is out of range");
  const one = createPatrol(route); stepPatrol(one, route, 0.1, { player: { x: 3, z: 0 } });
  assert.ok(Math.abs(angleDiff(Math.PI, one.yaw) - 0.25 * Math.sign(angleDiff(Math.PI, one.yaw))) < 1e-9 || Math.abs(Math.abs(angleDiff(Math.PI, one.yaw)) - 0.25) < 1e-9, "turnRate 2.5 rad/s");
  // talk on a standing resident: faces her, state talk
  const tk = createPatrol(route); for (let t = 0; t < 2; t += DT) stepPatrol(tk, route, DT, { player: { x: 0, z: 3 }, talk: true });
  assert.ok(Math.abs(angleDiff(tk.yaw, 0)) < 1e-6 && tk.state === "talk");
  // a village-style route (no turnRate) still turns at NPC.turnRate (5 rad/s)
  const v = { id: "v", speed: 1, closed: true, points: [{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: -10, z: 10 }] };
  const sv = createPatrol(v); sv.yaw = Math.PI; const y0 = sv.yaw; stepPatrol(sv, v, 0.05);
  assert.ok(Math.abs(Math.abs(angleDiff(y0, sv.yaw)) - NPC.turnRate * 0.05) < 1e-9);
});
function wrapPi(a) { const t = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return t > Math.PI ? t - 2 * Math.PI : t; }

test("yield + solid: a walker stops for Mikoy in its way and goes on when she leaves; she is pushed out of a resident's own circle (pushOut per-circle r) and the table", () => {
  const d = defs.find((q) => q.id === "messenger-1"), s = createPatrol(d.route);
  for (let t = 0; t < 3; t += DT) stepPatrol(s, d.route, DT);
  const ahead = { x: s.x + Math.sin(s.yaw) * 0.9, z: s.z + Math.cos(s.yaw) * 0.9 };
  for (let t = 0; t < 1; t += DT) stepPatrol(s, d.route, DT, { player: ahead, pr: 0.3 });
  assert.ok(s.speed === 0 && s.yielding, "stops");
  assert.ok(Math.hypot(ahead.x - s.x, ahead.z - s.z) > 0.3 + 0.3, "never walks into her");
  for (let t = 0; t < 2; t += DT) stepPatrol(s, d.route, DT, { player: { x: 100, z: 100 } });
  assert.ok(s.speed > 0.5, "walks on");
  const pos = { x: 0.1, z: 0 };
  assert.ok(pushOut(pos, 0.3, [{ x: 0, z: 0, r: 0.36 }]));
  assert.ok(Math.abs(Math.hypot(pos.x, pos.z) - 0.66) < 1e-9, "per-circle r");
  const pv = { x: 0.1, z: 0 }; pushOut(pv, 0.3, [{ x: 0, z: 0 }]); // a village item (no r): NPC.radius
  assert.ok(Math.abs(Math.hypot(pv.x, pv.z) - (NPC.radius + 0.3)) < 1e-9);
});

test("talk scripts: public/story/candy-<id>.txt (+ T152 candy-<id>-step1..3) for every resident, parses with the cast, the type's speaker, 1-4 short lines; cast names from the sheets", () => {
  const dir = new URL("../public/story/", import.meta.url);
  const cast = parseCast(readFileSync(new URL("cast.txt", dir), "utf8"));
  assert.deepEqual(cast.errors, []);
  const names = { baker: "Gingerbread Baker", mallow_guard: "Marshmallow Guard", candy_elder: "Wafer Elder", candy_girl: "Macaron Child", messenger: "Frosting Messenger" };
  for (const [k, n] of Object.entries(names)) assert.equal(cast.cast[k] && cast.cast[k].name, n, k);
  for (const d of defs) {
    assert.equal(d.script, `candy-${d.id}`);
    // T152: + the per-step talks (steps 0-3: candy-<id>-step1..3, except the step whose talk is that resident's story scene)
    const steps = ["step1", "step2", "step3"].filter((v) => !(d.id === "guard-3" && v === "step2") && !(d.id === "elder" && v === "step3"));
    for (const name of [d.script, ...steps.map((v) => `${d.script}-${v}`)]) {
      const file = new URL(`${name}.txt`, dir);
      assert.ok(existsSync(file), name);
      const res = parseScript(readFileSync(file, "utf8"), cast.cast);
      assert.deepEqual(res.errors, [], name);
      const says = res.steps.filter((s) => s.type === "say");
      assert.ok(says.length >= 1 && says.length <= 4, name);
      assert.equal(says[0].who, SPEAKER[d.type], `${name}: the resident speaks first`);
      for (const sy of says) { assert.ok([SPEAKER[d.type], "mikha"].includes(sy.who), `${name}: ${sy.who}`); assert.ok(sy.text.length <= 140, `${name}: ${sy.text.length} chars`); }
    }
  }
  // the intro keeps working with the renamed cast
  const intro = parseScript(readFileSync(new URL("candy-intro.txt", dir), "utf8"), cast.cast);
  assert.deepEqual(intro.errors, []);
});

test("main.js wiring: built for the hub before the shader warm-up (lazy chunk), collision with the residents on her floor, talk, a hub gate / sign / slide wins over a resident", () => {
  const src = read("../src/main.js");
  const build = src.indexOf('await import("./world/dessert/hubResidents.js")'), warm = src.indexOf("const warm = await warmShaders(scene, { shadows: nearShadows, samples })");
  assert.ok(build > 0 && warm > build, "residents built before warmShaders");
  assert.ok(/villagers = createHubResidents\(scene, stage\.hub\.residents\)/.test(src));
  assert.ok(src.includes("pushOut(pos, P.radius, villagers.solid ? villagers.solid(pos.y) : villagers.list)"));
  assert.ok(src.includes('stage.kind === "hub" && (hubGateAt(stage.hub.gates, pos) || (signList && nearestSign(signList, pos)) || atSlideTop(stage.hub, pos))) return false'));
  assert.ok(!/^import .*hubResidents/m.test(src), "not in the main bundle (dynamic import)");
  assert.ok(/if \(villagers\) \{ villagers\.dispose\(\); villagers = null; \}/.test(src), "disposed with the stage");
});

test("Babylon: 5 skinned groups + 1 table + 1 blob mesh (7 draw calls, <= 8), <= 17,500 triangles, one new material (matResidentBlob) besides matResident, no clones; floors, talk range, collision, off-screen freeze", async () => {
  const env = await loadMikoyEnv();
  const { createHubResidents, tableGeometry, tableCircles } = await import("../src/world/dessert/hubResidents.js");
  const { UniversalCamera } = await import("@babylonjs/core/Cameras/universalCamera.js");
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const m0 = scene.materials.length, t0 = scene.textures.length, me0 = scene.meshes.length;
  const R = createHubResidents(scene, defs);
  assert.equal(R.list.length, 13);
  assert.equal(R.draws, 7);
  assert.equal(scene.meshes.length - me0, 7, "7 meshes");
  const modelTris = defs.reduce((n, d) => n + residentGeometry(d.type, { variant: d.variant }).tris, 0);
  assert.ok(R.tris <= 17500 && R.tris >= modelTris, `${R.tris} tris (models ${modelTris})`);
  assert.deepEqual(scene.materials.slice(m0).map((m) => m.name).filter((n) => n !== "default material").sort(), ["matResident", "matResidentBlob"]); // (Babylon's own lazy default material aside)
  assert.equal(scene.textures.length - t0, 1, "one texture (the atlas)");
  for (const m of scene.meshes.slice(me0)) assert.ok(["matResident", "matResidentBlob"].includes(m.material.name), m.name);
  const stats = R.stats();
  assert.deepEqual(Object.fromEntries(Object.entries(stats.types).map(([t, g]) => [t, g.copies])), { baker: 1, guard: 5, messenger: 2, elder: 1, child: 4 });
  assert.equal(stats.types.guard.bones, 45);
  // floors: every resident at its tier's height; the talk button only for a resident on her floor
  for (const v of R.list) assert.equal(v.y, defs.find((d) => d.id === v.id).y);
  const elder = R.list.findIndex((v) => v.type === "elder"), e = R.list[elder];
  assert.equal(R.nearest({ x: e.x + 1.5, y: 28, z: e.z }).index, elder);
  assert.equal(R.nearest({ x: e.x + 1.5, y: 12, z: e.z }), null, "not from the tier below");
  assert.equal(R.nearest({ x: e.x + 3, y: 28, z: e.z }), null, "talk range 2.2 m");
  // collision: the residents on her floor and the baker's table
  assert.ok(R.solid(28).some((c) => c === e) && !R.solid(0).includes(e));
  const bk = defs.find((d) => d.type === "baker");
  const tc = tableCircles(bk.table);
  assert.ok(tc.length >= 2 && R.solid(0).some((c) => Math.abs(c.x - tc[0].x) < 1e-9 && c.r === tc[0].r));
  const p = { x: bk.table.x, z: bk.table.z }; pushOut(p, 0.3, R.solid(0));
  assert.ok(Math.hypot(p.x - bk.table.x, p.z - bk.table.z) > 0.3, "pushed off the table");
  // the table: grounded, Babylon winding (cross of the drawn order opposite the stored normal), small
  const tg = tableGeometry(bk.table, 0);
  let minY = Infinity; for (let i = 1; i < tg.positions.length; i += 3) minY = Math.min(minY, tg.positions[i]);
  assert.ok(Math.abs(minY) < 1e-9 && tg.tris <= 150, `table minY ${minY}, ${tg.tris} tris`);
  for (let t = 0; t < tg.indices.length / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => tg.indices[t * 3 + j]), P = (i) => [tg.positions[i * 3], tg.positions[i * 3 + 1], tg.positions[i * 3 + 2]];
    const A = P(a), B = P(b), C = P(c), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    assert.ok(n[0] * tg.normals[a * 3] + n[1] * tg.normals[a * 3 + 1] + n[2] * tg.normals[a * 3 + 2] < 0, `table triangle ${t}`);
  }
  // update: walkers move; a camera looking at Tier 3 only draws the elder / guard groups and freezes the rest
  const cam = new UniversalCamera("cam", new env.Vector3(8, 31, -8), scene);
  cam.setTarget(new env.Vector3(1.5, 28.5, -1)); scene.activeCamera = cam;
  scene.setTransformMatrix(cam.getViewMatrix(), cam.getProjectionMatrix());
  const w0 = R.list.filter((v) => !v.stand).map((v) => [v.x, v.z]);
  for (let k = 0; k < 90; k++) R.update(1 / 30, { player: { x: 100, y: 0, z: 100 }, talkIndex: -1, pr: 0.3 });
  const w1 = R.list.filter((v) => !v.stand).map((v) => [v.x, v.z]);
  assert.ok(w1.every((q, i) => Math.hypot(q[0] - w0[i][0], q[1] - w0[i][1]) > 1), "the walkers walk (also off screen)");
  const st = R.stats();
  assert.ok(st.types.elder.drawn && !st.types.baker.drawn && !st.types.child.drawn && !st.types.messenger.drawn, JSON.stringify(st.types));
  assert.ok(R.list.find((v) => v.type === "elder").visible && !R.list.find((v) => v.type === "baker").visible);
  // talk: the elder faces her, then walks back to its own way when the dialog closes
  R.startTalk(elder);
  for (let k = 0; k < 60; k++) R.update(1 / 30, { player: { x: e.x + 1.5, y: 28, z: e.z }, talkIndex: elder, pr: 0.3 });
  assert.equal(R.list[elder].state, "talk");
  assert.ok(Math.abs(angleDiff(R.list[elder].yaw, Math.PI / 2)) < 1e-6, "faces her");
  R.dispose();
  assert.equal(scene.meshes.length, me0, "disposed");
  engine.dispose();
});

test("every hub spawn (portal, t2, t3, gate1..5) keeps >= 1.5 m from every resident's spot / loop on its floor (she never arrives inside one)", () => {
  for (const [name, sp] of Object.entries(stage.spawns)) {
    for (const d of defs.filter((q) => Math.abs(q.y - sp.y) < 1)) {
      const m = Math.min(...residentRoutePoints(d.route, 0.25).map((p) => Math.hypot(p[0] - sp.x, p[1] - sp.z)));
      assert.ok(m >= 1.5, `${name} / ${d.id}: ${m.toFixed(2)} m`);
    }
  }
});
