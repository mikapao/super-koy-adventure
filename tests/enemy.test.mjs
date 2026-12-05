// Placeholder blob enemy state machine in src/logic/enemy.js (T08, contract in team/02_design.md).
// Pure logic only: `dt` and times are seconds. Visuals, the poof sparkles and contact feel are browser checks.
// Run: node --test tests/enemy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENEMY, createEnemy, updateEnemy, damageEnemy, canHurt } from "../src/logic/enemy.js";

// Steps the enemy `n` times with a fixed dt. Returns the enemy.
function run(e, n, dt, playerPos) {
  for (let i = 0; i < n; i++) updateEnemy(e, dt, playerPos);
  return e;
}

const NEAR = { x: 3, z: 0 };     // 3 m from an enemy at the origin
const FAR = { x: 20, z: 0 };     // 20 m away, outside the 6 m aggro range

// ---- creation ----

test("createEnemy starts idle, alive, with 4 HP and not removed", () => {
  const e = createEnemy({ id: "b1", x: 1, z: 2 });
  assert.equal(e.id, "b1");
  assert.equal(e.type, "blob");
  assert.equal(e.state, "idle");
  assert.equal(e.hp, 4);
  assert.equal(e.hp, ENEMY.hp);
  assert.equal(e.alive, true);
  assert.equal(e.removed, false);
  assert.equal(e.x, 1);
  assert.equal(e.z, 2);
});

test("createEnemy with a single patrol point is treated as no patrol", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }] });
  assert.equal(e.patrol, null);
});

test("createEnemy with two patrol points keeps them", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  assert.equal(e.patrol.length, 2);
});

// ---- state cycle: idle -> wobble -> hop -> idle ----

test("idle with the player within 6 m waits 1.0 s, then starts wobbling", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 3, 0.25, NEAR);                    // 0.75 s
  assert.equal(e.state, "idle", "still idle at 0.75 s");
  run(e, 1, 0.25, NEAR);                    // 1.0 s
  assert.equal(e.state, "wobble");
  assert.equal(e.t, 0, "wobble timer starts at 0");
});

test("wobble lasts 0.6 s, does not move, then hops", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);                    // now wobble
  assert.equal(e.state, "wobble");
  run(e, 2, 0.2, NEAR);                     // 0.4 s into the wobble
  assert.equal(e.state, "wobble");
  assert.equal(e.x, 0, "no movement while telegraphing");
  assert.equal(e.z, 0, "no movement while telegraphing");
  updateEnemy(e, 0.2, NEAR);                // 0.6 s into the wobble
  assert.equal(e.state, "hop");
  assert.equal(e.t, 0);
});

test("hop heads toward the player's position at the moment it starts (player at +x gives hopX 1, hopZ 0)", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);
  run(e, 3, 0.2, NEAR);
  assert.equal(e.state, "hop");
  assert.ok(Math.abs(e.hopX - 1) < 1e-9);
  assert.ok(Math.abs(e.hopZ) < 1e-9);
});

test("hop covers 1.5 m/s for 0.5 s (0.75 m), then returns to idle", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);                    // wobble
  run(e, 3, 0.2, NEAR);                     // hop begins
  assert.equal(e.state, "hop");
  run(e, 2, 0.25, NEAR);                    // 0.5 s of hop
  assert.equal(e.state, "idle");
  assert.ok(Math.abs(e.x - 0.75) < 1e-9, `expected x 0.75, got ${e.x}`);
  assert.ok(Math.abs(e.z) < 1e-9);
  assert.equal(e.t, 0);
});

test("hop keeps its locked direction even if the player moves during the hop", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);
  run(e, 3, 0.2, NEAR);                     // hop locked toward +x
  updateEnemy(e, 0.25, { x: -3, z: 0 });    // player jumps to the other side
  assert.ok(e.x > 0, "still moving toward +x");
  assert.ok(Math.abs(e.z) < 1e-9);
});

test("full cycle: idle -> wobble -> hop -> idle -> wobble again while the player stays near", () => {
  const e = createEnemy({ x: 0, z: 0 });
  const seen = [];
  const pushState = () => { if (seen[seen.length - 1] !== e.state) seen.push(e.state); };
  for (let i = 0; i < 40; i++) { updateEnemy(e, 0.25, NEAR); pushState(); }
  assert.deepEqual(seen.slice(0, 5), ["idle", "wobble", "hop", "idle", "wobble"]);
});

