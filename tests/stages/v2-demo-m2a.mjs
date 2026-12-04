// T46 stage run: the v2 demo walk or sprint bot over public/stages/m2a-test.json (5.8 km, 5 checkpoints), moved out of
// tests/v2-demo-bots.test.mjs without changing the checks. Bot rules and runner: tests/v2-demo-run.mjs (T34).
// Each run file (v2-demo-m2a-walk.test.mjs, v2-demo-m2a-sprint.test.mjs) calls registerV2DemoM2a with one mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runOnce } from "../v2-demo-run.mjs";

const MIN_SEGMENT_S = 120; // design rule: each checkpoint segment takes at least 2 minutes at the fastest

export function registerV2DemoM2a(sprint) {
  const mode = sprint ? "sprint" : "walk";
  const file = "m2a-test.json";

  test(`v2 demo ${file}: the ${mode} bot reaches the goal with no falls`, () => {
    const run = runOnce(file, sprint);
    console.log(`# ${file} ${mode}: outcome=${run.outcome} sim=${run.simT.toFixed(1)} s jumps=${run.jumps} falls=${run.falls} rail=${run.railLen.toFixed(1)} m movers=${run.movers} ${run.note}`);
    assert.equal(run.falls, 0, `falls: ${run.note}`);
    assert.equal(run.outcome, "goal", `bot did not reach the goal: ${run.outcome} (${run.note})`);
  });

  test(`v2 demo ${file}: the ${mode} bot lights every checkpoint, in order`, () => {
    const run = runOnce(file, sprint);
    const lit = run.cpTime.map((t) => t !== null);
    assert.ok(lit.every(Boolean), `checkpoints lit: ${lit.map((b) => (b ? 1 : 0)).join(",")}`);
    for (let i = 1; i < run.cpTime.length; i++) assert.ok(run.cpTime[i] > run.cpTime[i - 1], `checkpoint ${i + 1} lit after ${i}`);
  });

  if (sprint) {
    test("v2 demo m2a-test: the sprint bot takes at least 120 s between checkpoints (the stage-length rule, v2)", () => {
      const run = runOnce("m2a-test.json", true);
      for (const seg of run.segments) console.log(`# m2a-test sprint segment ${seg.name}: ${seg.time === null ? "not reached" : seg.time.toFixed(1) + " s"}`);
      const short = run.segments.filter((s) => s.time === null || s.time < MIN_SEGMENT_S);
      assert.equal(short.length, 0, short.map((s) => `${s.name} ${s.time === null ? "not reached" : s.time.toFixed(1) + " s"}`).join("; "));
    });
  }
}
