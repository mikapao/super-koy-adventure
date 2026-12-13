// T112: wind gusts on the Snow Mountain bridges (src/logic/wind.js, setpieces/wind.js, the controller's push hook).
// Pure: the real controller, collision world, safe ground and health code on the assembled snow stage. Run: node --test tests/wind.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createHealth, fall } from "../src/logic/health.js";
import { createSafeGround, noteGrounded, safePoint, MIN_EDGE } from "../src/logic/safeGround.js";
import { createSfx } from "../src/audio/sfx.js";
import { WIND, WIND_PERIOD, windCycle, windPush, windLook, inZone, onWindDeck } from "../src/logic/wind.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const zones = stage.wind;
const DT = 1 / 60;
const fwd = (z) => [Math.sin(z.yaw), Math.cos(z.yaw)];
// A point on the zone's centre line at s metres along the path from the start of the deck (0 .. 2 * hl; < 0 = the landing before it), lat to the right.
const at = (z, s, lat = 0) => { const f = fwd(z), r = [Math.cos(z.yaw), -Math.sin(z.yaw)], d = s - z.hl; return { x: z.x + f[0] * d + r[0] * lat, y: z.y, z: z.z + f[1] * d + r[1] * lat }; };

test("stage (T116, T131: six bridges): six wind zones on the bridge decks only, no rails, no shelters, own phases, both blow directions", () => {
  assert.equal(zones.length, 6);
  assert.equal(new Set(zones.map((z) => z.phase)).size, 6);
  for (const z of zones) {
    assert.ok(z.hl * 2 <= 12 && z.hl * 2 >= 6, "the zone is the deck: 6-12 m");
    assert.equal(z.bridgeFrom, 0); assert.equal(z.bridgeTo, z.hl * 2);
    assert.ok(!z.shelters || z.shelters.length === 0, "no wind-break walls");
    assert.equal(z.rails, undefined, "no rails");
    assert.ok(Math.abs(Math.hypot(z.dirX, z.dirZ) - 1) < 1e-4);
    const f = fwd(z);
    assert.ok(Math.abs(z.dirX * f[0] + z.dirZ * f[1]) < 1e-4, "the wind blows sideways to the path");
    assert.ok(z.hw >= z.deckHalf && z.hw <= z.deckHalf + 3, "a little wider than the deck");
  }
  // no wall pieces next to the bridges, and the bridge ribbons have both edges open along the deck
  assert.equal(stage.pieces.filter((p) => p.shelter).length, 0);
  const sections = json.sections.filter((x) => x.type === "windBridge");
  assert.equal(sections.length, 6);
  assert.equal(sections.filter((x) => x.blow === "left").length, 3, "T131: three blow left, three right");
  for (const z of zones) {
    const deck = stage.pieces.find((p) => p.type === "ribbon" && p.bridge && Math.hypot(p.points[0].x - z.x, p.points[0].z - z.z) < z.hl + 1.5);
    assert.ok(deck, "the deck ribbon");
    const open = (deck.openEdges || []).filter((e) => e.side === "both" || e.side === "left" || e.side === "right");
    assert.ok(open.some((e) => e.side === "both" && e.to - e.from >= z.hl * 2 - 0.01), "both deck edges are open along its whole length (the 1 m overlaps into the landings stay closed)");
  }
});

