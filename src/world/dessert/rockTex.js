// T134g: the painted "bulging rock" of the Dessert Town hub's river banks and the courtyard's side walls (the owner's key art: chunky rounded
// tan rocks along the river, a sandy rock face under the courtyard). Pure code (no Babylon, no DOM), like waferTex.js / village/rockTex.js.
//   rockImage(size = ROCK.px, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1, stones }   seamless both ways
//     (o.shift = [dx, dy] texels draws the same tile with its origin moved: the tests use it to prove that the tile wraps without a seam)
// One tile = ROCK.m metres = ROCK.cells x ROCK.cells rounded stones packed together (a jittered grid of centres on a torus: the cells
// wrap, so the tile repeats without a seam). Every stone is a pillow: flat-ish on top, rounding down to a dark gap at its edge (the height
// is a quarter circle over its distance to the cell edge plus a gentle dome); the painted light comes from the top-left (-u, +v; on a wall
// v runs up), so each stone has a light top-left rim and a soft shaded bottom-right. A few flat paint steps, a little tone per stone and
// some faint mottling; no normal map, no PBR (flat PS2 look). The texture is a MULTIPLIER on the vertex colours (the rock palette
// colours in kit.js), like the wafer emboss. matDessertRock (hubGeo.js) uses world-scale uvs: one repeat per ROCK.m metres.
export const ROCK = {
  m: 2.4,          // metres per tile (both ways)
  cells: 4,        // stones per tile side: about 0.6 m each (0.4-0.8 m with the jitter)
  px: 256,         // texels per tile side
  jitter: 0.78,    // how far a stone's centre wanders inside its cell (of the cell size)
  gap: 1.5,        // texels: half the dark gap between two stones (mid-edge; wider where the corners round off)
  bulge: 22,       // texels: the rounded rim of a stone (inside the gap)
  round: 4,        // texels: the corners are rounded (a soft minimum over the cell edges: the gaps open up where stones meet)
  dome: 0.6,       // the gentle dome over a whole stone (of the rim height)
  light: [-0.55, 0.6, 0.58], // top-left (u, v, out of the face)
  tone: { top: 0.92, k: 0.42, gap: [0.48, 0.41, 0.35], min: 0.55, max: 1.0, steps: 10 },
  seed: 9137,
};

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function lattice(S, g, rnd, ox = 0, oy = 0) { // tileable value noise on a g x g lattice, S x S texels (origin moved by ox, oy >= 0), 0..1
  const v = Float32Array.from({ length: g * g }, () => rnd()), sm = (t) => t * t * (3 - 2 * t), out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const fy = ((y + oy) / S) * g, y0 = Math.floor(fy), ty = sm(fy - y0), ya = y0 % g, yb = (y0 + 1) % g;
    for (let x = 0; x < S; x++) {
      const fx = ((x + ox) / S) * g, x0 = Math.floor(fx), tx = sm(fx - x0), xa = x0 % g, xb = (x0 + 1) % g;
      const a = v[ya * g + xa] + (v[ya * g + xb] - v[ya * g + xa]) * tx, b = v[yb * g + xa] + (v[yb * g + xb] - v[yb * g + xa]) * tx;
      out[y * S + x] = a + (b - a) * ty;
    }
  }
  return out;
}

