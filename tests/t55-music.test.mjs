// T55 checks: src/audio/music.js pure helpers (audioPaths, fadeValue, loopOffset, volume constants)
// and createMusic() with no audio (sfx stub returns null from getContext/getOutput).
// Pure, no Babylon. Run: node --test tests/t55-music.test.mjs
// Note: createMusic().start() with a valid id and no AudioContext waits up to ~5 min for a tap, so it is
// deliberately not called here. Only the no-op paths (fadeOut, resume, stop, start with a bad id) are run.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AMBIENCE_VOLUME, MUSIC_VOLUME, audioPaths, createMusic, fadeValue, loopOffset,
} from "../src/audio/music.js";

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test("volume constants: music ~0.35, ambience ~0.5", () => {
  assert.ok(near(MUSIC_VOLUME, 0.35), `MUSIC_VOLUME is ${MUSIC_VOLUME}`);
  assert.ok(near(AMBIENCE_VOLUME, 0.5), `AMBIENCE_VOLUME is ${AMBIENCE_VOLUME}`);
  assert.ok(MUSIC_VOLUME > 0 && MUSIC_VOLUME < 1);
  assert.ok(AMBIENCE_VOLUME > 0 && AMBIENCE_VOLUME < 1);
});

test("audioPaths: forest gives public/audio/forest/bgm.mp3 and ambience.mp3 (default base /)", () => {
  assert.deepEqual(audioPaths("forest"), {
    bgm: "/audio/forest/bgm.mp3",
    ambience: "/audio/forest/ambience.mp3",
  });
});

test("audioPaths: paths follow the base argument", () => {
  assert.deepEqual(audioPaths("forest", ""), { bgm: "audio/forest/bgm.mp3", ambience: "audio/forest/ambience.mp3" });
  assert.deepEqual(audioPaths("candy", "/super-koy/"), {
    bgm: "/super-koy/audio/candy/bgm.mp3",
    ambience: "/super-koy/audio/candy/ambience.mp3",
  });
});

test("audioPaths: ids with letters, digits, _ and - are accepted", () => {
  assert.equal(audioPaths("snow_mountain-2").bgm, "/audio/snow_mountain-2/bgm.mp3");
  assert.equal(audioPaths("Forest").ambience, "/audio/Forest/ambience.mp3");
});

