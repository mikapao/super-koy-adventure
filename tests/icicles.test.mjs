// T114: the crystal ice cave and its falling icicles (src/logic/icicles.js, decorSnowPlan.js cave shell, snow.json). Pure: Node only.
// Run: node --test tests/icicles.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { closestOnRail } from "../src/logic/rail.js";
import { createHealth, hit as hitHealth, isInvulnerable } from "../src/logic/health.js";
import { createSfx, EXTRA_SOUNDS } from "../src/audio/sfx.js";
import {
  ICICLE, CAVE, ROWS, caveSpan, caveLight, caveProfile, vaultY, layoutIcicles, railAt, railBox, createIcicleRun, stepIcicles, knockIcicle,
  hasRing, ringPulse, shakeOffset, dropOffset,
} from "../src/logic/icicles.js";
import { snowDecorPlan, buildCell } from "../src/world/decorSnowPlan.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const SPAN = caveSpan(RAIL, stage.checkpoints);
const DEFS = layoutIcicles(RAIL, SPAN);
const DT = 1 / 60, PR = 0.35;
const one = (over = {}) => createIcicleRun([{ id: "t", row: 0, x: 0, y: 0, z: 0, ceilY: 7, len: ICICLE.len, lat: 0, ...over }]);
const far = { x: 20, y: 0, z: 0 };
// steps the run for `secs` with Mikha at `feet`; returns every event with its time
function run(r, feet, secs, opts) {
  const ev = [];
  for (let t = 0; t < secs; t += DT) for (const e of stepIcicles(r, DT, feet, PR, opts)) ev.push({ ...e, at: +t.toFixed(3) });
  return ev;
}

test("trigger: only within ~5 m (flat) and near the floor height; far away it just hangs", () => {
  const r = one();
  assert.equal(run(r, { x: 5.5, y: 0, z: 0 }, 2).length, 0, "5.5 m away: nothing");
  assert.equal(r.icicles[0].state, "hang");
  assert.equal(run(r, { x: 0, y: 8, z: 4 }, 2).length, 0, "on a ledge 8 m above: nothing");
  const ev = run(r, { x: 4.9, y: 0, z: 0 }, 0.1);
  assert.deepEqual(ev.map((e) => e.type), ["warn"]);
  assert.equal(r.icicles[0].state, "warn");
});

test("shake 0.3 s, a ring for 1.2 s from the trigger, then the drop (0.3 s) and the shatter", () => {
  const r = one(), ic = r.icicles[0], feet = { x: 4, y: 0, z: 0 };
  stepIcicles(r, DT, feet, PR); // trigger
  assert.ok(hasRing(ic), "the ring shows at once");
  const shakes = [];
  for (let t = 0; t < 0.6; t += DT) { stepIcicles(r, DT, feet, PR); shakes.push([ic.t, shakeOffset(ic)]); }
  assert.ok(shakes.some(([t, s]) => t < ICICLE.shake && Math.abs(s) > 0.01), "it shakes in the first 0.3 s");
  assert.ok(shakes.filter(([t]) => t > ICICLE.shake + 0.02).every(([, s]) => s === 0), "and then hangs still");
  let ringT = 0, landAt = null, t = 0;
  r.icicles[0].t = 0; r.icicles[0].state = "warn"; // restart the timing cleanly
  const ev = [];
  while (t < 3) { const e = stepIcicles(r, DT, feet, PR); t += DT; if (hasRing(ic)) ringT += DT; for (const q of e) { ev.push(q); if (q.type === "land") landAt = t; } if (landAt) break; }
  assert.ok(Math.abs(ringT - (ICICLE.warn + ICICLE.fall)) < 2 * DT, `the ring shows until the impact (${ringT.toFixed(2)} s)`);
  assert.ok(Math.abs(landAt - (ICICLE.warn + ICICLE.fall)) < 2 * DT, `impact ${landAt.toFixed(2)} s after the trigger`);
  assert.equal(ic.state, "gone");
  assert.ok(ringPulse({ state: "warn", t: 0 }) === 0 && ringPulse({ state: "fall", t: ICICLE.fall }) === 1, "the pulse runs 0 -> 1");
  assert.ok(dropOffset({ state: "fall", t: ICICLE.fall, ceilY: 7, len: ICICLE.len, y: 0 }) > 3, "it falls the whole way to the floor");
});

