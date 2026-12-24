// T144: the baked chocolate sponge of the Dessert Town hub's giant cake walls (the Tier 2 cake drum and the Tier 3 column: the chocolate
// layers and their vanilla cream filling stripes). Pure code (no Babylon, no DOM), like rockTex.js / waferTex.js.
//   spongeImage(layers = SPONGE.layers, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1, height (Float32Array, 0..1), rows }
//     (o.shift = [dx, 0] texels draws the same tile with its origin moved round the drum: the tests use it to prove the tile wraps in u;
//     o.size = [w, h] texels for a smaller test tile)
// The texture is a MULTIPLIER on the vertex colours (cocoa / cocoaD / van, kit.js), like the wafer emboss and the painted rock.
// u runs round the drum (one repeat per SPONGE.m metres, seamless: the walls get a whole number of repeats round each drum); v runs up the
// wall over the whole cake: v = y / SPONGE.h (y 0 = the Tier 1 floor), so one texture holds both drums' layers at their own heights
// (Tier 2: y 0 .. 11.3, Tier 3: y 12 .. 26.5) and the borders between sponge and cream lie exactly where the vertex colours change.
// A texel is about 2.7 cm both ways (SPONGE.m / w = SPONGE.h / h): the pores keep their shape on every face of both drums.
//   sponge rows: a soft porous crumb (a giant cake: pores 3-16 cm), lit from the top-left like the rock (each pore's upper inside is in
//     shadow, its lower inside catches the light), a little lighter and darker crumb, the crumb a little darker toward the layer's foot
//     (baked) and the pores a little smaller near the borders; no pore within SPONGE.margin texels of a cream border (a crisp, clean edge);
//   cream rows: smooth and creamy (soft horizontal streaks, no pores), a hair proud of the sponge (the bump draws a fine lit edge);
//   height: the crumb level with every pore carved in (0..1) for bump.js.
export const SPONGE = {
  m: 7.0,           // metres per repeat round the drum
  h: 28,            // metres up the wall the texture spans (from y 0)
  w: 256,           // texels round (per repeat)
  px: 1024,         // texels up
  margin: 3,        // texels: no pore this close to a cream border (or the layer's end)
  // the pores by size: per texel of sponge, the radius range in texels (r = r0 + (r1 - r0) * rnd^1.6) and how deep (of the height range)
  pores: [
    { density: 0.03, r: [0.6, 1.3], depth: 0.3 },   // the fine crumb: tiny holes everywhere (2-7 cm)
    { density: 0.009, r: [1.3, 2.8], depth: 0.5 },  // small pores
    { density: 0.0016, r: [2.8, 4.6], depth: 0.6 }, // a few bigger air holes (up to 25 cm on the 12 m cake)
  ],
  tall: [1.0, 1.3], // a pore is up to 30 % taller than wide (the bubbles rose while it baked)
  depth: 0.6,       // the deepest pore (of the height range)
  light: [-0.45, 0.62, 0.64], // top-left (u, v, out of the face)
  slope: 2.4,       // the shading's slope scale (height units per texel)
  tone: { crumb: 0.97, k: 0.5, pore: 0.62, min: 0.5, max: 1.06, foot: 0.07, edge: 0.93, cream: 1.0, streak: 0.045 },
  // the default hub's layers (hubGeometry returns the same list as spongeLayers for the shipped candy.json)
  layers: [
    { y0: 0, y1: 3.8, kind: "sponge" }, { y0: 3.8, y1: 4.4, kind: "cream" }, { y0: 4.4, y1: 8, kind: "sponge" }, { y0: 8, y1: 8.6, kind: "cream" },
    { y0: 8.6, y1: 11.3, kind: "sponge" },
    { y0: 12, y1: 16.2, kind: "sponge" }, { y0: 16.2, y1: 16.75, kind: "cream" }, { y0: 16.75, y1: 21, kind: "sponge" }, { y0: 21, y1: 21.55, kind: "cream" },
    { y0: 21.55, y1: 26.5, kind: "sponge" },
  ],
  seed: 7351,
};

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// value noise on a gx x gy lattice over W x H texels, periodic in u (and in v over the whole height), origin moved by ox texels; 0..1
function lattice(W, H, gx, gy, rnd, ox = 0) {
  const v = Float32Array.from({ length: gx * gy }, () => rnd()), sm = (t) => t * t * (3 - 2 * t), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = ((y + 0.5) / H) * gy, y0 = Math.floor(fy), ty = sm(fy - y0), ya = ((y0 % gy) + gy) % gy, yb = (ya + 1) % gy;
    for (let x = 0; x < W; x++) {
      const fx = ((((x + ox) % W) + W) % W) / W * gx, x0 = Math.floor(fx), tx = sm(fx - x0), xa = x0 % gx, xb = (x0 + 1) % gx;
      const a = v[ya * gx + xa] + (v[ya * gx + xb] - v[ya * gx + xa]) * tx, b = v[yb * gx + xa] + (v[yb * gx + xb] - v[yb * gx + xa]) * tx;
      out[y * W + x] = a + (b - a) * ty;
    }
  }
  return out;
}

