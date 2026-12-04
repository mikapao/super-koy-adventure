// Procedural path textures (T35): our own pixels, no image files. Pure (no Babylon, no DOM): returns RGBA pixel
// buffers that pieces.js turns into textures. Rows go bottom-up (texture v = 0 is row 0), like sprites/atlas.js.
//
//   buildTrailTexture(colors) -> { w, h, data }   (cached per colours; 256 x 512)
//     Across (u, clamped): the ribbon mesh (decor/trail.js) maps its columns onto TRAIL_U:
//       u 0 .. 0.16          left bank face: dark earth with roots at the bottom, moss, then grass at the edge
//       u 0.16 .. 0.30       grass and moss toward the path edge, ragged into the trail
//       u 0.30 .. 0.70       worn earth trail: lighter worn middle, soft patches, small pebbles
//       u 0.70 .. 1          the same, mirrored (right side)
//     Along (v, repeating): TRAIL_LEN metres of path per tile; every feature tiles seamlessly in v.
//   buildStoneTexture(colors) -> { w, h, data }   (cached; 128 x 128, tiles both ways): grey-lilac stone facets,
//     darker cracks and moss patches, for stepping stones and stair blocks (STONE_LEN metres per tile).
// The look is softly posterised (a few flat shades per area) to sit with the flat-shaded low-poly models.

export const TRAIL_W = 256, TRAIL_H = 512;
export const TRAIL_LEN = 10;  // metres of path per texture tile (along)
export const TRAIL_U = { bankBottom: 0, bankMid: 0.08, edge: 0.16, inner: 0.3 }; // left side; right = 1 - u
export const STONE_W = 128, STONE_LEN = 2.5;

export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// Hash of integer lattice point (i, j) -> 0..1.
export const h2 = (i, j, s = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
// Value noise with lattice step `cell` pixels; wraps every `wx` / `wy` lattice cells (0 = no wrap).
export function vnoise(x, y, cell, wx, wy, seed) {
  const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const I = (k) => (wx ? ((k % wx) + wx) % wx : k), J = (k) => (wy ? ((k % wy) + wy) % wy : k);
  const a = h2(I(i), J(j), seed), b = h2(I(i + 1), J(j), seed), c = h2(I(i), J(j + 1), seed), d = h2(I(i + 1), J(j + 1), seed);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
// Posterise 0..1 into n flat steps (soft low-poly look).
export const steps = (x, n) => Math.min(n - 1, Math.floor(clamp01(x) * n)) / (n - 1);

export const DEFAULT_TRAIL = {
  earth: "#b8926f", earthLight: "#d4b38c", earthDark: "#8d6b5d", pebble: "#e8dccb", pebbleDark: "#7f6a66",
  grass: "#5cd08c", grassLight: "#7fe0a0", grassDark: "#3fb27a", moss: "#46bf80",
  root: "#6e5068", bankEarth: "#7a5a58",
  stone: "#aaa3bb", stoneLight: "#c9c3d6", stoneDark: "#7f7893", stoneMoss: "#5fbf86",
};

const trailCache = new Map();
export function buildTrailTexture(colors = DEFAULT_TRAIL) {
  const C = { ...DEFAULT_TRAIL, ...colors };
  const key = JSON.stringify(C);
  if (trailCache.has(key)) return trailCache.get(key);
  const W = TRAIL_W, H = TRAIL_H;
  const data = new Uint8Array(W * H * 4);
  const col = {};
  for (const k of Object.keys(C)) col[k] = hex(C[k]);
  // wrap counts in v for each noise cell size (H must divide by the cell)
  const nz = (x, y, cell, seed) => vnoise(x, y, cell, 0, H / cell, seed);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const m = u < 0.5 ? u : 1 - u; // distance from the nearer outer side (0 .. 0.5), mirrored
      const xm = u < 0.5 ? x : W - 1 - x; // mirrored pixel column, so both sides share features but not exactly
      let c;
      // ragged grass edge: where grass gives way to the trail, wandering along the length
      const rag = 0.27 + (nz(xm, y, 32, 1) - 0.5) * 0.09 + (nz(xm + 57, y, 8, 2) - 0.5) * 0.035;
      if (m < TRAIL_U.edge) {
        // bank face: earth at the bottom, moss in the middle, grass at the top edge
        const k = m / TRAIL_U.edge + (nz(xm, y, 16, 3) - 0.5) * 0.25;
        const earth = mix(col.bankEarth, col.earthDark, steps(nz(x, y, 8, 4), 3) * 0.6);
        c = k < 0.35 ? earth : k < 0.7 ? mix(col.moss, col.grassDark, steps(nz(x, y, 8, 5), 3)) : mix(col.grass, col.grassDark, steps(nz(x, y, 16, 6), 3) * 0.6);
        // roots: thin dark wavy lines in the earth part
        const r = Math.abs(Math.sin((y / H) * Math.PI * 2 * 6 + nz(xm, y, 32, 7) * 4) );
        if (k < 0.4 && r < 0.06) c = col.root;
      } else if (m < rag) {
        // grass and moss toward the edge, tufts of lighter grass
        const t = nz(x, y, 16, 8), tuft = nz(x, y, 4, 9);
        c = mix(col.grassDark, col.grass, steps(t, 3));
        if (tuft > 0.78) c = col.grassLight;
        if (nz(x, y, 32, 10) > 0.72 && m < rag - 0.04) c = mix(c, col.moss, 0.6);
      } else {
        // earth trail: darker near the grass, lighter worn middle, soft patches
        const centre = clamp01((m - rag) / (0.5 - rag));
        const wear = steps(smooth(0.15, 0.85, centre) * 0.7 + (nz(x, y, 32, 11) - 0.5) * 0.55 + 0.15, 4);
        c = mix(col.earth, col.earthLight, wear * 0.85);
        const patch = nz(x, y, 32, 12) * 0.7 + nz(x, y, 8, 15) * 0.3;
        if (patch < 0.26) c = mix(c, col.earthDark, patch < 0.2 ? 0.4 : 0.22);
        // the grass line casts a slightly darker rim on the trail
        if (m - rag < 0.012) c = mix(c, col.earthDark, 0.5);
        // pebbles: small light or dark specks
        const ci = Math.floor(x / 8), cj = Math.floor(y / 8) % (H / 8), p = h2(ci, cj, 13);
        if (p > 0.93 || p < 0.04) { // one small round pebble in this 8 px cell
          const px = ci * 8 + 2 + h2(ci, cj, 16) * 4, py = cj * 8 + 2 + h2(ci, cj, 17) * 4, pr = 1.1 + h2(ci, cj, 18) * 1.1;
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
          if (d < pr) c = mix(c, p > 0.5 ? col.pebble : col.pebbleDark, d < pr - 0.7 ? 0.75 : 0.4);
        }
        // a few grass tufts that crept into the trail
        if (centre < 0.35 && nz(x, y, 4, 14) > 0.82) c = mix(c, col.grass, 0.85);
      }
      const o = (y * W + x) * 4;
      data[o] = Math.round(c[0]); data[o + 1] = Math.round(c[1]); data[o + 2] = Math.round(c[2]); data[o + 3] = 255;
    }
  }
  const out = { w: W, h: H, data };
  trailCache.set(key, out);
  return out;
}

