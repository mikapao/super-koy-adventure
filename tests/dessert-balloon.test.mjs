// T154: the giant cotton-candy hot air balloon on the Dessert Town hub's Tier 3 (owner 2026-12-25).
//   - hubPlan.js balloonPlan (candy.json hub.balloon): the spot (clear of the cherry, the elder, the lift / gangplank, the S5 gate and its
//     sign, the key pedestal, the rim lamps, the Tier 3 residents and Koy's walks), the colliders (the basket wall with its door, the pegs, the
//     mooring ropes), atBalloon;
//   - balloonGeo.js: sizes, triangles, the basket's foot on the tier top, the floor 0.025 m proud, ropes that join their pegs / rim / mouth ring,
//     the sway (the rope feet stay in the rim, the basket never moves);
//   - the real collision world: she walks in through the door, stands inside, the wall and the ropes hold, nothing at all before step 5;
//   - balloon.js / hubGeo.js in Babylon's NullEngine: 3 meshes (3 draw calls), ONE new material (matDessertCotton), the hub's opaque / glaze
//     materials shared, hidden until setBalloon(true), the sway moves only the envelope, disposed with the look;
//   - progress.js dessertBalloonShown, main.js wiring (applyBalloon, the interact, the banner), the dev panel, the T142 audit tags.
// Run: node --test tests/dessert-balloon.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, balloonPlan, atBalloon, BALLOON, HUB_DEFAULTS, polyEdgeDist, polar, hubResidentDefs, residentRoutePoints } from "../src/world/dessert/hubPlan.js";
import { basketGeometry, envelopeGeometry, balloonGeometry, balloonSway, swayPoint, envelopeProfile, BALLOON_COLOURS } from "../src/world/dessert/balloonGeo.js";
import { PALETTE, TRACE } from "../src/world/dessert/kit.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createProgress, setDessertStory, getDessertStory, resetDessert, dessertBalloonShown } from "../src/logic/progress.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const cfg = JSON.parse(read("../src/config.json"));
const PR = cfg.player.radius, DT = 1 / 60;
const json = JSON.parse(read("../public/stages/candy.json"));
const stage = assembleHub(json), hub = stage.hub, b = hub.balloon, T3 = hub.tiers[3], K = BALLOON.basket;
const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const box = (P) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i + c]); mx[c] = Math.max(mx[c], P[i + c]); } return { mn, mx }; };
// the round footprint of every balloon collider: { x, z, r } (an obox by its half diagonal)
const reach = (p) => (p.type === "disc" ? p.r : Math.hypot(p.w, p.d) / 2);

test("plan: candy.json hub.balloon = the defaults; on the Tier 3 top, the door toward the elder / gangplank, 15 wall boxes + 3 pegs + 6 rope boxes", () => {
  assert.deepEqual(json.hub.balloon, HUB_DEFAULTS.balloon);
  assert.ok(b && b.y === T3.top, "on the Tier 3 top");
  assert.equal(b.segs.length, K.n - K.gap);
  const tags = (t) => b.pieces.filter((p) => p.tag === t).length;
  assert.deepEqual([tags("balloon-wall"), tags("balloon-peg"), tags("balloon-rope")], [15, 3, 6]);
  for (const p of b.pieces) {
    assert.ok(p.y - p.h / 2 >= T3.top - 1e-9 && p.y + p.h / 2 <= T3.top + K.h + 1e-9, `${p.tag} stands on the tier, no higher than the rim`);
    assert.ok(polyEdgeDist(T3, p.x, p.z) < -1.2, `${p.tag} (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) >= 1.2 m in from the rim`);
  }
  const toElder = Math.atan2(-1.95 - b.z, 2.05 - b.x) * 180 / Math.PI, toPlank = Math.atan2(hub.lift.gangplank.z - b.z, hub.lift.gangplank.x0 - b.x) * 180 / Math.PI;
  for (const t of [toElder, toPlank]) assert.ok(Math.abs(((t - b.door) % 360 + 540) % 360 - 180) < 30, `the door (${b.door}) opens toward ${t.toFixed(0)}`);
  assert.equal(balloonPlan({ ...HUB_DEFAULTS, balloon: null }), null, "no hub.balloon: no balloon");
  // atBalloon: inside, next to it, not far away, not from Tier 2 under it
  assert.ok(atBalloon(b, { x: b.x, y: b.y, z: b.z }) && atBalloon(b, { x: b.x + 2.2, y: b.y, z: b.z }));
  assert.ok(!atBalloon(b, { x: b.x + 3.5, y: b.y, z: b.z }) && !atBalloon(b, { x: b.x, y: hub.tiers[2].top, z: b.z }) && !atBalloon(null, { x: 0, y: 0, z: 0 }));
});