test("wobble with the player gone beyond 6 m returns to idle without hopping", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);                    // wobble
  run(e, 3, 0.2, FAR);                      // wobble ends, player far
  assert.equal(e.state, "idle");
  assert.equal(e.x, 0, "no hop");
  assert.equal(e.z, 0, "no hop");
});

test("idle with the player far away never starts a wobble", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 40, 0.25, FAR);
  assert.equal(e.state, "idle");
});

// ---- aggro range edge (6 m) ----

test("player at exactly 6 m counts as near (wobble starts)", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, { x: 6, z: 0 });
  assert.equal(e.state, "wobble");
});

test("player at 6.01 m does not count as near (no wobble)", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 40, 0.25, { x: 6.01, z: 0 });
  assert.equal(e.state, "idle");
});

// ---- patrol when the player is far ----

test("patrol: walks toward the next point at 0.8 m/s while the player is far", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 5, 0.5, FAR);                      // 2.5 s * 0.8 = 2.0 m
  assert.ok(Math.abs(e.x - 2) < 1e-9, `expected x 2, got ${e.x}`);
  assert.equal(e.patrolIdx, 1, "still heading for the second point");
});

test("patrol: reaching a point switches to the next one and turns back", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 10, 0.5, FAR);                     // 5 s * 0.8 = 4.0 m, arrives at (4, 0)
  assert.ok(Math.abs(e.x - 4) < 1e-6, `expected x 4, got ${e.x}`);
  assert.equal(e.patrolIdx, 0, "next target is the first point");
  run(e, 5, 0.5, FAR);
  assert.ok(Math.abs(e.x - 2) < 1e-6, `expected x 2 on the way back, got ${e.x}`);
});

test("patrol: does not move while the player is near (stands and telegraphs instead)", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 3, 0.25, NEAR);                    // 0.75 s, still in idle delay
  assert.equal(e.x, 0);
  assert.equal(e.z, 0);
});

test("no patrol and far player: the enemy stays where it was placed", () => {
  const e = createEnemy({ x: 2, z: 3 });
  run(e, 40, 0.25, FAR);
  assert.equal(e.x, 2);
  assert.equal(e.z, 3);
});

// ---- idle wait after leaving patrol (T20, M1 review note; design section 2) ----

test("patrolling enemy with the player far walks its patrol and never wobbles", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 40, 0.25, FAR);                    // 10 s of patrol
  assert.equal(e.state, "idle");
  assert.equal(e.t, 0, "idle timer stays at 0 while the player is far");
});

test("after patrolling, the first wobble waits the full 1.0 s idle time once the player comes near", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 20, 0.25, FAR);                    // 5 s of patrol, player far
  run(e, 1, 0.25, NEAR);                    // 0.25 s
  assert.equal(e.state, "idle", "no wobble on the first step near");
  run(e, 2, 0.25, NEAR);                    // 0.75 s
  assert.equal(e.state, "idle", "still waiting at 0.75 s");
  run(e, 1, 0.25, NEAR);                    // 1.0 s
  assert.equal(e.state, "wobble", "wobbles at 1.0 s");
});

test("a patrolling enemy whose player arrives mid-patrol also waits 1.0 s before wobbling", () => {
  const e = createEnemy({ x: 0, z: 0, patrol: [{ x: 0, z: 0 }, { x: 4, z: 0 }] });
  run(e, 4, 0.25, FAR);                     // 1 s of patrol
  run(e, 3, 0.25, NEAR);                    // 0.75 s near
  assert.equal(e.state, "idle");
  run(e, 1, 0.25, NEAR);                    // 1.0 s near
  assert.equal(e.state, "wobble");
});

// ---- hit flash, hits, defeat ----

test("first hit: 'hit', 3 HP left, still alive, flashes, state unchanged", () => {
  const e = createEnemy({ x: 0, z: 0 });
  assert.equal(damageEnemy(e), "hit");
  assert.equal(e.hp, 3);
  assert.equal(e.alive, true);
  assert.equal(e.state, "idle");
  assert.equal(e.hitFlash, ENEMY.flashTime);
});