test("a hit inside the ring at the impact costs 1 heart (health.js, like the bear's rocks); outside it does not", () => {
  const h = createHealth(), r = one(), ev = run(r, { x: 0.3, y: 0, z: 0.2 }, 2);
  const land = ev.find((e) => e.type === "land");
  assert.ok(land && land.hitPlayer, "standing under it");
  assert.equal(hitHealth(h, 5), "hurt"); assert.equal(h.hearts, 2);
  const r2 = one(), ev2 = run(r2, { x: ICICLE.radius + PR + 0.15, y: 0, z: 0 }, 2);
  assert.ok(ev2.find((e) => e.type === "land") && !ev2.find((e) => e.type === "land").hitPlayer, "just outside the ring");
  const r3 = one(), ev3 = run(r3, { x: 0.2, y: 1.6, z: 0 }, 2); // jumping over it
  assert.ok(!ev3.find((e) => e.type === "land").hitPlayer, "in the air above the ring at the impact: safe");
  assert.ok(isInvulnerable(h, 5.5), "the usual 1.5 s window after a hit");
});

test("she can step out of the ring during the warning and is safe; stepping in late is a hit", () => {
  const r = one();
  let feet = { x: 0, y: 0, z: 0 }, hitP = null;
  for (let t = 0; t < 2; t += DT) { if (t > 0.8) feet = { x: 3, y: 0, z: 0 }; for (const e of stepIcicles(r, DT, feet, PR)) if (e.type === "land") hitP = e.hitPlayer; }
  assert.equal(hitP, false, "left the ring in time");
  const r2 = one(); feet = { x: 3, y: 0, z: 0 }; hitP = null;
  for (let t = 0; t < 2; t += DT) { if (t > 1.3) feet = { x: 0, y: 0, z: 0 }; for (const e of stepIcicles(r2, DT, feet, PR)) if (e.type === "land") hitP = e.hitPlayer; }
  assert.equal(hitP, true, "stepped in at the last moment");
});

test("a magic shot knocks a hanging or warning icicle down early; T131: it hurts like a normal one when it lands on her (ring shown)", () => {
  const r = one(), ic = r.icicles[0];
  assert.ok(ic.target.alive && ic.target.icicle && ic.target.ic === ic, "a shot target while it hangs");
  assert.equal(knockIcicle(ic), "knocked");
  assert.ok(!ic.target.alive, "no second hit");
  assert.equal(knockIcicle(ic), "ignored");
  assert.ok(hasRing(ic), "T131: the ring shows while the knocked icicle falls");
  const ev = run(r, { x: 0, y: 0, z: 0 }, 1);
  const land = ev.find((e) => e.type === "land");
  assert.ok(land && land.early && land.hitPlayer, "it falls early and hurts when it lands on her (T131)");
  assert.ok(land.at < ICICLE.warn, "earlier than the normal drop");
  assert.ok(!hasRing(ic), "no ring once it has shattered");
  const r2 = one(); run(r2, { x: 3, y: 0, z: 0 }, 0.5); // warning
  assert.equal(r2.icicles[0].state, "warn"); assert.equal(knockIcicle(r2.icicles[0]), "knocked");
  const ev2 = run(r2, { x: 3, y: 0, z: 0 }, 1);
  assert.equal(ev2.find((e) => e.type === "land").hitPlayer, false, "knocked down while she stands clear: no hit");
});

