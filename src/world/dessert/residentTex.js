// T150: the ONE detail atlas of the Dessert Town residents (pure code: no Babylon, no DOM; residents.js turns it into a RawTexture).
//   residentAtlas() -> { w, h, data (RGBA bytes, row 0 = v 0), regions } (cached: painted once)
// The atlas is a MULTIPLIER on the vertex colours (matResident: diffuse = atlas x vertex colour). Two kinds of region:
//   - multiplier regions (vertex colour = the part's palette colour): "plain" (white), "speck" (baked cookie crumbs), "grain" (faint cloth /
//     frosting weave), "wood" (pin / staff grain), "wafer" (the 45 deg embossed waffle grid with lit / shaded bevels, seamless 2 x 2 tiles);
//   - full-colour regions (vertex colour = white): the five faces ("face_<type>": skin + eyes, brows, blush, mouth, the baker's baked rim),
//     "stole" (the elder's parchment tabard with its plum border and the skeleton key), "stripe" (the guard's candy-cane shaft),
//     "salt" (the pretzel brown with white salt grains).
// Every region has a margin (MARGIN texels) painted with the same periodic pattern, so mipmaps never pull a neighbour's colour into a face.
// Coordinates: a region's texel (x, y) has uv ((x + 0.5) / W, (y + 0.5) / H); y grows with v (row 0 = the bottom of a face).
export const ATLAS_SIZE = 512;
export const MARGIN = 8;
// [x, y, w, h] in texels; tile: the period (texels) of the tileable regions (residentGeo maps 0..2 tiles inside the margin)
export const ATLAS_REGIONS = {
  face_baker: { r: [0, 0, 128, 128], full: true },
  face_guard: { r: [128, 0, 128, 128], full: true },
  face_messenger: { r: [256, 0, 128, 128], full: true },
  face_elder: { r: [384, 0, 128, 128], full: true },
  face_child: { r: [0, 128, 128, 128], full: true },
  stole: { r: [128, 128, 64, 128], full: true },
  wafer: { r: [192, 128, 128, 128], tile: 56 },
  speck: { r: [320, 128, 64, 64], tile: 24 },
  grain: { r: [384, 128, 64, 64], tile: 24 },
  salt: { r: [448, 128, 64, 64], tile: 24, full: true },
  wood: { r: [320, 192, 64, 64], tile: 24 },
  plain: { r: [384, 192, 128, 64] },
  weave: { r: [64, 256, 128, 128], tile: 56 },
  mitre: { r: [192, 256, 64, 64], full: true },
  stripe: { r: [0, 256, 64, 256], full: true },
};
const hx = (s) => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// The faces, in normalised face coordinates: nx -1..1 = left..right of the FRONT picture (the character's right side is on the left),
// ny -1..1 = bottom..top. residentGeo projects the head's front faces into the square face box (centre, half size r) of each type.
// eye: [nx, ny, rx, ry] (mirrored to -nx), brow: [[inner nx, ny], [outer nx, ny]], thick, mouth: { kind, y, w, k, thick }, blush: [nx, ny, rx, ry]
export const FACE_SPEC = {
  baker: { skin: "#B8783E", eye: [0.36, 0.0, 0.085, 0.135], eyeCol: "#3A2216", hi: true, brow: [[0.15, 0.3], [0.55, 0.2]], browWave: 0.03, browCol: "#F7EFE2", browThick: 0.06,
    blush: [0.6, -0.22, 0.13, 0.08], blushCol: "#E8928C", mouth: { kind: "frown", y: -0.47, w: 0.15, k: 0.08, thick: 0.035, col: "#4A2A18", rim: "#F7EFE2" }, nose: [0, -0.27, 0.09, "#8E5228"], rim: { col: "#5E3924", from: 0.78, ry: 0.88 } },
  guard: { skin: "#EFE9DF", eye: [0.36, 0.08, 0.075, 0.13], eyeCol: "#1E1E22", hi: true, brow: [[0.17, 0.5], [0.55, 0.41]], browCol: "#3A2E2A", browThick: 0.055,
    blush: [0.62, -0.25, 0.14, 0.085], blushCol: "#E8A0A0", mouth: { kind: "frown", y: -0.34, w: 0.13, k: 0.07, thick: 0.04, col: "#3A2E2A" } },
  messenger: { skin: "#F2C6A0", eye: [0.38, -0.04, 0.07, 0.13], eyeCol: "#1E1E22", hi: true, brow: [[0.22, 0.2], [0.56, 0.23]], browCol: "#CDB078", browThick: 0.05, browArc: 0.05,
    blush: [0.58, -0.33, 0.13, 0.08], blushCol: "#E89292", mouth: { kind: "smile", y: -0.5, w: 0.14, k: 0.07, thick: 0.033, col: "#6A3A2A" } },
  elder: { skin: "#E8BC98", eye: [0.36, 0.08, 0.06, 0.1], eyeCol: "#2A1E1A", hi: true, blush: [0.62, -0.08, 0.13, 0.08], blushCol: "#E0A08A" },
  child: { skin: "#F2C6A0", eye: [0.38, -0.05, 0.1, 0.16], eyeCol: "#1E1A1C", hi: true, lash: true, brow: [[0.17, 0.22], [0.52, 0.14]], browCol: "#B0604E", browThick: 0.045,
    blush: [0.62, -0.25, 0.14, 0.085], blushCol: "#EE9A9A", mouth: { kind: "frown", y: -0.39, w: 0.09, k: 0.05, thick: 0.035, col: "#6A3A30" } },
};
export const STOLE_SPEC = { base: "#EFE4CC", border: "#7D4566", key: "#5E3E26", borderW: 0.16 };
export const STRIPE_SPEC = { red: "#CE474A", white: "#EFE9DF", turns: 15, width: 0.5 }; // turns: stripes along the whole shaft
export const MITRE_SPEC = { plum: "#7D4566", gold: "#E2B96A", border: 0.15, poly: [[1, -1.0], [0.976, 0.038], [0.732, 0.597], [0, 0.996], [-0.732, 0.597], [-0.976, 0.038], [-1, -1.0]] };
export const SALT_SPEC = { base: "#B8743A", dark: "#8E5428", salt: "#FFF8EC" };

