// T139b: the baked biscuit surface of Spoke 4 Crumbly Biscuit Ruins (graham slab tops and sides, crumble tiles, collapse spans, steps, column
// caps, the block bridge, the ruin walls, the courtyard floor). Pure code (no Babylon, no DOM), like crumbTex.js / creamTex.js / waferTex.js.
//   biscuitImage(size = BISCUIT.px, o) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1, holes: [[x, y], ...] (texel centres) }
//     seamless both ways (o.shift = [dx, dy] texels draws the same tile with its origin moved: the tests use it to prove the tile wraps).
// A MULTIPLIER over the surfaces' palette vertex colours (graham, biscuit, grahamD ... carry the golden-brown; light near white here): a soft
// baked mottling (tileable value noise, a little warmer in the dips), the docker holes in neat rows (BISCUIT.grid x grid per tile, each a round
// dent: dark in the middle, its lower-right rim lit, its upper-left rim shaded), crumb speckles (tiny lighter and toasted dots) and a few
// sugar sparkles. One tile = BISCUIT.tile m in the world (ruins.js maps the uvs planar on tops, along the face on the sides: holes stay square).
export const BISCUIT = {
  px: 128,          // texels per tile side
  tile: 1.6,        // metres per tile in the world (docker holes 0.4 m apart)
  grid: 4,          // docker holes per tile side
  hole: 3.0,        // docker hole radius (texels)
  base: [1.0, 0.975, 0.93],  // the baked surface (a warm near-white multiplier)
  dip: [0.9, 0.84, 0.76],    // the toasted dips of the mottling
  holeIn: [0.62, 0.52, 0.44], // the bottom of a docker hole
  speck: 220,       // crumb speckles per tile
  seed: 41392,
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

export function biscuitImage(size = BISCUIT.px, o = {}) {
  const S = size, rnd = rng(BISCUIT.seed), [sx, sy] = o.shift || [0, 0], B = BISCUIT;
  const bake = [lattice(3, rnd), lattice(7, rnd), lattice(16, rnd)];
  const col = new Float32Array(S * S * 3), height = new Float32Array(S * S); // T143: height = the mottling's rise, the holes' dents, the crumbs (bump.js)
  // the baked surface: soft mottling (darker, warmer dips)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + sx) / S, v = (y + sy) / S, n = 0.5 * bake[0](u, v) + 0.32 * bake[1](u, v) + 0.18 * bake[2](u, v);
    const k = Math.max(0, Math.min(1, (0.62 - n) * 2.4)); // 0 on the high spots, 1 in the deepest dips
    height[y * S + x] = 0.6 * n;
    for (let c = 0; c < 3; c++) col[(y * S + x) * 3 + c] = B.base[c] + (B.dip[c] - B.base[c]) * k * 0.55;
  }
  // a dot on the torus (wraps at the edges): f(d, fx, fy) -> [tint, alpha] for d = distance / r in 0..1
  const dot = (cx, cy, r, paint, bump = null) => {
    for (let dy = -Math.ceil(r) - 1; dy <= Math.ceil(r) + 1; dy++) for (let dx = -Math.ceil(r) - 1; dx <= Math.ceil(r) + 1; dx++) {
      const px = Math.floor(cx) + dx, py = Math.floor(cy) + dy, fx = px + 0.5 - cx, fy = py + 0.5 - cy, d = Math.hypot(fx, fy) / r;
      if (d > 1) continue;
      const X = (((px - sx) % S) + S) % S, Y = (((py - sy) % S) + S) % S, i = (Y * S + X) * 3;
      const [tint, a] = paint(d, fx / r, fy / r, [col[i], col[i + 1], col[i + 2]]);
      for (let c = 0; c < 3; c++) col[i + c] = col[i + c] * (1 - a) + tint[c] * a;
      if (bump) height[Y * S + X] += bump(d);
    }
  };
  // the crumb speckles first (under the holes)
  for (let k = 0; k < B.speck; k++) {
    const r = 0.7 + rnd() * 1.1, light = rnd() < 0.45, t = 0.7 + rnd() * 0.25;
    dot(rnd() * S, rnd() * S, r, (d, fx, fy, under) => [light ? [1, 0.99, 0.95] : under.map((v) => v * t), d > 0.7 ? (1 - d) / 0.3 : 1], (d) => 0.12 * (1 - d * d));
  }
  // the docker holes in neat rows: a round dent, dark at the bottom, lit on its lower-right rim (the light from the upper left falls in)
  const step = S / B.grid, holes = [];
  for (let j = 0; j < B.grid; j++) for (let i = 0; i < B.grid; i++) {
    const cx = (i + 0.5) * step, cy = (j + 0.5) * step;
    holes.push([cx, cy]);
    dot(cx, cy, B.hole + 1.4, (d, fx, fy, under) => {
      const rim = (B.hole + 1.4 - B.hole) / (B.hole + 1.4), inner = 1 - rim;
      if (d <= inner) { const k = d / inner, shade = 0.85 + 0.3 * (fx + fy) * k; return [B.holeIn.map((v) => Math.min(1, v * shade)), 1]; }
      const k = (d - inner) / rim, lit = fx + fy > 0; // the rim: lower-right lit, upper-left shaded, fading out
      return [under.map((v) => Math.min(1, v * (lit ? 1.06 : 0.8))), (1 - k) * 0.9];
    }, (d) => -0.55 * Math.cos(Math.min(1, d) * Math.PI * 0.5) ** 2); // a round dent
  }
  // a few sugar sparkles
  for (let k = 0; k < 14; k++) dot(rnd() * S, rnd() * S, 0.8, (d) => [[1, 1, 1], 1 - d]);
  const data = new Uint8Array(S * S * 4), mean = [0, 0, 0];
  for (let i = 0; i < S * S; i++) {
    for (let c = 0; c < 3; c++) { const v = Math.max(0, Math.min(255, Math.round(col[i * 3 + c] * 255))); data[i * 4 + c] = v; mean[c] += v; }
    data[i * 4 + 3] = 255;
  }
  return { w: S, h: S, data, mean: mean.map((m) => m / (S * S) / 255), holes, height };
}