test("spot: clear of the cherry, the elder, guard-5, the lift / gangplank / t3 landing, the S5 gate + its sign, the key pedestal, the rim lamps and Koy's walks", () => {
  const foot = b.roC; // the basket's drawn outer reach (apothem)
  const outer = Math.max(...b.pieces.map((p) => dist(p, b) + reach(p))); // every collider
  const ch = hub.cherry;
  assert.ok(dist(b, ch) - ch.r - outer >= 3, `cherry ${(dist(b, ch) - ch.r - outer).toFixed(2)} m`);
  const defs = hubResidentDefs(hub.H).filter((d) => d.tier === 3);
  for (const d of defs) for (const q of residentRoutePoints(d.route)) assert.ok(Math.hypot(q[0] - b.x, q[1] - b.z) - outer >= 4, `${d.id} ${(Math.hypot(q[0] - b.x, q[1] - b.z) - outer).toFixed(2)} m`);
  const gp = hub.lift.gangplank, t3 = stage.spawns.t3;
  assert.ok(gp.x0 - (b.x + outer) >= 8 && dist(b, t3) - outer >= 8, "the gangplank and its landing far east");
  assert.ok(hub.lift.shaft.x0 - (b.x + outer) >= 10, "the lift shaft");
  const S5 = hub.gates.find((g) => g.id === "S5"), sign = hub.signs.find((s) => s.gate === "S5");
  assert.ok(dist(b, S5) - outer >= 8 && dist(b, S5.spawn) - outer >= 8 && dist(b, sign) - outer >= 8, "the S5 gate, its spawn and sign");
  for (const pd of hub.pedestals.filter((q) => q.y === T3.top)) assert.ok(dist(b, pd) - pd.r - outer >= 3, `pedestal ${pd.id}`);
  // Koy's walks on Tier 3: gangplank end -> the elder -> round the cherry -> the S5 gate, and to the key pedestal: >= 1 m off every collider
  const segDist = (p, a, c) => { const dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
  const elder = defs.find((d) => d.id === "elder").route.points[0], ringPts = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const u = polar(ch.r + 1.2, a); return { x: ch.x + u.x, z: ch.z + u.z }; });
  const walks = [[{ x: gp.x0, z: gp.z }, elder], [elder, ringPts[6]], ...ringPts.map((p, i) => [p, ringPts[(i + 1) % 8]]), [ringPts[2], S5.spawn], [ringPts[3], hub.pedestals.find((q) => q.id === "T3")]];
  for (const [p, q] of walks) for (const pc of b.pieces) assert.ok(segDist(pc, p, q) - reach(pc) >= 1, `walk (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) -> (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) passes ${segDist(pc, p, q).toFixed(2)} m from a ${pc.tag}`);
  assert.ok(foot > 1.3 && foot < 1.6);
});

