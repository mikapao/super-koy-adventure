// T26 checks: src/audio/sfx.js (pure parts and the no-audio createSfx(null) path) and the forest mist
// values in src/world/themes.js. createSfx(null) runs in Node with no AudioContext, so every call must be a no-op.
// The fog-range check reads ACTIVE_RANGE and KEEP_RANGE from src/world/chunks.js, which needs Babylon, so
// chunks.js is imported only after loadMikoyEnv() (tests/babylon-node.mjs) installs the import hook.
// Run: node --test tests/sfx.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MASTER_VOLUME, MUTE_KEY, SOUNDS, createSfx, envelope, loadMuted, midiToHz, saveMuted,
} from "../src/audio/sfx.js";
import { THEMES } from "../src/world/themes.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const EXPECTED_SOUNDS = ["button", "checkpoint", "clear", "gem", "hit", "hurt", "jump", "land", "poof", "shot"];
const WAVEFORMS = ["sine", "triangle", "square", "sawtooth"];

// A Storage-like object backed by a Map, so the test can see what was written.
function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}
const throwingStorage = {
  getItem() { throw new Error("storage blocked"); },
  setItem() { throw new Error("storage full"); },
};

// ---- midiToHz ----

test("sfx: midiToHz(69) is exactly 440 (A4)", () => {
  assert.equal(midiToHz(69), 440);
});

test("sfx: midiToHz goes up an octave every 12 notes", () => {
  assert.ok(Math.abs(midiToHz(81) - 880) < 1e-9, "A5 is 880 Hz");
  assert.ok(Math.abs(midiToHz(57) - 220) < 1e-9, "A3 is 220 Hz");
});

// ---- envelope ----

test("sfx: envelope is 0 at t=0 when attack > 0", () => {
  assert.equal(envelope(0, 0.01, 0.2), 0);
});

test("sfx: envelope is 0 at and after dur", () => {
  assert.equal(envelope(0.2, 0.01, 0.2), 0, "exactly at dur");
  assert.equal(envelope(0.25, 0.01, 0.2), 0, "after dur");
  assert.equal(envelope(10, 0.01, 0.2), 0, "far after dur");
});

test("sfx: envelope is 0 before the note starts (t < 0)", () => {
  assert.equal(envelope(-0.001, 0.01, 0.2), 0);
});

test("sfx: envelope is 1 at the attack peak", () => {
  assert.equal(envelope(0.01, 0.01, 0.2), 1);
});

test("sfx: envelope rises during attack and falls after the peak, staying in 0..1", () => {
  const a = 0.01, d = 0.2;
  assert.ok(envelope(a / 2, a, d) > 0 && envelope(a / 2, a, d) < 1, "mid-attack is between 0 and 1");
  let prev = envelope(a, a, d);
  for (let t = a + 0.005; t < d; t += 0.005) {
    const v = envelope(t, a, d);
    assert.ok(v >= 0 && v <= 1, `value ${v} at t=${t} is within 0..1`);
    assert.ok(v <= prev + 1e-12, `value falls after the peak at t=${t}`);
    prev = v;
  }
});

test("sfx: envelope with attack 0 starts at 1 and does not divide by zero", () => {
  assert.equal(envelope(0, 0, 0.2), 1);
  assert.ok(Number.isFinite(envelope(0.1, 0, 0.2)));
});

// ---- MASTER_VOLUME and mute storage ----

test("sfx: MASTER_VOLUME is 0.4", () => {
  assert.equal(MASTER_VOLUME, 0.4);
});

test("sfx: mute key is ska.muted", () => {
  assert.equal(MUTE_KEY, "ska.muted");
});

test("sfx: loadMuted/saveMuted round-trip through a fake storage", () => {
  const s = fakeStorage();
  assert.equal(loadMuted(s), false, "nothing stored means not muted");
  saveMuted(s, true);
  assert.equal(s.data.get("ska.muted"), "1");
  assert.equal(loadMuted(s), true);
  saveMuted(s, false);
  assert.equal(s.data.get("ska.muted"), "0");
  assert.equal(loadMuted(s), false);
});

test("sfx: loadMuted only treats the value \"1\" as muted", () => {
  assert.equal(loadMuted(fakeStorage({ "ska.muted": "1" })), true);
  assert.equal(loadMuted(fakeStorage({ "ska.muted": "0" })), false);
  assert.equal(loadMuted(fakeStorage({ "ska.muted": "true" })), false, "other values are not muted");
});

test("sfx: loadMuted and saveMuted do not throw with null storage", () => {
  assert.equal(loadMuted(null), false);
  assert.doesNotThrow(() => saveMuted(null, true));
  assert.doesNotThrow(() => saveMuted(null, false));
});

test("sfx: loadMuted and saveMuted do not throw when storage throws", () => {
  assert.equal(loadMuted(throwingStorage), false);
  assert.doesNotThrow(() => saveMuted(throwingStorage, true));
});

// ---- SOUNDS note table ----

test("sfx: SOUNDS has exactly the ten chimes from the task", () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), EXPECTED_SOUNDS);
});