/** The rock tile (size x size texels, RGBA bytes). Deterministic; seamless both ways. */
export function rockImage(size = ROCK.px, o = {}) {
  const [ox, oy] = o.shift || [0, 0], S = size, N = ROCK.cells, cell = S / N, k = S / ROCK.px, rnd = rng(ROCK.seed);
  // the stone centres (texel units, one per cell) and their own tone / tint
  const stones = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    stones.push({ x: (i + 0.5 + (rnd() - 0.5) * ROCK.jitter) * cell, y: (j + 0.5 + (rnd() - 0.5) * ROCK.jitter) * cell, tone: 0.93 + rnd() * 0.12, warm: (rnd() - 0.5) * 0.06 });
  }
  const G = ROCK.gap * k, B = ROCK.bulge * k;
  const h = new Float32Array(S * S), id = new Int32Array(S * S), edge = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const px = x + ox + 0.5, py = y + oy + 0.5, ci = Math.floor(px / cell), cj = Math.floor(py / cell);
    // the candidates: the stones of the 5 x 5 cells round this one, moved by whole tiles where they wrap
    const cand = [];
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const ii = ci + di, jj = cj + dj, wi = ((ii % N) + N) % N, wj = ((jj % N) + N) % N, s = stones[wj * N + wi];
      const sx = s.x + (ii - wi) * cell, sy = s.y + (jj - wj) * cell;
      cand.push({ n: wj * N + wi, x: sx, y: sy, d2: (px - sx) ** 2 + (py - sy) ** 2 });
    }
    let best = cand[0];
    for (const c of cand) if (c.d2 < best.d2) best = c;
    // the distance to the stone's cell edge: a soft minimum over the bisectors with its neighbours (rounds the corners)
    let e0 = Infinity; const ds = [];
    for (const c of cand) {
      if (c === best) continue;
      const L = Math.hypot(c.x - best.x, c.y - best.y);
      if (L < 1e-6) continue;
      const d = (c.d2 - best.d2) / (2 * L);
      ds.push(d); e0 = Math.min(e0, d);
    }
    const R = ROCK.round * k;
    let sum = 0; for (const d of ds) sum += Math.exp(-(d - e0) / R);
    const e = e0 - R * Math.log(sum);
    const i = y * S + x, rim = Math.min(1, Math.max(0, (e - G) / B));
    id[i] = best.n; edge[i] = e;
    const r0 = cell * 0.75, dome = Math.max(0, 1 - best.d2 / (r0 * r0));
    h[i] = e <= G ? 0 : B * (Math.sqrt(1 - (1 - rim) ** 2) + ROCK.dome * dome);
  }
  // the light: the slope of the height (wrapping), a lambert-like term round the flat top's level, a few flat paint steps
  const T = ROCK.tone, L = ROCK.light, ll = Math.hypot(...L), Lx = L[0] / ll, Ly = L[1] / ll, Lz = L[2] / ll;
  const mott = lattice(S, 8, rnd, ox, oy), fine = lattice(S, 32, rnd, ox, oy);
  const at = (x, y) => h[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  const data = new Uint8Array(S * S * 4);
  let sr = 0, sg = 0, sb = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, s = stones[id[i]];
    let r, g, b;
    const a = Math.max(0, Math.min(1, edge[i] - G + 0.5)); // coverage of the stone in this texel (a soft one-texel edge to the gap)
    if (a <= 0) [r, g, b] = T.gap;
    else {
      const dx = (at(x + 1, y) - at(x - 1, y)) / 2, dy = (at(x, y + 1) - at(x, y - 1)) / 2, nl = Math.hypot(dx, dy, 1);
      const ndl = (-dx * Lx - dy * Ly + Lz) / nl;
      let v = T.top + T.k * (ndl - Lz);
      v *= s.tone * (0.96 + 0.07 * mott[i] + 0.03 * fine[i]);
      const q = Math.round(v * T.steps) / T.steps; // paint: a few flat steps
      v = Math.max(T.min, Math.min(T.max, v * 0.5 + q * 0.5));
      r = Math.min(1, v * (1 + s.warm)); g = v; b = v * (0.97 - s.warm);
      r = T.gap[0] + (r - T.gap[0]) * a; g = T.gap[1] + (g - T.gap[1]) * a; b = T.gap[2] + (b - T.gap[2]) * a;
    }
    const o = i * 4;
    data[o] = Math.round(r * 255); data[o + 1] = Math.round(g * 255); data[o + 2] = Math.round(b * 255); data[o + 3] = 255;
    sr += data[o]; sg += data[o + 1]; sb += data[o + 2];
  }
  const n = S * S * 255;
  const height = new Float32Array(S * S); for (let i = 0; i < S * S; i++) height[i] = h[i] / B; // T143: the stones' pillows (rims 0..1, bump.js)
  return { w: S, h: S, data, mean: [sr / n, sg / n, sb / n], stones: stones.map((s) => ({ x: s.x / S, y: s.y / S })), height };
}

/** World-scale uvs for a wall: u metres along it, v metres up (one repeat per ROCK.m). */
export const rockWallUV = (u, y, m = ROCK.m) => [u / m, y / m];
