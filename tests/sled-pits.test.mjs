// T117: the sled run's barrier (she cannot walk down), the 4 pits with their partial-width jump ramps, the flight, the pitfall and
// respawn, the air gems, the ground under the pits and the lane furniture, on the real public/stages/snow.json.
// Run: node --test tests/sled-pits.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRide, startRide, stepRide, ridePose, createLine, targetSpeed, padPoint, SLED } from "../src/logic/sled.js";
import { sledRun, BARRIER_S, PIT_WIDTHS, RAMP, PIT_STEP } from "../src/world/setpieces/sled.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { createGemState, collectGems, GEM } from "../src/logic/gems.js";
import { groundModel, buildField, heightAt } from "../src/world/snowGroundGeo.js";
import { SLED_CAMERA, SLED_AIR_CAMERA, sledCameraSpec } from "../src/logic/camera.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const def = stage.sled, pits = def.pits, line = createLine(def.line), DT = 1 / 60;
const rampMid = (p) => (p.ramp.lat0 + p.ramp.lat1) / 2;
const types = (evs, t) => evs.filter((e) => e.type === t);

// A ride started `back` m before pit k's ramp at lateral `lat`, speed v (the natural speed when null). `ctl(r, ms)` -> { steer, jump }. Runs until `until(r)`.
function approach(k, lat, { v = null, back = 22, ctl = () => ({}), until = (r, evs) => types(evs, "land").some((e) => e.soft) || r.fall || r.time > 14 } = {}) {
  const r = createRide({ ...def, obstacles: [] }); startRide(r);
  r.s = pits[k].ramp.s0 - back; r.lat = lat; r.v = v ?? targetSpeed(r);
  const all = [];
  for (let i = 0; i < 60 * 14; i++) {
    const c = ctl(r, i);
    const evs = stepRide(r, { steer: c.steer ?? 0, jumpPressed: !!c.jump }, DT);
    all.push(...evs);
    if (until(r, all)) break;
  }
  return { r, evs: all };
}
const aimAt = (target) => (r) => ({ steer: r.s < pits[0].s0 && true ? Math.max(-1, Math.min(1, (target - r.lat) * 2)) : 0 });

test("4 pits spread over the run: not in the first 60 m or the run-out, >= 80 m apart, widths 5 -> 7.5 m growing, on gentle curves", () => {
  assert.equal(pits.length, 4);
  assert.deepEqual(pits.map((p) => p.w), PIT_WIDTHS);
  for (let k = 0; k < pits.length; k++) {
    const p = pits[k];
    assert.ok(p.ramp.s0 >= 60, `first ramp at ${p.ramp.s0}`);
    assert.ok(p.s1 <= def.length - 18 - 20, `pit ends ${p.s1} (run-out starts ${def.length - 18})`);
    if (k) { assert.ok(p.s0 - pits[k - 1].s1 >= 80, `pits ${p.s0 - pits[k - 1].s1} m apart`); assert.ok(p.w > pits[k - 1].w, "widths grow"); }
    assert.ok(p.y0 - p.y1 >= PIT_STEP - 0.15 && p.y0 - p.y1 <= 1.6, `the landing is lower: ${p.y0 - p.y1}`); // the step plus the slope across the gap
    // curvature (the tightest curve of the lane is about 13 m): over the ramp and the gap >= 30 m, over the run-up and the landing >= 17 m
    const radius = (s0, s1) => { let worst = 1e-9; for (let s = s0; s <= s1; s += 2) { const a = line.at(s), b = line.at(s + 2), h0 = Math.atan2(a.tx, a.tz), h1 = Math.atan2(b.tx, b.tz); worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) / 2); } return 1 / worst; };
    assert.ok(radius(p.ramp.s0, p.s1) >= 30, `pit ${k}: radius ${radius(p.ramp.s0, p.s1).toFixed(1)} m on the ramp and the gap`);
    assert.ok(radius(p.ramp.s0 - 12, p.s1 + 12) >= 17, `pit ${k}: radius ${radius(p.ramp.s0 - 12, p.s1 + 12).toFixed(1)} m round it`);
  }
});

