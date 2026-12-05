// Forest sprite atlas and silhouette bands (T31b), rendered at load time from our own 3D decor models
// (decor/models.js) with the software rasteriser (raster.js). Pure (no Babylon, no DOM): returns pixel buffers;
// decor/index.js turns them into textures. Pixel rows go bottom-up (texture v = 0 at the bottom).
//
//   buildForestAtlas() -> { w, h, data, cells }   (cached; 1024 x 1024)
//     cells[key] = { u0, v0, u1, v1, w, h, y0 }: texture rectangle, and the quad in metres at scale 1:
//       x from -w/2 to w/2 around the model's trunk, y from y0 to y0 + h above the model's base
//     keys: "tree0".."tree2" (with glowing tips), "tree0n".."tree2n" (plain), "mush0".."mush2"
//     Tree sprites carry an extra TRUNK_EXT m of trunk below the base, so a billboard never floats over low ground.
//   buildBand(atlas, { seed, tint, mist, w, h }) -> { w, h, data }   (cached per options)
//     a horizontally tiling band of tree silhouettes (the plain tree sprites, tinted towards `tint` by `mist`),
//     with a solid strip along the bottom (SOLID_ROWS) so nothing below the treeline is see-through.
import { decorTemplate, frustum, geo, DECOR_COLORS } from "../decor/models.js";
import { buildFoliageTexture } from "../textures/foliage.js";
import { createImage, drawGeometry, geometryBounds, bleed } from "./raster.js";

export const ATLAS_SIZE = 1024;
export const TRUNK_EXT = 3.2;
export const BAND_SOLID = 0.12; // bottom fraction of a band that is solid

const TREE_W = 341, TREE_H = 448, MUSH = 128;

function cellLayout() {
  const cells = [];
  for (let v = 0; v < 3; v++) {
    cells.push({ key: `tree${v}`, kind: "tree", v, glow: true, x: v * TREE_W, y: MUSH + TREE_H, w: TREE_W, h: TREE_H });
    cells.push({ key: `tree${v}n`, kind: "tree", v, glow: false, x: v * TREE_W, y: MUSH, w: TREE_W, h: TREE_H });
    cells.push({ key: `mush${v}`, kind: "mushrooms", v, glow: true, x: v * MUSH, y: 0, w: MUSH, h: MUSH });
  }
  return cells;
}

let cached = null;
export function buildForestAtlas() {
  if (cached) return cached;
  const W = ATLAS_SIZE, H = ATLAS_SIZE;
  const img = createImage(W, H);
  const cells = {};
  const leafTex = buildFoliageTexture(); // T54: canopies carry the same leaf pattern as the 3D trees
  for (const c of cellLayout()) {
    const t = decorTemplate(c.kind, c.v);
    const solid = { p: t.solid.p.slice(), n: t.solid.n.slice(), c: t.solid.c.slice(), uv: t.solid.uv ? t.solid.uv.slice() : null };
    if (c.kind === "tree") { // trunk running TRUNK_EXT m further down (hidden under the ground where it is lower)
      const ext = geo();
      frustum(ext, { r0: 0.62, r1: 0.56, y0: -TRUNK_EXT, y1: 0.05, c0: DECOR_COLORS.barkDark, sides: 7 });
      solid.p.push(...ext.p); solid.n.push(...ext.n); solid.c.push(...ext.c);
      if (solid.uv) for (let i = 0; i < ext.p.length / 3; i++) solid.uv.push(0, 0);
    }
    const glow = c.glow ? t.glow : geo();
    const bs = geometryBounds(solid), bg = glow.p.length ? geometryBounds(glow) : bs;
    const half = Math.max(-bs.minX, bs.maxX, -bg.minX, bg.maxX) + 0.05;
    const minY = Math.min(bs.minY, bg.minY) - 0.02, maxY = Math.max(bs.maxY, bg.maxY) + 0.05;
    const pad = 4, ppm = Math.min((c.w - pad * 2) / (half * 2), (c.h - pad * 2) / (maxY - minY));
    const x0 = c.x + c.w / 2, y0 = c.y + pad - minY * ppm;
    const clip = [c.x, c.y, c.x + c.w - 1, c.y + c.h - 1];
    drawGeometry(img, solid, { x0, y0, ppm, lit: true, clip, tex: leafTex });
    if (glow.p.length) drawGeometry(img, glow, { x0, y0, ppm, lit: false, clip });
    cells[c.key] = {
      u0: (c.x + 0.5) / W, u1: (c.x + c.w - 0.5) / W, v0: (c.y + 0.5) / H, v1: (c.y + c.h - 0.5) / H,
      w: (c.w - 1) / ppm, h: (c.h - 1) / ppm, y0: (c.y + 0.5 - y0) / ppm,
      px: { x: c.x, y: c.y, w: c.w, h: c.h }, // pixel rectangle (for buildBand)
    };
  }
  bleed(img, 3);
  cached = { w: W, h: H, data: img.data, cells };
  return cached;
}

