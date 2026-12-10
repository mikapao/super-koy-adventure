// T90: pure geometry (no Babylon, no DOM) of the ground dressing of the snow village: river boulders with snow caps along both banks,
// the boulders / rail fences / dry grass tufts of the clearing before the bridge. Flat shaded, deterministic. Everything is visual only:
// the clearing items stand outside the clamp edge (lat +-7.3 and beyond) or are flat tufts, so the walk line from the spawn to the deck
// stays free. Output buffers { rock, snow } (rock = boulders + wood + grass colours, drawn with the opaque material; snow = caps).
import { SEED, rng, hex, COL, riverZ, riverHalf, terrainHeight } from "./terrainGeo.js";
import { clearingFrame } from "./treeGeo.js";

const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
export const GROUND = { grass: "#B8A878", grassDark: "#8F8058", wood: "#7B5535", woodDark: "#55391F" };

function tri(g, p0, p1, p2, col, hint) { // flat triangle, normal toward hint, left-handed front order (as terrainGeo.js)
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return;
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}

// A low-poly boulder at (x, y, z): 6-sided, a rock skirt and a snow cap on top (rock 12 triangles, snow 6).
export function addBoulder(rock, snow, { x, y, z, r = 0.6, h = 0.5, yaw = 0 }, rnd) {
  const N = 6, rockC = hex(COL.boulder), white = hex(COL.snow);
  const ring = (k, yy) => Array.from({ length: N }, (_, i) => {
    const a = yaw + (i / N) * Math.PI * 2 + (k < 1 ? 0.25 : 0), j = 0.8 + 0.4 * rnd();
    return [x + Math.sin(a) * r * k * j, yy, z + Math.cos(a) * r * k * j * 0.85];
  });
  const lo = ring(1, y), mid = ring(0.72, y + h * 0.62), capIn = mid.map((p) => [p[0], p[1] + 0.03, p[2]]);
  const top = [x + (rnd() - 0.5) * r * 0.2, y + h, z + (rnd() - 0.5) * r * 0.2];
  for (let i = 0; i < N; i++) {
    const k = (i + 1) % N, out = [(lo[i][0] + lo[k][0]) / 2 - x, 0.2, (lo[i][2] + lo[k][2]) / 2 - z], c = shade(rockC, 0.85 + 0.3 * rnd());
    tri(rock, lo[i], mid[i], mid[k], c, out);
    tri(rock, lo[i], mid[k], lo[k], shade(c, 0.94), out);
    tri(snow, capIn[i], top, capIn[k], shade(white, 0.95 + 0.05 * (i % 2)), [0, 1, 0]);
  }
}

// Axis-aligned-in-a-frame box (5 visible faces) for the fence: centre (x, y, z), size w (along the fence tangent), h, d (across), yaw about y.
function box(g, { x, y, z, w, h, d, yaw }, col) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const hw = w / 2, hh = h / 2, hd = d / 2, ctr = [x, y, z];
  const face = (a, b, cc, dd, k) => {
    const m = [(a[0] + cc[0]) / 2 - ctr[0], (a[1] + cc[1]) / 2 - ctr[1], (a[2] + cc[2]) / 2 - ctr[2]];
    tri(g, a, b, cc, shade(col, k), m); tri(g, a, cc, dd, shade(col, k), m);
  };
  face(P(-hw, hh, -hd), P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), 1.12);
  face(P(-hw, -hh, hd), P(-hw, hh, hd), P(hw, hh, hd), P(hw, -hh, hd), 0.95);
  face(P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, -hh, -hd), 0.85);
  face(P(hw, -hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(hw, -hh, hd), 0.9);
  face(P(-hw, -hh, -hd), P(-hw, hh, -hd), P(-hw, hh, hd), P(-hw, -hh, hd), 0.9);
}
// A post-and-rail fence section from (x0, z0) to (x1, z1): a post every ~1.2 m (1.0 m high), two rails. 12 triangles per piece (10 with no bottom).
export function addFence(rock, snow, a, b, y = 0, timber = rock) { // T93: timber = the buffer for the posts and rails (the painted wood; default: rock)
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), n = Math.max(2, Math.round(len / 1.2));
  const wood = hex(GROUND.wood), dark = hex(GROUND.woodDark), white = hex(COL.snow);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + dx * t, z = a[1] + dz * t;
    box(timber, { x, y: y + 0.5, z, w: 0.14, h: 1.0, d: 0.14, yaw }, i % 2 ? wood : dark);
    box(snow, { x, y: y + 1.03, z, w: 0.18, h: 0.06, d: 0.18, yaw }, white);
  }
  for (const [ry, rh] of [[0.78, 0.09], [0.45, 0.09]]) box(timber, { x: (a[0] + b[0]) / 2, y: y + ry, z: (a[1] + b[1]) / 2, w: len, h: rh, d: 0.07, yaw }, wood);
}

