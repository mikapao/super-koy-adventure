// T161: Magic Puppupping's castle stage (public/stages/candy-castle.json, src/world/dessert/castlePlan.js + castleGeo.js + castle.js; design
// team/plans/castle-boss.md 1 + 2.1). Checks:
//   - the stage file: written by the generator from the current castlePlan.js (pieces, rail, arena, camera zones, seats), a raw-pieces rail
//     stage with every collider a barrier (the look draws everything), the hidden goal far under the theatre, two checkpoints, 15-25 gems;
//   - the arena entry: every field of T159's def (puppuppingBoss.js), its points on the round stage floor, the seats off it, the entrance = the
//     checkpoint 2 spot; the fight runs on it;
//   - the way in: the pier ribbon (closed sides), the walk length (about a minute), the dock / forecourt walls, the camera zones;
//   - the door: shut is solid, open leaves a 3.6 m way through, the key sequence (5 keys one by one, the events in order, a few seconds),
//     each key ends on its own plaque (the spoke colours), the leaves swing into the hallway;
//   - the cauldron's two looks; the geometry budgets; progress dessert.castleDoor; the Stages panel's Castle; the main.js wiring;
//   - the look in Babylon's NullEngine: its materials (never cloned), the door states, setClean, dispose.
// Run: node --test tests/castle-stage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as P from "../src/world/dessert/castlePlan.js";
import * as G from "../src/world/dessert/castleGeo.js";
import { createWorld } from "../src/world/collision.js";
import { createRibbon, ribbonLocal } from "../src/world/ribbon.js";
import { DEFAULT_PUPP_ARENA, createPuppBoss, startPuppBoss, updatePuppBoss } from "../src/logic/puppuppingBoss.js";
import { SPOKES } from "../src/logic/dessertKeys.js";
import { cameraZoneAt } from "../src/logic/camera.js";
import { createProgress, getCastleDoor, setCastleDoor, resetDessert, saveCheckpoint, loadCheckpoint, recordGems, bestGems, CASTLES } from "../src/logic/progress.js";
import { stageEntries, defaultEntry, CASTLE_ENTRY } from "../src/ui/title.js";
import { PALETTE } from "../src/world/dessert/kit.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const json = JSON.parse(read("../public/stages/candy-castle.json")), L = json.castle;
const cfg = JSON.parse(read("../src/config.json"));
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const round = (o) => JSON.parse(JSON.stringify(o));
const world = (open, extra = []) => createWorld({ player: cfg.player, pieces: json.pieces.concat(P.castleDoorPieces(L, open), extra), movers: [] });

test("the stage file: the generator's output from the current castlePlan.js, a raw-pieces rail stage, every collider a barrier", () => {
  assert.equal(json.id, P.CASTLE_STAGE);
  assert.ok(!json.sections && Array.isArray(json.pieces) && Array.isArray(json.rail), "raw pieces + rail (no sections)");
  assert.deepEqual(L, round(P.CASTLE_LAYOUT), "the layout block = CASTLE_LAYOUT (re-run make-castle.mjs after a change)");
  assert.deepEqual(json.pieces, round(P.castlePieces(L)));
  assert.deepEqual(json.rail, round(P.castleRail(L)));
  assert.deepEqual(json.arena, round(P.castleArena(L)));
  assert.deepEqual(json.cameraZones, round(P.castleCameraZones(L)));
  assert.deepEqual(json.seats, round(P.seatPlaces(L).places));
  assert.ok(json.pieces.every((p) => p.barrier === true), "the chunks draw nothing: castle.js draws it all");
  assert.equal(json.decor, false); assert.equal(json.enemyDensity, 0);
  assert.ok(json.goal.y <= -300 && json.goal.hidden === true, "the goal (stage.js needs one) is parked far under the theatre");
  assert.ok(json.killY > json.goal.y + 100 && json.killY < -5 && json.killY > L.cloudY, `killY ${json.killY}: well under the floor, over the clouds`);
  assert.deepEqual(json.returnTo, { stage: "candy", spawn: "t3" }, "the balloon's way home: Tier 3 of the hub");
  assert.equal(json.checkpoints.length, 2);
  assert.ok(json.gems.length >= 15 && json.gems.length <= 25, `${json.gems.length} gems`);
  assert.ok(json.naturalLight && json.light && Array.isArray(json.sky) && json.fog, "the light / sky / fog blocks");
});

