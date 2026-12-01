// grantInvuln in src/logic/health.js (T08 respawn invulnerability, contract in team/02_design.md).
// main.js calls refill() before grantInvuln() in applyHealthResult; the last test shows why that order matters.
// Pure logic only: `now` is unpaused game seconds.
// Run: node --test tests/health-invuln.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHealth, hit, fall, refill, grantInvuln, isInvulnerable } from "../src/logic/health.js";

test("grantInvuln starts a 1.5 s window from now and takes no heart", () => {
  const h = createHealth();
  grantInvuln(h, 10);
  assert.equal(h.invulnUntil, 11.5);
  assert.equal(h.hearts, 3);
});

test("grantInvuln returns the same object", () => {
  const h = createHealth();
  assert.equal(grantInvuln(h, 0), h);
});

test("window edges: invulnerable at 1.49 s after the grant, not at exactly 1.5 s", () => {
  const h = createHealth();
  grantInvuln(h, 0);
  assert.equal(isInvulnerable(h, 1.49), true);
  assert.equal(isInvulnerable(h, 1.5), false);
});

test("a hit inside the grant window is ignored (no heart lost)", () => {
  const h = createHealth();
  grantInvuln(h, 0);
  assert.equal(hit(h, 0.1), "ignored");
  assert.equal(h.hearts, 3);
});

test("a hit exactly when the grant window ends is 'hurt'", () => {
  const h = createHealth();
  grantInvuln(h, 0);
  assert.equal(hit(h, 1.5), "hurt");
  assert.equal(h.hearts, 2);
});

test("grantInvuln uses the player's invulnTime (custom 2 s)", () => {
  const h = createHealth({ invulnTime: 2 });
  grantInvuln(h, 5);
  assert.equal(h.invulnUntil, 7);
  assert.equal(isInvulnerable(h, 6.99), true);
  assert.equal(isInvulnerable(h, 7), false);
});

test("grantInvuln replaces an existing window rather than extending it", () => {
  const h = createHealth();
  grantInvuln(h, 0);
  grantInvuln(h, 5);
  assert.equal(h.invulnUntil, 6.5);
});

test("grantInvuln at 0 hearts does not refill (hearts stay 0)", () => {
  const h = createHealth();
  h.hearts = 0;
  grantInvuln(h, 0);
  assert.equal(h.hearts, 0);
});

test("respawn after a fall: fall, grant, then a touch right away is ignored and keeps hearts", () => {
  const h = createHealth();
  assert.equal(fall(h, 0), "respawn");       // 2 hearts
  grantInvuln(h, 0.1);                       // main.js order for a 'respawn' result
  assert.equal(hit(h, 0.5), "ignored");
  assert.equal(h.hearts, 2);
});

test("respawn after the last heart: fall to depleted, refill, then grant gives 3 hearts and a window", () => {
  const h = createHealth();
  fall(h, 0);
  fall(h, 1);
  assert.equal(fall(h, 2), "depleted");      // 0 hearts
  refill(h);                                 // main.js: refill first on 'depleted'
  grantInvuln(h, 2);                         // then the respawn window
  assert.equal(h.hearts, 3);
  assert.equal(hit(h, 2.5), "ignored");
  assert.equal(h.hearts, 3);
  assert.equal(hit(h, 3.5), "hurt");
  assert.equal(h.hearts, 2);
});

test("the window after a respawn expires: a touch at 1.5 s later hurts again", () => {
  const h = createHealth();
  grantInvuln(h, 4);
  assert.equal(isInvulnerable(h, 5.5), false);
  assert.equal(hit(h, 5.5), "hurt");
});

test("order matters: refill after grantInvuln clears the window (why main.js refills first)", () => {
  const h = createHealth();
  grantInvuln(h, 0);
  refill(h);
  assert.equal(isInvulnerable(h, 0.1), false);
  assert.equal(hit(h, 0.1), "hurt");
});
