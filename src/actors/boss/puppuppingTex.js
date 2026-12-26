// T158: the ONE painted atlas of Magic Puppupping, the Dessert Town villain (pure code: no Babylon, no DOM; puppupping.js turns it into a
// RawTexture). The owner's prompt (team/tasks/T158-owner-spec.md, Pass 3) asks for separate 256 x 256 DynamicTextures; the repo way is one
// 512 x 512 atlas painted once (fewer textures and draw calls), like the T150 residents (world/dessert/residentTex.js).
//   puppuppingAtlas() -> { w, h, data (RGBA bytes, row 0 = v 0), regions } (cached: painted once)
// The atlas multiplies the vertex colours (matPuppupping: diffuse = atlas x vertex colour). Full-colour regions (painted in the palette;
// the geometry gives their triangles white vertex colours):
//   "face"  the front face overlay: huge eyes (burgundy winged liner, magenta-burgundy iris, pink crescent, white catchlights), angled
//           dark crimson teardrop brows, violet downward triangle cheek marks, a dot nose and a cheeky little ":3" smile, on pale peach;
//   "bun"   the bun pattern, periodic round the bun (u: BUN_REPEATS repeats per turn, the region holds u 0..BUN_U_SPAN so a facet across the seam stays
//           inside), v pole to pole: crimson / burgundy halves split by a zigzag, burgundy hearts and 5-point stars on the crimson half,
//           crimson ones on the burgundy half;
//   "belly" the charcoal lower belly with the small coloured teardrops (violet, pink, sky blue, yellow, violet: the sheet's order);
//   "arm"   the arm gradient along v (0 = shoulder, 1 = paw tip): pale peach fading to charcoal-dipped tips;
//   "plain" white (every other part: its vertex colour is the palette colour).
// Every region has a margin (MARGIN texels) painted like its edge, so mipmaps never pull a neighbour's colour in.
// Coordinates: a region's texel (x, y) has uv ((x + 0.5) / W, (y + 0.5) / H); y grows with v.
export const ATLAS_SIZE = 512;
export const MARGIN = 8;
export const BUN_U_SPAN = 1.25; // the bun region holds u 0..1.25 (one turn + a seam facet)
export const BUN_REPEATS = 2; // heart + star motifs per turn
export const ATLAS_REGIONS = {
  face: { r: [0, 0, 256, 256] },
  belly: { r: [256, 0, 128, 128] },
  arm: { r: [384, 0, 64, 128] },
  plain: { r: [448, 0, 64, 64] },
  bun: { r: [0, 256, 512, 192] },
};
// the owner's swatch bar (team/art/puppupping-ref.jpg) + white (catchlights, the plain region)
export const PALETTE = {
  crimson: "#D42A32", burgundy: "#6D1624", magenta: "#EB5A9C", violet: "#7F4CE0", charcoal: "#2E2B33", peach: "#F6DDD0",
  yellow: "#F4D565", sky: "#84C4E8", gold: "#EBC44C", lavender: "#CBA2F5", white: "#FFFFFF",
};
const hx = (s) => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const C = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, hx(v)]));

// The face in normalised face coordinates (nx -1..1 = left..right of the FRONT picture: her right side is on the left; ny -1..1 = bottom
// ..top), measured off the sheet's FRONT view (face box: centre 1.27 sheet m, half size 0.5 sheet m; see puppuppingGeo FACE_BOX).
export const FACE_SPEC = {
  eye: [0.54, -0.01, 0.285, 0.3], // [nx, ny, rx, ry] (mirrored)
  iris: [0.03, -0.035, 0.225, 0.25], // offset toward the nose / down, radii
  pupil: [0.0, -0.02, 0.12, 0.14],
  hiBig: [-0.08, 0.1, 0.085, 0.085], // the big catchlight: upper LEFT in both eyes (the sheet's light comes from the left)
  hiSmall: [0.09, -0.11, 0.04, 0.04],
  liner: 0.052, // thickness of the upper lid line (outer corner: x 1.65)
  wing: [[0.62, 0.9], [0.98, 0.05], [1.62, 0.62]], // the winged liner wedge, eye-local (X outward, Y up, 1 = eye radius)
  flick: [[0.9, -0.3], [1.02, -0.5], [1.28, -0.2]], // the small lower lash flick, eye-local
  brow: [[0.33, 0.27], [0.6, 0.37]], // inner (low) -> outer (high): the mischievous angle
  browR: [0.055, 0.03], // teardrop radius at the inner / outer end
  cheek: [[0.62, -0.32], [0.86, -0.32], [0.73, -0.54]], // violet triangle (top edge, apex down), mirrored
  nose: [0, -0.27, 0.022],
  mouth: { y: -0.37, w: 0.2, k: 0.055, thick: 0.022 }, // ":3": two little arcs
};
// the belly teardrops: [nx, ny, colour] in the belly box (centre 0.39 sheet m, half size 0.38), point up
export const BELLY_DROPS = [[-0.84, 0.06, "violet"], [-0.47, 0.0, "magenta"], [0, -0.1, "sky"], [0.47, 0.0, "yellow"], [0.84, 0.06, "violet"]];
export const ARM_FADE = [0.5, 0.74]; // v where the peach starts fading / is fully charcoal