test("the arena entry: every field of T159's def, its points on the stage floor, the seats off it, the entrance = checkpoint 2; the fight runs on it", () => {
  const A = json.arena;
  assert.deepEqual(Object.keys(A).sort(), Object.keys(DEFAULT_PUPP_ARENA).sort());
  assert.equal(A.stage.r, 8, "a round stage 16 m across");
  assert.ok(Math.abs(A.groundY - 2 * L.stage.step) < 1e-9, "groundY = the stage floor's top");
  const onStage = (p, m = 0.4) => Math.hypot(p.x - A.stage.x, p.z - A.stage.z) <= A.stage.r - m;
  for (const p of [A.home, A.float, ...A.slots3, ...A.slots4, ...A.puppets]) assert.ok(onStage(p), `(${p.x}, ${p.z}) on the stage floor`);
  assert.equal(A.slots3.length, 3); assert.equal(A.slots4.length, 4); assert.equal(A.puppets.length, 3); assert.equal(A.seats.length, 3);
  for (const s of A.seats) assert.ok(Math.hypot(s.x - A.stage.x, s.z - A.stage.z) > A.stage.r + L.stage.ring + 1, `seat (${s.x}, ${s.z}) off the stage`);
  assert.ok(A.home.z > A.stage.z && A.home.z < L.curtain.z, "home by the curtain (+z)");
  assert.ok(A.seats.every((s) => s.z < A.stage.z - A.stage.r), "the seats in front (-z)");
  assert.deepEqual(A.entrance, { x: json.checkpoints[1].x, z: json.checkpoints[1].z, heading: 0 }, "the entrance = checkpoint 2");
  // the 3 seats of the def are free places in the front row (no chair there; T162 seats the freed puppets)
  const { places, giant } = P.seatPlaces(L);
  for (const s of A.seats) assert.ok(places.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 1.2), "no audience chair on a giant's place");
  assert.equal(giant.length, 3);
  assert.ok(places.length >= 80, `${places.length} audience places for T162`);
  // the stage floor is solid where the fight happens, at groundY
  const W = world(true);
  for (const p of [A.home, ...A.slots4, ...A.puppets]) assert.ok(Math.abs(W.groundHeight(p.x, p.z, 2) - A.groundY) < 1e-6);
  const b = createPuppBoss(A, () => 0.37);
  startPuppBoss(b);
  for (let k = 0; k < 600; k++) updatePuppBoss(b, 1 / 30, { x: 0, y: A.groundY, z: -4 }, cfg.player.radius);
  assert.equal(b.phase, "act1", "the fight runs on the castle's def");
});

