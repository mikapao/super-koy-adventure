// T155: the auto-pilot bot flies the whole balloon sky zone (public/stages/candy-sky.json) with src/logic/balloonFlight.js: from the start
// and from every checkpoint (Continue with the saved gem list), with a quick and a slow, late thumb, at the game's fixed step. It must never
// bump, collect every gem and land at the dock in 3-4 minutes. A pilot who never steers loses her hearts and restarts at the checkpoint.
// Run: npm run test:stages
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareCourse, validateCourse, contact, balloonCaps, obstaclesNear } from "../../src/logic/balloonCourse.js";
import { FLIGHT, BOT, createFlight, startFlight, stepFlight, restartFlight, autopilot, gemsBefore } from "../../src/logic/balloonFlight.js";

const C = prepareCourse(JSON.parse(readFileSync(new URL("../../public/stages/candy-sky.json", import.meta.url), "utf8")));

// Flies until done (or 400 s). lag = frames between the bot's choice and the stick (a child's reaction time).
function fly({ cp = -1, bot = BOT, lag = 0, dt = 1 / 120 } = {}) {
  const f = createFlight(C, { cp, collected: gemsBefore(C, cp) }), memo = { dt };
  startFlight(f);
  const queue = [];
  let t = 0, bumps = 0, minClear = Infinity, edges = 0;
  while (f.phase !== "done" && t < 400) {
    queue.push(autopilot(f, memo, bot));
    const input = queue.length > lag ? queue.shift() : { x: 0, y: 0 };
    for (const e of stepFlight(f, input, dt)) { if (e.type === "bump") bumps++; if (e.type === "edge") edges++; }
    const near = obstaclesNear(C, f.s);
    if (near.length) minClear = Math.min(minClear, contact(balloonCaps(f.s, f.u, f.v, f.lean), near, f.s / C.speed).clear);
    t += dt;
  }
  return { f, t, bumps, minClear, edges };
}

test("the course file passes the validator", () => {
  assert.deepEqual(validateCourse(C, { steerMax: FLIGHT.steerMax }).errors, []);
});

test("bot from the start: 0 bumps, every gem, at the dock in 3-4 minutes", () => {
  const r = fly();
  console.log(`  start: ${r.t.toFixed(1)} s, ${r.f.gems.found}/${C.gems.length} gems, min clearance ${r.minClear.toFixed(2)} m, ${r.edges} edge puffs`);
  assert.equal(r.f.phase, "done");
  assert.equal(r.bumps, 0);
  assert.equal(r.f.health.hearts, FLIGHT.hearts);
  assert.equal(r.f.gems.found, C.gems.length, "the gem line is flyable all the way");
  assert.ok(r.t >= 180 && r.t <= 240, `${r.t.toFixed(1)} s`);
  assert.ok(r.minClear >= 0.5, "never a near-scrape");
  assert.equal(r.edges, 0, "the gem line never leads into the soft cloud walls");
  assert.equal(r.f.cp, C.checkpoints.length - 1, "every arch crossed");
});

test("bot from every checkpoint (Continue with the saved gems): 0 bumps, all gems", () => {
  for (let cp = 0; cp < C.checkpoints.length; cp++) {
    const r = fly({ cp });
    assert.equal(r.f.phase, "done", `cp ${cp + 1}`);
    assert.equal(r.bumps, 0, `cp ${cp + 1}`);
    assert.equal(r.f.gems.found, C.gems.length, `cp ${cp + 1}`);
  }
});

test("a slow, late thumb (stick 3 units/s, 0.25 s reaction) at 60 fps still never bumps", () => {
  const r = fly({ bot: { ...BOT, stickRate: 3 }, lag: 15, dt: 1 / 60 });
  console.log(`  slow thumb: min clearance ${r.minClear.toFixed(2)} m`);
  assert.equal(r.f.phase, "done");
  assert.equal(r.bumps, 0);
});

test("a pilot who never steers: 3 bumps, lost, restart after the last arch with full hearts and the gems kept; then the bot finishes", () => {
  const f = createFlight(C);
  startFlight(f);
  let t = 0;
  const bumps = [];
  while (f.phase === "flying" && t < 300) { for (const e of stepFlight(f, { x: 0, y: 0 }, 1 / 120)) if (e.type === "bump") bumps.push(e); t += 1 / 120; }
  assert.equal(f.phase, "lost");
  assert.deepEqual(bumps.map((b) => b.hearts), [2, 1, 0]);
  const found = f.gems.found, cp = f.cp;
  restartFlight(f);
  const sp = cp >= 0 ? C.checkpoints[cp].restart.s : C.start.s;
  assert.equal(f.s, sp); assert.equal(f.u, 0); assert.equal(f.v, 0);
  assert.equal(f.health.hearts, FLIGHT.hearts);
  assert.equal(f.gems.found, found);
  startFlight(f);
  const memo = { dt: 1 / 120 };
  let more = 0;
  t = 0;
  while (f.phase !== "done" && t < 400) { for (const e of stepFlight(f, autopilot(f, memo), 1 / 120)) if (e.type === "bump") more++; t += 1 / 120; }
  assert.equal(f.phase, "done");
  assert.equal(more, 0);
});