const mixc = (a, b, u) => a + (b - a) * u;
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const bandCache = new Map();
export function buildBand(atlas, { seed = 1, tint = [0.79, 1, 0.86], mist = 0.6, w = 1024, h = 256, count = 60, minH = 0.4, maxH = 1.0 } = {}) {
  const key = [seed, tint.map((v) => v.toFixed(3)), mist, w, h, count, minH, maxH].join("|");
  if (!bandCache.has(key)) bandCache.set(key, band(atlas, { seed, tint, mist, w, h, count, minH, maxH }));
  return bandCache.get(key);
}

function band(atlas, { seed, tint, mist, w, h, count, minH, maxH }) {
  const rng = mulberry(seed * 7919 + 13);
  const out = createImage(w, h), d = out.data, A = atlas.data, AW = atlas.w;
  const solid = Math.round(h * BAND_SOLID);
  const keys = ["tree0n", "tree1n", "tree2n"];
  // tallest first, so smaller trees stand in front
  const stamps = Array.from({ length: count }, () => ({ key: keys[Math.floor(rng() * 3)], x: rng() * w, hh: (minH + rng() * (maxH - minH)) * h, base: solid * (0.3 + rng() * 1.6) }))
    .sort((a, b) => b.hh - a.hh);
  for (const s of stamps) {
    const cell = atlas.cells[s.key], px = cell.px;
    const sc = s.hh / px.h; // dest px per source px
    const dw = Math.round(px.w * sc), dh = Math.round(px.h * sc);
    // the sprite's model base sits TRUNK_EXT m above the cell bottom: put that line at s.base
    const baseInCell = (-cell.y0 / cell.h) * dh;
    const by = Math.round(s.base - baseInCell);
    for (let yy = 0; yy < dh; yy++) {
      const Y = by + yy;
      if (Y < 0 || Y >= h) continue;
      const sy = px.y + Math.min(px.h - 1, Math.floor(yy / sc));
      for (let xx = 0; xx < dw; xx++) {
        const sx = px.x + Math.min(px.w - 1, Math.floor(xx / sc));
        const q = (sy * AW + sx) * 4;
        if (A[q + 3] < 128) continue;
        const X = (((Math.round(s.x - dw / 2) + xx) % w) + w) % w, k = (Y * w + X) * 4;
        d[k] = A[q]; d[k + 1] = A[q + 1]; d[k + 2] = A[q + 2]; d[k + 3] = 255;
      }
    }
  }
  // solid ground strip and tint everything towards the mist
  const ground = [0.16, 0.5, 0.42];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    if (y < solid) { d[k] = ground[0] * 255; d[k + 1] = ground[1] * 255; d[k + 2] = ground[2] * 255; d[k + 3] = 255; }
    if (!d[k + 3]) continue;
    for (let c = 0; c < 3; c++) d[k + c] = Math.round(mixc(d[k + c], tint[c] * 255, mist));
  }
  bleed(out, 3);
  return { w, h, data: out.data };
}