test("geometry: <= 4,000 triangles; the envelope 9-11 m tall and 7-9 m wide (giant next to Koy, 1.2 m), the basket 2.6-3.2 m across with a ~1.1 m wall", async () => {
  TRACE.on = true; let g; try { g = balloonGeometry(b); } finally { TRACE.on = false; } // (the part trace: the floor's triangles)
  assert.ok(g.tris <= 4000, `${g.tris} triangles`);
  assert.equal(Object.values(g.counts).reduce((a, c) => a + c, 0), g.tris);
  for (const part of ["balloonBasket", "balloonGlaze", "balloonFloor", "balloonBerry", "balloonLeaf", "balloonMoor", "balloonPeg", "balloonEnvelope", "balloonRig"]) assert.ok(g.counts[part] > 0, part);
  // the envelope (the skin alone: its profile) and with its tufts (the bounding box)
  const E = BALLOON.envelope, eb = box(g.envelope.positions);
  assert.ok(E.h >= 9 && E.h <= 11 && 2 * E.R >= 7 && 2 * E.R <= 9, "the skin's numbers");
  const w = Math.max(eb.mx[0] - eb.mn[0], eb.mx[2] - eb.mn[2]), hTop = eb.mx[1] - (E.mouthY - K.h);
  assert.ok(w >= 7 && w <= 9.2, `envelope width ${w.toFixed(2)} m`);
  assert.ok(hTop >= 9 && hTop <= 11.2, `envelope height ${hTop.toFixed(2)} m (mouth to top, wisps included)`);
  assert.ok(Math.abs(envelopeProfile(0).r - E.mouthR) < 1e-9 && Math.abs(envelopeProfile(0.5).r - E.R) < 1e-9 && envelopeProfile(1).r < 1e-9, "onion profile: the mouth, the widest ring, the crown");
  for (let k = 0; k < 10; k++) assert.ok(envelopeProfile(k / 20).r < envelopeProfile((k + 1) / 20).r, "wider up to the widest ring");
  const across = 2 * b.roC / Math.cos(Math.PI / K.n);
  assert.ok(across >= 2.6 && across <= 3.2, `basket ${across.toFixed(2)} m across`);
  assert.ok(K.h >= 1.0 && K.h <= 1.2, "the wall: she sees out over it (1.2 m tall)");
  // the basket's foot on the tier top (sunk a little), its floor 0.025 m proud (she stands on the tier top: the T142 standing rule)
  const bb = box(g.basket.positions);
  assert.ok(Math.abs(bb.mn[1] - (T3.top - K.sink)) < 1e-6 && K.sink <= 0.03, "the foot");
  const floorY = []; for (let t = 0; t < g.basket.indices.length / 3; t++) if (g.basket.trace && g.basket.trace[t] === "balloonFloor") floorY.push(g.basket.positions[g.basket.indices[t * 3] * 3 + 1]);
  assert.ok(K.floor > 0.004 && K.floor <= 0.031, "floor over the tier top: no z-fight, within the standing rule");
  assert.ok(floorY.length > 15 && Math.abs(Math.max(...floorY) - (T3.top + K.floor)) < 1e-9, "the drawn floor top");
  const gb = box(g.glaze.positions);
  assert.ok(gb.mx[1] <= T3.top + K.h + BALLOON.berries.lift + BALLOON.berries.r * 1.2 + 0.01, "the berries sit on the rim");
  // the colours: the basket from the kit palette; the envelope pastel blue with lilac / pink
  for (const k of ["crust", "crustD", "floor", "glaze", "glazeD", "leaf", "moor"]) assert.ok(PALETTE[BALLOON_COLOURS[k]], `${k} is a palette colour`);
  const C = g.envelope.colors; let blue = 0, warm = 0;
  for (let i = 0; i < C.length; i += 4) { if (C[i + 2] > C[i] + 0.15) blue++; if (C[i] > 0.85 && C[i + 2] > 0.85) warm++; }
  assert.ok(blue > C.length / 4 * 0.3 && warm > 20, `pastel blue (${blue}) with lilac / pink swirl (${warm})`);
});