test("cycle: warning 1 s, gust 2 s (smooth in and out), calm 3.5 s, phase offset shifts it", () => {
  const z = { phase: 0 };
  assert.equal(WIND.warn, 1); assert.equal(WIND.gust, 2); assert.ok(WIND.calm >= 3 && WIND.calm <= 4);
  assert.equal(windCycle(z, 0.5).phase, "warn");
  assert.equal(windCycle(z, 0.5).strength, 0);
  assert.ok(windCycle(z, 0.5).look > 0 && windCycle(z, 0.5).look < windCycle(z, 0.99).look);
  assert.equal(windCycle(z, 1.5).phase, "gust");
  assert.equal(windCycle(z, 2.0).strength, 1);
  assert.equal(windCycle(z, 1.0).strength, 0);
  assert.ok(windCycle(z, 1.1).strength > 0 && windCycle(z, 1.1).strength < 0.5, "eases in");
  assert.ok(windCycle(z, 2.9).strength > 0 && windCycle(z, 2.9).strength < 0.5, "eases out");
  assert.equal(windCycle(z, 3.5).phase, "calm");
  assert.equal(windCycle(z, 3.5).strength, 0);
  assert.equal(windCycle(z, 3 + WIND.calm - 0.01).phase, "calm");
  assert.equal(windCycle(z, WIND_PERIOD + 0.5).phase, "warn"); // repeats
  assert.equal(windCycle({ phase: 2 }, 0).phase, "gust"); // offset: the cycle is 2 s further on
  assert.equal(windCycle({ phase: 0 }, -1).phase, "calm"); // before the start of the game clock
  let prev = windCycle(z, 0), maxStep = 0, maxLook = 0; // no jumps
  for (let t = DT; t < 2 * WIND_PERIOD; t += DT) { const c = windCycle(z, t); maxStep = Math.max(maxStep, Math.abs(c.strength - prev.strength)); maxLook = Math.max(maxLook, Math.abs(c.look - prev.look)); prev = c; }
  assert.ok(maxStep < 0.08 && maxLook < 0.06, `steps ${maxStep} ${maxLook}`);
});

test("push: sideways to the path, 2-2.5 m/s at full strength, none in the warning or the calm, only on the deck", () => {
  for (const z of zones) {
    const p = at(z, 4); // on the deck
    const full = windPush(zones, p, 2.0 - z.phase + WIND_PERIOD * 4); // the middle of the gust (cycle time 2.0)
    assert.ok(Math.abs(Math.hypot(full.x, full.z) - z.strength) < 1e-4);
    assert.ok(z.strength >= 2 && z.strength <= 2.5);
    assert.ok(Math.abs(full.x - z.dirX * z.strength) < 1e-4 && Math.abs(full.z - z.dirZ * z.strength) < 1e-4);
    const f = fwd(z);
    assert.ok(Math.abs(full.x * f[0] + full.z * f[1]) < 0.01, "no push along the path");
    const t0 = -z.phase + WIND_PERIOD * 4;
    assert.equal(Math.hypot(...Object.values(windPush(zones, p, t0 + 0.5)).slice(0, 2)), 0, "warning: no push yet");
    assert.equal(windPush(zones, p, t0 + 5).strength, 0, "calm");
    for (const s of [-0.5, -4, -8]) assert.equal(windPush(zones, at(z, s), t0 + 2).zone, -1, "the landing before the deck is calm");
    for (const s of [2 * z.hl + 0.5, 2 * z.hl + 4]) assert.equal(windPush(zones, at(z, s), t0 + 2).zone, -1, "the landing after the deck is calm");
    assert.equal(windPush(zones, at(z, 4), t0 + 2).zone, zones.indexOf(z), "the deck is inside");
    assert.ok(!inZone(z, p.x, p.y + 20, p.z), "far above the zone");
    assert.ok(onWindDeck(zones, p) && !onWindDeck(zones, at(z, -2)) && !onWindDeck(zones, at(z, 2 * z.hl + 2)));
  }
  assert.deepEqual(windPush(null, { x: 0, y: 0, z: 0 }, 1), { x: 0, z: 0, strength: 0, sheltered: false, zone: -1 });
});

test("look: streaks and whoosh show up before the gust, near the zone only", () => {
  const z = zones[1], p = at(z, z.bridgeFrom + 3), t0 = -z.phase + WIND_PERIOD * 5;
  assert.equal(windLook(zones, p, t0 + 3.5).look, 0); // calm
  const w = windLook(zones, p, t0 + 0.8);
  assert.ok(w.look > 0.2 && w.phase === "warn" && w.zone === 1);
  assert.equal(windLook(zones, p, t0 + 2).look, 1);
  assert.ok(Math.abs(w.dirX - z.dirX) < 1e-9);
  assert.equal(windLook(zones, at(z, -40), t0 + 2).look, 0, "far from the zone");
  assert.ok(windLook(zones, at(z, -8), t0 + 2).look > 0, "just outside the zone: the streaks start early");
});