// One dry grass tuft: a tall and two short 3-sided blades (9 triangles), leaning a little.
export function addTuft(g, x, y, z, rnd) {
  const c1 = hex(GROUND.grass), c2 = hex(GROUND.grassDark);
  for (let k = 0; k < 3; k++) {
    const a = rnd() * Math.PI * 2, o = k ? 0.12 : 0, bx = x + Math.sin(a) * o, bz = z + Math.cos(a) * o, h = (k ? 0.2 : 0.34) + 0.08 * rnd(), w = 0.05;
    const lean = [Math.sin(a + 1) * 0.07, Math.cos(a + 1) * 0.07];
    const base = [0, 1, 2].map((i) => [bx + Math.sin(a + (i / 3) * Math.PI * 2) * w, y, bz + Math.cos(a + (i / 3) * Math.PI * 2) * w]);
    const tip = [bx + lean[0], y + h, bz + lean[1]];
    for (let i = 0; i < 3; i++) tri(g, base[i], base[(i + 1) % 3], tip, k ? c2 : c1, [(base[i][0] + base[(i + 1) % 3][0]) / 2 - bx, 0.4, (base[i][2] + base[(i + 1) % 3][2]) / 2 - bz]);
  }
}

// Everything: { rock, snow, tris, boulders, fences, tufts, items } for the bridge frame (bridgeAngle) and the clearing rect.
export function groundGeometry({ bridgeAngle = Math.PI, clearing = null, riverX = 133 } = {}) {
  const rock = newBuf(), snow = newBuf(), wood = newBuf(), rnd = rng(SEED + 301);
  const items = { boulders: [], fences: [], tufts: [] };
  // -- river boulders on both banks (never within 9 m of the bridge line) --
  for (const side of [-1, 1]) {
    for (let x = -riverX + rnd() * 3; x < riverX; x += 5 + 4 * rnd()) {
      if (Math.abs(x) < 9) continue;
      const half = riverHalf(x), z = riverZ(x) + side * (half + 1.0 + 1.4 * rnd());
      const r = 0.35 + 0.5 * rnd() * rnd() + 0.2 * rnd(), h = 0.35 + 0.25 * rnd(); // top <= -0.25 + 0.6 = 0.35
      const b = { x, y: -0.25, z, r, h, yaw: rnd() * 6.28 };
      addBoulder(rock, snow, b, rnd);
      items.boulders.push(b);
    }
  }
  if (clearing) {
    const { u, v } = clearingFrame(bridgeAngle), at = (lat, t) => [u[0] * t + v[0] * lat, u[1] * t + v[1] * lat];
    const { lat0, lat1, t0, t1 } = clearing, edge = 0.4; // fences stand 0.4 m outside the walkable edge (the clamp keeps her centre one radius further in)
    // two rail-fence sections along the west and east edges, a boulder or two between them
    const sections = [[lat0 - edge, t0 + 5.2, t0 + 8.9], [lat1 + edge, t0 + 0.6, t0 + 4.3]];
    for (const [lat, ta, tb] of sections) {
      const p = at(lat, ta), q = at(lat, tb);
      addFence(rock, snow, p, q, 0, wood);
      items.fences.push({ from: p, to: q });
    }
    for (const [lat, t, r] of [[lat0 - 0.9, t0 + 3.2, 0.75], [lat1 + 1.0, t0 + 6.6, 0.65], [lat0 - 0.7, t0 + 10.2, 0.55], [lat1 + 0.8, t0 + 9.8, 0.8]]) {
      const p = at(lat, t), b = { x: p[0], y: -0.05, z: p[1], r, h: 0.5 + 0.2 * rnd(), yaw: rnd() * 6.28 };
      addBoulder(rock, snow, b, rnd);
      items.boulders.push(b);
    }
    // dry grass tufts on the snow: in the clearing (off the walk line from the spawn to the deck) and on the banks beside the bridge mouth
    for (let i = 0; i < 16; i++) {
      const lat = (rnd() < 0.5 ? -1 : 1) * (2.6 + 3.6 * rnd()), p = at(lat, t0 + 0.8 + (t1 - t0 - 1.6) * rnd());
      addTuft(rock, p[0], terrainHeight(p[0], p[1]) - 0.02, p[1], rnd); items.tufts.push({ x: p[0], z: p[1] });
    }
    for (let i = 0; i < 6; i++) {
      const lat = (rnd() < 0.5 ? -1 : 1) * (3 + 3 * rnd()), p = at(lat, t0 - 0.3 - 0.4 * rnd());
      addTuft(rock, p[0], terrainHeight(p[0], p[1]) - 0.02, p[1], rnd); items.tufts.push({ x: p[0], z: p[1] });
    }
  }
  return { rock, snow, wood, tris: (rock.indices.length + snow.indices.length + wood.indices.length) / 3, ...items };
}
