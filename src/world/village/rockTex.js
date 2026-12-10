// T108: pure code (no Babylon, no DOM) for the hand-painted rock of the Snow Mountain stage (the same painted style as woodTex.js):
//   buildPaintedRock(size = 256, seed) -> { size, data (RGBA bytes), mean: [r, g, b] 0..1 }  tileable both ways
//   rockUVs(g, scale = ROCK_M) -> number array, 2 per vertex: world-scale UVs (one texture repeat per ROCK_M metres), a blend of the
//   triangle's two best planes so a rock face and a cliff wall both get a sensible mapping (every triangle has its own vertices).
// The texture is a MULTIPLIER on the vertex colours: soft stone mottling, flat painted strata bands, a few dark cracks with a light edge,
// pale lichen / snow-dust flecks; quantised a little so it reads as paint, not as a photo.
export const ROCK_M = 2.4; // metres per texture repeat (both ways)

function rng32(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function lattice(size, gx, gy, rnd) { // tileable value noise on a gx x gy lattice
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

export function buildPaintedRock(size = 256, seed = 4417) {
  const rnd = rng32(seed), S = size;
  const n1 = lattice(S, 4, 4, rnd), n2 = lattice(S, 8, 8, rnd), n3 = lattice(S, 16, 16, rnd), band = lattice(S, 1, 9, rnd);
  const wrap = (v) => ((v % S) + S) % S;
  const tone = new Float32Array(S * S);
  for (let i = 0; i < tone.length; i++) {
    const t = 0.4 * n1[i] + 0.3 * n2[i] + 0.15 * n3[i] + 0.15 * band[i]; // the bands are horizontal strata
    const q = Math.round(t * 6) / 6; // paint: a few flat steps
    tone[i] = t * 0.5 + q * 0.5;
  }
  const crack = new Float32Array(S * S), fleck = new Float32Array(S * S);
  for (let k = 0; k < 9; k++) { // dark cracks: wandering lines, one pixel wide, a light edge beside them
    let x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI * 2;
    const len = 30 + Math.floor(rnd() * 70);
    for (let i = 0; i < len; i++) {
      a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * 1.4; y += Math.sin(a) * 1.4;
      const px = wrap(Math.round(x)), py = wrap(Math.round(y));
      crack[py * S + px] = 1;
      fleck[wrap(py - 1) * S + px] = Math.max(fleck[wrap(py - 1) * S + px], 0.5);
    }
  }
  for (let k = 0; k < 40; k++) { // pale lichen / snow dust flecks
    const cx = Math.floor(rnd() * S), cy = Math.floor(rnd() * S), r = 2 + rnd() * 4;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const d = Math.hypot(dx, dy * 1.6) / r;
      if (d < 1) { const i = wrap(cy + dy) * S + wrap(cx + dx); fleck[i] = Math.max(fleck[i], 0.6 * (1 - d)); }
    }
  }
  const data = new Uint8Array(S * S * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < S * S; i++) {
    const t = tone[i], c = crack[i], f = fleck[i];
    let r = 0.62 + 0.4 * t, g = 0.64 + 0.4 * t, b = 0.7 + 0.36 * t; // cool grey stone
    r += (0.3 - r) * c * 0.85; g += (0.3 - g) * c * 0.85; b += (0.36 - b) * c * 0.85;
    r += (1.02 - r) * f * 0.5; g += (1.04 - g) * f * 0.5; b += (1.06 - b) * f * 0.5;
    const o = i * 4;
    data[o] = Math.max(0, Math.min(255, Math.round(r * 255))); data[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255))); data[o + 2] = Math.max(0, Math.min(255, Math.round(b * 255))); data[o + 3] = 255;
    sr += data[o]; sg += data[o + 1]; sb += data[o + 2];
  }
  const n = S * S * 255;
  return { size: S, data, mean: [sr / n, sg / n, sb / n] };
}

// UVs for a flat-shaded buffer { positions, normals, indices }: the plane the triangle faces most (top: x/z, otherwise the wall plane).
export function rockUVs(g, scale = ROCK_M) {
  const P = g.positions, N = g.normals, I = g.indices, uvs = new Array((P.length / 3) * 2).fill(0);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], nx = Math.abs(N[a * 3]), ny = Math.abs(N[a * 3 + 1]), nz = Math.abs(N[a * 3 + 2]);
    for (let k = 0; k < 3; k++) {
      const v = I[t + k], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (ny >= nx && ny >= nz) { uvs[v * 2] = x / scale; uvs[v * 2 + 1] = z / scale; }
      else if (nx >= nz) { uvs[v * 2] = z / scale; uvs[v * 2 + 1] = y / scale; }
      else { uvs[v * 2] = x / scale; uvs[v * 2 + 1] = y / scale; }
    }
  }
  return uvs;
}