let cache = null;
export function residentAtlas() {
  if (cache) return cache;
  const W = ATLAS_SIZE, H = ATLAS_SIZE;
  const f = new Float32Array(W * H * 3).fill(1); // linear 0..1 rgb, white everywhere (= "plain" outside the painted regions)
  const set = (x, y, c, a = 1) => { if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) f[i + k] = f[i + k] * (1 - a) + c[k] * a; };
  const R = (name) => ATLAS_REGIONS[name].r;
  let seed = 15011;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ---- tileable multiplier regions (periodic in the region, margin included) ----
  const tiled = (name, fn) => {
    const [rx, ry, rw, rh] = R(name), P = ATLAS_REGIONS[name].tile;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      const lx = (((x - MARGIN) % P) + P) % P, ly = (((y - MARGIN) % P) + P) % P;
      set(rx + x, ry + y, fn(lx, ly, P));
    }
  };
  const noise = (P, n, amp, size) => { const g = new Float32Array(P * P).fill(1); for (let k = 0; k < n; k++) { const cx = rnd() * P, cy = rnd() * P, r = size * (0.6 + rnd() * 0.8), d = amp * (0.5 + rnd() * 0.5); for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { let dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy); dx = Math.min(dx, P - dx); dy = Math.min(dy, P - dy); const t = 1 - Math.hypot(dx, dy) / r; if (t > 0) g[y * P + x] -= d * Math.min(1, t * 2); } } return g; };
  { const P = ATLAS_REGIONS.speck.tile, g = noise(P, 22, 0.16, 1.4); tiled("speck", (x, y) => { const v = g[y * P + x]; return [v, v * 0.97, v * 0.93]; }); }
  { const P = ATLAS_REGIONS.grain.tile, g = noise(P, 30, 0.05, 1.2); tiled("grain", (x, y) => { const v = g[y * P + x] - 0.012 * ((x + 2 * y) % 3 === 0 ? 1 : 0); return [v, v, v]; }); }
  { const P = ATLAS_REGIONS.wood.tile; tiled("wood", (x, y) => { const v = 0.9 + 0.1 * (0.5 + 0.5 * Math.sin((x / P) * Math.PI * 2 * 3 + Math.sin((y / P) * Math.PI * 2) * 1.2)); return [v, v * 0.98, v * 0.95]; }); }
  { // the 45 deg waffle grid: diamonds (3 per tile side), a groove on every diagonal line, lit bevel on the upper side, shaded below
    tiled("wafer", (x, y, P) => {
      const cells = 3, a = ((x + 0.5 + y + 0.5) / P) * cells, b = ((x + 0.5 - y - 0.5 + P) / P) * cells; // two diagonal families
      const fa = a - Math.floor(a), fb = b - Math.floor(b);
      const da = Math.min(fa, 1 - fa), db = Math.min(fb, 1 - fb), d = Math.min(da, db);
      let v;
      if (d < 0.07) v = 0.66; // groove
      else if (d < 0.17) v = (d === da ? fa < 0.5 : fb > 0.5) ? 1.04 : 0.82; // bevel: lit / shaded side
      else v = 0.95;
      return [Math.min(1, v), Math.min(1, v * 0.985), Math.min(1, v * 0.96)];
    });
  }
  { // weave: the same diagonal waffle grid, soft (the elder's robe: a subtle wafer panel weave)
    tiled("weave", (x, y, P) => {
      const cells = 2, a = ((x + 0.5 + y + 0.5) / P) * cells, b = ((x + 0.5 - y - 0.5 + P) / P) * cells;
      const fa = a - Math.floor(a), fb = b - Math.floor(b), d = Math.min(Math.min(fa, 1 - fa), Math.min(fb, 1 - fb));
      const v = d < 0.05 ? 0.86 : d < 0.12 ? 0.93 : 0.985;
      return [v, v * 0.99, v * 0.97];
    });
  }
  { // salt: pretzel brown with darker baked streaks and white salt grains (full colour)
    const P = ATLAS_REGIONS.salt.tile, base = hx(SALT_SPEC.base), dark = hx(SALT_SPEC.dark), salt = hx(SALT_SPEC.salt);
    const grains = []; for (let k = 0; k < 5; k++) grains.push([rnd() * P, rnd() * P, 1.1 + rnd() * 0.6]);
    tiled("salt", (x, y) => {
      for (const [cx, cy, r] of grains) { let dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy); dx = Math.min(dx, P - dx); dy = Math.min(dy, P - dy); if (Math.hypot(dx, dy * 1.3) < r) return salt; }
      const t = 0.5 + 0.5 * Math.sin(((x + y * 0.4) / P) * Math.PI * 4);
      return [base[0] + (dark[0] - base[0]) * t * 0.5, base[1] + (dark[1] - base[1]) * t * 0.5, base[2] + (dark[2] - base[2]) * t * 0.5];
    });
  }
  { // candy-cane stripe: u (0..1 inside the margin) = round the shaft, v = along it; STRIPE_SPEC.turns stripes over the whole shaft
    const [rx, ry, rw, rh] = R("stripe"), red = hx(STRIPE_SPEC.red), wh = hx(STRIPE_SPEC.white), uw = rw - 2 * MARGIN, vh = rh - 2 * MARGIN;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      const u = (x + 0.5 - MARGIN) / uw, v = (y + 0.5 - MARGIN) / vh;
      const s = u + v * STRIPE_SPEC.turns, fr = s - Math.floor(s);
      const e = Math.min(Math.abs(fr - STRIPE_SPEC.width), fr, 1 - fr) * uw; // texels to the nearest stripe edge
      const isRed = fr < STRIPE_SPEC.width, c = isRed ? red : wh, o = isRed ? wh : red, k = clamp01(0.5 + e) ; // 1 texel soft edge
      set(rx + x, ry + y, [o[0] + (c[0] - o[0]) * k, o[1] + (c[1] - o[1]) * k, o[2] + (c[2] - o[2]) * k]);
    }
  }

  // ---- signed-distance painting in a region's normalised coordinates (nx, ny in -1..1 across the region, margin outside) ----
  const paint = (name, fn) => {
    const [rx, ry, rw, rh] = R(name), sx = (rw - 2 * MARGIN) / 2, sy = (rh - 2 * MARGIN) / 2;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      const nx = (x + 0.5 - MARGIN) / sx - 1, ny = (y + 0.5 - MARGIN) / sy - 1;
      const out = fn(nx, ny, 1 / sx); // px = the size of one texel in normalised units
      if (out) set(rx + x, ry + y, out);
    }
  };
  const cov = (d, px) => clamp01(0.5 - d / px); // coverage of a shape at signed distance d (normalised units)
  const ell = (nx, ny, cx, cy, rx, ry) => (Math.hypot((nx - cx) / rx, (ny - cy) / ry) - 1) * Math.min(rx, ry);
  const seg = (px0, py0, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp01(((px0 - ax) * vx + (py0 - ay) * vy) / (vx * vx + vy * vy)); return Math.hypot(px0 - ax - vx * t, py0 - ay - vy * t); };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // a curve y = cy + k * (1 - (x / w)^2) (k > 0 smile when negative...): sampled as a polyline
  const curveDist = (nx, ny, cx, cy, w, k, wave = 0) => { let d = 1e9; const N = 12; let px = cx - w, py = cy + k * (1 - 1) + wave * Math.sin(0); for (let i = 1; i <= N; i++) { const t = -1 + (2 * i) / N, x = cx + w * t, y = cy + k * (1 - t * t) + wave * Math.sin(t * Math.PI * 2); d = Math.min(d, seg(nx, ny, px, py, x, y)); px = x; py = y; } return d; };

  for (const [type, S] of Object.entries(FACE_SPEC)) {
    const skin = hx(S.skin);
    paint("face_" + type, (nx, ny, px) => {
      let c = skin.slice();
      if (S.rim) { const e = Math.hypot(nx, ny / S.rim.ry); c = mix(c, hx(S.rim.col), clamp01((e - S.rim.from) / (1.02 - S.rim.from)) * 0.55); } // baked cookie edge
      if (S.blush) for (const sd of [-1, 1]) { const b = S.blush, k = cov(ell(nx, ny, sd * b[0], b[1], b[2], b[3]), px * 2.5); if (k > 0) c = mix(c, hx(S.blushCol), k * 0.8); }
      if (S.nose) { const [cx, cy, r, col] = S.nose; const k = cov(ell(nx, ny, cx, cy, r, r * 0.85), px); if (k > 0) { c = mix(c, hx(col), k); const h = cov(ell(nx, ny, cx - r * 0.3, cy + r * 0.3, r * 0.3, r * 0.25), px); c = mix(c, mix(hx(col), [1, 1, 1], 0.35), h); } }
      if (S.mouth) {
        const m = S.mouth, kk = m.kind === "frown" ? m.k : -m.k, d = curveDist(nx, ny, 0, m.y, m.w, kk);
        if (m.rim) { const k2 = cov(d - m.thick * 1.9, px); if (k2 > 0) c = mix(c, hx(m.rim), k2); }
        const k = cov(d - m.thick, px); if (k > 0) c = mix(c, hx(m.col), k);
      }
      if (S.brow) for (const sd of [-1, 1]) {
        const [[ix, iy], [ox, oy]] = S.brow;
        let d;
        if (S.browWave || S.browArc) { // a short wavy / arched stroke from inner to outer
          d = 1e9; const N = 10; let p0 = [sd * ix, iy];
          for (let i = 1; i <= N; i++) { const t = i / N, x = sd * (ix + (ox - ix) * t), y = iy + (oy - iy) * t + (S.browWave || 0) * Math.sin(t * Math.PI * 3) + (S.browArc || 0) * Math.sin(t * Math.PI); d = Math.min(d, seg(nx, ny, p0[0], p0[1], x, y)); p0 = [x, y]; }
        } else d = seg(nx, ny, sd * ix, iy, sd * ox, oy);
        const k = cov(d - S.browThick, px); if (k > 0) c = mix(c, hx(S.browCol), k);
      }
      if (S.eye) for (const sd of [-1, 1]) {
        const [ex, ey, erx, ery] = S.eye, k = cov(ell(nx, ny, sd * ex, ey, erx, ery), px);
        if (k > 0) c = mix(c, hx(S.eyeCol), k);
        if (S.lash) { const kl = cov(seg(nx, ny, sd * (ex + erx * 0.9), ey + ery * 0.7, sd * (ex + erx * 1.5), ey + ery * 0.95) - 0.018, px); if (kl > 0) c = mix(c, hx(S.eyeCol), kl); }
        if (S.hi) { const kh = cov(ell(nx, ny, sd * ex - erx * 0.32, ey + ery * 0.38, erx * 0.34, ery * 0.24), px); if (kh > 0) c = mix(c, [1, 1, 1], kh * 0.95); } // the baked white highlight dot
      }
      return c;
    });
  }
  { // the elder's stole: parchment, plum border, a pointed bottom is cut by the geometry; the key emblem (bow ring, shaft, 2 teeth) upright
    const S = STOLE_SPEC, base = hx(S.base), border = hx(S.border), key = hx(S.key);
    paint("stole", (nx, ny, px) => {
      let c = base;
      // the region is 1:2 (w:h): convert to square units (ny spans twice as far)
      const X = nx, Y = ny * 2;
      const edge = Math.min(1 - Math.abs(X), (Y + 2) * 0.8 - Math.abs(X) * 0.8 + 0.0); // sides + the pointed bottom (v-shaped)
      if (edge < S.borderW) c = border;
      const ring = Math.abs(Math.hypot(X, Y - 0.75) - 0.32) - 0.09; // key bow: a ring
      const shaft = Math.max(Math.abs(X) - 0.085, Math.abs(Y + 0.25) - 0.95);
      const t1 = Math.max(Math.abs(X - 0.22) - 0.14, Math.abs(Y + 0.85) - 0.07), t2 = Math.max(Math.abs(X - 0.18) - 0.1, Math.abs(Y + 0.55) - 0.07);
      const d = Math.min(ring, shaft, t1, t2);
      const k = cov(d, px * 1.2); if (k > 0) c = mix(c, key, k);
      return c;
    });
  }
  { // the elder's mitre panels: plum with a gold border along the 7-sided outline (the panel's face is projected onto the region)
    const S = MITRE_SPEC, plum = hx(S.plum), gold = hx(S.gold), P = S.poly;
    paint("mitre", (nx, ny, px) => {
      let d = 1e9; // distance to the outline
      for (let i = 0; i < P.length - 1; i++) d = Math.min(d, seg(nx, ny, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1])); // the sides and the peak (the bottom sits in the gold band)
      return mix(plum, gold, cov(d - S.border, px));
    });
  }
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(clamp01(f[i * 3 + k]) * 255); data[i * 4 + 3] = 255; }
  cache = { w: W, h: H, data, regions: ATLAS_REGIONS };
  return cache;
}