test("the way in: dock -> pier (closed sides) -> forecourt -> door -> hallway -> theatre; about a minute's walk; walls keep her on", () => {
  const pier = json.pieces.find((p) => p.castle === "pier"), rb = createRibbon(pier);
  assert.ok(pier.openStart && pier.openEnd && !(pier.openEdges || []).length, "the pier's sides are closed (walls); its ends open onto the dock / forecourt");
  assert.equal(pier.width, 4);
  assert.ok(rb.length > 100 && rb.length < 160, `pier ${rb.length.toFixed(1)} m`);
  let rail = 0; for (let i = 1; i < json.rail.length; i++) rail += Math.hypot(json.rail[i].x - json.rail[i - 1].x, json.rail[i].z - json.rail[i - 1].z);
  const walk = rail / cfg.player.walkSpeed + P.doorSeqLength();
  assert.ok(walk > 40 && walk < 80, `about a minute: ${walk.toFixed(0)} s (rail ${rail.toFixed(0)} m at ${cfg.player.walkSpeed} m/s + the door)`);
  const W = world(true);
  // nowhere off the dock, the forecourt or the pier but the open sky: walking out of them is blocked by the walls / the ribbon's sides
  const blocked = (from, to) => { const p = { ...from }; for (let k = 0; k < 240; k++) W.move(p, (to.x - from.x) / 2, 0, (to.z - from.z) / 2, 1 / 120); return p; };
  const D = L.dock, F = L.forecourt;
  for (const dir of [[1, 0], [-1, 0], [0, -1]]) { const p = blocked({ x: D.x, y: 0, z: D.z }, { x: D.x + dir[0] * 12, z: D.z + dir[1] * 12 }); assert.ok(Math.hypot(p.x - D.x, p.z - D.z) < D.r, `the dock's railing holds (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`); assert.ok(p.y > -0.01); }
  for (const dir of [[1, 0], [-1, 0]]) { const p = blocked({ x: 0, y: 0, z: -43 }, { x: dir[0] * 14, z: -43 }); assert.ok(Math.abs(p.x) < F.half, "the forecourt's balustrade holds"); }
  { const p = blocked({ x: 6, y: 0, z: -43 }, { x: 6, z: -55 }); assert.ok(p.z > F.z0, "its front wall holds beside the pier's opening"); }
  const q = rb.pts[Math.floor(rb.pts.length / 2)];
  for (const sx of [-1, 1]) { const p = blocked({ x: q.x, y: 0, z: q.z }, { x: q.x + sx * 10, z: q.z }), loc = ribbonLocal(rb, p.x, p.z); assert.ok(Math.abs(loc.t) <= rb.hw - cfg.player.radius + 1e-3 && p.y > -0.01, `the pier's sides hold (she slides along them, ${loc.t.toFixed(3)} m off the middle)`); }
  // every floor of the walk is at y 0 (the stage 2 x 0.14 m up); the checkpoints and the gems stand on it
  for (const c of json.checkpoints) assert.ok(Math.abs(W.groundHeight(c.x, c.z, 1)) < 1e-6);
  for (const g of json.gems) assert.ok(Math.abs(W.groundHeight(g.x, g.z, g.y + 1) - g.y) < 0.03, `gem (${g.x}, ${g.z})`);
  assert.ok(json.checkpoints[0].z < D.z + D.r && json.checkpoints[1].z > L.hall.z0 && json.checkpoints[1].z < L.seats.front - L.seats.rows * L.seats.rowD, "cp1 on the dock, cp2 at the theatre's entrance");
  assert.ok(Math.hypot(json.spawn.x - json.checkpoints[0].x, json.spawn.z - json.checkpoints[0].z) < 3, "Koy starts at checkpoint 1");
  // the camera zones: the door camera on the forecourt, the theatre camera in the hall (from the entrance on), the rail camera elsewhere
  const Z = json.cameraZones, at = (x, z) => (cameraZoneAt(Z, { x, y: 0, z }) || {}).id || null;
  assert.equal(at(0, P.doorFront(L).z), "door");
  assert.equal(at(json.checkpoints[1].x, json.checkpoints[1].z), "hall");
  assert.equal(at(0, 0), "hall");
  assert.equal(at(0, -30), null, "the hallway: the rail camera");
  assert.equal(at(0, -100), null, "the pier: the rail camera");
  // from the entrance the theatre camera stands in the hallway (behind her, under its vault) and looks in through the doorway
  const zc = Z.find((z) => z.id === "hall").camera;
  assert.ok(json.checkpoints[1].z - zc.distance > L.hallway.z0 && zc.height < L.entry.h - 1 && zc.height + 0.3 < 7, "the entrance camera fits the hallway");
});

