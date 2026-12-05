// T49 checks: phone detection and shadow profile (src/settings.js) and one sample piece per chunk kind
// (src/world/chunks.js chunkSamplePieces, used by warmShaders before play).
// isPhoneLike / shadowProfile are pure. chunks.js imports Babylon (Mesh, pieces.js), so it is imported only
// after loadMikoyEnv() (tests/babylon-node.mjs) installs the import hook.
// Run: node --test tests/t49-profile.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPhoneLike, shadowProfile } from "../src/settings.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const chunksModule = async () => { await loadMikoyEnv(); return import("../src/world/chunks.js"); };

const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; SM-S916B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPAD_UA = "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

// ---- isPhoneLike ----

test("isPhoneLike: empty or missing environment is not a phone", () => {
  assert.equal(isPhoneLike(), false);
  assert.equal(isPhoneLike({}), false);
});

test("isPhoneLike: desktop user agent with big texture limit and fine pointer is not a phone", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTouchPoints: 0, coarsePointer: false, maxTextureSize: 16384 }), false);
});

test("isPhoneLike: Android, iPhone, iPad and generic 'Mobile' user agents are phones", () => {
  assert.equal(isPhoneLike({ userAgent: ANDROID_UA }), true);
  assert.equal(isPhoneLike({ userAgent: IPHONE_UA }), true);
  assert.equal(isPhoneLike({ userAgent: IPAD_UA }), true);
  assert.equal(isPhoneLike({ userAgent: "SomeBrowser/1.0 Mobile" }), true);
});

test("isPhoneLike: user agent match is case-insensitive", () => {
  assert.equal(isPhoneLike({ userAgent: "linux; ANDROID 14" }), true);
});

test("isPhoneLike: touch plus coarse pointer is a phone (even without a mobile user agent)", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTouchPoints: 5, coarsePointer: true }), true);
});

test("isPhoneLike: touch with a fine pointer (touch laptop) is not a phone by that rule", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTouchPoints: 10, coarsePointer: false, maxTextureSize: 16384 }), false);
});

test("isPhoneLike: a coarse pointer with only one touch point is not a phone by that rule", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTouchPoints: 1, coarsePointer: true, maxTextureSize: 16384 }), false);
});

test("isPhoneLike: boundary of the texture rule - 8191 is a phone, 8192 is not", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTextureSize: 8191 }), true);
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTextureSize: 8192 }), false);
});

test("isPhoneLike: a zero or missing texture size does not count as small", () => {
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTextureSize: 0 }), false);
  assert.equal(isPhoneLike({ userAgent: DESKTOP_UA, maxTextureSize: undefined }), false);
});

test("isPhoneLike: null user agent does not throw", () => {
  assert.equal(isPhoneLike({ userAgent: null, maxTouchPoints: 0 }), false);
});

// ---- shadowProfile ----

test("shadowProfile: desktop (phone = false) keeps the 1024 map, medium filter, 40 casters, real Mikoy parts", () => {
  assert.deepEqual(shadowProfile(false), { phone: false, mapSize: 1024, quality: "medium", maxCasters: 40, mikoyProxy: false });
});

test("shadowProfile: phone keeps a 512 map, one-lookup filter, 10 casters, Mikoy proxy", () => {
  assert.deepEqual(shadowProfile(true), { phone: true, mapSize: 512, quality: "low", maxCasters: 10, mikoyProxy: true });
});

test("shadowProfile: falsy and truthy non-boolean values pick desktop and phone", () => {
  assert.equal(shadowProfile(undefined).phone, false);
  assert.equal(shadowProfile(0).mapSize, 1024);
  assert.equal(shadowProfile(1).mapSize, 512);
});

test("shadowProfile: phone profile is never larger than desktop on any cost field", () => {
  const p = shadowProfile(true), d = shadowProfile(false);
  assert.ok(p.mapSize < d.mapSize);
  assert.ok(p.maxCasters < d.maxCasters);
  assert.ok(p.mikoyProxy && !d.mikoyProxy);
});

test("isPhoneLike feeds shadowProfile: an Android environment gets the phone profile", () => {
  assert.equal(shadowProfile(isPhoneLike({ userAgent: ANDROID_UA })).mapSize, 512);
  assert.equal(shadowProfile(isPhoneLike({ userAgent: DESKTOP_UA, maxTextureSize: 16384 })).mapSize, 1024);
});

