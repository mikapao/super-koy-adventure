// T139: the golden biscuit crumbs of Spoke 4 Crumbly Biscuit Ruins (the bottoms of the crumb pits). Pure code (no Babylon, no DOM), like
// creamTex.js / waferTex.js / rockTex.js.
//   crumbImage(size = CRUMB.px, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1 }   seamless both ways
//     (o.shift = [dx, dy] texels draws the same tile with its origin moved: the tests use it to prove the tile wraps without a seam)
// A heap of crumbs seen from above: a soft tileable value-noise field (light and shadow over the heap) under scattered crumbs (round-ish
// blobs of three sizes, each a little lit on its top-left side and shaded on its bottom-right: they read as lumps, not spots) in golden
// graham, light biscuit and toasted brown, and a few dark chocolate-chip specks. The texture IS the colour (the crumbs' vertex colour is the
// palette's pale waffle, near white: ruins.js); spokeDecor.js gives it to the look's glaze material (it does not scroll: RU.flow.rate 0) and
// the crumb strips map it planar in the world (u, v = x, z * RU.flow.k), so it never shows a seam along the pits' bends.
export const CRUMB = {
  px: 128,                          // texels per tile side
  base: [0xE7, 0xB8, 0x78],         // the crumb heap (between the palette's graham and biscuit)
  light: [0xF6, 0xDC, 0xA6],        // light biscuit crumbs
  gold: [0xD8, 0xA0, 0x66],         // golden graham crumbs (the palette's graham)
  dark: [0xB0, 0x7A, 0x45],         // toasted crumbs (the palette's grahamD)
  chip: [0x6B, 0x3E, 0x2A],         // chocolate-chip specks (the palette's cocoa)
  crumbs: 150,                      // crumbs per tile
  chips: 9,
  seed: 4139,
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

export function crumbImage(size = CRUMB.px, o = {}) {
  const S = size, rnd = rng(CRUMB.seed), [sx, sy] = o.shift || [0, 0];
  const heap = [lattice(4, rnd), lattice(8, rnd), lattice(16, rnd)];
  const col = new Float32Array(S * S * 3), height = new Float32Array(S * S); // T143: the heap's rise and each crumb's lump (bump.js)
  // the heap: soft light / shadow
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + sx) / S, v = (y + sy) / S, h = 0.55 * heap[0](u, v) + 0.3 * heap[1](u, v) + 0.15 * heap[2](u, v), k = 0.86 + 0.28 * (h - 0.5);
    for (let c = 0; c < 3; c++) col[(y * S + x) * 3 + c] = CRUMB.base[c] * k;
    height[y * S + x] = 2.5 * h;
  }
  // the crumbs (and the chips): blobs drawn on the torus (wrapping at the edges), lit top-left, shaded bottom-right
  const blob = (cx, cy, r, tint, edge) => {
    for (let dy = -Math.ceil(r) - 1; dy <= Math.ceil(r) + 1; dy++) for (let dx = -Math.ceil(r) - 1; dx <= Math.ceil(r) + 1; dx++) {
      const px = Math.floor(cx) + dx, py = Math.floor(cy) + dy, fx = px + 0.5 - cx, fy = py + 0.5 - cy, d = Math.hypot(fx, fy * 1.15) / r;
      if (d > 1) continue;
      const lit = 1 + edge * (-(fx + fy) / (r * 1.6)) * (0.6 + 0.4 * d), a = d > 0.8 ? (1 - d) / 0.2 : 1;
      const X = (((px - sx) % S) + S) % S, Y = (((py - sy) % S) + S) % S, i = (Y * S + X) * 3;
      for (let c = 0; c < 3; c++) col[i + c] = col[i + c] * (1 - a) + tint[c] * lit * a;
      height[Y * S + X] = Math.max(height[Y * S + X], height[Y * S + X] * (1 - a) + (2.5 * 0.5 + r * 0.35 * Math.sqrt(Math.max(0, 1 - d * d))) * a);
    }
  };
  for (let k = 0; k < CRUMB.crumbs; k++) {
    const r = k % 7 === 0 ? 3.4 + rnd() * 1.6 : k % 3 === 0 ? 2.2 + rnd() : 1.1 + rnd() * 0.9, t = rnd();
    blob(rnd() * S, rnd() * S, r, t < 0.38 ? CRUMB.gold : t < 0.72 ? CRUMB.light : CRUMB.dark, 0.22);
  }
  for (let k = 0; k < CRUMB.chips; k++) blob(rnd() * S, rnd() * S, 1.6 + rnd() * 1.2, CRUMB.chip, 0.35);
  const data = new Uint8Array(S * S * 4), mean = [0, 0, 0];
  for (let i = 0; i < S * S; i++) {
    for (let c = 0; c < 3; c++) { const v = Math.max(0, Math.min(255, Math.round(col[i * 3 + c]))); data[i * 4 + c] = v; mean[c] += v; }
    data[i * 4 + 3] = 255;
  }
  return { w: S, h: S, data, mean: mean.map((m) => m / (S * S) / 255), height };
}
