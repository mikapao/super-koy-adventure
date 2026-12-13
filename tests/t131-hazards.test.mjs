// T131 (owner 2026-12-13): every falling / rolling / crashing hazard costs one heart when it actually reaches Mikha, through one rule
// (logic/health.js hazardHit, used by main.js damagePlayer): a hit = -1 heart, a miss = nothing, invulnerable (the hurt blink or the dev
// "Can't get hurt" switch) = nothing. Falling off the path costs a heart on every stage (no stage file says "fallCostsHeart": false).
// Pure logic, no Babylon. Run: node --test tests/t131-hazards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHealth, hazardHit, fall, isInvulnerable } from "../src/logic/health.js";
import { ICICLE, createIcicleRun, stepIcicles, knockIcicle } from "../src/logic/icicles.js";
import { SNOW, createSnowballRun, stepSnowballs, anySnowballTouches } from "../src/logic/snowballs.js";
import { createBoss, startBoss, updateBoss } from "../src/logic/boss.js";
import { WOLF, createWolfBoss, startWolfBoss, updateWolfBoss } from "../src/logic/wolfBoss.js";
import { createRoller, stepRoller, rollerTouches } from "../src/logic/movers.js";
import { rollingLane } from "../src/world/setpieces/moving.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const P = cfg.player;
const DT = 1 / 60;

// The three outcomes for one hazard. reached(feet) -> true when the hazard's own rules say it reached her at `feet`.
function threeWays(name, reached, onFeet, offFeet) {
  assert.equal(reached(onFeet), true, `${name}: reaches her`);
  assert.equal(reached(offFeet), false, `${name}: misses her`);
  // hit: -1 heart, then the hurt blink
  const h = createHealth(), h0 = h.hearts;
  assert.equal(hazardHit(h, 10), "hurt", `${name}: hurt`);
  assert.equal(h.hearts, h0 - 1, `${name}: one heart`);
  assert.ok(isInvulnerable(h, 10.5), `${name}: blink`);
  // still touching during the blink (no chain hits): nothing
  assert.equal(hazardHit(h, 10.5), "ignored", `${name}: no chain hit in the blink`);
  assert.equal(h.hearts, h0 - 1);
  // miss: nothing is called, nothing changes
  const m = createHealth();
  if (reached(offFeet)) hazardHit(m, 10);
  assert.equal(m.hearts, m.max, `${name}: a miss costs nothing`);
  // dev "Can't get hurt"
  const d = createHealth();
  assert.equal(hazardHit(d, 10, true), "ignored", `${name}: invincible`);
  assert.equal(d.hearts, d.max);
}

// ---------- falling icicles (T114), incl. one knocked down early by a shot ----------
const icRun = () => createIcicleRun([{ id: "t", row: 0, x: 0, y: 0, z: 0, ceilY: 7, len: ICICLE.len, lat: 0 }]);
function icicleLands(feet, { knock = false, invincible = false } = {}) { // knock = a shot drops it at once while she stands at feet
  const r = icRun();
  if (knock) knockIcicle(r.icicles[0]);
  for (let t = 0; t < 3; t += DT) for (const e of stepIcicles(r, DT, feet, P.radius, { invincible })) if (e.type === "land") return e.hitPlayer;
  return false;
}
test("falling icicle: a hit costs one heart, a miss nothing, invulnerable nothing", () => {
  const reached = (feet) => { // triggered from 4 m away, then she stands at `feet` when it lands
    const r = icRun();
    let hitP = false;
    stepIcicles(r, DT, { x: 4, y: 0, z: 0 }, P.radius);
    for (let t = 0; t < 3; t += DT) for (const e of stepIcicles(r, DT, feet, P.radius)) if (e.type === "land") hitP = e.hitPlayer;
    return hitP;
  };
  threeWays("icicle", reached, { x: 0, y: 0, z: 0 }, { x: ICICLE.radius + P.radius + 0.3, y: 0, z: 0 });
  // the dev switch also reaches the rule itself
  const r = icRun(); let hp = null;
  stepIcicles(r, DT, { x: 4, y: 0, z: 0 }, P.radius);
  for (let t = 0; t < 3; t += DT) for (const e of stepIcicles(r, DT, { x: 0, y: 0, z: 0 }, P.radius, { invincible: true })) if (e.type === "land") hp = e.hitPlayer;
  assert.equal(hp, false);
});
test("icicle knocked down early by a shot: lands on her = one heart (T131), beside her = nothing", () => {
  assert.equal(icicleLands({ x: 0, y: 0, z: 0 }, { knock: true }), true);
  assert.equal(icicleLands({ x: 3, y: 0, z: 0 }, { knock: true }), false);
  assert.equal(icicleLands({ x: 0, y: 0, z: 0 }, { knock: true, invincible: true }), false);
});