// ---- chunkSamplePieces ----

// A ribbon long enough to be cut into several parts (RIBBON_PART = 20 m).
const longRibbon = (extra = {}) => ({ type: "ribbon", points: [{ x: 0, z: 0 }, { x: 0, z: 50 }], width: 4, ...extra });

test("chunkSamplePieces: empty input gives no samples", async () => {
  const { chunkSamplePieces } = await chunksModule();
  assert.deepEqual(chunkSamplePieces([]), []);
});

test("chunkSamplePieces: one sample per kind, in first-seen order", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const box = { type: "box", x: 0, z: 0, w: 4, d: 4 };
  const ramp = { type: "ramp", from: { x: 0, y: 0, z: 0 }, to: { x: 4, y: 2, z: 0 }, w: 4, h: 1 };
  const disc = { type: "disc", x: 0, z: 0, r: 2 };
  const obox = { type: "obox", x: 0, z: 0, w: 2, d: 2 };
  const samples = chunkSamplePieces([box, ramp, disc, obox, longRibbon()]);
  assert.equal(samples.length, 5);
  assert.deepEqual(samples.slice(0, 4), [box, ramp, disc, obox]);
  assert.equal(samples[4].type, "ribbonPart");
});

test("chunkSamplePieces: a second piece of an already seen kind is not sampled", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const first = { type: "box", x: 1, z: 1, w: 4, d: 4 };
  const second = { type: "box", x: 9, z: 9, w: 2, d: 2 };
  const samples = chunkSamplePieces([first, second]);
  assert.equal(samples.length, 1);
  assert.equal(samples[0], first);
});

test("chunkSamplePieces: bridge ribbons are their own kind, separate from plain ribbons", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const plain = longRibbon();
  const bridge = longRibbon({ bridge: true });
  const samples = chunkSamplePieces([plain, bridge, longRibbon({ bridge: true })]);
  assert.equal(samples.length, 2);
  assert.equal(samples[0].bridge, false);
  assert.equal(samples[1].bridge, true);
});

test("chunkSamplePieces: a ribbon sample is its first ribbon part, at most RIBBON_PART (20 m) long", async () => {
  const { chunkSamplePieces, RIBBON_PART } = await chunksModule();
  const [s] = chunkSamplePieces([longRibbon()]);
  assert.equal(s.type, "ribbonPart");
  assert.equal(s.s0, 0);
  assert.ok(s.s1 - s.s0 <= RIBBON_PART + 1e-9);
  assert.ok(s.s1 - s.s0 > 0);
});

test("chunkSamplePieces: barrier and seam pieces are skipped, even when they are the only one of their kind", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const samples = chunkSamplePieces([
    { type: "box", x: 0, z: 0, w: 4, d: 4, barrier: true },
    { type: "ramp", from: { x: 0, y: 0, z: 0 }, to: { x: 4, y: 2, z: 0 }, w: 4, h: 1, seam: true },
  ]);
  assert.deepEqual(samples, []);
});

test("chunkSamplePieces: a barrier box does not hide a later normal box of the same kind", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const normal = { type: "box", x: 0, z: 0, w: 4, d: 4 };
  const samples = chunkSamplePieces([{ type: "box", x: 0, z: 0, w: 4, d: 4, barrier: true }, normal]);
  assert.equal(samples.length, 1);
  assert.equal(samples[0], normal);
});

test("chunkSamplePieces: a degenerate ribbon (one point) gives no sample, and a later valid ribbon of that kind is used", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const bad = { type: "ribbon", points: [{ x: 0, z: 0 }], width: 4 };
  const good = longRibbon();
  const samples = chunkSamplePieces([bad, good]);
  assert.equal(samples.length, 1);
  assert.equal(samples[0].type, "ribbonPart");
  assert.equal(samples[0].rb.length, 50);
});

test("chunkSamplePieces: does not modify its input", async () => {
  const { chunkSamplePieces } = await chunksModule();
  const pieces = [{ type: "box", x: 0, z: 0, w: 4, d: 4 }, longRibbon()];
  const before = JSON.stringify(pieces);
  chunkSamplePieces(pieces);
  assert.equal(JSON.stringify(pieces), before);
});