test("audioPaths: bad ids give null (no path traversal, no non-strings)", () => {
  for (const bad of [null, undefined, "", 5, {}, [], "../x", "a/b", "a b", "forest/..", "a.b", "forest?x=1"]) {
    assert.equal(audioPaths(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

test("fadeValue: 0 at start, target at fade end, monotonic in between", () => {
  assert.equal(fadeValue(0, 0.35, 0, 1.5), 0);
  assert.equal(fadeValue(0, 0.35, 1.5, 1.5), 0.35);
  let prev = -Infinity;
  for (let i = 0; i <= 100; i++) {
    const v = fadeValue(0, 0.35, (i / 100) * 1.5, 1.5);
    assert.ok(v >= prev, `not monotonic at step ${i}: ${v} < ${prev}`);
    prev = v;
  }
  // fade down (out) is monotonic non-increasing
  let last = Infinity;
  for (let i = 0; i <= 100; i++) {
    const v = fadeValue(0.35, 0, (i / 100) * 0.6, 0.6);
    assert.ok(v <= last + 1e-12);
    last = v;
  }
  assert.ok(near(fadeValue(0.35, 0, 0.3, 0.6), 0.175));
});

test("fadeValue: clamped outside [0, dur]", () => {
  assert.equal(fadeValue(0, 0.5, -3, 2), 0);
  assert.equal(fadeValue(0, 0.5, 2, 2), 0.5);
  assert.equal(fadeValue(0, 0.5, 99, 2), 0.5);
});

test("fadeValue: zero or negative duration jumps to target", () => {
  assert.equal(fadeValue(0, 0.35, 0, 0), 0.35);
  assert.equal(fadeValue(0, 0.35, 1, -2), 0.35);
});

test("fadeValue: finite for bad numeric input", () => {
  const cases = [
    [0, 0.35, 0.5, NaN],
    [0, 0.35, NaN, 1.5],
    [0, 0.35, 0.5, Infinity],
    [0, 0.35, Infinity, 1.5],
    [0, 0.35, -Infinity, 1.5],
    [0, 0.35, 0.5, -Infinity],
  ];
  for (const [from, to, t, dur] of cases) {
    const v = fadeValue(from, to, t, dur);
    assert.ok(Number.isFinite(v), `fadeValue(${from}, ${to}, ${t}, ${dur}) = ${v}`);
  }
});

test("loopOffset: wraps a position into [0, duration)", () => {
  assert.equal(loopOffset(0, 3, 10), 3);
  assert.equal(loopOffset(8, 5, 10), 3);
  assert.equal(loopOffset(0, 10, 10), 0);
  assert.equal(loopOffset(0, 25, 10), 5);
  assert.equal(loopOffset(5, 3, 4), 0);
});

test("loopOffset: negative elapsed wraps back into range", () => {
  const v = loopOffset(1, -3, 10);
  assert.ok(v >= 0 && v < 10, `got ${v}`);
  assert.ok(near(v, 8));
});

test("loopOffset: result always in [0, duration) for many inputs", () => {
  for (let off = -20; off <= 20; off += 3) {
    for (let el = -30; el <= 30; el += 2.5) {
      const v = loopOffset(off, el, 7);
      assert.ok(v >= 0 && v < 7, `loopOffset(${off}, ${el}, 7) = ${v}`);
    }
  }
});

test("loopOffset: duration 0, negative or NaN gives 0", () => {
  assert.equal(loopOffset(4, 2, 0), 0);
  assert.equal(loopOffset(4, 2, -5), 0);
  assert.equal(loopOffset(4, 2, NaN), 0);
});

test("loopOffset: finite for bad offset or elapsed input", () => {
  const cases = [[NaN, 1, 10], [0, NaN, 10], [Infinity, 1, 10]];
  for (const [off, el, dur] of cases) {
    const v = loopOffset(off, el, dur);
    assert.ok(Number.isFinite(v), `loopOffset(${off}, ${el}, ${dur}) = ${v}`);
  }
});

test("createMusic with no AudioContext: calls do not throw", async () => {
  const sfxNoAudio = { getContext: () => null, getOutput: () => null };
  const music = createMusic(sfxNoAudio, "/");
  assert.equal(typeof music.start, "function");
  await music.start("not a valid id!"); // bad id returns at once
  assert.doesNotThrow(() => music.fadeOut());
  assert.doesNotThrow(() => music.fadeOut(0.2));
  assert.doesNotThrow(() => music.resume());
  assert.doesNotThrow(() => music.stop());
  assert.doesNotThrow(() => music.stop(true));
});

test("createMusic with null sfx-like object: calls do not throw", () => {
  const music = createMusic({ getContext: () => null, getOutput: () => null });
  assert.doesNotThrow(() => { music.resume(); music.fadeOut(); music.stop(true); });
});

// T137g: Dessert Town's hub and its 5 spokes share one track (public/audio/candy/bgm.mp3); every other stage keeps its own
import { musicId } from "../src/audio/music.js";
test("T137g musicId: the hub and every spoke play candy, other stages their own id", () => {
  for (const id of ["candy", "candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"]) assert.equal(musicId(id), "candy");
  for (const id of ["forest", "snow", "village", "title", "candyland", "candy-boss"]) assert.equal(musicId(id), id);
});
test("T137g: public/audio/candy/bgm.mp3 exists", async () => {
  const { existsSync } = await import("node:fs");
  assert.ok(existsSync(new URL("../public/audio/candy/bgm.mp3", import.meta.url)));
});
