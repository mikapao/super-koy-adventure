// T138b: the thick strawberry-vanilla cream of Spoke 3 Cupcake Cliffs (the cave pits, the leg-1 cracks, the leg-4 crevasse, the valve's
// pour). Pure code (no Babylon, no DOM), like waferTex.js / rockTex.js.
//   creamImage(size = CREAM.px, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1 }   seamless both ways
//     (o.shift = [dx, dy] texels draws the same tile with its origin moved: the tests use it to prove that the tile wraps without a seam)
// Soft marbling instead of the caramel's flow glints (the owner: "a uv texture map that's more organic", T138 showed hard streaky facets):
// two tileable value-noise fields on a torus bend (domain-warp) a third one into slow swirls and folds; its contours are banded from
// strawberry pink to vanilla with a wide smoothstep over a sine (soft marbled ribbons, no hard edges), a gentle fold shading (its slope toward a top-left light, a few % only) and faint pale
// swirl lines where the folds turn. All low frequency: 2-3 swirls a tile, nothing streaky. The texture IS the colour (the cream's vertex
// colour is near white, cliffs.js CREAM_TINT); spokeDecor.js gives it to the look's glaze material, which scrolls it along the flow
// (CB.flow: u = -(metres along the flow) * k, v = metres across / 5), so the swirls drift slowly like thick cream.
export const CREAM = {
  px: 128,                        // texels per tile side
  pink: [0xF5, 0xB4, 0xCB],       // strawberry cream (between the palette's straw and meadow)
  van: [0xFF, 0xF2, 0xDE],        // vanilla cream (the palette's van, a touch warmer)
  bands: 2.3,                     // pink / vanilla swirl bands across the marble field's range (it runs about 0.25..0.75)
  mix: [-0.45, 0.75],             // smoothstep edges of the pink -> vanilla mix over the bands' wave (wide: soft blends)
  warp: 0.32,                     // domain-warp strength (of a tile)
  fold: 0.07,                     // fold shading strength
  line: 0.05,                     // pale swirl lines
  blur: 2,                        // box-blur passes (5 texels) over the mix: no hard edge where the warp folds the bands tight
  seed: 3141,
};

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// a tileable value-noise lattice (g x g values on a torus); at(u, v) for any u, v (period 1 both ways), smoothstep-blended, 0..1
function lattice(g, rnd) {
  const val = Float32Array.from({ length: g * g }, () => rnd()), sm = (t) => t * t * (3 - 2 * t), md = (i) => ((i % g) + g) % g;
  return (u, v) => {
    const fx = u * g, fy = v * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const a = val[md(y0) * g + md(x0)], b = val[md(y0) * g + md(x0 + 1)], c = val[md(y0 + 1) * g + md(x0)], d = val[md(y0 + 1) * g + md(x0 + 1)];
    return a + (b - a) * tx + (c + (d - c) * tx - a - (b - a) * tx) * ty;
  };
}
// fractal sum of three octaves (lattices 3, 6, 12: whole numbers, so every octave tiles), 0..1
function fbm(rnd) {
  const L = [lattice(3, rnd), lattice(6, rnd), lattice(12, rnd)], w = [0.6, 0.28, 0.12];
  return (u, v) => w[0] * L[0](u, v) + w[1] * L[1](u, v) + w[2] * L[2](u, v);
}

/** The cream tile (size x size texels, RGBA bytes). Deterministic; seamless both ways. */
export function creamImage(size = CREAM.px, o = {}) {
  const S = size, rnd = rng(CREAM.seed), wx = fbm(rnd), wy = fbm(rnd), marble = fbm(rnd), [sx, sy] = o.shift || [0, 0];
  const field = (u, v) => marble(u + (wx(u, v) - 0.5) * 2 * CREAM.warp, v + (wy(u, v) - 0.5) * 2 * CREAM.warp);
  const sm = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  const data = new Uint8Array(S * S * 4), e = 1 / S, sum = [0, 0, 0], K = new Float32Array(S * S), M = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + sx) / S, v = (y + sy) / S, m = field(u, v); M[y * S + x] = m; K[y * S + x] = sm(CREAM.mix[0], CREAM.mix[1], Math.sin(m * Math.PI * 2 * CREAM.bands)); } // 0 = pink, 1 = vanilla
  // soften where the warp folds the bands tight: a few wrap-around box blurs of the mix (the tile stays seamless)
  for (let pass = 0; pass < CREAM.blur; pass++) for (const [ox, oy] of [[1, 0], [0, 1]]) {
    const src = K.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = 0; for (let k = -2; k <= 2; k++) a += src[((y + oy * k + S) % S) * S + ((x + ox * k + S) % S)]; K[y * S + x] = a / 5; }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + sx) / S, v = (y + sy) / S, m = M[y * S + x], k = K[y * S + x];
    const du = field(u + e, v) - field(u - e, v), dv = field(u, v + e) - field(u, v - e);
    const shade = 1 + Math.max(-1, Math.min(1, (-du * 0.7 + dv * 0.7) * S * 0.25)) * CREAM.fold; // the folds' slope toward a top-left light
    const line = Math.exp(-(Math.sin(m * Math.PI * 9) ** 2) / 0.15) * CREAM.line; // faint pale swirl lines along the folds
    const i = (y * S + x) * 4;
    for (let c = 0; c < 3; c++) {
      const base = CREAM.pink[c] + (CREAM.van[c] - CREAM.pink[c]) * k, val = Math.max(0, Math.min(255, Math.round((base * shade) + (255 - base) * line)));
      data[i + c] = val; sum[c] += val / 255;
    }
    data[i + 3] = 255;
  }
  const height = new Float32Array(S * S); for (let i = 0; i < S * S; i++) height[i] = 6 * M[i] + 0.6 * K[i]; // T143: the folds of the marble (bump.js)
  return { w: S, h: S, data, mean: sum.map((v) => v / (S * S)), height };
}