test("controller: the push is added to the output velocity only; without a push nothing changes", () => {
  const a = createController(cfg), b = createController(cfg);
  const inp = { moveX: 1, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false };
  for (let i = 0; i < 30; i++) {
    const o1 = step(a, inp, DT, true), o2 = step(b, inp, DT, true, null, { x: 0, z: 2.8 });
    assert.equal(o1.vx, o2.vx); assert.ok(Math.abs(o2.vz - o1.vz - 2.8) < 1e-9);
  }
  assert.equal(a.vz, b.vz, "her own velocity is untouched");
  assert.equal(step(a, inp, DT, true, null, null).vz, a.vz);
});

// ---- simulation on the real stage ----
function rig(z, s, lat = 0) { // s: metres from the START OF THE DECK (< 0 = the landing before it)
  const world = createWorld({ player: cfg.player, pieces: stage.pieces });
  const p = at(z, s, lat);
  return { world, ctrl: createController(cfg), pos: { x: p.x, y: z.y + 0.05, z: p.z }, t: 0, sg: createSafeGround() };
}
function tick(r, input, t) {
  const grounded = r.world.groundedAt(r.pos);
  const out = step(r.ctrl, { sprint: false, jumpPressed: false, jumpHeld: false, ...input }, DT, grounded, null, windPush(zones, r.pos, t));
  r.world.move(r.pos, out.vx, out.vy, out.vz, DT);
  if (out.vy <= 0 && r.world.groundedAt(r.pos)) noteGrounded(r.sg, r.pos, r.world.distanceToEdge(r.pos), r.world.onMover(r.pos), t);
}
const latOf = (z, p) => (p.x - z.x) * Math.cos(z.yaw) - (p.z - z.z) * Math.sin(z.yaw); // + = right of the path

const full = (z) => 2.0 - z.phase + WIND_PERIOD * 3; // game time of the middle of a gust
const fellOff = (r, z) => r.pos.y < z.y - 1;

test("open deck: standing still through a full gust blows her off, from the middle and from the windward edge", () => {
  assert.notEqual(json.fallCostsHeart, false, "T131: falls cost a heart on Snow Mountain too");
  for (const z of zones) {
    const up = z.dirX * Math.cos(z.yaw) - z.dirZ * Math.sin(z.yaw); // + = the wind blows to the right of the path
    for (const lat of [0, -1.3 * Math.sign(up)]) {
      const r = rig(z, z.hl * 2 / 2, lat);
      const t0 = WIND_PERIOD * 3 - z.phase; // start of a warning
      let off = false;
      for (let i = 0; i < 60 * WIND.calm * 0 + 60 * (WIND.warn + WIND.gust + 0.6) && !off; i++) { tick(r, { moveX: 0, moveY: 0 }, t0 + i * DT); off = fellOff(r, z) || r.pos.y < stage.killY; }
      assert.ok(off, `zone ${zones.indexOf(z)} lat ${lat}: still on the deck after one gust`);
    }
  }
});

test("open deck: steering against the wind she crosses every deck at every point of the cycle", () => {
  for (const z of zones) {
    const f = fwd(z), dir = [z.dirX, z.dirZ], up = z.dirX * Math.cos(z.yaw) - z.dirZ * Math.sin(z.yaw);
    for (let off = 0; off < WIND_PERIOD; off += 0.5) {
      const r = rig(z, -3), t0 = off - z.phase;
      for (let i = 0; i < 60 * 9 && (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] < z.hl + 3; i++) {
        const lee = latOf(z, r.pos) * Math.sign(up); // + = towards the side the wind blows to
        const k = Math.max(-1, Math.min(1, lee * 2));
        tick(r, { moveX: f[0] * 0.8 - dir[0] * k, moveY: f[1] * 0.8 - dir[1] * k }, t0 + i * DT);
        assert.ok(!fellOff(r, z), `zone ${zones.indexOf(z)} offset ${off}: blown off while steering against the wind`);
      }
      assert.ok((r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] >= z.hl + 2.5, `zone ${zones.indexOf(z)} offset ${off}: did not get across`);
    }
  }
});