test("the door: shut is solid, open leaves a 3.6 m way; the 5 keys fly in one by one (the events in order), a few seconds; each key ends on its plaque", () => {
  const front = P.doorFront(L);
  assert.ok(P.nearCastleDoor(L, front) && !P.nearCastleDoor(L, { x: 0, y: 0, z: front.z - 4 }), "the button's spot");
  const push = (W) => { const p = { x: 0.3, y: 0, z: front.z }; for (let k = 0; k < 600; k++) W.move(p, 0, 0, 4, 1 / 120); return p; };
  assert.ok(push(world(false)).z < L.door.z - 0.1, "shut: she stops in front of it");
  assert.ok(push(world(true)).z > L.hallway.z0 + 10, "open: she walks into the hallway");
  for (const x of [-1.4, 1.4]) { const W = world(true), p = { x, y: 0, z: front.z }; for (let k = 0; k < 600; k++) W.move(p, 0, 0, 4, 1 / 120); assert.ok(p.z > L.hallway.z0 + 10, `open: through at x ${x}`); }
  // the leaves swing IN (into the hallway) and lie inside their colliders there
  for (const sd of [-1, 1]) {
    const yaw = P.leafYaw(L, sd, 1), c = Math.cos(yaw), s = Math.sin(yaw), tip = { x: sd * L.door.hinge + (sd < 0 ? 1 : -1) * L.door.hinge * c, z: L.door.z - (sd < 0 ? 1 : -1) * L.door.hinge * s };
    assert.ok(tip.z > L.door.z + 1.9 && Math.abs(Math.abs(tip.x) - L.door.hinge) < 1e-6, `leaf ${sd}: its free end at (${tip.x.toFixed(2)}, ${tip.z.toFixed(2)}), inside`);
    const col = P.castleDoorPieces(L, true).find((p) => Math.sign(p.x) === sd);
    assert.ok(Math.abs(tip.x - col.x) <= col.w / 2 && Math.abs(tip.z - col.z) <= col.d / 2, "its collider covers it");
  }
  // the keyholes: one per spoke key (its colour), on the arch, left to right
  const H = P.keyholeSpots(L);
  assert.deepEqual(H.map((h) => h.colour), SPOKES.map((s) => s.color));
  assert.ok(H.every((h, i) => !i || h.x > H[i - 1].x) && H.every((h) => h.y > L.door.leafH && h.y < L.door.leafH + L.door.archR + L.door.surround), "an arc over the door");
  // the timeline
  const T = P.doorSeqLength();
  assert.ok(T > 4 && T < 9, `${T.toFixed(2)} s in all`);
  const ev = P.doorSeqEvents(-1, T + 1).map((e) => e.type + (e.i !== undefined ? e.i : ""));
  assert.equal(ev.length, 13, ev.join(" "));
  for (let i = 0; i < 5; i++) assert.ok(ev.indexOf(`keyOut${i}`) < ev.indexOf(`keyIn${i}`) && (!i || ev.indexOf(`keyOut${i - 1}`) < ev.indexOf(`keyOut${i}`)), `key ${i + 1}: out, then in`);
  assert.deepEqual(ev.filter((e) => /keyIn/.test(e)), ["keyIn0", "keyIn1", "keyIn2", "keyIn3", "keyIn4"], "the keys go in one by one, in order");
  assert.ok(ev.indexOf("keyIn4") < ev.indexOf("unlock") && ev.indexOf("unlock") < ev.indexOf("swing") && ev[ev.length - 1] === "done");
  let n = 0; for (let k = 0; k * 0.05 <= T + 0.1; k++) n += P.doorSeqEvents((k - 1) * 0.05, k * 0.05).length;
  assert.equal(n, ev.length, "stepping the clock gives every event once");
  const s0 = P.doorSeqAt(0), sm = P.doorSeqAt(1.8), sT = P.doorSeqAt(T);
  assert.ok(s0.keys.every((k) => k.phase === "wait") && s0.open === 0 && !s0.done);
  assert.ok(sm.keys.some((k) => k.phase === "fly") && sm.keys.some((k) => k.phase === "in") && sm.open === 0, "mid-way: keys flying, keys in, still shut");
  assert.ok(sT.done && sT.open === 1 && sT.glow === 1 && sT.keys.every((k) => k.turn === 1));
  for (const h of H) {
    const end = P.keyFlight({ x: 0, y: 1, z: front.z }, h, 1, 1);
    assert.ok(Math.abs(end.x - h.x) < 1e-9 && Math.abs(end.y - h.y) < 0.1 && end.z < h.z && end.z > h.z - 0.3 && Math.abs(end.spin) < 1e-9, `key ${h.n} docks on its plaque`);
    const mid = P.keyFlight({ x: 0, y: 1, z: front.z }, h, 0.5, 0);
    assert.ok(mid.y > Math.max(1, h.y) - 2.5 && mid.y < h.y + 2, "an arc up to it");
  }
});

test("the cauldron: two looks (polluted green-purple and bubbling, clean pink); the geometry within budget; every part named", () => {
  const dirty = G.cauldronLiquid(L, false), clean = G.cauldronLiquid(L, true);
  const cols = (g) => new Set(Array.from({ length: g.colors.length / 4 }, (_, i) => g.colors.slice(i * 4, i * 4 + 3).map((v) => v.toFixed(3)).join(",")));
  const has = (g, name) => cols(g).has(PALETTE[name].map((v) => v.toFixed(3)).join(","));
  assert.ok(has(dirty, "limeB") && has(dirty, "magB") && !has(dirty, "meadow"), "polluted: lime + magenta");
  assert.ok(has(clean, "meadow") && !has(clean, "limeB"), "clean: pink");
  const b0 = G.bubbleGeometry(L, 0), b1 = G.bubbleGeometry(L, 0.7);
  assert.equal(b0.positions.length, b1.positions.length, "the bubbles refill one buffer");
  assert.notDeepEqual(b0.positions, b1.positions, "they move");
  const g = G.castleGeometry(L);
  assert.ok(g.tris < 40000, `${g.tris} triangles`);
  for (const k of ["out", "floorOut", "glazeOut", "floorIn", "inner", "glow", "cloud", "beams"]) assert.ok(g[k].indices.length > 0, k);
  assert.ok(Object.keys(g.counts).length > 30, "named parts");
  // the stage floor: one pale colour (warning zones and a round shadow read on it), no texture
  const st = G.castleGeometry(L).floorIn;
  assert.equal(st.uvs, undefined, "the inside floors have no texture");
  // the smoke plan: never over the door
  const sp = G.castleSmokePlan(L);
  assert.ok(sp.puffs.length === L.smokeN && sp.puffs.every((p) => !(p.z < L.front.z0 && Math.abs(p.x) < 9)));
});

