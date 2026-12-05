// T58 checks: title music paths (audioPaths("title")), stage paths still give bgm + ambience, bad ids still null,
// gem pickup radius unchanged (src/logic/gems.js), and the title music file exists and is a real, non-trivial mp3.
// Pure, no Babylon, no audio context. Run: node --test tests/t58.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { audioPaths } from "../src/audio/music.js";
import { GEM, collectGems, createGemState } from "../src/logic/gems.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

test("audioPaths('title') gives the title mp3 as bgm (default base /)", () => {
  assert.deepEqual(audioPaths("title"), { bgm: "/audio/title/title.mp3", ambience: null });
});

test("audioPaths('title') follows the base argument", () => {
  assert.deepEqual(audioPaths("title", ""), { bgm: "audio/title/title.mp3", ambience: null });
  assert.deepEqual(audioPaths("title", "/super-koy/"), { bgm: "/super-koy/audio/title/title.mp3", ambience: null });
});

test("audioPaths('title') has no ambience (null or undefined, never a file path)", () => {
  const p = audioPaths("title");
  assert.ok(p.ambience === null || p.ambience === undefined, `ambience is ${p.ambience}`);
});

test("audioPaths: stage ids still give both bgm and ambience", () => {
  for (const id of ["forest", "snow", "candy", "snow_mountain-2"]) {
    const p = audioPaths(id);
    assert.equal(p.bgm, `/audio/${id}/bgm.mp3`, `bgm for ${id}`);
    assert.equal(p.ambience, `/audio/${id}/ambience.mp3`, `ambience for ${id}`);
  }
});

test("audioPaths: 'Title' (capital) is not the title screen track, it is a normal stage id", () => {
  assert.deepEqual(audioPaths("Title"), { bgm: "/audio/Title/bgm.mp3", ambience: "/audio/Title/ambience.mp3" });
});

test("audioPaths: bad ids still give null, including for the title path", () => {
  for (const bad of [null, undefined, "", 5, {}, [], "../title", "title/..", "a b", "title?x=1", "ti.tle"]) {
    assert.equal(audioPaths(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

test("gem pickup radius is unchanged: GEM.radius 0.7 m (same as tests/gems.test.mjs)", () => {
  assert.equal(GEM.radius, 0.7);
});

test("gem pickup default radius is 0.7 (+0.3 feet allowance): gem at 0.9 m is collected, 1.2 m is not", () => {
  const near = createGemState([{ x: 0.9, y: 0, z: 0 }]);
  assert.deepEqual(collectGems(near, { x: 0, y: 0, z: 0 }), [0]);
  const far = createGemState([{ x: 1.2, y: 0, z: 0 }]);
  assert.deepEqual(collectGems(far, { x: 0, y: 0, z: 0 }), []);
});

test("title music file exists, is an mp3 (MPEG frame sync), and is larger than 100 KB", () => {
  const file = resolve(root, "public/audio/title/title.mp3");
  assert.ok(existsSync(file), `missing ${file}`);
  const size = statSync(file).size;
  assert.ok(size > 100 * 1024, `title.mp3 is ${size} bytes`);
  const head = readFileSync(file).subarray(0, 3);
  const isId3 = head.toString("latin1") === "ID3";
  const isFrame = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
  assert.ok(isId3 || isFrame, `no mp3 header: ${head.toString("hex")}`);
});
