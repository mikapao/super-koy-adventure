// T140: the cotton-candy cloud floor of Spoke 5 Candy Cane Sky-Bridge (the glaze texture of the "sky" look: spokeDecor.js scrolls it very
// slowly, so the cloud sea far below drifts). Pure code (no Babylon, no DOM), like crumbTex.js / creamTex.js / biscuitTex.js.
//   cloudImage(size = CLOUD.px, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1 }
//     seamless both ways (o.shift = [dx, dy] texels draws the same tile with its origin moved: the tests use it to prove the tile wraps).
// A MULTIPLIER over the cloud floor's palette vertex colours (marsh, meadow, lavB, cyan carry the pastel tint; the texture is near white):
// soft round billows (tileable value noise in three sizes, the bright tops of the billows), gentle lilac-grey shade in the folds between
// them, and a few sugar sparkles. No streaks, no hard edges: it reads as fluffy cotton candy from high above.
export const CLOUD = {
  px: 128,                  // texels per tile side
  tile: 24,                 // metres per tile in the world (skybridge.js: planar uvs x / tile, z / tile)
  base: [1.0, 1.0, 1.0],    // the billow tops
  fold: [0.84, 0.82, 0.9],  // the folds between billows (a soft lilac-grey)
  sparkle: 26,              // sugar sparkles per tile
  seed: 51403,
};

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// a tileable value-noise lattice (g x g values on a torus), smoothstep-blended, 0..1
function lattice(g, rnd) {
  const val = Float32Array.from({ length: g * g }, () => rnd()), sm = (t) => t * t * (3 - 2 * t), md = (i) => ((i % g) + g) % g;
  return (u, v) => {
    const fx = u * g, fy = v * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const a = val[md(y0) * g + md(x0)], b = val[md(y0) * g + md(x0 + 1)], c = val[md(y0 + 1) * g + md(x0)], d = val[md(y0 + 1) * g + md(x0 + 1)];
    return a + (b - a) * tx + (c + (d - c) * tx - a - (b - a) * tx) * ty;
  };
}

export function cloudImage(size = CLOUD.px, o = {}) {
  const S = size, C = CLOUD, rnd = rng(C.seed), [sx, sy] = o.shift || [0, 0];
  const L = [lattice(3, rnd), lattice(6, rnd), lattice(13, rnd)];
  const col = new Float32Array(S * S * 3), height = new Float32Array(S * S); // T143: the billows (bump.js)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (((x + sx) % S) + S) % S / S, v = (((y + sy) % S) + S) % S / S;
    // the billows: a soft sum of the three sizes, pushed toward bright tops (fluffy) with soft folds between them
    const n = 0.5 * L[0](u, v) + 0.32 * L[1](u, v) + 0.18 * L[2](u, v);
    const k = Math.max(0, Math.min(1, (n - 0.3) / 0.42)), b = k * k * (3 - 2 * k); // 0 = a fold, 1 = a billow top
    const i = (y * S + x) * 3;
    for (let c = 0; c < 3; c++) col[i + c] = C.fold[c] + (C.base[c] - C.fold[c]) * b;
    height[y * S + x] = 3 * b;
  }
  // sugar sparkles: tiny bright dots (wrapped), on the billow tops only
  const r2 = rng(C.seed + 7);
  for (let k = 0; k < C.sparkle; k++) {
    const px = Math.floor(r2() * S), py = Math.floor(r2() * S);
    const x = (((px - sx) % S) + S) % S, y = (((py - sy) % S) + S) % S, i = (y * S + x) * 3;
    if (col[i] > 0.96) for (let c = 0; c < 3; c++) col[i + c] = 1.0;
  }
  const data = new Uint8Array(S * S * 4), mean = [0, 0, 0];
  for (let p = 0; p < S * S; p++) {
    for (let c = 0; c < 3; c++) { const v = Math.max(0, Math.min(1, col[p * 3 + c])); data[p * 4 + c] = Math.round(v * 255); mean[c] += v; }
    data[p * 4 + 3] = 255;
  }
  return { w: S, h: S, data, mean: mean.map((m) => m / (S * S)), height };
}