/** Which layer each texel row belongs to (its centre's height): [{ kind: "sponge" | "cream" | null, layer index, t (0 foot .. 1 top) }]. */
export function spongeRows(layers = SPONGE.layers, H = SPONGE.px) {
  const rows = [];
  for (let j = 0; j < H; j++) {
    const y = ((j + 0.5) / H) * SPONGE.h;
    const i = layers.findIndex((l) => y >= l.y0 && y < l.y1);
    rows.push(i < 0 ? { kind: null, layer: -1, t: 0 } : { kind: layers[i].kind, layer: i, t: (y - layers[i].y0) / (layers[i].y1 - layers[i].y0) });
  }
  return rows;
}

/** The sponge tile (RGBA bytes, row 0 = v 0 = y 0). Deterministic; seamless round the drum (u). */
export function spongeImage(layers = SPONGE.layers, o = {}) {
  const [W, H] = o.size || [SPONGE.w, SPONGE.px], k = W / SPONGE.w, ox = (o.shift || [0, 0])[0], rnd = rng(SPONGE.seed);
  const rows = spongeRows(layers, H), T = SPONGE.tone;
  // the row runs of each sponge layer (texel rows [a, b))
  const runs = [];
  for (let j = 0; j < H; j++) {
    const r = rows[j];
    if (r.kind !== "sponge") continue;
    const last = runs[runs.length - 1];
    if (last && last.layer === r.layer && last.b === j) last.b = j + 1; else runs.push({ layer: r.layer, a: j, b: j + 1 });
  }
  // the crumb level (two octaves of value noise) and the cream streaks (long in u, short in v)
  const mott = lattice(W, H, 8, 32, rnd, ox), fine = lattice(W, H, 64, 256, rnd, ox), streak = lattice(W, H, 5, 220, rnd, ox), swirl = lattice(W, H, 3, 40, rnd, ox);
  const grain = Float32Array.from({ length: W * H }, () => rnd()); // the crumb's grain (one value per texel, indexed round the drum)
  const height = new Float32Array(W * H), occ = new Float32Array(W * H), base = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let x = 0; x < W; x++) {
    const i = j * W + x, r = rows[j];
    if (r.kind === "sponge") height[i] = 0.62 + 0.1 * (mott[i] - 0.5) + 0.07 * (fine[i] - 0.5) + 0.025 * (grain[j * W + ((((x + ox) % W) + W) % W)] - 0.5);
    else if (r.kind === "cream") height[i] = 0.82 + 0.03 * (streak[i] - 0.5);
    else height[i] = 0.8;
    base[i] = height[i];
  }
  // the pores: scattered over each sponge run (u wraps; whole pores only, SPONGE.margin texels clear of its ends): SPONGE.pores sizes, from a
  // dense fine crumb of tiny holes to a few big air bubbles; each outline is irregular (its radius wobbles round it)
  const M = SPONGE.margin * k;
  for (const run of runs) {
    const rowsN = run.b - run.a;
    for (const P of SPONGE.pores) {
      const n = Math.round(P.density * W * rowsN);
      for (let p = 0; p < n; p++) {
        const cx = rnd() * W, cyF = rnd(), rr = (P.r[0] + (P.r[1] - P.r[0]) * rnd() ** 1.6) * k, tall = SPONGE.tall[0] + (SPONGE.tall[1] - SPONGE.tall[0]) * rnd(), dep = P.depth * (0.7 + 0.3 * rnd());
        const w1 = 0.05 + 0.1 * rnd(), w2 = 0.08 * rnd(), f1 = rnd() * 6.283, f2 = rnd() * 6.283, tilt = (rnd() - 0.5) * 0.25;
        // a little vertical variation: the pores a little smaller toward the layer's foot and top
        const cy = run.a + cyF * rowsN, rx = rr * (0.75 + 0.25 * Math.sin(Math.PI * cyF)), ry = rx * tall;
        if (cy - ry * (1 + w1 + w2) < run.a + M || cy + ry * (1 + w1 + w2) > run.b - M) continue;
        const px = cx - ox; // (the shifted tile draws every pore moved by -ox: it is the same tile rolled)
        const ext = 1.4 * (1 + w1 + w2);
        for (let y = Math.floor(cy - ry * ext - 1); y <= Math.ceil(cy + ry * ext + 1); y++) {
          if (y < run.a || y >= run.b) continue;
          for (let xx = Math.floor(px - rx * ext - 1); xx <= Math.ceil(px + rx * ext + 1); xx++) {
            const ex = (xx + 0.5 - px) / rx, ey = (y + 0.5 - cy) / ry, a = Math.atan2(ey, ex);
            const d = Math.hypot(ex + tilt * ey, ey) / (1 + w1 * Math.sin(2 * a + f1) + w2 * Math.sin(3 * a + f2));
            if (d > 1.35) continue;
            const xw = ((xx % W) + W) % W, i = y * W + xw;
            if (d < 1) { // the bowl
              const v = base[i] - dep * Math.pow(1 - d * d, 0.55);
              if (v < height[i]) height[i] = v;
              occ[i] = Math.max(occ[i], (dep / SPONGE.depth) * (1 - d) * Math.min(1, rx / (3 * k)));
            } else height[i] = Math.max(height[i], Math.min(height[i] + 0.03 * (1.35 - d) / 0.35, 0.8)); // a faint crumb wall round it
          }
        }
      }
    }
  }
  for (let i = 0; i < W * H; i++) height[i] = Math.max(0, Math.min(1, height[i]));
  // the light: the slope of the height (wraps in u; clamps at the bottom / top), a lambert-like term round the flat crumb's level
  const L = SPONGE.light, ll = Math.hypot(...L), Lx = L[0] / ll, Ly = L[1] / ll, Lz = L[2] / ll, sk = SPONGE.slope * k;
  const at = (x, y) => height[Math.max(0, Math.min(H - 1, y)) * W + (((x % W) + W) % W)];
  const data = new Uint8Array(W * H * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let j = 0; j < H; j++) {
    const r = rows[j];
    // the sponge's border rows next to a cream stripe are a touch darker (a crisp clean line)
    const nearCream = r.kind === "sponge" && ((j > 0 && rows[j - 1].kind === "cream") || (j + 1 < H && rows[j + 1].kind === "cream"));
    for (let x = 0; x < W; x++) {
      const i = j * W + x;
      let v, warm = 0;
      if (r.kind === "sponge") {
        const dx = ((at(x + 1, j) - at(x - 1, j)) / 2) * sk, dy = ((at(x, j + 1) - at(x, j - 1)) / 2) * sk, nl = Math.hypot(dx, dy, 1);
        const ndl = (-dx * Lx - dy * Ly + Lz) / nl;
        v = T.crumb + T.k * (ndl - Lz);
        v *= 0.93 + 0.1 * mott[i] + 0.06 * fine[i];       // lighter and darker crumb
        v *= 1 - T.foot * (1 - r.t) * (1 - r.t);           // a little darker toward the layer's foot (baked)
        v *= 1 - (1 - T.pore) * occ[i];                    // the inside of a pore is dark
        if (nearCream) v *= T.edge;
        v = Math.max(T.min, Math.min(T.max, v));
        warm = 0.02 * (mott[i] - 0.5);
      } else if (r.kind === "cream") {
        v = T.cream * (1 - T.streak * 0.5 + T.streak * (0.6 * streak[i] + 0.4 * swirl[i])); // soft streaks, no pores
      } else v = 1;
      const o4 = i * 4, c = Math.min(255, Math.round(v * 255));
      data[o4] = Math.min(255, Math.round(v * (1 + warm) * 255)); data[o4 + 1] = c; data[o4 + 2] = Math.min(255, Math.round(v * (0.985 - warm) * 255)); data[o4 + 3] = 255;
      sr += data[o4]; sg += data[o4 + 1]; sb += data[o4 + 2];
    }
  }
  const n = W * H * 255;
  return { w: W, h: H, data, mean: [sr / n, sg / n, sb / n], height, rows };
}

/** The sponge uv of a wall point: u = metres round the drum / um (um: a whole number of repeats round it), v = y / SPONGE.h. */
export const spongeUV = (along, y, um = SPONGE.m) => [along / um, y / SPONGE.h];