/**
 * Fills g.uvs for the triangles of a geometry (every triangle has its own 3 vertices: the kit format) from the triangles' own planes, so the
 * holes stay square on every face: a top / bottom face (|ny| > 0.6) planar in the frame `top` ({ ox, oz, yaw }: u, v = the point turned into
 * that frame), a side face along itself (u = along its horizontal tangent, v = y); `cyl` ({ cx, cz, r }) maps the sides round a column instead
 * (u = the arc length at the vertex's radius, unwrapped per triangle: continuous round it but for one seam). From triangle `t0` to `t1` (index / 3). Metres / tile = BISCUIT.tile.
 */
export function biscuitUVs(g, t0 = 0, t1 = g.indices.length / 3, o = {}) {
  const k = 1 / BISCUIT.tile, top = o.top || { ox: 0, oz: 0, yaw: 0 }, cyl = o.cyl || null, P = g.positions;
  const ct = Math.cos(top.yaw || 0), st = Math.sin(top.yaw || 0);
  if (!g.uvs) g.uvs = [];
  while (g.uvs.length < (P.length / 3) * 2) g.uvs.push(0, 0);
  for (let t = t0; t < t1; t++) {
    const vi = [g.indices[t * 3], g.indices[t * 3 + 1], g.indices[t * 3 + 2]], V = vi.map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    const ux = V[1][0] - V[0][0], uy = V[1][1] - V[0][1], uz = V[1][2] - V[0][2], wx = V[2][0] - V[0][0], wy = V[2][1] - V[0][1], wz = V[2][2] - V[0][2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    let uv;
    if (Math.abs(ny) > 0.6) uv = V.map((q) => { const dx = q[0] - (top.ox || 0), dz = q[2] - (top.oz || 0); return [(dx * ct - dz * st) * k, (dx * st + dz * ct) * k]; });
    else if (cyl) {
      const a = V.map((q) => Math.atan2(q[2] - cyl.cz, q[0] - cyl.cx)), lo = Math.min(...a);
      for (let i = 0; i < 3; i++) if (a[i] - lo > Math.PI) a[i] -= 2 * Math.PI;
      uv = V.map((q, i) => [a[i] * Math.hypot(q[0] - cyl.cx, q[2] - cyl.cz) * k, q[1] * k]); // (the arc length at each vertex's own radius)
    } else {
      const h = Math.hypot(nx, nz) || 1, tx = -nz / h, tz = nx / h;
      uv = V.map((q) => [(q[0] * tx + q[2] * tz) * k, q[1] * k]);
    }
    for (let i = 0; i < 3; i++) { g.uvs[vi[i] * 2] = uv[i][0]; g.uvs[vi[i] * 2 + 1] = uv[i][1]; }
  }
  return g;
}
