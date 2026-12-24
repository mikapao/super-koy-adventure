// T145: the polluted river's one texture (riverMist.js, hubGeo.js matDessertMist): 128 x 128 RGBA, pure (no Babylon), seamless in u.
// Three bands (v = row / 128; u wraps, v is clamped):
//   rows   0..63  (v 0.00-0.50) the swirl tint on the water: long wavy streaks of witch purple and sickly green running along u (the flow),
//                  over a faint plum film; alpha 0 at both band edges (the banks), the colour never black (no dark mip fringes);
//   rows  64..95  (v 0.50-0.75) the low mist sheet: soft white cloud noise, alpha 0 at both band edges;
//   rows 96..127  (v 0.75-1.00) four 32 x 32 soft white puff sprites (the rising wisps: clusters of round lobes), alpha 0 at their borders.
// MIST_TEX.band gives the uv ranges the mist geometry uses.
export const MIST_TEX = {
  w: 128, h: 128,
  swirl: { v0: 0.02, v1: 0.48 },   // the tint ribbon maps its left bank .. right bank here
  sheet: { v0: 0.52, v1: 0.73 },
  sprite: { v0: 0.75 + 1 / 128, v1: 1 - 1 / 128, n: 4, pad: 1 / 128 },
  purple: [0.56, 0.3, 0.78], green: [0.42, 0.7, 0.2], plum: [0.38, 0.22, 0.42],
};
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// smooth value noise, periodic in x with period px (lattice cells)
function noiseP(x, y, px, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (i) => ((i % px) + px) % px;
  const a = hash(w(ix), iy, seed), b = hash(w(ix + 1), iy, seed), c = hash(w(ix), iy + 1, seed), d = hash(w(ix + 1), iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
// fbm periodic in u (0..1): base period p cells
function fbmU(u, y, p, seed) {
  let v = 0, amp = 0.5, tot = 0;
  for (let o = 0; o < 3; o++) { const k = 1 << o; v += amp * noiseP(u * p * k, y * k, p * k, seed + o * 31); tot += amp; amp *= 0.5; }
  return v / tot;
}

export function mistImage() {
  const W = MIST_TEX.w, H = MIST_TEX.h, data = new Uint8Array(W * H * 4), T = MIST_TEX;
  const put = (x, y, c, a) => { const i = (y * W + x) * 4; data[i] = Math.round(clamp01(c[0]) * 255); data[i + 1] = Math.round(clamp01(c[1]) * 255); data[i + 2] = Math.round(clamp01(c[2]) * 255); data[i + 3] = Math.round(clamp01(a) * 255); };
  // ---- the swirl tint ----
  for (let y = 0; y < 64; y++) for (let x = 0; x < W; x++) {
    const U = x / W, Vb = (y + 0.5) / 64;
    const edge = smooth(0, 0.2, Vb) * smooth(0, 0.2, 1 - Vb);
    // marbled iso-lines of a noise stretched along the flow (u: 2 cells a repeat, across: ~4), warped once more: irregular swirls
    const warp = fbmU(U, Vb * 2 + 5, 3, 13) - 0.5;
    const n = fbmU((U + 0.18 * warp + 1) % 1, Vb * 3.6 + 0.6 * warp, 2, 11);
    const wv = n * 7 + 0.15 * Math.sin(2 * Math.PI * U * 3 + Vb * 4);
    const band = Math.floor(wv), f = wv - band;
    const core = 1 - smooth(0.1, 0.3, Math.abs(f - 0.5));
    const mask = smooth(0.3, 0.55, fbmU(U, Vb * 2 + band * 1.7, 4, 23)); // the streaks break up along the flow
    const purple = hash(band + 7, 3, 5) < 0.62;
    const c = purple ? T.purple : T.green;
    const s = core * mask;
    const col = [T.plum[0] + (c[0] - T.plum[0]) * Math.min(1, s * 1.6), T.plum[1] + (c[1] - T.plum[1]) * Math.min(1, s * 1.6), T.plum[2] + (c[2] - T.plum[2]) * Math.min(1, s * 1.6)];
    put(x, y, col, (0.12 + 0.5 * s) * edge);
  }
  // ---- the mist sheet ----
  for (let y = 64; y < 96; y++) for (let x = 0; x < W; x++) {
    const U = x / W, Vb = (y - 64 + 0.5) / 32;
    const edge = smooth(0, 0.3, Vb) * smooth(0, 0.3, 1 - Vb);
    const n = fbmU(U, Vb * 2.5, 6, 41);
    put(x, y, [1, 1, 1], (0.35 + 0.65 * smooth(0.3, 0.75, n)) * edge);
  }
  // ---- the puff sprites: each a soft cluster of 5 round lobes (a cauliflower cloud), the base wider than the top ----
  for (let k = 0; k < T.sprite.n; k++) {
    const lobes = [];
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * 2 * Math.PI + hash(k, j, 91) * 1.2, q = j ? 0.34 + 0.12 * hash(k, j, 92) : 0;
      lobes.push({ x: Math.cos(a) * q, y: Math.sin(a) * q * 0.8 - (j ? 0 : 0.05), r: j ? 0.36 + 0.14 * hash(k, j, 93) : 0.5 });
    }
    for (let y = 96; y < 128; y++) for (let x = k * 32; x < k * 32 + 32; x++) {
      const lx = (x - k * 32 + 0.5 - 16) / 15, ly = (y - 96 + 0.5 - 16) / 15;
      let clear = 1; // the lobes merge softly (1 - the product of what each leaves clear)
      for (const L of lobes) clear *= 1 - 0.85 * (1 - smooth(L.r * 0.1, L.r * 1.1, Math.hypot(lx - L.x, ly - L.y)));
      let body = Math.min(1, (1 - clear) / 0.9);
      body *= 1 - smooth(0.8, 1.0, Math.hypot(lx, ly)); // never past the sprite's circle
      const inner = 0.78 + 0.22 * noiseP(lx * 2.4 + 9, ly * 2.4 + k * 5, 1e6, 77);
      const border = x === k * 32 || x === k * 32 + 31 || y === 96 || y === 127 ? 0 : 1;
      put(x, y, [1, 1, 1], body * inner * border);
    }
  }
  return { data, w: W, h: H };
}