// ---- T109: painted ice ----
// Both textures are pure RGBA buffers like buildPaintedRock (a few flat paint steps, nothing photographic):
//   buildIceLane(seed)  -> { w: 256, h: 512, data, mean }  the slippery ice lane, laid out like textures/trail.js (decor/trail.js UVs): across (u, clamped)
//        u 0 .. 0.16 the snow bank face, 0.16 .. ~0.25 a ragged snow drift edge, the rest shiny pale-cyan ice with a lighter middle, long scratches,
//        a few cracks, air bubbles and drift patches; along (v) tiles every 10 m (the wander wraps in v).
//   buildIceSheet(seed) -> { size: 256, data, mean }       the frozen lake: tiles both ways (ICE_SHEET_M metres per repeat), the same ice with more cracks.
export const ICE_SHEET_M = 14;
const ICE_C = {
  deep: [0.46, 0.74, 0.9], mid: [0.66, 0.88, 0.97], light: [0.86, 0.97, 1.0], white: [0.96, 0.98, 1.0],
  crack: [0.3, 0.52, 0.78], snow: [0.84, 0.88, 0.97], snowShade: [0.66, 0.73, 0.9], bank: [0.6, 0.67, 0.86],
};
function latticeRect(W, H, gx, gy, rnd) { // tileable value noise on a gx x gy lattice, W x H pixels
  const v = new Float32Array(gx * gy);
  for (let i = 0; i < v.length; i++) v[i] = rnd();
  const sm = (t) => t * t * (3 - 2 * t), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = (y / H) * gy, y0 = Math.floor(fy), ty = sm(fy - y0), ya = y0 % gy, yb = (y0 + 1) % gy;
    for (let x = 0; x < W; x++) {
      const fx = (x / W) * gx, x0 = Math.floor(fx), tx = sm(fx - x0), xa = x0 % gx, xb = (x0 + 1) % gx;
      const a = v[ya * gx + xa] + (v[ya * gx + xb] - v[ya * gx + xa]) * tx, b = v[yb * gx + xa] + (v[yb * gx + xb] - v[yb * gx + xa]) * tx;
      out[y * W + x] = a + (b - a) * ty;
    }
  }
  return out;
}
const mixC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// The shared ice field: colour at pixel i of a W x H tile (tileable). `fields` holds the precomputed noise layers.
function iceFill(W, H, rnd, cracks, edge) {
  const wrapX = (v) => ((v % W) + W) % W, wrapY = (v) => ((v % H) + H) % H;
  const gx = (n) => Math.max(1, Math.round((n * W) / 256)), gy = (n) => Math.max(1, Math.round((n * H) / 256));
  const n1 = latticeRect(W, H, gx(3), gy(3), rnd), n2 = latticeRect(W, H, gx(8), gy(8), rnd), n3 = latticeRect(W, H, gx(20), gy(20), rnd);
  const patch = latticeRect(W, H, gx(4), gy(4), rnd);
  const crack = new Float32Array(W * H), glint = new Float32Array(W * H);
  for (let k = 0; k < cracks; k++) { // cracks: wandering one-pixel lines with a pale lip beside them
    let x = rnd() * W, y = rnd() * H, a = rnd() * Math.PI * 2;
    const len = 40 + Math.floor(rnd() * 90);
    for (let i = 0; i < len; i++) {
      a += (rnd() - 0.5) * 0.55; x += Math.cos(a) * 1.3; y += Math.sin(a) * 1.3;
      const px = wrapX(Math.round(x)), py = wrapY(Math.round(y));
      crack[py * W + px] = 1;
      glint[wrapY(py + 1) * W + px] = Math.max(glint[wrapY(py + 1) * W + px], 0.8);
      if (rnd() < 0.04) { // a short branch
        let bx = x, by = y, ba = a + (rnd() < 0.5 ? 1 : -1) * (0.7 + rnd() * 0.5);
        for (let j = 0; j < 14; j++) { ba += (rnd() - 0.5) * 0.5; bx += Math.cos(ba) * 1.3; by += Math.sin(ba) * 1.3; crack[wrapY(Math.round(by)) * W + wrapX(Math.round(bx))] = 1; }
      }
    }
  }
  for (let k = 0; k < 26; k++) { // long shallow scratches: pale streaks, they make the surface read as shiny
    const x = rnd() * W, y = rnd() * H, a = (rnd() - 0.5) * 0.5 + (edge ? Math.PI / 2 : 0), len = 24 + rnd() * 60;
    for (let i = 0; i < len; i++) { const px = wrapX(Math.round(x + Math.cos(a) * i)), py = wrapY(Math.round(y + Math.sin(a) * i)); glint[py * W + px] = Math.max(glint[py * W + px], 0.55 * (1 - Math.abs(i / len - 0.5) * 1.6)); }
  }
  for (let k = 0; k < 70; k++) { // air bubbles
    const cx = rnd() * W, cy = rnd() * H, r = 1 + rnd() * 2.2;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const d = Math.hypot(dx, dy) / r; if (d < 1) { const i = wrapY(Math.round(cy + dy)) * W + wrapX(Math.round(cx + dx)); glint[i] = Math.max(glint[i], 0.7 * (1 - d * 0.5)); } }
  }
  return (x, y) => {
    const i = y * W + x;
    const t = 0.45 * n1[i] + 0.35 * n2[i] + 0.2 * n3[i];
    const q = Math.round(t * 5) / 5, tone = t * 0.4 + q * 0.6; // a few flat paint steps
    let c = tone < 0.5 ? mixC(ICE_C.deep, ICE_C.mid, tone * 2) : mixC(ICE_C.mid, ICE_C.light, (tone - 0.5) * 2);
    if (patch[i] > 0.7) c = mixC(c, ICE_C.snow, Math.min(1, (patch[i] - 0.7) * 4) * 0.8); // a few thin snow drifts lying on the ice
    if (glint[i] > 0) c = mixC(c, ICE_C.white, glint[i] * 0.75);
    if (crack[i] > 0) c = mixC(c, ICE_C.crack, 0.9);
    return c;
  };
}
const toBytes = (data, o, c) => { data[o] = Math.max(0, Math.min(255, Math.round(c[0] * 255))); data[o + 1] = Math.max(0, Math.min(255, Math.round(c[1] * 255))); data[o + 2] = Math.max(0, Math.min(255, Math.round(c[2] * 255))); data[o + 3] = 255; };