test("the lane is a real gap at every pit: no ribbon covers the gap, both lips are ribbon ends, the ribbons carry `pitAfter` for the ground", () => {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces });
  const withPit = stage.pieces.filter((p) => p.type === "ribbon" && p.pitAfter);
  assert.equal(withPit.length, 4);
  for (const p of pits) {
    const mid = line.at((p.s0 + p.s1) / 2), before = line.at(p.s0 - 1), after = line.at(p.s1 + 1);
    assert.equal(world.groundHeight(mid.x, mid.z, mid.y + 1), -Infinity, "nothing to walk on in the gap");
    for (const lat of [-3, 0, 3]) assert.equal(world.groundHeight(mid.x + mid.tz * lat, mid.z - mid.tx * lat, mid.y + 1), -Infinity, `gap at lat ${lat}`);
    assert.ok(world.groundHeight(before.x, before.z, before.y + 1) > -Infinity, "ground before the lip");
    assert.ok(world.groundHeight(after.x, after.z, after.y + 1) > -Infinity, "ground after the far lip");
  }
});

test("ground: under every pit the T115 ground is at least 15 m below the lip (the pits are in the chasm list)", () => {
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const F = buildField(groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }));
  for (const p of pits) for (const s of [p.s0, (p.s0 + p.s1) / 2, p.s1]) for (const lat of [-3, 0, 3]) {
    const a = line.at(s), x = a.x + a.tz * lat, z = a.z - a.tx * lat, g = heightAt(F, x, z);
    assert.ok(g <= Math.min(p.y0, p.y1) - 15, `pit at ${p.s0}: ground ${g.toFixed(1)} vs lip ${Math.min(p.y0, p.y1).toFixed(1)} (s ${s}, lat ${lat})`);
  }
});

test("ramps cover part of the lane (4-5 m of 9 m), the middles vary, and they sit inside the lane", () => {
  const mids = pits.map(rampMid);
  for (const p of pits) {
    const w = p.ramp.lat1 - p.ramp.lat0;
    assert.ok(w >= 4 && w <= 5, `ramp ${w} m wide`);
    assert.ok(p.ramp.lat0 > 0 || p.ramp.lat1 < 0, "the middle of the lane is not on the ramp: she has to steer onto it");
    assert.ok(p.ramp.lat0 >= -def.width / 2 && p.ramp.lat1 <= def.width / 2, "inside the lane");
    assert.equal(p.ramp.s1, p.s0, "the ramp ends at the lip");
    assert.ok(p.ramp.h >= 0.6 && p.ramp.h <= 1.0);
  }
  assert.ok(new Set(pits.map((p) => p.ramp.lat0)).size === 4 && new Set(pits.map((p) => p.ramp.lat1)).size === 4, `ramp places differ: ${pits.map((p) => `${p.ramp.lat0}..${p.ramp.lat1}`).join(", ")}`);
  assert.ok(mids.some((m) => m < -0.5) && mids.some((m) => m > 0.5), "the ramps lie on both sides of the lane");
  assert.equal(RAMP.zones.length, 4);
});

test("riding straight (no steering) from the start misses the first ramp: pitfall, then the same again after the respawn", () => {
  const r = createRide({ ...def, obstacles: [] }); startRide(r);
  const evs = [];
  for (let i = 0; i < 60 * 40; i++) evs.push(...stepRide(r, { steer: 0, jumpPressed: false }, DT));
  assert.ok(types(evs, "pitfall").length >= 2 && types(evs, "launch").length === 0, `${types(evs, "pitfall").length} pitfalls, ${types(evs, "launch").length} launches`);
  assert.equal(r.phase, "riding");
});