test("open deck: starting at the beginning of a calm, a normal walk (no steering) crosses the deck before the next gust", () => {
  for (const z of zones) {
    const f = fwd(z), r = rig(z, -1), t0 = WIND.warn + WIND.gust - z.phase + WIND_PERIOD * 2; // the calm starts at cycle time 3
    let i = 0;
    while ((r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] < z.hl + 1 && i < 60 * 10) { tick(r, { moveX: f[0], moveY: f[1] }, t0 + i * DT); i++; }
    assert.ok(!fellOff(r, z));
    assert.ok(i * DT < WIND.calm + WIND.warn - 0.4, `${(i * DT).toFixed(2)} s for ${zones.indexOf(z)} (${z.hl * 2} m): the push only starts after ${WIND.calm + WIND.warn} s`);
  }
});

test("blown off: the last safe spot is on a landing (the deck takes no safe spot), calm air, the same level; T131: it costs one heart", () => {
  for (const z of zones) {
    const health = createHealth(), hearts0 = health.hearts;
    const f = fwd(z), r = rig(z, -4);
    const t0 = WIND_PERIOD * 3 - z.phase; // a warning is about to start
    let fell = false, i = 0;
    // walk onto the deck in the calm, then stand in the middle until she is blown off; main.js: no safe spot on a wind deck
    for (; i < 60 * 20 && !fell; i++) {
      const t = t0 + i * DT, onDeck = (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] > -z.hl + 0;
      const grounded = r.world.groundedAt(r.pos);
      const out = step(r.ctrl, { sprint: false, jumpPressed: false, jumpHeld: false, moveX: onDeck && (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] > -z.hl + 0 + 2 ? 0 : f[0], moveY: onDeck && (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] > -z.hl + 2 ? 0 : f[1] }, DT, grounded, null, windPush(zones, r.pos, t));
      r.world.move(r.pos, out.vx, out.vy, out.vz, DT);
      if (out.vy <= 0 && r.world.groundedAt(r.pos) && !onWindDeck(zones, r.pos)) noteGrounded(r.sg, r.pos, r.world.distanceToEdge(r.pos), r.world.onMover(r.pos), t);
      if (fellOff(r, z)) fell = true;
    }
    assert.ok(fell, `zone ${zones.indexOf(z)}: never blown off`);
    // main.js: a fall is fall(health) unless the stage file says "fallCostsHeart": false (T131: Snow Mountain no longer does)
    const res = json.fallCostsHeart === false ? "respawn" : fall(health, 0);
    assert.equal(res, "respawn", "back to the last safe spot");
    assert.equal(health.hearts, hearts0 - 1, "T131: blown off a wind bridge costs one heart");
    const sp = safePoint(r.sg);
    assert.ok(sp, "no safe spot stored");
    assert.ok(Math.abs(sp.y - z.y) < 0.05, "the safe spot is at the bridge level");
    assert.ok(r.world.groundedAt(sp) && r.world.distanceToEdge(sp) >= MIN_EDGE - 1e-9, "solid ground, >= 0.6 m from an edge");
    const s = (sp.x - z.x) * f[0] + (sp.z - z.z) * f[1];
    assert.ok(s < -z.hl + 0.01 || s > z.hl - 0.01, `the safe spot is on a landing, not on the deck (s ${s.toFixed(2)})`);
    assert.equal(windPush(zones, sp, full(z)).zone, -1, "no wind at the safe spot, even in the middle of a gust");
    // standing on it afterwards is stable: a whole cycle without moving
    const q = { world: r.world, ctrl: createController(cfg), pos: { ...sp }, sg: createSafeGround() };
    for (let k = 0; k < 60 * WIND_PERIOD; k++) tick(q, { moveX: 0, moveY: 0 }, k * DT);
    assert.ok(!fellOff(q, z));
  }
});

test("sfx: the wind whoosh is a safe no-op without audio", async () => {
  const sfx = createSfx(null);
  assert.equal(typeof sfx.wind, "function");
  assert.doesNotThrow(() => { sfx.wind(1); sfx.wind(0.4); sfx.wind(0); sfx.wind(NaN); });
  const { streakMeshData, STREAK } = await import("../src/world/village/snowfall.js").catch(() => ({}));
  if (streakMeshData) { const g = streakMeshData(); assert.equal(g.tris, STREAK.count * 2 * 2); assert.equal(g.positions.length / 3, STREAK.count * 2 * 4); }
});