export function buildIceLane(seed = 9021) {
  const W = 256, H = 512, rnd = rng32(seed);
  const ice = iceFill(W, H, rnd, 7, true);
  const edgeN = latticeRect(W, H, 4, 16, rnd), edgeF = latticeRect(W, H, 16, 64, rnd), bankN = latticeRect(W, H, 8, 32, rnd);
  const data = new Uint8Array(W * H * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, m = u < 0.5 ? u : 1 - u, xm = u < 0.5 ? x : W - 1 - x, i = y * W + x;
      const rag = 0.235 + (edgeN[y * W + xm] - 0.5) * 0.07 + (edgeF[y * W + xm] - 0.5) * 0.025; // where the snow drift gives way to the ice
      let c;
      if (m < 0.16) { // snow bank face: soft blue-white, darker toward the bottom
        const k = m / 0.16, n = Math.round(bankN[i] * 4) / 4;
        c = mixC(ICE_C.bank, ICE_C.snow, Math.min(1, k * 0.9 + n * 0.3));
      } else if (m < rag) { // ragged drift edge: snow with a blue shadow rim next to the ice
        const k = (m - 0.16) / Math.max(0.01, rag - 0.16), n = Math.round(bankN[i] * 3) / 3;
        c = mixC(ICE_C.snow, ICE_C.white, 0.35 + n * 0.5);
        if (k > 0.7) c = mixC(c, ICE_C.snowShade, (k - 0.7) * 2.2);
      } else {
        c = ice(x, y);
        const k = Math.min(1, (m - rag) / 0.05);
        c = mixC(ICE_C.snowShade, c, k); // a soft blue lip where the ice meets the drift
        const centre = Math.max(0, 1 - Math.abs(0.5 - m) / 0.2) * 0.12; // a slightly lighter, glassy middle
        c = mixC(c, ICE_C.white, centre);
      }
      toBytes(data, i * 4, c);
      sr += data[i * 4]; sg += data[i * 4 + 1]; sb += data[i * 4 + 2];
    }
  }
  const n = W * H * 255;
  return { w: W, h: H, data, mean: [sr / n, sg / n, sb / n] };
}

export function buildIceSheet(seed = 5531) {
  const S = 256, rnd = rng32(seed), ice = iceFill(S, S, rnd, 16, false), data = new Uint8Array(S * S * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; toBytes(data, o, ice(x, y)); sr += data[o]; sg += data[o + 1]; sb += data[o + 2]; }
  const n = S * S * 255;
  return { size: S, data, mean: [sr / n, sg / n, sb / n] };
}