test("ropes join: mooring ropes from inside the wall to the peg knobs, load ropes from inside the rim to the mouth ring; the sway keeps the rope feet in the rim and never moves the basket", () => {
  const ri = K.ri / Math.cos(Math.PI / K.n), yG = T3.top + K.h - K.glazeH;
  for (const [i, m] of b.moors.entries()) {
    const ra = dist({ x: m.a[0], z: m.a[2] }, b), pg = b.pegs[i];
    assert.ok(ra > ri && ra < K.ro && m.a[1] < yG && m.a[1] > T3.top + K.crust, `mooring rope ${i}: its end is inside the cheesecake wall`);
    assert.ok(Math.hypot(m.b[0] - pg.knob.x, m.b[1] - pg.knob.y, m.b[2] - pg.knob.z) < 1e-9, "its other end in the peg's knob");
    assert.ok(pg.knob.y - BALLOON.moor.knobR * 0.8 < pg.top + 1e-9, "the knob sits on the peg");
  }
  // the load ropes (pivot frame: y 0 = the rim top)
  const E = BALLOON.envelope, y0 = E.mouthY - K.h, rimR = (K.ri + K.ro) / 2;
  for (const f of b.ropeFeet) { const r = dist({ x: f[0], z: f[2] }, b); assert.ok(r > ri && r < K.ro && f[1] < T3.top + K.h && f[1] > yG - 0.01, "a load rope's foot in the rim"); }
  assert.ok(Math.abs(envelopeProfile(0).r - E.mouthR) < 1e-9 && y0 > 2, "the ring at the mouth, over her head when she stands in the basket");
  // the sway: 60 s sampled
  let maxRot = 0, maxMove = 0;
  for (let t = 0; t <= 60; t += 0.25) {
    const s = balloonSway(t);
    maxRot = Math.max(maxRot, Math.abs(s.rx), Math.abs(s.rz));
    for (const rel of BALLOON.ropes.at) {
      const u = polar(rimR, b.door + rel), p = [u.x, -BALLOON.ropes.sink, u.z], q = swayPoint(p, s);
      const r = Math.hypot(q[0], q[2]);
      assert.ok(q[1] < 0 && q[1] > -K.glazeH - 0.05 && r > ri && r < K.ro, `t ${t}: a rope foot stays in the rim (${q.map((v) => v.toFixed(3))})`);
      maxMove = Math.max(maxMove, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
    }
  }
  assert.ok(maxRot <= BALLOON.sway.deg * Math.PI / 180 + 1e-9 && BALLOON.sway.deg <= 2 && BALLOON.sway.tx >= 6 && BALLOON.sway.tz >= 6, "calm and slow");
  assert.ok(maxMove < 0.04, `rope feet move ${maxMove.toFixed(3)} m at most`);
  const top = swayPoint([0, 12, 0], balloonSway(BALLOON.sway.tx / 4));
  assert.ok(Math.hypot(top[0], top[2]) > 0.1, "the crown does sway");
  // the basket is plain geometry: the same every build (no time in it)
  assert.deepEqual(basketGeometry(b).geo.positions, basketGeometry(b).geo.positions);
  assert.ok(envelopeGeometry(b.door).tris > 1000);
});

// walks the real controller on the real collision world toward the waypoints; returns the end position (stops after `maxT` s)
function walk(world, start, wps, maxT = 6) {
  const ctrl = createController(cfg);
  const pos = { x: start.x, y: start.y + 0.02, z: start.z };
  let t = 0;
  for (const wp of wps) {
    while (Math.hypot(wp.x - pos.x, wp.z - pos.z) > 0.25 && t < maxT) {
      const dx = wp.x - pos.x, dz = wp.z - pos.z, d = Math.hypot(dx, dz), g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: dx / d, moveY: dz / d, jumpPressed: false, jumpHeld: false, sprint: false }, DT, g);
      world.move(pos, out.vx, out.vy, out.vz, DT);
      t += DT;
    }
  }
  return pos;
}
test("collision: she walks in through the door and stands inside on the tier top; the wall holds from inside and outside; a mooring rope blocks; before step 5 nothing", () => {
  const withB = createWorld({ player: cfg.player, pieces: stage.pieces.concat(b.pieces), movers: [hub.lift.mover] });
  const without = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [hub.lift.mover] });
  const at = (deg, r) => { const u = polar(r, deg); return { x: b.x + u.x, y: T3.top, z: b.z + u.z }; };
  const centre = { x: b.x, y: T3.top, z: b.z };
  // in through the door
  const inside = walk(withB, at(b.door, 3.4), [at(b.door, 1.6), centre], 8);
  assert.ok(dist(inside, b) < 0.3 && Math.abs(inside.y - T3.top) < 1e-6, `she walks in (${dist(inside, b).toFixed(2)} m from the middle, feet ${inside.y.toFixed(3)})`);
  assert.ok(withB.groundedAt(inside) && Math.abs(withB.groundHeight(b.x, b.z, T3.top + 0.5) - T3.top) < 1e-6, "she stands on the tier top in the basket");
  // the wall from inside: toward the back she stops at the wall
  const back = walk(withB, centre, [at(b.door + 180, 3.0)], 4);
  assert.ok(dist(back, b) < K.ri + 0.02 && Math.abs(back.y - T3.top) < 1e-6, `the back wall holds from inside (${dist(back, b).toFixed(2)} m)`);
  for (const rel of [60, 120, -120, -60]) { const p = walk(withB, centre, [at(b.door + rel, 3.0)], 4); assert.ok(dist(p, b) < K.ri + 0.02, `the wall at ${rel} holds (${dist(p, b).toFixed(2)})`); }
  // from outside at the side: she stops outside the crust
  const side = walk(withB, at(b.door + 90, 3.2), [centre], 4);
  assert.ok(dist(side, b) > b.roC + PR - 0.05, `the side wall holds from outside (${dist(side, b).toFixed(2)} m)`);
  // a mooring rope: walking across it (beside the basket, round it) she is stopped
  const m = b.moors[1], rm = (b.roC + BALLOON.moor.out) / 2, u = polar(rm, m.bearing), tng = polar(1.2, m.bearing + 90);
  const from = { x: b.x + u.x - tng.x, y: T3.top, z: b.z + u.z - tng.z }, to = { x: b.x + u.x + tng.x, z: b.z + u.z + tng.z };
  const across = walk(withB, from, [to], 3);
  assert.ok(dist(across, to) > 1.0, `the rope blocks (${dist(across, to).toFixed(2)} m short)`);
  // before step 5: no colliders at all (the same walks go straight through)
  const ghost = walk(without, at(b.door + 90, 3.2), [centre], 4);
  assert.ok(dist(ghost, b) < 0.3, "no wall before step 5");
  assert.ok(dist(walk(without, from, [to], 3), to) < 0.3, "no rope before step 5");
});