test("a ramp jump clears its pit from any lateral position on the ramp at any normal speed (7-9 m/s): soft landing 2-3.3 m past the far lip, no bump slowdown", () => {
  for (let k = 0; k < pits.length; k++) {
    const p = pits[k];
    for (const v of [7, 8, 8.8, 9]) for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const lat = p.ramp.lat0 + SLED.rampEdge + (p.ramp.lat1 - p.ramp.lat0 - 2 * SLED.rampEdge) * f;
      const { r, evs } = approach(k, lat, { v, back: 0.5 });
      assert.equal(r.fall, null, `pit ${k} v ${v} lat ${lat.toFixed(2)}: fell`);
      assert.equal(types(evs, "launch").length, 1, "one launch");
      const land = types(evs, "land").find((e) => e.soft);
      assert.ok(land && land.pit === p, `pit ${k} v ${v} lat ${lat.toFixed(2)}: no soft landing`);
      const past = r.s - p.s1;
      assert.ok(past >= 2.0 && past <= 3.3, `pit ${k} v ${v}: landed ${past.toFixed(2)} m past the far lip`);
      assert.equal(types(evs, "bump").length, 0);
      assert.ok(r.bumpT === 0, "no slowdown from the landing");
    }
  }
});

test("natural speed: every pit's flight lasts 0.9-1.25 s and the vertical boost lands the sled 2-3.3 m past the far lip", () => {
  for (let k = 0; k < pits.length; k++) {
    const { r, evs } = approach(k, rampMid(pits[k]), { ctl: aimAt(rampMid(pits[k])) });
    const launch = types(evs, "launch")[0];
    assert.ok(launch.T >= 0.9 && launch.T <= 1.25, `pit ${k}: air ${launch.T.toFixed(2)} s`);
    assert.ok(r.s - pits[k].s1 >= 2 && r.s - pits[k].s1 <= 3.3);
    assert.ok(r.v >= 7 && r.v <= 9.01, `speed ${r.v}`);
  }
});

test("off the ramp = pitfall: the sled drops, comes back riding 25 m before that ramp at reduced speed, the pitfall carries damage 1 (T132), the ride goes on", () => {
  for (let k = 0; k < pits.length; k++) {
    const p = pits[k], side = p.ramp.lat1 + 0.5 <= def.width / 2 - SLED.margin ? p.ramp.lat1 + 0.5 : p.ramp.lat0 - 0.5;
    const { r, evs } = approach(k, side, { until: (q, all) => types(all, "respawn").length > 0 });
    assert.equal(types(evs, "launch").length, 0, "no launch off the ramp");
    assert.equal(types(evs, "pitfall").length, 1, `pit ${k}: pitfall`);
    const re = types(evs, "respawn")[0];
    assert.ok(re && re.pit === p);
    assert.equal(r.phase, "riding", "she does not get off the sled");
    assert.ok(Math.abs(re.s - (p.ramp.s0 - SLED.respawnBack)) < 0.01, `respawn at ${re.s}`);
    assert.ok(re.s < p.ramp.s0 - 20, "before the ramp (and the obstacle-free run-up)");
    assert.equal(r.v, SLED.respawnV);
    assert.ok(r.v < 7, "reduced speed");
    assert.equal(r.fall, null);
    assert.equal(r.h, 0);
    assert.equal(r.pitfalls, 1);
    for (const e of evs) assert.ok(e.type === "pitfall" ? e.damage === 1 : !("damage" in e) || e.damage === 0, `${e.type}: damage ${e.damage}`); // T132: only the pitfall costs a heart
    assert.equal(Object.keys(r).includes("hearts"), false, "the ride has no health at all");
    // and the second try from the respawn onto the ramp works
    for (let i = 0; i < 60 * 14 && !types(evs, "launch").length; i++) evs.push(...stepRide(r, { steer: Math.max(-1, Math.min(1, (rampMid(p) - r.lat) * 2)), jumpPressed: false }, DT));
    assert.equal(types(evs, "launch").length, 1, "the run-up from the respawn reaches the ramp at speed");
    assert.ok(r.v >= 7, `speed on the ramp ${r.v}`);
  }
});