test("each icicle drops once per run: coming back or a respawn does not re-arm it; a fresh run does", () => {
  const r = one(), ic = r.icicles[0];
  assert.equal(run(r, { x: 3, y: 0, z: 0 }, 2).filter((e) => e.type === "land").length, 1);
  assert.equal(ic.state, "gone");
  assert.equal(run(r, far, 2).length, 0);
  assert.equal(run(r, { x: 0, y: 0, z: 0 }, 3).length, 0, "nothing again");
  assert.ok(!ic.target.alive);
  assert.equal(createIcicleRun([ic.def]).icicles[0].state, "hang", "a fresh run starts hanging again");
});

test("dev 'can't get hurt': the shatter never hurts", () => {
  const r = one(), ev = run(r, { x: 0, y: 0, z: 0 }, 2, { invincible: true });
  const land = ev.find((e) => e.type === "land");
  assert.ok(land && !land.hitPlayer);
});

test("cave span, light and profile: the mouth is after checkpoint 4, the exit at checkpoint 5, daylight outside", () => {
  assert.ok(SPAN && SPAN.t0 > SPAN.tCp4 && SPAN.t1 > SPAN.tCp5);
  assert.ok(SPAN.t0 - SPAN.tCp4 === CAVE.mouth);
  assert.equal(caveSpan(RAIL, stage.checkpoints.slice(0, 4)), null, "a stage with fewer than five checkpoints has no cave");
  assert.ok(caveLight(SPAN.tCp4, SPAN) < 0.05, "daylight at checkpoint 4 (the tint only just starts)");
  assert.equal(caveLight(SPAN.t0 + 20, SPAN), 1, "deep in the cave");
  assert.ok(caveLight(SPAN.t0 - 5, SPAN) > 0 && caveLight(SPAN.t0 - 5, SPAN) < 1, "a ramp at the mouth");
  assert.equal(caveLight(SPAN.t1 + 30, SPAN), 0, "daylight after the exit");
  assert.equal(caveLight(500, null), 0);
  let prev = 0;
  for (let t = SPAN.t0 - 30; t < SPAN.t0 + 30; t += 0.5) { const f = caveLight(t, SPAN); assert.ok(f >= prev - 1e-9, "monotone going in"); prev = f; }
  const p = caveProfile(3.5);
  assert.equal(p.length, 9);
  assert.ok(p[0][0] < 0 && p[8][0] > 0 && Math.abs(vaultY(0, p) - CAVE.height) < 0.5, "a vault over the path");
  const b = railBox(RAIL, SPAN.t0, SPAN.t1, 10);
  assert.ok(b.x1 > b.x0 && b.z1 > b.z0);
  assert.ok(Math.abs(railAt(RAIL, 0).x - RAIL[0][0]) < 1e-9);
});

test("layout: 4 rows of 3-5 hazard icicles in the cave, safe lanes of 1.8 m, calm gaps between the rows, clear of the door landing", () => {
  assert.equal(ROWS.length, 4);
  const sizes = ROWS.map((r) => r.spots.length);
  assert.deepEqual(sizes, [3, 4, 5, 4]);
  assert.ok(sizes.every((n) => n >= 3 && n <= 5));
  assert.equal(DEFS.length, 16);
  const ts = DEFS.map((d) => closestOnRail(RAIL, d).t);
  assert.ok(ts.every((t) => t > SPAN.t0 + 10 && t < SPAN.tCp5 - 40), "inside the cave, before the door");
  for (let r = 0; r < 4; r++) {
    const rt = DEFS.map((d, i) => [d.row, ts[i]]).filter(([row]) => row === r).map(([, t]) => t);
    if (r) { const prevMax = Math.max(...DEFS.map((d, i) => [d.row, ts[i]]).filter(([row]) => row === r - 1).map(([, t]) => t)); assert.ok(Math.min(...rt) - prevMax > 80, `a long calm walk between row ${r - 1} and ${r}`); }
  }
  // lanes: the free lateral band of every row (footprint = ring + player radius), over the whole row
  const foot = ICICLE.radius + PR;
  for (const row of ROWS) {
    const free = [];
    for (let l = -3.2; l <= 3.2; l += 0.05) if (row.spots.every(([, lat]) => Math.abs(l - lat) >= foot)) free.push(+l.toFixed(2));
    assert.ok(free.length >= 1.8 / 0.05 - 1, `lane of ${(free.length * 0.05).toFixed(2)} m`);
    assert.ok(free.some((l) => Math.abs(l - row.lane) < 0.06), "the lane middle is free");
  }
  for (const d of DEFS) {
    assert.ok(Math.abs(d.lat) <= 3.0, "over the path, not over the wall");
    assert.ok(d.ceilY - d.len - d.y >= 2.8 && d.ceilY - d.len - d.y <= 4.2, `the tip hangs ${(d.ceilY - d.len - d.y).toFixed(1)} m over the floor (low enough to see and to shoot)`);
    const c = closestOnRail(RAIL, d);
    assert.ok(Math.abs(c.point.y - d.y) < 0.01, "floor height = rail height");
  }
  const door = stage.crystals.find((c) => c.kind === "door"), td = closestOnRail(RAIL, door.ref).t;
  assert.ok(ts.every((t) => td - t > 30), "nothing near the door landing");
});