test("progress: dessert.castleDoor (saved only when true; a fresh Dessert Town shuts it), the castle's checkpoint and gems", () => {
  const st = memStorage(), p = createProgress(st);
  assert.deepEqual(CASTLES, ["candy-castle"]);
  assert.equal(getCastleDoor(p), false);
  assert.equal(st.getItem("superKoyAdventure.progress"), null, "nothing written yet");
  assert.equal(setCastleDoor(p, true), true);
  assert.equal(getCastleDoor(createProgress(st)), true, "saved");
  assert.ok(saveCheckpoint(p, "candy-castle", 1, [0, 4], 20));
  assert.deepEqual(loadCheckpoint(createProgress(st)), { stage: "candy-castle", index: 1, gems: [0, 4], gemTotal: 20 });
  assert.equal(recordGems(p, "candy-castle", 12), 12); assert.equal(bestGems(createProgress(st), "candy-castle"), 12);
  assert.equal(resetDessert(p), true);
  const q = createProgress(st);
  assert.equal(getCastleDoor(q), false, "the fresh start shuts the door");
  assert.equal(loadCheckpoint(q), null, "a castle checkpoint is Dessert Town's");
  assert.equal(setCastleDoor(q, false), false);
  const old = memStorage(); old.setItem("superKoyAdventure.progress", JSON.stringify({ unlocked: ["forest"], dessert: { keys: [true, false, false, false, false], done: [true, false, false, false, false], introSeen: true } }));
  assert.equal(getCastleDoor(createProgress(old)), false, "old saves: shut");
});

test("Stages panel: Dessert Town -> Where ends with Castle (after Sky flight); a castle checkpoint picks it", () => {
  const g0 = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true }).find((x) => x.id === "candy");
  const g = { ...g0, entries: g0.entries.filter((e) => e.kind !== "spokes") }; // (2026-12-31: "Hub - 5 spokes cleared" comes after the stages)
  const labels = g.entries.map((e) => e.label);
  assert.deepEqual(labels.slice(-2), ["Sky flight", "Castle"]);
  assert.deepEqual(CASTLE_ENTRY, { id: "candy-castle", name: "Castle" });
  const e = g.entries[g.entries.length - 1];
  assert.deepEqual([e.kind, e.stage], ["play", "candy-castle"]);
  const all = stageEntries({ isUnlocked: () => true, hasSnowMap: () => true });
  assert.equal(defaultEntry(all, { stage: "candy-castle", index: 1 }), "play:candy-castle");
});