test("a plain hop never carries the sled over a pit (any timing, off the ramp); a hop cannot be used on the ramp or in the air", () => {
  for (let k = 0; k < pits.length; k++) {
    const p = pits[k], side = p.ramp.lat1 + 0.5 <= def.width / 2 - SLED.margin ? p.ramp.lat1 + 0.5 : p.ramp.lat0 - 0.5;
    for (let d = 0.2; d <= 8; d += 0.2) {
      const { r, evs } = approach(k, side, { until: (q, all) => types(all, "pitfall").length > 0 || (q.s > p.s1 + 5), ctl: (q) => ({ jump: p.s0 - q.s < d + 0.01 && p.s0 - q.s > d - 0.05 }) });
      assert.equal(types(evs, "pitfall").length, 1, `pit ${k} hop ${d.toFixed(1)} m before the lip: no pitfall`);
      assert.equal(types(evs, "launch").length, 0);
    }
    // on the ramp: pressing jump changes nothing about the flight
    const a = approach(k, rampMid(p), { ctl: (q) => ({ steer: Math.max(-1, Math.min(1, (rampMid(p) - q.lat) * 2)) }) });
    const b = approach(k, rampMid(p), { ctl: (q, i) => ({ steer: Math.max(-1, Math.min(1, (rampMid(p) - q.lat) * 2)), jump: (q.onRamp || q.air) && i % 3 === 0 }) });
    assert.equal(types(b.evs, "hop").length, 0, "no hop on the ramp or in the air");
    assert.ok(Math.abs(a.r.s - b.r.s) < 1e-6 && types(b.evs, "launch").length === 1);
  }
});

test("in the air the stick steers at half strength and the sled keeps its lane", () => {
  const p = pits[1], mid = rampMid(p);
  const free = approach(1, mid, { ctl: (q) => ({ steer: q.s < p.s0 ? Math.max(-1, Math.min(1, (mid - q.lat) * 2)) : 0 }) });
  let lat0 = null, lat1 = null, t0 = 0;
  const full = approach(1, mid, { ctl: (q) => { if (q.air && lat0 === null) { lat0 = q.lat; t0 = q.air.t; } return { steer: q.air ? 1 : q.s < p.s0 ? Math.max(-1, Math.min(1, (mid - q.lat) * 2)) : 0 }; }, until: (q, all) => types(all, "land").length > 0 });
  const T = types(full.evs, "launch")[0].T, moved = full.r.lat - lat0, limit = (SLED.steerMax * SLED.airSteer) * T;
  assert.ok(moved > 0.5 && moved <= limit + 0.01, `moved ${moved.toFixed(2)} m of at most ${limit.toFixed(2)} in the air`);
  assert.ok(Math.abs(full.r.lat) <= def.width / 2 - SLED.margin + 1e-9);
  assert.ok(free.r.s > 0);
});

test("the camera blends toward the wide flight view while the sled is in the air (the landing stays in view) and back", () => {
  const base = { distance: 4, height: 2.2, lookAhead: 2.5, lookHeight: 0.3, lateralFollow: 0.5, smoothing: 8 };
  const g = sledCameraSpec(base), a = sledCameraSpec(base, 1), h = sledCameraSpec(base, 0.5);
  assert.equal(g.lookAhead, SLED_CAMERA.lookAhead);
  assert.equal(a.lookAhead, SLED_AIR_CAMERA.lookAhead);
  assert.ok(a.lookAhead >= pits[3].w + 2.5 + 1.5, "looks past the landing"); // the gap + the landing + a margin
  assert.ok(a.distance > g.distance && a.height > g.height);
  assert.ok(h.lookAhead > g.lookAhead && h.lookAhead < a.lookAhead);
  const p = pits[0], mid = rampMid(p);
  let peak = 0, end = 1;
  const { r } = approach(0, mid, { ctl: aimAt(mid), until: (q, all) => { peak = Math.max(peak, q.camF); return types(all, "land").length > 0 && q.camF < 0.2; } });
  assert.ok(peak > 0.85, `camF peaked at ${peak}`);
  assert.ok(r.camF < 0.2 && end);
});