// ---------- rolling snowballs (T116) ----------
test("rolling snowball: a hit costs one heart, a miss nothing, invulnerable nothing", () => {
  const def = { id: "t", x: 0, y: 0, z: 0, yaw: 0, hw: 2.5, wall: 1, phase: 0 };
  const reached = (feet) => {
    const run = createSnowballRun([def]);
    let touched = false;
    for (let t = 0; t < SNOW.roll; t += DT) { stepSnowballs(run, t); if (anySnowballTouches(run, feet, P)) touched = true; }
    return touched;
  };
  threeWays("snowball", reached, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: SNOW.radius + 2 });
});

// ---------- rolling logs (forest, T28 / T53) ----------
test("rolling log: a hit costs one heart, a miss nothing, invulnerable nothing", () => {
  const def = rollingLane({ length: 16 }, { x: 0, y: 0, z: 0, yaw: 0 }).rollers[0];
  const reached = (feet) => {
    const r = createRoller(def);
    for (let t = 0; t < 20; t += DT) { stepRoller(r, def, DT); if (rollerTouches(r, def, feet, P)) return true; }
    return false;
  };
  const mid = { x: (def.from.x + def.to.x) / 2, y: def.from.y, z: (def.from.z + def.to.z) / 2 };
  threeWays("log", reached, mid, { x: mid.x + 30, y: mid.y, z: mid.z + 30 });
});

// ---------- the bear's rocks (T69 / T70) ----------
test("bear's rock: a hit costs one heart, a miss nothing, invulnerable nothing", () => {
  const DEF = { bear: { x: 0, z: -10 }, fence: { x: 0, z: -4 }, groundY: 0, arena: { x: 0, z: 0, r: 6 } };
  const reached = (feet) => {
    const b = createBoss(DEF, () => 0.5); startBoss(b);
    let rock = null;
    for (let i = 0; i < 100000; i++) {
      for (const e of updateBoss(b, 0.01, rock ? feet : { x: 0, y: 0, z: 0 }, P.radius)) {
        if (e.type === "throw" && !rock) rock = e.rock;
        if (e.type === "land" && e.rock === rock) return e.hitPlayer;
      }
    }
    throw new Error("no landing");
  };
  threeWays("rock", reached, { x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 3 });
});

// ---------- the wolf's charge and frost breath (T125 / T128) ----------
const WDEF = {
  arena: { x: 0, z: 0, r: 18 }, groundY: 0, wolfHome: { x: 0, z: 12 },
  pillars: [{ x: 7, z: 0, r: 1 }], lamps1: [{ x: -12, z: 8 }], lamps2: [{ x: 14, z: 4 }],
  wolfSpot1: { x: 10, z: 6 }, wolfSpot2: { x: -4, z: 10 },
};
test("wolf charge: a hit costs one heart (once per charge), a miss nothing, invulnerable nothing", () => {
  const reached = (feet) => {
    const b = createWolfBoss(WDEF); startWolfBoss(b);
    let hits = 0;
    const aim = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 60 * 20 && b.wolf.state !== "recover"; i++) {
      for (const e of updateWolfBoss(b, DT, b.lane && b.lane.locked ? feet : aim, P.radius)) if (e.type === "hit" && e.source === "charge") hits++;
    }
    assert.ok(hits <= 1, "one hit per charge");
    return hits === 1;
  };
  threeWays("charge", reached, { x: 0, y: 0, z: 0 }, { x: 8, y: 0, z: -8 });
});
test("wolf frost breath: a hit in the red zone costs one heart, a miss nothing, invulnerable nothing", () => {
  const reached = (feet) => {
    const b = createWolfBoss(WDEF); startWolfBoss(b);
    const at = { x: -10, y: 0, z: -2 };
    for (const p of b.pillars) p.alive = false; // straight into round 3 (as main.js does for the dev round jump), then a breath at once
    b.phase = "pause"; b.round = 2; b.time = WOLF.phasePause; b.wolf.state = "recover"; b.wolf.t = 2;
    updateWolfBoss(b, DT, at, P.radius);
    assert.equal(b.phase, "lamps");
    b.breathTimer = 0.05;
    for (let i = 0; i < 60 * 5; i++) {
      const ev = updateWolfBoss(b, DT, b.breath.active ? feet : at, P.radius);
      if (ev.some((e) => e.type === "breath")) return ev.some((e) => e.type === "hit" && e.source === "breath");
    }
    throw new Error("no breath");
  };
  threeWays("breath", reached, { x: -10, y: 0, z: -2 }, { x: -6, y: 0, z: -2 });
});

// ---------- falls (owner addition 2026-12-13) ----------
test("falling off the path costs one heart on every stage: no stage file sets fallCostsHeart false", () => {
  const dir = new URL("../public/stages/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const j = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    assert.notEqual(j.fallCostsHeart, false, `${f} still makes falls free`);
  }
  const h = createHealth();
  assert.equal(fall(h, 0), "respawn");
  assert.equal(h.hearts, h.max - 1);
});