// uv helpers for residentGeo (texel space -> 0..1)
// regionUV(name, s, t): s, t in 0..1 across the usable area (inside the margin) of a full-colour / painted region (clamped to the margin)
export function regionUV(name, s, t) {
  const [rx, ry, rw, rh] = ATLAS_REGIONS[name].r;
  const ms = (MARGIN * 0.9) / (rw - 2 * MARGIN), mt = (MARGIN * 0.9) / (rh - 2 * MARGIN); // never past the region's margin
  s = Math.max(-ms, Math.min(1 + ms, s)); t = Math.max(-mt, Math.min(1 + mt, t));
  return [(rx + MARGIN + s * (rw - 2 * MARGIN)) / ATLAS_SIZE, (ry + MARGIN + t * (rh - 2 * MARGIN)) / ATLAS_SIZE];
}
// tileUV(name, a, b): a, b in tiles (0..2) from the region's tile origin (tileable regions)
export function tileUV(name, a, b) {
  const R = ATLAS_REGIONS[name], [rx, ry] = R.r, P = R.tile;
  return [(rx + MARGIN + a * P) / ATLAS_SIZE, (ry + MARGIN + b * P) / ATLAS_SIZE];
}
export const PLAIN_UV = (() => { const [rx, ry, rw, rh] = ATLAS_REGIONS.plain.r; return [(rx + rw / 2) / ATLAS_SIZE, (ry + rh / 2) / ATLAS_SIZE]; })();