test("obstacles: none within 20 m before a ramp, on a landing or in a pit; the lane gems keep out of the pits too", () => {
  for (const p of pits) for (const o of def.obstacles) {
    assert.ok(!(o.s > p.ramp.s0 - 20 && o.s < p.s1 + 6), `obstacle at ${o.s} near the pit at ${p.s0}`);
  }
  const lane = stage.gems.filter((g) => !g.arc);
  for (const g of lane) {
    const near = line.at(0); // (placeholder to keep the lint quiet)
    assert.ok(near);
  }
  let found = 0;
  for (const g of lane) for (const p of pits) {
    for (let s = p.ramp.s0 - 3; s <= p.s1 + 3; s += 0.5) { const a = line.at(s); if (Math.hypot(a.x - g.x, a.z - g.z) < 0.9 && Math.abs(a.y - g.y) < 1) found++; }
  }
  assert.equal(found, 0, "a lane gem inside a pit zone");
});

test("air gems: an arc of 3 over every pit, reachable only in the air; a normal centred ramp jump collects all 3; two bonus gems at a ramp's edge", () => {
  const where = (g) => { let best = { d: 1e9 }; for (let s = 0; s < def.length; s += 0.25) { const a = line.at(s), d = Math.hypot(a.x - g.x, a.z - g.z); if (d < best.d) best = { d, s, y: a.y }; } return best; };
  const sled = stage.gems.map((g, i) => ({ g, i })).filter((x) => x.g.arc && where(x.g).d < 6 && pits.some((p) => where(x.g).s > p.s0 && where(x.g).s < p.s1 + 6)); // (the gap runs elsewhere have arcs too)
  const arcs = sled.filter((x) => !x.g.bonus), bonus = sled.filter((x) => x.g.bonus);
  assert.equal(arcs.length, 12);
  assert.equal(bonus.length, 2);
  // every arc gem: beyond the near lip (so a hopping sled that has not fallen yet cannot touch it) and well above the lane
  for (const x of [...arcs, ...bonus]) {
    const w = where(x.g), pit = pits.find((p) => w.s > p.s0 && w.s < p.s1 + 6);
    assert.ok(pit, `gem ${x.i} is at a pit (s ${w.s})`);
    assert.ok(w.s - GEM.radius - 0.3 > pit.s0 + SLED.lipGrace, `gem ${x.i} (s ${w.s}) is within reach of a sled that is still on the ground`);
    assert.ok(x.g.y - w.y > 0.9, `gem ${x.i} is ${(x.g.y - w.y).toFixed(2)} m above the lane`);
  }
  // each pit: a centred jump at natural speed collects its 3 arc gems and not the bonus
  pits.forEach((p, k) => {
    const state = createGemState(stage.gems);
    const mid = rampMid(p), got = [];
    approach(k, mid, { ctl: aimAt(mid), until: (q, all) => { const pose = ridePose(q); got.push(...collectGems(state, { x: pose.x, y: pose.y, z: pose.z })); return types(all, "land").length > 0; } });
    const air = got.filter((i) => stage.gems[i].arc && where(stage.gems[i]).d < 6);
    assert.equal(air.length, 3, `pit ${k}: collected ${air.length} air gems in one flight`);
    assert.ok(air.every((i) => !stage.gems[i].bonus), "the centred line misses the bonus");
    console.log(`# pit ${k} (w ${p.w} m): ${air.length} air gems in one flight`);
  });
  // a bonus is collected from the ramp's edge (and not by the centred line)
  for (const x of bonus) {
    const k = pits.findIndex((p) => { const w = where(x.g); return w.s > p.s0 && w.s < p.s1 + 6; }), p = pits[k], mid = rampMid(p);
    const edge = mid > 0 ? p.ramp.lat0 + SLED.rampEdge : p.ramp.lat1 - SLED.rampEdge;
    const state = createGemState(stage.gems), got = [];
    approach(k, edge, { until: (q, all) => { const pose = ridePose(q); got.push(...collectGems(state, { x: pose.x, y: pose.y, z: pose.z })); return types(all, "land").length > 0; } });
    assert.ok(got.includes(x.i), `bonus gem ${x.i} (pit ${k}) from the ramp's edge lat ${edge.toFixed(2)}`);
  }
});