test("sfx: every SOUNDS entry is a non-empty list of valid notes", () => {
  const bad = [];
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  for (const [name, notes] of Object.entries(SOUNDS)) {
    if (!Array.isArray(notes) || notes.length === 0) { bad.push(`${name}: not a non-empty array`); continue; }
    notes.forEach((n, i) => {
      const where = `${name}[${i}]`;
      if (!isNum(n.at) || n.at < 0) bad.push(`${where}.at = ${n.at}`);
      if (!Number.isInteger(n.midi) || n.midi < 0 || n.midi > 127) bad.push(`${where}.midi = ${n.midi}`);
      if (!isNum(n.dur) || n.dur <= 0 || n.dur > 2) bad.push(`${where}.dur = ${n.dur}`);
      if (!isNum(n.gain) || n.gain <= 0 || n.gain > 1) bad.push(`${where}.gain = ${n.gain}`);
      if (!WAVEFORMS.includes(n.type)) bad.push(`${where}.type = ${n.type}`);
      if (n.slideTo !== undefined && (!Number.isInteger(n.slideTo) || n.slideTo < 0 || n.slideTo > 127)) {
        bad.push(`${where}.slideTo = ${n.slideTo}`);
      }
    });
  }
  assert.deepEqual(bad, [], "invalid note fields");
});

// ---- createSfx ----

test("sfx: createSfx(null) does not throw in Node (no AudioContext)", () => {
  assert.doesNotThrow(() => createSfx(null));
  assert.doesNotThrow(() => createSfx());
});

test("sfx: createSfx(null) every sound method is a no-op and does not throw", () => {
  const sfx = createSfx(null);
  assert.doesNotThrow(() => sfx.unlock());
  for (const name of EXPECTED_SOUNDS) {
    assert.equal(typeof sfx[name], "function", `sfx.${name} exists`);
    assert.doesNotThrow(() => sfx[name](), `sfx.${name}() does not throw`);
  }
  assert.doesNotThrow(() => sfx.play("jump"));
  assert.doesNotThrow(() => sfx.play("no-such-sound"));
});

test("sfx: createSfx(null) mute state changes with setMuted and toggleMuted", () => {
  const sfx = createSfx(null);
  assert.equal(sfx.isMuted(), false, "starts unmuted with no storage");
  sfx.setMuted(true);
  assert.equal(sfx.isMuted(), true);
  sfx.setMuted(false);
  assert.equal(sfx.isMuted(), false);
  assert.equal(sfx.toggleMuted(), true, "toggle returns the new state (muted)");
  assert.equal(sfx.isMuted(), true);
  assert.equal(sfx.toggleMuted(), false, "toggle back returns unmuted");
  assert.equal(sfx.isMuted(), false);
});

test("sfx: setMuted coerces its argument to a boolean", () => {
  const sfx = createSfx(null);
  sfx.setMuted(1);
  assert.equal(sfx.isMuted(), true);
  sfx.setMuted(0);
  assert.equal(sfx.isMuted(), false);
  sfx.setMuted(undefined);
  assert.equal(sfx.isMuted(), false);
});

test("sfx: createSfx reads the mute state from storage and saves changes back", () => {
  const s = fakeStorage({ "ska.muted": "1" });
  const sfx = createSfx(s);
  assert.equal(sfx.isMuted(), true, "remembered mute is loaded");
  sfx.toggleMuted();
  assert.equal(s.data.get("ska.muted"), "0", "toggle saves the new state");
  assert.equal(sfx.isMuted(), false);
});

test("sfx: createSfx with a throwing storage does not throw and starts unmuted", () => {
  let sfx;
  assert.doesNotThrow(() => { sfx = createSfx(throwingStorage); });
  assert.equal(sfx.isMuted(), false);
  assert.doesNotThrow(() => sfx.setMuted(true));
  assert.equal(sfx.isMuted(), true, "state still changes in memory when saving fails");
  assert.doesNotThrow(() => sfx.jump());
});

// ---- forest mist (src/world/themes.js) and the chunk range ----

test("sfx: THEMES.forest has the mint mist fog from the design", () => {
  assert.equal(THEMES.forest.fog, "#c9ffdc");
  assert.equal(THEMES.forest.fogStart, 40);
  assert.equal(THEMES.forest.fogEnd, 110);
});

test("sfx: forest fog end sits inside the chunk streaming range (>= active edge, <= disposal range)", { concurrency: false }, async () => {
  const env = await loadMikoyEnv();
  assert.ok(env, "Babylon loaded in Node");
  const { ACTIVE_RANGE, KEEP_RANGE } = await import("../src/world/chunks.js");
  assert.equal(typeof ACTIVE_RANGE, "number");
  assert.equal(typeof KEEP_RANGE, "number");
  assert.ok(THEMES.forest.fogEnd >= ACTIVE_RANGE, `fogEnd ${THEMES.forest.fogEnd} >= ACTIVE_RANGE ${ACTIVE_RANGE}`);
  assert.ok(THEMES.forest.fogEnd <= 120, `fogEnd ${THEMES.forest.fogEnd} <= 120 (geometry beyond the disposal range is never visible)`);
  assert.ok(THEMES.forest.fogEnd <= KEEP_RANGE, `fogEnd ${THEMES.forest.fogEnd} <= KEEP_RANGE ${KEEP_RANGE}`);
});
