// Hearts / invulnerability rules in src/logic/health.js (T07, contract in team/02_design.md).
// Pure logic only: `now` is unpaused game seconds. Pause, blink and HUD hearts are browser checks, not here.
// Run: node --test tests/health.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHealth, hit, fall, isInvulnerable, refill } from "../src/logic/health.js";

test("createHealth defaults: 3 hearts, 1.5 s invulnerability, not invulnerable at start", () => {
  const h = createHealth();
  assert.equal(h.max, 3);
  assert.equal(h.hearts, 3);
  assert.equal(h.invulnTime, 1.5);
  assert.equal(isInvulnerable(h, 0), false);
});

test("createHealth accepts custom max and invulnTime", () => {
  const h = createHealth({ max: 5, invulnTime: 2 });
  assert.equal(h.hearts, 5);
  hit(h, 0);
  assert.equal(h.invulnUntil, 2);
});

test("hit takes one heart and returns 'hurt' on a fresh player", () => {
  const h = createHealth();
  assert.equal(hit(h, 0), "hurt");
  assert.equal(h.hearts, 2);
});

test("invulnerability window: still invulnerable at 1.49 s, not at exactly 1.5 s", () => {
  const h = createHealth();
  hit(h, 0);
  assert.equal(isInvulnerable(h, 1.49), true);
  assert.equal(isInvulnerable(h, 1.5), false);
});

test("hit at 1.49 s is ignored (no heart lost, window not restarted)", () => {
  const h = createHealth();
  hit(h, 0);
  assert.equal(hit(h, 1.49), "ignored");
  assert.equal(h.hearts, 2);
  assert.equal(h.invulnUntil, 1.5);
});

test("hit at exactly 1.5 s is a new hit (hurt, -1 heart)", () => {
  const h = createHealth();
  hit(h, 0);
  assert.equal(hit(h, 1.5), "hurt");
  assert.equal(h.hearts, 1);
  assert.equal(h.invulnUntil, 3);
});

test("window edges work with a non-zero start time (hit at 10 s)", () => {
  const h = createHealth();
  hit(h, 10);
  assert.equal(isInvulnerable(h, 11.49), true);
  assert.equal(isInvulnerable(h, 11.5), false);
  assert.equal(hit(h, 11.49), "ignored");
  assert.equal(hit(h, 11.5), "hurt");
});

test("repeated hits inside the window do not extend it", () => {
  const h = createHealth();
  hit(h, 0);
  hit(h, 0.5);
  hit(h, 1.0);
  assert.equal(h.hearts, 2);
  assert.equal(h.invulnUntil, 1.5);
});

test("three hits spaced past the window: hurt, hurt, depleted; hearts stop at 0", () => {
  const h = createHealth();
  assert.equal(hit(h, 0), "hurt");
  assert.equal(hit(h, 2), "hurt");
  assert.equal(hit(h, 4), "depleted");
  assert.equal(h.hearts, 0);
});

test("hit at 0 hearts (outside window) returns 'depleted' and keeps hearts at 0", () => {
  const h = createHealth();
  h.hearts = 0;
  assert.equal(hit(h, 5), "depleted");
  assert.equal(h.hearts, 0);
});

test("hit inside the window while at 0 hearts is ignored (window is checked first)", () => {
  const h = createHealth();
  hit(h, 0); // 2 hearts, invulnerable until 1.5
  h.hearts = 0; // set up 0 hearts directly; only the window matters for this edge
  assert.equal(hit(h, 1), "ignored");
  assert.equal(h.hearts, 0);
});

test("fall takes one heart and returns 'respawn' while hearts remain", () => {
  const h = createHealth();
  assert.equal(fall(h, 0), "respawn");
  assert.equal(h.hearts, 2);
  assert.equal(fall(h, 1), "respawn");
  assert.equal(h.hearts, 1);
});

test("fall taking the last heart returns 'depleted' and leaves 0 hearts", () => {
  const h = createHealth();
  fall(h, 0);
  fall(h, 1);
  assert.equal(fall(h, 2), "depleted");
  assert.equal(h.hearts, 0);
});

test("fall at 0 hearts stays 'depleted' and never goes negative", () => {
  const h = createHealth();
  h.hearts = 0;
  assert.equal(fall(h, 0), "depleted");
  assert.equal(h.hearts, 0);
});

test("fall ignores invulnerability: loses a heart during the 1.5 s window", () => {
  const h = createHealth();
  hit(h, 0); // 2 hearts, invulnerable until 1.5
  assert.equal(fall(h, 0.5), "respawn");
  assert.equal(h.hearts, 1);
});

test("fall during invulnerability can still deplete hearts", () => {
  const h = createHealth();
  hit(h, 0); // 2 hearts
  assert.equal(fall(h, 0.2), "respawn"); // 1
  assert.equal(fall(h, 0.4), "depleted"); // 0, still inside window
  assert.equal(h.hearts, 0);
});

test("fall does not start an invulnerability window", () => {
  const h = createHealth();
  fall(h, 0);
  assert.equal(isInvulnerable(h, 0.1), false);
  assert.equal(hit(h, 0.1), "hurt", "a hit right after a fall is not ignored");
});

test("refill restores max hearts, clears the window, and returns the same object", () => {
  const h = createHealth();
  hit(h, 0);
  fall(h, 0.5);
  const back = refill(h);
  assert.equal(back, h);
  assert.equal(h.hearts, 3);
  assert.equal(h.invulnUntil, -Infinity);
  assert.equal(isInvulnerable(h, 0.6), false);
});

test("after refill a hit at once is 'hurt' (window cleared), not 'ignored'", () => {
  const h = createHealth();
  hit(h, 0); // invulnerable until 1.5
  refill(h);
  assert.equal(hit(h, 0.2), "hurt");
  assert.equal(h.hearts, 2);
});

test("refill from 0 hearts gives max hearts again (depleted -> refill -> 3)", () => {
  const h = createHealth();
  fall(h, 0);
  fall(h, 1);
  fall(h, 2);
  assert.equal(h.hearts, 0);
  refill(h);
  assert.equal(h.hearts, 3);
});

test("isInvulnerable is false for a brand-new player at any non-negative time", () => {
  const h = createHealth();
  assert.equal(isInvulnerable(h, 0), false);
  assert.equal(isInvulnerable(h, 1000), false);
});