test("main.js wiring: the look built before the warm-up, the door (interact, lock, saved, world rebuilt), the balloon home, the sky end -> the castle, dev", () => {
  const src = read("../src/main.js");
  assert.match(src, /if \(data\.castle\) \{ \/\/ T161/);
  assert.ok(src.indexOf("if (data.castle) { // T161") < src.indexOf("const warm = await warmShaders(scene, { shadows: nearShadows, samples });"), "the castle look is built before the shader warm-up");
  assert.match(src, /if \(data\.arena && !data\.castle && stage\.checkpoints\.length\)/, "the castle's arena def is not the bear's");
  assert.match(src, /castleDoorPieces\(castleRun\.L, castleRun\.open\)/);
  assert.match(src, /!updateHubGate\(\) && !updateCastleUse\(\)/, "the interact chain");
  assert.match(src, /if \(castleRun && \(castleRun\.seq \|\| castleRun\.asking\)\) inp = \{ \.\.\.inp, x: 0, y: 0/, "controls locked while the keys fly / the balloon asks");
  assert.match(src, /if \(castleRun && castleRun\.asking\) return; \/\/ T161/, "no pause while the castle balloon asks");
  assert.match(src, /setCastleDoor\(progress, true\)/);
  assert.match(src, /const CASTLE_ASK = "Pulang ke Kota Permen\?", CASTLE_YES = "Ya, pulang!";/);
  assert.match(src, /startStage\(stage\.returnTo\.stage, \{ skipStory: true, spawn: stage\.returnTo\.spawn \|\| null \}\)/);
  assert.match(src, /if \(castleFile\) \{ \/\/ T161: the balloon glided in/);
  assert.ok(src.indexOf("setSkyDone(progress, true);") < src.indexOf("if (castleFile) { // T161: the balloon glided in"), "skyDone is still saved first");
  assert.match(src, /startStage\(CASTLE_STAGE, \{ fromBlack: true, skipStory: true \}\)/);
  assert.match(src, /clearScreen\.show\(\{ hasNext: false, gemsFound: found, gemsTotal: total, soon: SKY_SOON, back: "Back to Dessert Town" \}\)/, "the old coming-soon menu without the castle file");
  assert.match(src, /const stageMusic = \(id\) => \(id === CASTLE_STAGE \? "candy" : musicId\(id\)\)/, "the Dessert Town music for now");
  assert.match(src, /query\.get\("cp"\) === "door" \|\| query\.get\("cp"\) === "arena"/, "dev &cp=door / &cp=arena");
  assert.match(src, /onCastle: \(action\) => devCastleDoor\(action === "open"\)/, "the dev buttons' handler");
  const dev = read("../src/ui/devpanel.js");
  assert.match(dev, /\[\["shut", "Castle door shut"\], \["open", "Castle door open"\]\]/, "the dev panel's Castle buttons");
  assert.match(dev, /\.\.\.castleBtns,/, "in the panel's keyboard / pad focus list");
  assert.match(dev, /\{ id: CASTLE_ENTRY\.id, emoji: "🏰", name: CASTLE_ENTRY\.name \}/, "a Go-to row for the castle (Start, CP1-2)");
  const look = read("../src/world/dessert/castle.js");
  assert.doesNotMatch(look, /\.clone\(/, "no material is cloned");
  assert.equal((look.match(/seeThrough\(m\)/g) || []).length, 1, "every material through one maker (the light plugin at creation)");
});

test("NullEngine: buildCastleLook = 8 new materials (+ the balloon's cotton; + the test marks' with ?stats), the door shut / open / mid-sequence, setClean, dispose", async () => {
  const env = await loadMikoyEnv();
  const { buildCastleLook, CASTLE_LOOK } = await import("../src/world/dessert/castle.js");
  assert.equal(CASTLE_LOOK.keyScale, 0.8, "the structure audit (castle-audit.mjs) draws the keys at this scale too");
  const scene = new env.Scene(new env.NullEngine());
  const m0 = scene.meshes.length;
  const look = buildCastleLook(scene, json, { testMarks: true });
  const info = look.info();
  assert.deepEqual(info.materials, ["matCastleSky", "matCastleOpaque", "matCastleInner", "matCastleGlaze", "matCastleGlow", "matCastleCloud", "matCastleMist", "matCastleBeam", "matCastleMark", "matDessertCotton"]);
  assert.ok(info.tris < 45000, `${info.tris} triangles`);
  assert.deepEqual([info.door.keysShown, info.door.ringsLit, info.door.open], [0, 0, 0], "built shut");
  look.setDoor(P.doorSeqAt(1.8), { x: 0, y: 1, z: -40 });
  let d = look.info().door;
  assert.ok(d.keysShown >= 2 && d.keysShown < 5 && d.open === 0, `mid-sequence: ${d.keysShown} keys out`);
  look.setDoor(P.doorSeqAt(P.doorSeqLength()), { x: 0, y: 1, z: -40 });
  d = look.info().door;
  assert.deepEqual([d.keysShown, d.ringsLit, d.open], [5, 5, 1]);
  assert.deepEqual(d.leafY.map((v) => +v.toFixed(3)), [-1.571, 1.571], "the leaves turned in");
  look.setDoor(false); assert.equal(look.info().door.keysShown, 0);
  look.setDoor(true); assert.equal(look.info().door.ringsLit, 5);
  assert.equal(look.info().cauldron.polluted, true);
  look.setClean(true);
  let c = look.info().cauldron; assert.ok(c.clean && c.cleanShown && !c.polluted && !c.bubbles);
  look.setClean(false);
  c = look.info().cauldron; assert.ok(!c.clean && !c.cleanShown && c.polluted && c.bubbles);
  assert.equal(look.setTestMarks({ zone: { x: 1, z: 1, r: 1.5 }, dark: null }), true);
  look.update(1 / 60, {});
  look.dispose();
  assert.equal(scene.materials.length, 0, "every material disposed");
  assert.equal(scene.meshes.length, m0, "every mesh disposed");
});
