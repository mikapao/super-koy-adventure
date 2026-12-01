// ?stats overlay logic in proto/babylon/src/stats.js (T02, criterion 4).
// stats.js reads location and document when createStats() runs, so this file stubs them. The overlay text is
// read back from the stub element. What the overlay looks like on screen is NOT covered here.
// Run: node --test tests/stats.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStats } from "../proto/babylon/src/stats.js";

const made = [];
globalThis.document = {
  createElement() { const el = { style: {}, textContent: "" }; made.push(el); return el; },
  body: { appendChild() {} },
};
const setSearch = (search) => { globalThis.location = { search }; };

test("without ?stats: no overlay is created and frame() does nothing", () => {
  setSearch("");
  made.length = 0;
  const s = createStats(0);
  s.frame(10);
  s.frame(30);
  assert.equal(made.length, 0);
});

test("?stats at a steady 50 fps (20 ms frames): fps 50, min 50, frame 20.0 ms, first frame 0 ms", () => {
  setSearch("?stats");
  made.length = 0;
  const s = createStats(0);
  for (let t = 0; t <= 1100; t += 20) s.frame(t);
  assert.equal(made.length, 1, "overlay element created");
  assert.equal(made[0].textContent, "fps 50\nmin10s 50\nframe 20.0 ms\nfirst frame 0 ms");
});

test("time to first frame is measured from the start time", () => {
  setSearch("?stats");
  made.length = 0;
  const s = createStats(100);
  s.frame(350); // first frame 250 ms after start
  s.frame(600);
  assert.match(made[0].textContent, /first frame 250 ms/);
});

test("min fps over 10 s keeps a 1 s dip for 10 s, then drops it", () => {
  setSearch("?stats");
  made.length = 0;
  const s = createStats(0);
  const times = [];
  for (let t = 0; t < 5000; t += 20) times.push(t); // 50 fps
  for (let t = 5000; t < 6000; t += 40) times.push(t); // one second at 25 fps
  for (let t = 6000; t <= 18000; t += 20) times.push(t); // back to 50 fps
  let mid = "";
  for (const t of times) {
    s.frame(t);
    if (t === 7000) mid = made[0].textContent;
  }
  assert.match(mid, /min10s 25\b/, "dip is in the 10 s window at 7 s");
  assert.match(made[0].textContent, /min10s 50\b/, "dip has left the 10 s window at 18 s");
});