const stoneCache = new Map();
export function buildStoneTexture(colors = DEFAULT_TRAIL) {
  const C = { ...DEFAULT_TRAIL, ...colors };
  const key = [C.stone, C.stoneLight, C.stoneDark, C.stoneMoss].join();
  if (stoneCache.has(key)) return stoneCache.get(key);
  const W = STONE_W, H = STONE_W;
  const data = new Uint8Array(W * H * 4);
  const stone = hex(C.stone), light = hex(C.stoneLight), dark = hex(C.stoneDark), moss = hex(C.stoneMoss);
  // Voronoi facets on a wrapping 4 x 4 grid of jittered points
  const N = 4, cell = W / N;
  const pts = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) pts.push([(i + 0.15 + 0.7 * h2(i, j, 21)) * cell, (j + 0.15 + 0.7 * h2(i, j, 22)) * cell, h2(i, j, 23)]);
  const nz = (x, y, c, s) => vnoise(x, y, c, W / c, H / c, s);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let d1 = Infinity, d2 = Infinity, shade = 0;
      for (const [px, py, sh] of pts) {
        for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
          const d = Math.hypot(x - px - ox, y - py - oy);
          if (d < d1) { d2 = d1; d1 = d; shade = sh; } else if (d < d2) d2 = d;
        }
      }
      let c = mix(stone, shade > 0.5 ? light : dark, steps(Math.abs(shade - 0.5) * 2, 3) * 0.55);
      if (d2 - d1 < 2.2) c = mix(c, dark, 0.7); // cracks between facets
      const m = nz(x, y, 32, 24) * 0.75 + nz(x, y, 8, 25) * 0.25;
      if (m > 0.66) c = mix(c, moss, m > 0.72 ? 0.9 : 0.5);
      const o = (y * W + x) * 4;
      data[o] = Math.round(c[0]); data[o + 1] = Math.round(c[1]); data[o + 2] = Math.round(c[2]); data[o + 3] = 255;
    }
  }
  const out = { w: W, h: H, data };
  stoneCache.set(key, out);
  return out;
}