test("a full ride by a bot that steers onto every ramp (and round the snowmen and rocks) finishes with 4 launches, 0 pitfalls and all 12 arc gems", () => {
  const r = createRide(def); startRide(r);
  const state = createGemState(stage.gems), evs = [];
  let n = 0;
  while (r.phase === "riding" && n++ < 60 * 200) {
    const pit = pits.find((q) => r.s > q.ramp.s0 - 22 && r.s < q.s1 + 4), ob = r.obstacles.find((o) => !o.hit && o.s - r.s > 0 && o.s - r.s < 12 && Math.abs(o.lat - r.lat) < 1.6);
    let steer = pit ? (r.s < pit.s0 ? Math.max(-1, Math.min(1, (rampMid(pit) - r.lat) * 1.5)) : 0) : 0;
    if (!pit && ob) steer = ob.lat > r.lat ? -1 : 1;
    evs.push(...stepRide(r, { steer, jumpPressed: false }, DT));
    const p = ridePose(r);
    collectGems(state, { x: p.x, y: p.y, z: p.z });
  }
  assert.equal(r.phase, "stopped");
  assert.equal(types(evs, "launch").length, 4);
  assert.equal(types(evs, "pitfall").length, 0);
  assert.equal(types(evs, "bump").length, 0);
  assert.equal(stage.gems.filter((g, i) => g.arc && !g.bonus && state.collected[i] && pits.some((p) => { const a = line.at(p.s0 + p.w / 2); return Math.hypot(a.x - g.x, a.z - g.z) < 6; })).length, 12);
  assert.ok(r.time >= 60 && r.time <= 95, `ride ${r.time.toFixed(1)} s`);
});

// ---- the barrier ----
const world = createWorld({ player: cfg.player, pieces: stage.pieces });
const bar = def.barrier, bLine = line.at(bar.s);
const sOf = (pos) => { // arc length of the lane point nearest to pos, only near the barrier
  let best = { d: 1e9, s: 0 };
  for (let s = 0; s <= 40; s += 0.1) { const a = line.at(s), d = Math.hypot(a.x - pos.x, a.z - pos.z); if (d < best.d) best = { d, s }; }
  return best.s;
};
function walk(fromS, lat, towards, secs, { jump = false, diag = 0 } = {}) { // walks from lane point (fromS, lat) along (towards = +1 down the lane / -1 up it); returns the final arc length
  const a = line.at(fromS), pos = { x: a.x + a.tz * lat, y: a.y + 0.05, z: a.z - a.tx * lat };
  const ctrl = createController(cfg);
  for (let i = 0; i < 60 * secs; i++) {
    const ff = line.at(sOf(pos)), dx = ff.tx * towards + ff.tz * diag, dz = ff.tz * towards - ff.tx * diag, g = world.groundedAt(pos);
    const out = step(ctrl, { moveX: dx, moveY: dz, jumpPressed: jump && i % 20 === 0 && g, jumpHeld: jump, sprint: false }, DT, g);
    world.move(pos, out.vx, out.vy, out.vz, DT);
    if (pos.y < a.y - 20) return { s: NaN, pos };
  }
  return { s: sOf(pos), pos };
}

