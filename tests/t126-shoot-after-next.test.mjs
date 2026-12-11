// T126: the shoot button was dead after Stages -> clear -> Next. Cause: the shot cooldown (logic/shot.js shooter.readyAt) is kept in
// game-clock seconds and the clock restarts at 0 on every stage start, but the shooter was made once and never reset, so after a stage of
// N seconds every shot of the next stage was refused until its clock passed N. Fix: main.js startStage resets the shooter with the clock.
// Run: node --test tests/t126-shoot-after-next.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createShooter, shootTick } from "../src/logic/shot.js";

test("the mechanism: a shooter kept from a 600 s stage refuses shots when the clock restarts at 0; a fresh one fires", () => {
  const s = createShooter();
  assert.equal(shootTick(s, 600, false, true), true, "last shot of the forest at 600 s");
  // next stage: the clock is back at 0
  let fired = 0;
  for (let t = 0; t < 10; t += 0.5) if (shootTick(s, t, false, true)) fired++;
  assert.equal(fired, 0, "the old shooter blocks every press of the new stage");
  Object.assign(s, createShooter()); // what main.js now does with the clock reset
  assert.equal(shootTick(s, 0, false, true), true, "reset: the first press fires");
});

test("main.js: the stage start resets the shooter right where the game clock goes back to 0", () => {
  const src = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const i = src.indexOf("    gameTime = 0;\n");
  assert.ok(i > 0, "the stage-start clock reset is there");
  const after = src.slice(i, i + 600);
  assert.match(after, /Object\.assign\(shooter, createShooter\(\)\)/, "the shooter is reset with the clock");
  assert.equal((src.match(/^ +gameTime = 0;/gm) || []).length, 1, "the clock is reset in one place only (else that place needs the shooter reset too)");
});
