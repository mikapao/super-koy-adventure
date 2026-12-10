// T93: pure code (no Babylon, no DOM) for the hand-painted wood of the village arches, palisade stakes and rails, rail fences and bridge:
//   buildPaintedWood(size = 256, seed) -> { size, data (RGBA bytes), mean: [r, g, b] 0..1 }  tileable both ways; the grain runs along u (x)
//   woodUVs(g, scale = WOOD_M) -> Float32-ready number array, 2 per vertex: world-scale UVs (one texture repeat per WOOD_M metres), the
//   grain along each piece's long edge (the middle-length edge of every triangle: for the right triangles that make a box face it is the
//   long leg, so it follows a stake, post, rail or beam).
// The texture is a MULTIPLIER on the vertex colours (the pieces keep their own tint): warm off-white, soft darker grain streaks, a few
// dark knots with a lighter painted rim, and lighter brush highlights; quantised a little so it reads as paint, not as a photo.
export const WOOD_M = 1.5; // metres per texture repeat (both ways)

function rng32(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Tileable value noise on a gx x gy lattice (gx along x), sampled over a size x size image.
function lattice(size, gx, gy, rnd) {
  const v = new Float32Array(gx * gy);
  for (let i = 0; i < v.length; i++) v[i] = rnd();
  const sm = (t) => t * t * (3 - 2 * t);
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * gy, y0 = Math.floor(fy), ty = sm(fy - y0), ya = y0 % gy, yb = (y0 + 1) % gy;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * gx, x0 = Math.floor(fx), tx = sm(fx - x0), xa = x0 % gx, xb = (x0 + 1) % gx;
      const a = v[ya * gx + xa] + (v[ya * gx + xb] - v[ya * gx + xa]) * tx, b = v[yb * gx + xa] + (v[yb * gx + xb] - v[yb * gx + xa]) * tx;
      out[y * size + x] = a + (b - a) * ty;
    }
  }
  return out;
}

export function buildPaintedWood(size = 256, seed = 9301) {
  const rnd = rng32(seed), S = size;
  const n1 = lattice(S, 3, 40, rnd), n2 = lattice(S, 6, 96, rnd), n3 = lattice(S, 12, 160, rnd), n4 = lattice(S, 2, 12, rnd);
  const tone = new Float32Array(S * S); // 0 = dark grain .. 1 = light
  for (let i = 0; i < tone.length; i++) {
    const t = 0.45 * n1[i] + 0.3 * n2[i] + 0.15 * n3[i] + 0.1 * n4[i];
    const q = Math.round(t * 7) / 7; // paint: a few soft steps
    tone[i] = t * 0.55 + q * 0.45;
  }
  // knots: dark core, lighter painted ring, stretched along the grain; wrapped so the tile stays seamless
  const wrap = (v) => ((v % S) + S) % S;
  const dark = new Float32Array(S * S), light = new Float32Array(S * S);
  for (let k = 0; k < 6; k++) {
    const cx = Math.floor(rnd() * S), cy = Math.floor(rnd() * S), rx = 13 + rnd() * 10, ry = 4.5 + rnd() * 3;
    for (let dy = -Math.ceil(ry * 2.4); dy <= Math.ceil(ry * 2.4); dy++) for (let dx = -Math.ceil(rx * 2.4); dx <= Math.ceil(rx * 2.4); dx++) {
      const d = Math.hypot(dx / rx, dy / ry), i = wrap(cy + dy) * S + wrap(cx + dx);
      if (d < 0.55) dark[i] = Math.max(dark[i], 1);
      else if (d < 1.0) dark[i] = Math.max(dark[i], 0.55 * (1 - (d - 0.55) / 0.45) + 0.25);
      else if (d < 1.6) light[i] = Math.max(light[i], 0.7 * (1 - (d - 1.0) / 0.6));
    }
  }
  // a few long lighter brush streaks
  for (let k = 0; k < 14; k++) {
    const y0 = Math.floor(rnd() * S), x0 = Math.floor(rnd() * S), len = 50 + Math.floor(rnd() * 110), th = 1 + Math.floor(rnd() * 2);
    for (let r = 0; r < th; r++) for (let i = 0; i < len; i++) { const j = wrap(y0 + r) * S + wrap(x0 + i), e = Math.min(i, len - i) / 12; light[j] = Math.max(light[j], 0.5 * Math.min(1, e)); }
  }
  const data = new Uint8Array(S * S * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < S * S; i++) {
    const t = tone[i], d = dark[i], l = light[i];
    // multiplier colours: light warm paint .. darker grain; knots darker and a little redder; highlights near white-warm
    let r = 0.66 + 0.36 * t, g = 0.59 + 0.38 * t, b = 0.5 + 0.4 * t;
    r += (0.4 - r) * d * 0.8; g += (0.3 - g) * d * 0.85; b += (0.24 - b) * d * 0.85;
    r += (1.02 - r) * l * 0.55; g += (1.0 - g) * l * 0.55; b += (0.94 - b) * l * 0.55;
    const o = i * 4;
    data[o] = Math.max(0, Math.min(255, Math.round(r * 255))); data[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255))); data[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255))); data[o + 3] = 255;
    sr += data[o]; sg += data[o + 1]; sb += data[o + 2];
  }
  const n = S * S * 255;
  return { size: S, data, mean: [sr / n, sg / n, sb / n] };
}

// UVs for a flat-shaded buffer { positions, normals, indices } (every triangle with its own vertices). One [u, v] pair per vertex.
export function woodUVs(g, scale = WOOD_M) {
  const P = g.positions, N = g.normals, I = g.indices, uvs = new Array((P.length / 3) * 2).fill(0);
  const d = (a, b) => [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
  const len = (v) => Math.hypot(v[0], v[1], v[2]);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const edges = [d(a, b), d(b, c), d(c, a)].sort((x, y) => len(x) - len(y));
    let tv = edges[1]; const tl = len(tv) || 1; tv = [tv[0] / tl, tv[1] / tl, tv[2] / tl];
    let m = 0; for (let i = 1; i < 3; i++) if (Math.abs(tv[i]) > Math.abs(tv[m])) m = i;
    if (tv[m] < 0) tv = [-tv[0], -tv[1], -tv[2]]; // the same sign on both triangles of a face
    const n = [N[a * 3], N[a * 3 + 1], N[a * 3 + 2]];
    let s = [n[1] * tv[2] - n[2] * tv[1], n[2] * tv[0] - n[0] * tv[2], n[0] * tv[1] - n[1] * tv[0]]; // n x t, across the grain
    const sl = len(s) || 1; s = [s[0] / sl, s[1] / sl, s[2] / sl];
    for (const v of [a, b, c]) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      uvs[v * 2] = (x * tv[0] + y * tv[1] + z * tv[2]) / scale;
      uvs[v * 2 + 1] = (x * s[0] + y * s[1] + z * s[2]) / scale;
    }
  }
  return uvs;
}