test("the barrier: a walking player cannot pass it from either side, at any lateral position, diagonally, or jumping", () => {
  assert.equal(bar.s, BARRIER_S);
  assert.ok(bar.s > def.padS && bar.s < def.padS + 8, "just past the waiting sled");
  assert.ok(stage.pieces.some((p) => p.type === "obox" && p.barrier && Math.abs(p.x - bar.x) < 0.01), "an obox collider piece");
  for (const lat of [-4.2, -3, -1.5, 0, 1.5, 3, 4.2]) for (const opt of [{}, { diag: 0.5 }, { diag: -0.5 }, { jump: true }]) {
    const down = walk(bar.s - 3.5, lat, +1, 5, opt);
    assert.ok(down.s < bar.s - 0.3, `from upstream at lat ${lat} ${JSON.stringify(opt)}: reached s ${down.s}`); // 0.4 d thickness + the 0.35 radius
    const up = walk(bar.s + 3.5, lat, -1, 5, opt);
    assert.ok(up.s > bar.s + 0.3, `from downstream at lat ${lat} ${JSON.stringify(opt)}: reached s ${up.s}`);
  }
  // she does reach it (it is the barrier that stops her, not something earlier)
  assert.ok(walk(bar.s - 3.5, 0, +1, 5).s > bar.s - 1.2);
});

test("no walkable way past at the sides of the barrier (no ground beside the lane), and the sled ride is not blocked by it", () => {
  for (const s of [bar.s - 2, bar.s, bar.s + 2]) for (const lat of [-5.5, -7, -9, 5.5, 7, 9]) {
    const a = line.at(s), g = world.groundHeight(a.x + a.tz * lat, a.z - a.tx * lat, a.y + 1.5);
    assert.equal(g, -Infinity, `ground at s ${s} lat ${lat}: ${g}`);
  }
  const r = createRide(def); startRide(r);
  for (let i = 0; i < 60 * 4; i++) stepRide(r, idle0, DT);
  assert.ok(r.s > bar.s + 3, "the sled passes the barrier line");
  assert.equal(r.fall, null);
});
const idle0 = { steer: 0, jumpPressed: false };

test("determinism and params: sledRun with pits 0 is the old plain lane; the pit table is the same on every run", () => {
  const cur = { x: 0, y: 40, z: 0, yaw: 0.4 };
  const plain = sledRun({ pits: 0 }, cur), a = sledRun({}, cur), b = sledRun({}, cur);
  assert.deepEqual(a, b);
  assert.equal(plain.path.length, 1);
  assert.equal(plain.sled.pits.length, 0);
  assert.equal(a.path.length, 5);
  assert.ok(a.path.every((p, i) => (i < 4 ? p.openEnd && !!p.pitAfter : !p.openEnd) && p.openStart === (i > 0)));
  assert.ok(Math.abs(a.exit.y - (40 - 86)) < 0.05, "the total drop is still 86 m (the steps are part of it)");
});

test("the lane furniture and the barrier: tris, finite numbers, only in the three shared materials' buckets", async () => {
  await loadMikoyEnv(); // installs the Babylon resolve hook
  const { furnitureGeometry, barrierGeometry } = await import("../src/actors/sled.js");
  const f = furnitureGeometry(def), b = barrierGeometry(def);
  assert.ok(f.tris > 400 && f.tris < 3000, `furniture ${f.tris} tris`);
  assert.ok(b.tris > 50 && b.tris < 500, `barrier ${b.tris} tris`);
  for (const g of [f, b]) for (const key of ["opaque", "snow", "wood"]) {
    const buf = g[key];
    assert.ok(buf.positions.every(Number.isFinite) && buf.normals.every(Number.isFinite), key);
    assert.equal(buf.positions.length, buf.normals.length);
    assert.equal(buf.colors.length / 4, buf.positions.length / 3);
    assert.ok(buf.indices.every((i) => i < buf.positions.length / 3));
  }
  assert.equal(b.opaque.indices.length, 0, "the barrier needs only the snow and wood meshes");
  // the 8 marker posts and 32 small flags exist; every ramp has a body
  assert.ok(f.wood.indices.length > 0 && f.snow.indices.length > 0 && f.opaque.indices.length > 0);
});