test("decor: no Tier 3 floor bit under the basket or its pegs / ropes, no rim lamp under a peg (they are there before step 5 too)", async () => {
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  const t3 = g.bits.filter((q) => Math.abs(q.y - T3.top) < 0.5);
  assert.ok(t3.length > 50, `${t3.length} Tier 3 bits`);
  for (const q of t3) {
    assert.ok(dist(q, b) > b.roC + 0.15 + q.r - 1e-6, `a ${q.kind} at (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) under the basket`);
    for (const pc of b.pieces) if (pc.type === "disc") assert.ok(dist(q, pc) > pc.r + q.r - 1e-6, `a ${q.kind} under a peg`);
  }
  for (const L of g.lamps) { for (const pg of b.pegs) assert.ok(dist(L, pg) > 0.5, "a lamp under a peg"); assert.ok(dist(L, b) > b.roC + 1, "a lamp under the basket"); }
});

test("progress: the balloon from step 5 only; the fresh start (resetDessert) removes it", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(dessertBalloonShown), [false, false, false, false, false, true]);
  assert.equal(dessertBalloonShown(undefined), false);
  const p = createProgress(null);
  setDessertStory(p, 5);
  assert.ok(dessertBalloonShown(getDessertStory(p)));
  resetDessert(p);
  assert.ok(!dessertBalloonShown(getDessertStory(p)) && getDessertStory(p) === 0);
});

