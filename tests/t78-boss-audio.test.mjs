// T78: boss sounds (rockCrush, roar) exist with sane lengths, and the boss music helper is safe without audio.
// Run: node --test tests/t78-boss-audio.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { BOSS_SOUNDS, createSfx } from "../src/audio/sfx.js";
import { BOSS_TRACK, bossTrackUrl, createBossMusic } from "../src/audio/bossMusic.js";
import { MUSIC_VOLUME } from "../src/audio/music.js";

test("boss sounds: rockCrush and roar exist with sane lengths", () => {
  assert.deepEqual(Object.keys(BOSS_SOUNDS).sort(), ["roar", "rockCrush"]);
  const c = BOSS_SOUNDS.rockCrush, r = BOSS_SOUNDS.roar;
  assert.ok(c.dur >= 0.25 && c.dur <= 0.5);
  assert.ok(c.noise.lpFrom <= 1500 && c.noise.lpTo >= 600 - 1);
  assert.ok(c.clicks.length >= 2 && c.clicks.length <= 3);
  assert.ok(c.thump.from <= 90 && c.thump.to >= 55);
  assert.ok(r.dur >= 0.8 && r.dur <= 1.1);
  assert.equal(r.type, "sawtooth");
  for (const p of r.pitch) assert.ok(p.hz >= 60 && p.hz <= 120 && p.at <= r.dur);
  assert.ok(r.vibratoHz >= 6 && r.vibratoHz <= 8);
});

test("boss sounds: the sfx object has the methods and they are no-ops without audio", () => {
  const sfx = createSfx(null);
  assert.equal(typeof sfx.rockCrush, "function");
  assert.equal(typeof sfx.roar, "function");
  assert.doesNotThrow(() => { sfx.rockCrush(); sfx.roar(); });
});

test("boss music: track name, url and a safe no-audio lifecycle", () => {
  assert.equal(BOSS_TRACK, "forest-boss");
  assert.equal(bossTrackUrl("/x/"), "/x/audio/story/forest-boss.mp3");
  assert.ok(MUSIC_VOLUME > 0);
  const m = createBossMusic(createSfx(null));
  assert.doesNotThrow(() => { m.pause(); m.resume(); m.fadeOut(); });
  assert.equal(m.isActive(), false);
  assert.equal(m.info().playing, false);
});