let cache = null;
export function puppuppingAtlas() {
  if (cache) return cache;
  const W = ATLAS_SIZE, H = ATLAS_SIZE;
  const f = new Float32Array(W * H * 3).fill(1);
  const set = (x, y, c) => { const i = (y * W + x) * 3; f[i] = c[0]; f[i + 1] = c[1]; f[i + 2] = c[2]; };
  const R = (name) => ATLAS_REGIONS[name].r;
  // signed-distance painting in a region's normalised coordinates (nx, ny -1..1 inside the margin; the margin continues the pattern)
  const paint = (name, fn) => {
    const [rx, ry, rw, rh] = R(name), sx = (rw - 2 * MARGIN) / 2, sy = (rh - 2 * MARGIN) / 2;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) set(rx + x, ry + y, fn((x + 0.5 - MARGIN) / sx - 1, (y + 0.5 - MARGIN) / sy - 1, 1 / Math.min(sx, sy)));
  };
  const cov = (d, px) => clamp01(0.5 - d / px);
  const ell = (nx, ny, cx, cy, rx, ry) => (Math.hypot((nx - cx) / rx, (ny - cy) / ry) - 1) * Math.min(rx, ry);
  const seg = (px0, py0, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, t = clamp01(((px0 - ax) * vx + (py0 - ay) * vy) / (vx * vx + vy * vy)); return Math.hypot(px0 - ax - vx * t, py0 - ay - vy * t); };
  // a tapered stroke (teardrop): from A (radius ra) to B (radius rb)
  const taper = (px0, py0, ax, ay, bx, by, ra, rb) => { const vx = bx - ax, vy = by - ay, t = clamp01(((px0 - ax) * vx + (py0 - ay) * vy) / (vx * vx + vy * vy)); return Math.hypot(px0 - ax - vx * t, py0 - ay - vy * t) - (ra + (rb - ra) * t); };
  // a convex polygon (counter-clockwise or not): signed distance
  const poly = (px0, py0, P) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      d = Math.min(d, seg(px0, py0, P[j][0], P[j][1], P[i][0], P[i][1]));
      if ((P[i][1] > py0) !== (P[j][1] > py0) && px0 < ((P[j][0] - P[i][0]) * (py0 - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
    }
    return inside ? -d : d;
  };
  // a 5-point star (centre, outer radius, turn)
  const star = (px0, py0, cx, cy, r, turn = 0) => { const P = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + turn + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; P.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return poly(px0, py0, P); };
  // a heart (centre, size): two circles + a point down
  const heart = (px0, py0, cx, cy, s) => {
    const x = (px0 - cx) / s, y = (py0 - cy) / s;
    const lobes = Math.min(Math.hypot(x + 0.5, y - 0.25) - 0.52, Math.hypot(x - 0.5, y - 0.25) - 0.52);
    const tip = poly(x, y, [[-0.98, 0.12], [0.98, 0.12], [0, -1.0]]);
    return Math.min(lobes, tip) * s;
  };
  // a teardrop pointing up (round bottom, point on top)
  const drop = (px0, py0, cx, cy, rx, ry) => {
    const x = (px0 - cx) / rx, y = (py0 - cy) / ry;
    const body = Math.hypot(x, (y + 0.35) / 0.65) - 1, cone = poly(x, y, [[-0.93, -0.3], [0.93, -0.3], [0, 1.0]]);
    return Math.min(body, cone) * Math.min(rx, ry);
  };

  // ---- face ----
  const S = FACE_SPEC;
  paint("face", (nx, ny, px) => {
    let c = C.peach;
    for (const sd of [-1, 1]) {
      const ax = Math.abs(nx), side = Math.sign(nx) === sd || (nx === 0 && sd > 0);
      if (!side) continue;
      const [ex, ey, erx, ery] = S.eye, ex0 = sd * ex;
      // cheek mark (violet triangle, apex down)
      const ch = poly(nx, ny, S.cheek.map(([x, y]) => [sd * x, y]));
      c = mix(c, C.violet, cov(ch, px));
      // brow: dark crimson teardrop, inner end low and round, outer end high and thin
      const [[bix, biy], [box, boy]] = S.brow;
      c = mix(c, mix(C.crimson, C.burgundy, 0.45), cov(taper(nx, ny, sd * bix, biy, sd * box, boy, S.browR[0], S.browR[1]), px));
      // the eye: white, the iris (magenta -> burgundy ring), pupil, pink crescent below, catchlights
      const de = ell(nx, ny, ex0, ey, erx, ery);
      if (de < px) {
        let e = C.white;
        const [ix, iy, irx, iry] = S.iris, icx = ex0 - sd * ix, icy = ey + iy;
        const di = Math.hypot((nx - icx) / irx, (ny - icy) / iry);
        if (di < 1.02) {
          let ic = mix(C.magenta, C.burgundy, clamp01((di - 0.55) / 0.42) * 0.85); // magenta centre darkening to a burgundy ring
          ic = mix(ic, C.burgundy, clamp01(((ny - icy) / iry - 0.15) * 1.4) * 0.6); // the upper iris in the lid's shadow
          const crescent = Math.hypot((nx - icx) / (irx * 0.78), (ny - icy + iry * 0.18) / (iry * 0.7)) < 1 && (ny - icy) < -iry * 0.42;
          if (crescent) ic = mix(ic, mix(C.magenta, C.white, 0.45), 0.85);
          const [, , prx, pry] = S.pupil, dp = ell(nx, ny, icx, icy + S.pupil[1], prx, pry);
          ic = mix(ic, C.burgundy, cov(dp, px) * 0.9);
          e = mix(e, ic, cov((di - 1) * Math.min(irx, iry), px));
        }
        const [hx0, hy0, hrx, hry] = S.hiBig, [sx0, sy0, srx, sry] = S.hiSmall;
        e = mix(e, C.white, cov(ell(nx, ny, icx + hx0, icy + hy0, hrx, hry), px));
        e = mix(e, C.white, cov(ell(nx, ny, icx + sx0, icy + sy0, srx, sry), px));
        c = mix(c, e, cov(de, px));
      }
      // the upper lid liner: a thick burgundy band over the top of the eye, flaring into a wing at the outer corner
      // eye-local units (X outward from the nose, Y up, 1 = the eye's radius)
      const Y = (ny - ey) / ery, X = (sd * (nx - ex0)) / erx, rho = Math.hypot(X, Y), mr = Math.min(erx, ery);
      // the upper lid: a band from the eye's rim (0.92) to 1 + t, upper part only, thicker toward the outer corner
      const t = (S.liner / mr) * (0.2 + 1.45 * clamp01((X + 0.75) / 1.6));
      let liner = Math.max((0.92 - rho) * mr, (rho - 1 - t) * mr, (-0.05 - Y) * mr * 2.5);
      liner = Math.min(liner, poly(X, Y, S.wing) * mr); // the wing: a wedge pointing out and a little up past the outer corner
      liner = Math.min(liner, poly(X, Y, S.flick) * mr); // the little flick under the outer corner
      c = mix(c, C.burgundy, cov(liner, px));
      void ax;
    }
    // nose dot + the ":3" mouth (two little arcs meeting in the middle)
    const [nx0, ny0, nr] = S.nose;
    c = mix(c, C.burgundy, cov(Math.hypot(nx - nx0, ny - ny0) - nr, px));
    const m = S.mouth;
    let dm = 1e9;
    for (const sd of [-1, 1]) { // each arc: x from 0 to sd * w, y dips by k in the middle of the arc
      let p0 = [0, m.y];
      for (let i = 1; i <= 8; i++) { const t = i / 8, x = sd * m.w * t, y = m.y - m.k * Math.sin(t * Math.PI); dm = Math.min(dm, seg(nx, ny, p0[0], p0[1], x, y)); p0 = [x, y]; }
    }
    c = mix(c, C.burgundy, cov(dm - m.thick, px));
    return c;
  });

  // ---- bun pattern: u (0..BUN_U_SPAN across the usable width) periodic with BUN_REPEATS per turn, v 0..1 (bottom pole -> top pole) ----
  {
    const [rx, ry, rw, rh] = R("bun"), uw = rw - 2 * MARGIN, vh = rh - 2 * MARGIN;
    const P = 1 / BUN_REPEATS;
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
      const u = ((x + 0.5 - MARGIN) / uw) * BUN_U_SPAN, v = clamp01((y + 0.5 - MARGIN) / vh);
      const pu = ((u % P) + P) % P / P; // 0..1 inside one repeat
      // the zigzag split (5 teeth per repeat): burgundy below, crimson above
      const tooth = (pu * 2) % 1, zig = 0.5 + 0.12 * (Math.abs(tooth - 0.5) * 4 - 1);
      const lowerHalf = v < zig;
      let base = lowerHalf ? C.burgundy : C.crimson, ink = lowerHalf ? C.crimson : C.burgundy;
      // soften the zigzag edge by a texel
      const edge = (v - zig) * vh;
      if (Math.abs(edge) < 1) base = mix(C.burgundy, C.crimson, clamp01(0.5 + edge / 2));
      // motifs in metric-ish units (one repeat = 1/3 turn; the bun's v span is about half its turn): x in repeat units, y in v
      const X = pu, Y = v, k = BUN_REPEATS / 2; // y units scaled so shapes stay round (v covers half a circumference, a repeat 1 / BUN_REPEATS of one)
      const d = (a) => a;
      let m = 1e9, mInk = null;
      const mark = (dist, col) => { if (dist < m) { m = dist; mInk = col; } };
      const wrapX = (cx) => { let dx = X - cx; dx -= Math.round(dx); return dx; }; // periodic in the repeat
      // heart on the crimson half (upper), star on the burgundy half (lower), a small star high on the crimson
      // (the hearts point to the pattern's crimson pole on the crimson half and away from it on the burgundy half: both read upright)
      mark(heart(wrapX(0.5), (Y - 0.76) * k, 0, 0, 0.12), C.burgundy);
      mark(heart(wrapX(0.5), -(Y - 0.24) * k, 0, 0, 0.12), C.crimson);
      mark(star(wrapX(0.18), (Y - 0.67) * k, 0, 0, 0.085, 0.2), C.burgundy);
      mark(star(wrapX(0.82), (Y - 0.33) * k, 0, 0, 0.085, -0.2), C.crimson);
      mark(star(wrapX(0.9), (Y - 0.84) * k, 0, 0, 0.065, 0.5), C.burgundy);
      mark(star(wrapX(0.1), (Y - 0.17) * k, 0, 0, 0.065, -0.4), C.crimson);
      void d; void ink;
      const px = 1 / (uw / BUN_U_SPAN / BUN_REPEATS);
      let c = base;
      if (mInk) c = mix(c, mInk, cov(m, px * 1.2));
      set(rx + x, ry + y, c);
    }
  }

  // ---- belly: charcoal + the coloured teardrops ----
  paint("belly", (nx, ny, px) => {
    let c = C.charcoal;
    for (const [cx, cy, col] of BELLY_DROPS) c = mix(c, C[col], cov(drop(nx, ny, cx, cy, 0.075, 0.21), px));
    return c;
  });

  // ---- arm gradient along v ----
  {
    const [rx, ry, rw, rh] = R("arm"), vh = rh - 2 * MARGIN;
    for (let y = 0; y < rh; y++) {
      const v = clamp01((y + 0.5 - MARGIN) / vh), t = clamp01((v - ARM_FADE[0]) / (ARM_FADE[1] - ARM_FADE[0]));
      const c = mix(C.peach, C.charcoal, t * t * (3 - 2 * t));
      for (let x = 0; x < rw; x++) set(rx + x, ry + y, c);
    }
  }

  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(clamp01(f[i * 3 + k]) * 255); data[i * 4 + 3] = 255; }
  cache = { w: W, h: H, data, regions: ATLAS_REGIONS };
  return cache;
}

// uv helpers for puppuppingGeo (texel space -> 0..1)
// regionUV(name, s, t): s, t in 0..1 across the usable area (inside the margin), clamped to the margin
export function regionUV(name, s, t) {
  const [rx, ry, rw, rh] = ATLAS_REGIONS[name].r;
  const ms = (MARGIN * 0.9) / (rw - 2 * MARGIN), mt = (MARGIN * 0.9) / (rh - 2 * MARGIN);
  s = Math.max(-ms, Math.min(1 + ms, s)); t = Math.max(-mt, Math.min(1 + mt, t));
  return [(rx + MARGIN + s * (rw - 2 * MARGIN)) / ATLAS_SIZE, (ry + MARGIN + t * (rh - 2 * MARGIN)) / ATLAS_SIZE];
}
export const PLAIN_UV = (() => { const [rx, ry, rw, rh] = ATLAS_REGIONS.plain.r; return [(rx + rw / 2) / ATLAS_SIZE, (ry + rh / 2) / ATLAS_SIZE]; })();
