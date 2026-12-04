// T46 split of tests/ground-layers.test.mjs: the sprite atlas and band checks (pure, no stage). Same tests as before.
// Run: npm test (fast suite)
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildForestAtlas, buildBand, ATLAS_SIZE, BAND_SOLID } from "../src/world/sprites/atlas.js";


test("buildForestAtlas: 1024 x 1024 RGBA, nine cells, every cell has visible pixels, result is cached", () => {
  const atlas = buildForestAtlas();
  assert.equal(atlas.w, ATLAS_SIZE);
  assert.equal(atlas.h, ATLAS_SIZE);
  assert.equal(atlas.data.length, ATLAS_SIZE * ATLAS_SIZE * 4, "RGBA byte count");
  assert.deepEqual(Object.keys(atlas.cells).sort(), ["mush0", "mush1", "mush2", "tree0", "tree0n", "tree1", "tree1n", "tree2", "tree2n"]);
  for (const [key, c] of Object.entries(atlas.cells)) {
    assert.ok(c.u0 >= 0 && c.u1 <= 1 && c.v0 >= 0 && c.v1 <= 1 && c.u0 < c.u1 && c.v0 < c.v1, `${key} uv rectangle in range`);
    assert.ok(c.w > 0 && c.h > 0 && Number.isFinite(c.y0), `${key} metre size`);
    let visible = 0;
    for (let y = c.px.y; y < c.px.y + c.px.h; y++) for (let x = c.px.x; x < c.px.x + c.px.w; x++) if (atlas.data[(y * ATLAS_SIZE + x) * 4 + 3] > 0) visible++;
    assert.ok(visible > 50, `${key} has ${visible} visible pixels`);
  }
  assert.equal(buildForestAtlas(), atlas, "second call returns the cached atlas");
});

test("buildBand: 1024 x 256 RGBA with a solid bottom strip, cached per options", () => {
  const atlas = buildForestAtlas();
  const band = buildBand(atlas, { seed: 1, tint: [0.5, 0.6, 0.55], mist: 0.5 });
  assert.equal(band.w, 1024);
  assert.equal(band.h, 256);
  assert.equal(band.data.length, 1024 * 256 * 4, "RGBA byte count");
  const solidRows = Math.round(256 * BAND_SOLID);
  for (let y = 0; y < solidRows; y++) for (let x = 0; x < 1024; x += 7) {
    assert.equal(band.data[(y * 1024 + x) * 4 + 3], 255, `solid strip alpha at row ${y}, x ${x}`);
  }
  let visible = 0;
  for (let i = 3; i < band.data.length; i += 4) if (band.data[i] > 0) visible++;
  assert.ok(visible > solidRows * 1024, "the treeline has pixels above the solid strip");
  assert.equal(buildBand(atlas, { seed: 1, tint: [0.5, 0.6, 0.55], mist: 0.5 }), band, "same options, cached");
  const other = buildBand(atlas, { seed: 2, tint: [0.5, 0.6, 0.55], mist: 0.5 });
  assert.notEqual(other, band, "another seed is another band");
});