if (!globalThis.document) globalThis.document = { body: { style: {} } };
test("NullEngine: 3 meshes (3 draw calls) on the hub's opaque / glaze materials + ONE new matDessertCotton (never cloned), hidden until setBalloon(true), the sway moves only the envelope, disposed", async () => {
  const env = await loadMikoyEnv();
  const { buildHubLook } = await import("../src/world/dessert/hubGeo.js");
  const scene = new env.Scene(new env.NullEngine());
  const look = buildHubLook(scene, stage);
  const names = ["dessert-balloon-basket", "dessert-balloon-glaze", "dessert-balloon-envelope"], M = names.map((n) => scene.getMeshByName(n));
  assert.ok(M.every(Boolean) && names.every((n) => scene.meshes.filter((m) => m.name === n).length === 1), "3 meshes, once each");
  assert.equal(look.balloonMeshes.length, 3);
  assert.equal(M[0].material, scene.getMaterialByName("matDessertOpaque"), "the basket on the hub's opaque material");
  assert.equal(M[1].material, scene.getMaterialByName("matDessertGlaze"), "the glaze + berries on the hub's glaze material");
  assert.equal(M[2].material.name, "matDessertCotton");
  assert.equal(look.materials.length, 8, "the hub's own 8 (matDessertCotton apart: look.balloonMaterial)");
  assert.equal(look.balloonMaterial, M[2].material);
  const counts = {}; for (const m of scene.materials) counts[m.name] = (counts[m.name] || 0) + 1;
  assert.ok(Object.values(counts).every((n) => n === 1), `no material twice (no clones): ${JSON.stringify(counts)}`);
  assert.equal(scene.materials.length, 9, "one new material");
  assert.ok(M[2].material.diffuseTexture && M[2].material.bumpTexture && M[2].material.diffuseTexture.name === "dessertCottonTex", "the cotton-candy texture (cloudTex.js) + its bump");
  assert.ok(M.every((m) => !m.isEnabled(false)) && look.balloonOn() === false && look.balloonInfo().on === false, "hidden at load (no mesh drawn)");
  assert.ok(M[0].isWorldMatrixFrozen && M[1].isWorldMatrixFrozen && !M[2].isWorldMatrixFrozen && M[0].receiveShadows, "basket frozen + receives the near shadow");
  assert.ok(look.balloonTris <= 4000 && look.balloonTris === look.balloonInfo().tris);
  assert.equal(look.tris, look.hubTris + look.landTris + look.riverTris + look.skyTris, "the hub budgets do not count it");
  look.setBalloon(true);
  assert.ok(M.every((m) => m.isEnabled(false)) && look.balloonOn());
  look.setBalloon(false);
  assert.ok(M.every((m) => !m.isEnabled(false)) && !look.balloonOn(), "hidden again (dev Step 4 / fresh start)");
  // the sway (balloon.js update(t), which the look's frame loop calls with its clock): only the envelope moves
  const { buildBalloon } = await import("../src/world/dessert/balloon.js");
  const s2 = new env.Scene(new env.NullEngine()), { StandardMaterial } = await import("@babylonjs/core/Materials/standardMaterial.js");
  const bl = buildBalloon(s2, b, { opaque: new StandardMaterial("o", s2), glaze: new StandardMaterial("g", s2) });
  bl.setVisible(true);
  const [bk, gz, en] = bl.meshes, w0 = bk.getWorldMatrix().asArray().slice(), g0 = gz.getWorldMatrix().asArray().slice();
  const sw = [];
  for (const t of [0, 2.4, 5.1, 7.7]) { bl.update(t); sw.push([en.rotation.x, en.rotation.z, en.scaling.y]); const want = balloonSway(t); assert.ok(Math.abs(en.rotation.x - want.rx) < 1e-12 && Math.abs(en.rotation.z - want.rz) < 1e-12 && Math.abs(en.scaling.y - want.sy) < 1e-12, "the mesh follows balloonSway"); }
  assert.ok(new Set(sw.map((v) => v.join())).size === 4, "the envelope sways");
  assert.ok(en.position.x === b.pivot.x && en.position.y === b.pivot.y && en.position.z === b.pivot.z, "about the rim's centre");
  assert.deepEqual(bk.getWorldMatrix().asArray().slice(), w0, "the basket never moves"); assert.deepEqual(gz.getWorldMatrix().asArray().slice(), g0);
  bl.setVisible(false); const r0 = en.rotation.x; bl.update(3.3); assert.equal(en.rotation.x, r0, "hidden: no work");
  bl.dispose();
  look.dispose();
  assert.ok(!scene.getMeshByName("dessert-balloon-envelope") && !scene.materials.some((m) => m.name === "matDessertCotton") && !scene.textures.some((t) => /dessertCotton/.test(t.name)), "disposed with the look");
});