test("hit flash fades to 0 after 0.2 s", () => {
  const e = createEnemy({ x: 0, z: 0 });
  damageEnemy(e);
  updateEnemy(e, 0.1, FAR);
  assert.ok(Math.abs(e.hitFlash - 0.1) < 1e-9);
  updateEnemy(e, 0.1, FAR);
  assert.equal(e.hitFlash, 0);
});

test("fourth hit: 'defeated', 0 HP, alive false, state poof", () => {
  const e = createEnemy({ x: 0, z: 0 });
  damageEnemy(e); damageEnemy(e); damageEnemy(e);
  assert.equal(damageEnemy(e), "defeated");
  assert.equal(e.hp, 0);
  assert.equal(e.alive, false);
  assert.equal(e.state, "poof");
  assert.equal(e.poofT, 0);
});

test("a hit that takes it to 0 directly (n = 5) clamps HP at 0 and is 'defeated'", () => {
  const e = createEnemy({ x: 0, z: 0 });
  assert.equal(damageEnemy(e, 5), "defeated");
  assert.equal(e.hp, 0);
});

test("damage after defeat is a no-op that still reports 'defeated'", () => {
  const e = createEnemy({ x: 0, z: 0 });
  for (let i = 0; i < 4; i++) damageEnemy(e);
  assert.equal(damageEnemy(e), "defeated");
  assert.equal(e.hp, 0);
  assert.equal(e.state, "poof");
});

test("a hit during the wobble does not cancel the telegraph", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);                    // wobble
  damageEnemy(e);
  assert.equal(e.state, "wobble");
});

// ---- poof and removal ----

test("poof holds for 0.5 s, does not move, then is removed", () => {
  const e = createEnemy({ x: 1, z: 1 });
  for (let k = 0; k < ENEMY.hp; k++) damageEnemy(e); // T61: 4 shots
  updateEnemy(e, 0.25, NEAR);
  assert.equal(e.removed, false, "not removed at 0.25 s");
  assert.equal(e.state, "poof");
  assert.equal(e.x, 1);
  assert.equal(e.z, 1);
  updateEnemy(e, 0.25, NEAR);
  assert.equal(e.poofT, 0.5);
  assert.equal(e.removed, true, "removed at 0.5 s");
});

test("poof is not interrupted by the player walking up to it", () => {
  const e = createEnemy({ x: 0, z: 0 });
  for (let k = 0; k < ENEMY.hp; k++) damageEnemy(e); // T61: 4 shots
  run(e, 2, 0.25, NEAR);
  assert.equal(e.state, "poof");
  assert.equal(e.removed, true);
});

// ---- canHurt ----

test("canHurt is true in idle, wobble and hop", () => {
  const e = createEnemy({ x: 0, z: 0 });
  assert.equal(canHurt(e), true, "idle");
  run(e, 4, 0.25, NEAR);
  assert.equal(e.state, "wobble");
  assert.equal(canHurt(e), true, "wobble");
  run(e, 3, 0.2, NEAR);
  assert.equal(e.state, "hop");
  assert.equal(canHurt(e), true, "hop");
});

test("canHurt is still true after one hit (alive, not poofing)", () => {
  const e = createEnemy({ x: 0, z: 0 });
  damageEnemy(e);
  assert.equal(canHurt(e), true);
});

test("canHurt is false while poofing", () => {
  const e = createEnemy({ x: 0, z: 0 });
  for (let k = 0; k < ENEMY.hp; k++) damageEnemy(e); // T61: 4 shots
  assert.equal(canHurt(e), false);
  updateEnemy(e, 0.25, FAR);
  assert.equal(canHurt(e), false);
});

test("canHurt is false after defeat during a hop (state is poof)", () => {
  const e = createEnemy({ x: 0, z: 0 });
  run(e, 4, 0.25, NEAR);
  run(e, 3, 0.2, NEAR);
  assert.equal(e.state, "hop");
  for (let k = 0; k < ENEMY.hp; k++) damageEnemy(e); // T61: 4 shots
  assert.equal(canHurt(e), false);
});

test("canHurt is false after removal", () => {
  const e = createEnemy({ x: 0, z: 0 });
  for (let k = 0; k < ENEMY.hp; k++) damageEnemy(e); // T61: 4 shots
  run(e, 3, 0.25, FAR);
  assert.equal(e.removed, true);
  assert.equal(canHurt(e), false);
});
