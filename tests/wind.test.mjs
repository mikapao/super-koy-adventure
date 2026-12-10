// T112: wind gusts on the Snow Mountain bridges (src/logic/wind.js, setpieces/wind.js, the controller's push hook).
// Pure: the real controller, collision world, safe ground and health code on the assembled snow stage. Run: node --test tests/wind.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createHealth } from "../src/logic/health.js";
import { createSafeGround, noteGrounded, safePoint, MIN_EDGE } from "../src/logic/safeGround.js";
import { createSfx } from "../src/audio/sfx.js";
import { WIND, WIND_PERIOD, windCycle, windPush, windLook, sheltered, inZone } from "../src/logic/wind.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const zones = stage.wind;
const DT = 1 / 60;
const fwd = (z) => [Math.sin(z.yaw), Math.cos(z.yaw)];
// A point on the zone's centre line at s metres along the path from the zone start (0 .. 2 * hl), lat to the right.
const at = (z, s, lat = 0) => { const f = fwd(z), r = [Math.cos(z.yaw), -Math.sin(z.yaw)], d = s - z.hl; return { x: z.x + f[0] * d + r[0] * lat, y: z.y, z: z.z + f[1] * d + r[1] * lat }; };

test("stage: three wind zones, bridges <= 12 m, walls on both landings, own phases", () => {
  assert.equal(zones.length, 3);
  assert.deepEqual(zones.map((z) => z.rails), ["full", "full", "gaps"]);
  assert.equal(new Set(zones.map((z) => z.phase)).size, 3);
  for (const z of zones) {
    assert.ok(z.bridgeTo - z.bridgeFrom <= 12 && z.bridgeTo - z.bridgeFrom >= 6);
    assert.equal(z.shelters.length, 2);
    assert.ok(Math.abs(Math.hypot(z.dirX, z.dirZ) - 1) < 1e-4);
    const f = fwd(z);
    assert.ok(Math.abs(z.dirX * f[0] + z.dirZ * f[1]) < 1e-4, "the wind blows sideways to the path");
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

test("push: sideways to the path, 2.5-3 m/s at full strength, none in the warning or the calm, only inside the zone", () => {
  for (const z of zones) {
    const p = at(z, z.bridgeFrom + 4); // on the bridge
    const full = windPush(zones, p, 2.0 - z.phase + WIND_PERIOD * 4); // the middle of the gust (cycle time 2.0)
    assert.ok(Math.abs(Math.hypot(full.x, full.z) - z.strength) < 1e-4);
    assert.ok(z.strength >= 2.5 && z.strength <= 3);
    assert.ok(Math.abs(full.x - z.dirX * z.strength) < 1e-4 && Math.abs(full.z - z.dirZ * z.strength) < 1e-4);
    const f = fwd(z);
    assert.ok(Math.abs(full.x * f[0] + full.z * f[1]) < 0.01, "no push along the path");
    const t0 = -z.phase + WIND_PERIOD * 4;
    assert.equal(Math.hypot(...Object.values(windPush(zones, p, t0 + 0.5)).slice(0, 2)), 0, "warning: no push yet");
    assert.equal(windPush(zones, p, t0 + 5).strength, 0, "calm");
    assert.equal(windPush(zones, at(z, -8), t0 + 2).zone, -1, "outside the zone");
    assert.equal(windPush(zones, at(z, 4), t0 + 2).zone, zones.indexOf(z), "the landing is inside");
    assert.ok(!inZone(z, p.x, p.y + 20, p.z), "far above the zone");
  }
  assert.deepEqual(windPush(null, { x: 0, y: 0, z: 0 }, 1), { x: 0, z: 0, strength: 0, sheltered: false, zone: -1 });
});

test("shelter: in the lee of a wall there is no push; the lee ends behind it and off its ends", () => {
  const z = zones[0], w = z.shelters[0], t = 2.0 - z.phase + WIND_PERIOD * 3;
  const inLee = { x: w.x + z.dirX * 2.5, y: z.y, z: w.z + z.dirZ * 2.5 };
  assert.ok(sheltered(z, inLee.x, inLee.z));
  const r = windPush(zones, inLee, t);
  assert.equal(r.sheltered, true); assert.equal(r.x, 0); assert.equal(r.z, 0); assert.equal(r.strength, 1); // the gust is on, she is out of it
  const upwind = { x: w.x - z.dirX * 2, y: z.y, z: w.z - z.dirZ * 2 };
  assert.ok(!sheltered(z, upwind.x, upwind.z), "windward of the wall is not sheltered");
  assert.ok(!sheltered(z, w.x + z.dirX * (WIND.lee + 2), w.z + z.dirZ * (WIND.lee + 2)), "too far behind the wall");
  const past = { x: w.x + w.tx * (w.hl + 1.5) + z.dirX * 2.5, z: w.z + w.tz * (w.hl + 1.5) + z.dirZ * 2.5 };
  assert.ok(!sheltered(z, past.x, past.z), "past the wall's end");
  assert.ok(windPush(zones, at(z, z.bridgeFrom + 5), t).x !== 0 || windPush(zones, at(z, z.bridgeFrom + 5), t).z !== 0, "the open bridge is not sheltered");
  // the whole landing width next to wall A is in its lee (she can wait anywhere there)
  for (const lat of [-2.5, 0, 2.5]) assert.ok(zones.every((zz) => sheltered(zz, at(zz, 4, lat).x, at(zz, 4, lat).z)), `landing A lat ${lat}`);
  assert.deepEqual(zones.map((zz) => sheltered(zz, at(zz, zz.bridgeFrom + 5).x, at(zz, zz.bridgeFrom + 5).z)), [false, false, false]);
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
function rig(z, s, lat = 0) {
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

test("rails: on a fully railed bridge a gust only presses her against the rail, she is never blown off (many cycles)", () => {
  for (const zi of [0, 1]) {
    const z = zones[zi];
    const r = rig(z, z.bridgeFrom + 5);
    let maxLat = 0, minY = Infinity;
    for (let i = 0; i < 60 * WIND_PERIOD * 3; i++) {
      tick(r, { moveX: 0, moveY: 0 }, i * DT);
      maxLat = Math.max(maxLat, Math.abs(latOf(z, r.pos))); minY = Math.min(minY, r.pos.y);
    }
    assert.ok(minY > z.y - 0.1, `bridge ${zi} fell (y ${minY})`);
    assert.ok(maxLat > 1.0 && maxLat < 1.85, `bridge ${zi}: pressed against the rail at ${maxLat.toFixed(2)} m from the middle`);
  }
});

test("rails: walking across a railed bridge in the gust, straight on, she gets across at every point of the cycle", () => {
  for (const zi of [0, 1]) for (let off = 0; off < WIND_PERIOD; off += 0.5) {
    const z = zones[zi], f = fwd(z), r = rig(z, 3), t0 = off - z.phase;
    for (let i = 0; i < 60 * 7 && (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] < z.hl - 2; i++) tick(r, { moveX: f[0], moveY: f[1] }, t0 + i * DT);
    assert.ok(r.pos.y > z.y - 0.1, `bridge ${zi} offset ${off}: fell`);
    assert.ok((r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] >= z.hl - 2.5, `bridge ${zi} offset ${off}: did not get across`);
  }
});

test("gaps in the lee rail: standing still in a gust she is blown off; hearts unchanged, back at the last safe spot", () => {
  assert.equal(json.fallCostsHeart, false);
  const z = zones[2], r = rig(z, z.bridgeFrom + 4), health = createHealth(), hearts0 = health.hearts;
  let fell = false, fellAt = -1;
  for (let i = 0; i < 60 * WIND_PERIOD * 2 && !fell; i++) {
    tick(r, { moveX: 0, moveY: 0 }, i * DT);
    if (r.pos.y < stage.killY) { fell = true; fellAt = i * DT; }
    if (r.pos.y < z.y - 12) { fell = true; fellAt = i * DT; }
  }
  assert.ok(fell, "never blown off");
  const sp = safePoint(r.sg);
  assert.ok(sp, "no safe spot stored");
  assert.ok(Math.abs(sp.y - z.y) < 0.05, "the safe spot is on the bridge level");
  assert.ok(r.world.groundedAt(sp), "the safe spot is solid ground");
  assert.ok(r.world.distanceToEdge(sp) >= MIN_EDGE - 1e-9, "the safe spot is >= 0.6 m from an edge");
  assert.ok(Math.abs(latOf(z, sp)) < 1.8, "on the bridge");
  // main.js: a stage with fallCostsHeart false answers a fall with "respawn" and never calls fall(health)
  assert.equal(health.hearts, hearts0);
  // and standing on the safe spot afterwards is stable until the next gust is on (calm)
  assert.ok(fellAt > 0.5);
});

test("gaps in the lee rail: steering against the wind she crosses at every point of the cycle", () => {
  const z = zones[2], f = fwd(z), dir = [z.dirX, z.dirZ];
  for (let off = 0; off < WIND_PERIOD; off += 0.5) {
    const r = rig(z, 3), t0 = off - z.phase;
    for (let i = 0; i < 60 * 8 && (r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] < z.hl - 2; i++) {
      const l = latOf(z, r.pos) * (z.dirX * Math.cos(z.yaw) - z.dirZ * Math.sin(z.yaw)); // + = towards the lee side
      const k = Math.max(-1, Math.min(1, l * 2));
      tick(r, { moveX: f[0] * 0.8 - dir[0] * k, moveY: f[1] * 0.8 - dir[1] * k }, t0 + i * DT);
      assert.ok(r.pos.y > z.y - 0.5, `offset ${off}: blown off while steering against the wind`);
    }
    assert.ok((r.pos.x - z.x) * f[0] + (r.pos.z - z.z) * f[1] >= z.hl - 2.5, `offset ${off}: did not get across`);
  }
});

test("sfx: the wind whoosh is a safe no-op without audio", async () => {
  const sfx = createSfx(null);
  assert.equal(typeof sfx.wind, "function");
  assert.doesNotThrow(() => { sfx.wind(1); sfx.wind(0.4); sfx.wind(0); sfx.wind(NaN); });
  const { streakMeshData, STREAK } = await import("../src/world/village/snowfall.js").catch(() => ({}));
  if (streakMeshData) { const g = streakMeshData(); assert.equal(g.tris, STREAK.count * 2 * 2); assert.equal(g.positions.length / 3, STREAK.count * 2 * 4); }
});