test("main.js wiring: applyBalloon at every hub load, under the scene's black screen and from the dev Step buttons; the interact = the coming-soon banner; the viewer; the dev panel's Step 5; the audit's tags", () => {
  const src = read("../src/main.js");
  const fn = src.slice(src.indexOf("function applyBalloon()"), src.indexOf("function updateBalloon()"));
  assert.ok(fn.includes("dessertBalloonShown(getDessertStory(progress))") && fn.includes("stage.look.setBalloon(on)"), "meshes follow the step");
  assert.ok(fn.includes("stage.pieces.concat(stage.hub.balloon.pieces)") && fn.includes("movers: [stage.hub.lift.mover]"), "the world rebuilt with the colliders (the lift stays its mover)");
  assert.ok(/applyRiverClean\(getDessertRiverClean\(progress\)\); applyBalloon\(\);/.test(src), "at every hub load (also after a fresh start)");
  assert.ok(src.includes("setDessertStory(progress, route.next); applyBalloon();"), "under the scene's black screen (storyNext)");
  assert.ok(/onDessertStory: \(n\) => \{ const v = setDessertStory\(progress, n\); applyBalloon\(\);/.test(src), "the dev Step buttons, live");
  const up = src.slice(src.indexOf("function updateBalloon()"), src.indexOf("// T137e: the hub gate of a spoke finished"));
  assert.ok(up.includes("atBalloon(b, pos)") && up.includes("takeInteractPress()") && up.includes("showBanner(BALLOON_SOON)") && up.includes("stage.balloonOn"), "the interact near the basket shows the banner");
  assert.match(src, /const BALLOON_SOON = "[^"]*segera hadir!";/);
  assert.ok(src.includes("!updateSlideTop() && !updateBalloon() && !updateHubGate()"), "in the interact chain");
  assert.ok(src.includes('get("model") === "balloon") return balloonViewer();'), "the ?model=balloon viewer");
  assert.ok(read("../src/ui/devpanel.js").includes("for (let n = 0; n <= 5; n++)"), "dev Step 0..5");
  const audit = read("../team/reports/T142-shots/tools/audit.mjs");
  assert.ok(audit.includes('"balloonEnvelope", "balloonRig"') && audit.includes("stage.pieces.concat(hub.balloon.pieces)"), "the audit draws it (envelope + rig hover-tagged) with its colliders");
  const hg = read("../src/world/dessert/hubGeo.js");
  assert.ok(hg.includes("hub.pieces || []).concat(hub.balloon.keepOff)"), "the Tier 3 floor bits keep off the basket");
});