test("snow.json: the cave stage flag, the three extra gems tucked at the wall, still within the gem cap (T117: 140)", () => {
  assert.equal(json.cave, true);
  assert.ok(stage.gems.length <= 140, `gems ${stage.gems.length}`);
  for (const g of CAVE.gemsFromCp4) {
    const p = railAt(RAIL, SPAN.tCp4 + g.s), nx = p.tz, nz = -p.tx, x = p.x + nx * g.lat, z = p.z + nz * g.lat;
    assert.ok(stage.gems.some((q) => Math.hypot(q.x - x, q.z - z) < 0.2), `a gem at s=${g.s}`);
  }
});

test("cave shell (decor plan): rings along the whole cave, a clear path, a high roof, crystal clusters and roof icicles, glow geometry", () => {
  const plan = snowDecorPlan({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, seed: json.biomes.seed });
  assert.ok(plan.span && plan.cave.rings >= (SPAN.t1 - SPAN.t0) / 3 - 2, `rings ${plan.cave.rings}`);
  assert.ok(plan.cave.clusters >= 40 && plan.cave.drips >= 60, JSON.stringify(plan.cave));
  let glowTris = 0, shellTris = 0, minRoof = 99, minSide = 99;
  for (const c of plan.cells.values()) {
    for (const q of c.cave) {
      if (q.facade) continue;
      for (const [i, pt] of q.a.entries()) {
        const near = closestOnRail(RAIL, { x: pt[0], z: pt[2] }), dy = pt[1] - near.point.y;
        if (i === 4) minRoof = Math.min(minRoof, dy);
        if (i === 1 || i === 2 || i === 6 || i === 7) minSide = Math.min(minSide, Math.hypot(near.point.x - pt[0], near.point.z - pt[2]));
      }
    }
    const g = buildCell(c);
    glowTris += g.glow.indices.length / 3; shellTris += c.cave.length;
    assert.ok(g.glow.positions.length === g.glow.normals.length && g.glow.colors.length / 4 === g.glow.positions.length / 3);
    assert.equal(g.rock.uvs.length / 2, g.rock.positions.length / 3);
  }
  assert.ok(glowTris > 3000, `glow tris ${glowTris}`);
  assert.ok(shellTris > 150);
  assert.ok(minRoof >= 6.5, `the roof stays at least ${minRoof.toFixed(1)} m above the path (camera stays below)`);
  assert.ok(minSide >= 3.4, `the walls stay ${minSide.toFixed(1)} m from the middle: the 7 m path is clear`);
});

test("sounds: a tinkle for the warning and a glassy crack for the shatter exist and play without audio", () => {
  for (const n of ["icicleShake", "icicleCrack"]) assert.ok(Array.isArray(EXTRA_SOUNDS[n]) && EXTRA_SOUNDS[n].length, n);
  const sfx = createSfx(null);
  sfx.icicleShake(); sfx.icicleCrack();
});
