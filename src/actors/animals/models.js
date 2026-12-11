// Geometry for the forest animals (T30): bunny, fawn, owl, butterfly, firefly. Original, tiny and cute.
// Same approach as the enemies and Mikoy: low-poly, flat-shaded (every triangle has its own 3 vertices, its face normal
// and one colour, soft "lit from above" shading baked in). Pure geometry data, no Babylon.
// T119 snow: penguin (body, head, flipR, flipL; variant 0-2 = no / red / teal scarf), seal (body, head, tail, + hole for variant 3-5; colour = variant % 3).
// buildAnimal(kind, variant = 0) -> { parts: { name: { g: {p, n, c}, at: [x, y, z] } } }
//   Every part is drawn at `at` (a pivot, relative to the animal's feet); its geometry is relative to that pivot.
//   Animals face +Z. bunny: body, head | fawn: body, head | owl: body, head, lids | butterfly: body, wing (right wing,
//   the left one is the same mesh mirrored) | firefly: body.

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

const C = {
  eye: "#3b2d3f", shine: "#ffffff", blush: "#f4a3bf", nose: "#e98aa8",
  bunny: "#f6ebf3", bunnyDark: "#e3d3e3", earIn: "#f9b9cf", tail: "#ffffff",
  fawn: "#e8b57c", fawnDark: "#cf9a62", belly: "#fbeccf", spot: "#fff7e6", hoof: "#7d5a44", snout: "#f6dcb4",
  owl: "#b995d6", owlDark: "#9a78bd", owlFace: "#f6e7cf", owlBelly: "#e9dcf5", beak: "#f2a541", feet: "#f2a541",
  bark: "#9a6b47", barkDark: "#7f5639", barkTop: "#c79a6c", ring: "#d9b47e",
  moss: "#69c47a", mossDark: "#52ab66",
  fly: "#3f3350", fly1a: "#ff9ccf", fly1b: "#ffd1e8", fly2a: "#8fd3ff", fly2b: "#d6f0ff", fly3a: "#ffd36b", fly3b: "#fff0b3",
  glow: "#fff6a8",
  // T119 snow animals
  peng: "#2f3347", pengDark: "#252840", pengBelly: "#f7f9ff", pengBeak: "#ff9f2e", pengFoot: "#ff9f2e", pengEye: "#1a1a2a",
  scarfA: "#e8556b", scarfB: "#3fb7c9", scarfC: "#f2b83d",
  sealA: "#aeb7c8", sealB: "#d4dae6", sealC: "#b8b3bd", sealBelly: "#e8ecf3", sealSpot: "#6c7488", sealMuzzle: "#eef1f6", sealDark: "#2a2d3c",
  holeDark: "#1d3f7a", holeRim: "#e9f6ff", holeMid: "#4f86c6",
};

const geo = () => ({ p: [], n: [], c: [] });

// Triangle with one colour; winding flipped so the normal points along `expect`. Colour darkens a little when facing down.
function tri(g, a, b, c, col, expect) {
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return;
  nx /= len; ny /= len; nz /= len;
  if (expect && nx * expect[0] + ny * expect[1] + nz * expect[2] < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
  const shade = 0.82 + 0.18 * ny;
  for (const v of [a, b, c]) { g.p.push(v[0], v[1], v[2]); g.n.push(nx, ny, nz); g.c.push(col[0] * shade, col[1] * shade, col[2] * shade, 1); }
}

// Rotation helpers for a point: pitch about X, yaw about Y, roll about Z (applied in this order).
function rot(v, { pitch = 0, yaw = 0, roll = 0 }) {
  let [x, y, z] = v;
  const cp = Math.cos(pitch), sp = Math.sin(pitch); [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const cy = Math.cos(yaw), sy = Math.sin(yaw); [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cr = Math.cos(roll), sr = Math.sin(roll); [x, y] = [x * cr - y * sr, x * sr + y * cr];
  return [x, y, z];
}

// Low-poly ellipsoid (flat faces) with radii r = [rx, ry, rz] at `at`, optionally rotated. cBottom colours the lower half.
function blob(g, r, at, c, { sides = 8, stacks = 4, pitch = 0, yaw = 0, roll = 0, cBottom = c } = {}) {
  const T = (v) => { const q = rot([v[0] * r[0], v[1] * r[1], v[2] * r[2]], { pitch, yaw, roll }); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; };
  const rows = [];
  for (let i = 0; i <= stacks; i++) {
    const ph = (Math.PI * i) / stacks, s = Math.sin(ph), y = Math.cos(ph);
    const row = [];
    for (let j = 0; j < (i === 0 || i === stacks ? 1 : sides); j++) {
      const th = (Math.PI * 2 * j) / sides;
      row.push([s * Math.sin(th), y, s * Math.cos(th)]);
    }
    rows.push(row);
  }
  const out = (v) => rot([v[0] / (r[0] || 1), v[1] / (r[1] || 1), v[2] / (r[2] || 1)], { pitch, yaw, roll });
  const col = (i) => rgb(i < stacks / 2 ? c : cBottom);
  const add = (a, b, cc, i) => {
    const A = T(a), B = T(b), D = T(cc);
    const m = [(a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3, (a[2] + b[2] + cc[2]) / 3];
    tri(g, A, B, D, col(i), out(m));
  };
  for (let i = 0; i < stacks; i++) {
    const top = rows[i], bot = rows[i + 1];
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      if (i === 0) add(top[0], bot[j], bot[j2], i);
      else if (i === stacks - 1) add(top[j], bot[0], top[j2], i);
      else { add(top[j], bot[j], bot[j2], i); add(top[j], bot[j2], top[j2], i); }
    }
  }
  return g;
}

function box(g, size, at, c, opts = {}) {
  const [x, y, z] = [size[0] / 2, size[1] / 2, size[2] / 2], col = rgb(c);
  const T = (sx, sy, sz) => { const q = rot([sx * x, sy * y, sz * z], opts); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]]; };
  const quad = (a, b, cc, d, n) => { const nn = rot(n, opts); tri(g, T(...a), T(...b), T(...cc), col, nn); tri(g, T(...a), T(...cc), T(...d), col, nn); };
  quad([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]);
  quad([-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [0, 0, -1]);
  quad([-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0]);
  quad([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]);
  quad([1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], [1, 0, 0]);
  quad([-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, 0, 0]);
  return g;
}

// Two big eyes (dark, with a shine) on a head surface at height y, z = how far forward the surface is.
function eyes(g, y, z, spread, size) {
  for (const s of [-1, 1]) {
    blob(g, [size * 0.8, size, size * 0.5], [s * spread, y, z], C.eye, { sides: 8, stacks: 3 });
    blob(g, [size * 0.3, size * 0.34, size * 0.2], [s * spread - s * size * 0.2, y + size * 0.4, z + size * 0.35], C.shine, { sides: 5, stacks: 2 });
  }
}
const cheeks = (g, y, z, spread, size) => {
  for (const s of [-1, 1]) blob(g, [size, size * 0.6, size * 0.3], [s * spread, y, z], C.blush, { sides: 6, stacks: 2 });
};

function mound(g, r) {
  blob(g, [r, 0.1, r], [0, 0, 0], C.moss, { sides: 9, stacks: 3, cBottom: C.mossDark });
  return g;
}

// ---- Bunny: sitting, head with tall ears. Head pivot at the neck. ----
function bunny() {
  const body = geo(), head = geo();
  mound(body, 0.5);
  blob(body, [0.2, 0.19, 0.24], [0, 0.26, 0], C.bunny, { cBottom: C.bunnyDark });
  blob(body, [0.075, 0.075, 0.075], [0, 0.24, -0.27], C.tail, { sides: 6, stacks: 3 });
  for (const s of [-1, 1]) {
    blob(body, [0.065, 0.05, 0.12], [s * 0.11, 0.12, 0.17], C.bunnyDark, { sides: 6, stacks: 3 });
    blob(body, [0.05, 0.08, 0.1], [s * 0.17, 0.2, -0.04], C.bunnyDark, { sides: 6, stacks: 3 });
  }
  // head (pivot at the neck, y 0.4)
  blob(head, [0.16, 0.14, 0.15], [0, 0.1, 0.06], C.bunny, { cBottom: C.bunnyDark });
  for (const s of [-1, 1]) {
    blob(head, [0.05, 0.21, 0.03], [s * 0.075, 0.38, 0.03], C.bunny, { sides: 6, stacks: 4, roll: -s * 0.14 });
    blob(head, [0.03, 0.15, 0.015], [s * 0.078, 0.37, 0.05], C.earIn, { sides: 6, stacks: 3, roll: -s * 0.14 });
  }
  eyes(head, 0.13, 0.19, 0.07, 0.03);
  cheeks(head, 0.07, 0.2, 0.1, 0.03);
  blob(head, [0.022, 0.016, 0.016], [0, 0.085, 0.215], C.nose, { sides: 6, stacks: 2 });
  return { parts: { body: { g: body, at: [0, 0, 0] }, head: { g: head, at: [0, 0.3, 0.12] } } };
}

// ---- Fawn: a tan little deer with white spots, big ears, nubby antlers-to-be. Head pivot at the neck top. ----
function fawn() {
  const body = geo(), head = geo();
  mound(body, 0.85);
  blob(body, [0.2, 0.2, 0.36], [0, 0.56, -0.02], C.fawn, { cBottom: C.belly });
  blob(body, [0.07, 0.07, 0.05], [0, 0.6, -0.4], C.spot, { sides: 6, stacks: 3 }); // tail
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    box(body, [0.08, 0.5, 0.08], [sx * 0.11, 0.27, sz * 0.22], C.fawnDark);
    box(body, [0.09, 0.07, 0.09], [sx * 0.11, 0.04, sz * 0.22], C.hoof);
  }
  for (const [x, z] of [[-0.1, 0.1], [0.11, -0.05], [-0.08, -0.17], [0.07, 0.2], [0.0, -0.28]])
    blob(body, [0.04, 0.012, 0.045], [x, 0.755 - Math.abs(x) * 0.15, z], C.spot, { sides: 6, stacks: 2 });
  blob(body, [0.09, 0.2, 0.09], [0, 0.76, 0.3], C.fawn, { sides: 7, stacks: 3, pitch: 0.55 }); // neck
  // head (pivot at the top of the neck)
  blob(head, [0.12, 0.11, 0.14], [0, 0.02, 0.05], C.fawn, { cBottom: C.snout });
  blob(head, [0.07, 0.06, 0.09], [0, -0.03, 0.17], C.snout, { sides: 7, stacks: 3 });
  blob(head, [0.03, 0.025, 0.02], [0, -0.01, 0.255], C.eye, { sides: 6, stacks: 2 });
  for (const s of [-1, 1]) {
    blob(head, [0.035, 0.1, 0.05], [s * 0.13, 0.1, -0.02], C.fawn, { sides: 6, stacks: 3, roll: -s * 0.9 });
    blob(head, [0.022, 0.07, 0.03], [s * 0.13, 0.095, -0.0], C.earIn, { sides: 6, stacks: 2, roll: -s * 0.9 });
    blob(head, [0.012, 0.035, 0.012], [s * 0.05, 0.14, 0.0], C.fawnDark, { sides: 5, stacks: 2 });
  }
  eyes(head, 0.05, 0.12, 0.075, 0.03);
  cheeks(head, -0.02, 0.15, 0.1, 0.025);
  return { parts: { body: { g: body, at: [0, 0, 0] }, head: { g: head, at: [0, 0.8, 0.38] } } };
}

// ---- Owl: round lavender owl on a short mossy post. Head pivot at the neck; lids blink. ----
function owl() {
  const body = geo(), head = geo(), lids = geo();
  box(body, [0.26, 0.9, 0.26], [0, 0.45, 0], C.bark);
  box(body, [0.3, 0.06, 0.3], [0, 0.9, 0], C.barkTop);
  blob(body, [0.2, 0.05, 0.2], [0, 0.88, 0], C.moss, { sides: 7, stacks: 2 });
  blob(body, [0.2, 0.26, 0.18], [0, 1.18, 0], C.owl, { cBottom: C.owlBelly });
  blob(body, [0.13, 0.19, 0.06], [0, 1.15, 0.12], C.owlBelly, { sides: 7, stacks: 3 });
  for (const s of [-1, 1]) {
    blob(body, [0.05, 0.19, 0.12], [s * 0.2, 1.17, -0.01], C.owlDark, { sides: 6, stacks: 3, roll: -s * 0.12 });
    blob(body, [0.045, 0.03, 0.07], [s * 0.07, 0.93, 0.07], C.feet, { sides: 5, stacks: 2 });
  }
  blob(body, [0.09, 0.2, 0.05], [0, 1.1, -0.17], C.owlDark, { sides: 6, stacks: 3 }); // tail
  blob(head, [0.23, 0.2, 0.2], [0, 0.18, 0], C.owl, { sides: 9, stacks: 4, cBottom: C.owlBelly });
  for (const s of [-1, 1]) {
    blob(head, [0.035, 0.09, 0.03], [s * 0.14, 0.4, -0.01], C.owlDark, { sides: 5, stacks: 3, roll: -s * 0.35 }); // ear tufts
    blob(head, [0.1, 0.1, 0.035], [s * 0.09, 0.2, 0.17], C.owlFace, { sides: 8, stacks: 3 }); // face rings
    blob(head, [0.055, 0.06, 0.03], [s * 0.09, 0.2, 0.2], C.eye, { sides: 8, stacks: 3 });
    blob(head, [0.02, 0.022, 0.015], [s * 0.075, 0.225, 0.225], C.shine, { sides: 5, stacks: 2 });
    blob(lids, [0.1, 0.1, 0.04], [s * 0.09, 0.2, 0.185], C.owl, { sides: 8, stacks: 3 });
  }
  blob(head, [0.035, 0.045, 0.05], [0, 0.12, 0.22], C.beak, { sides: 5, stacks: 3, pitch: 0.4 });
  cheeks(head, 0.1, 0.19, 0.13, 0.025);
  return { parts: { body: { g: body, at: [0, 0, 0] }, head: { g: head, at: [0, 1.28, 0] }, lids: { g: lids, at: [0, 1.28, 0] } } };
}

// ---- Butterfly: tiny body and one flat wing pair side (+X); the actor mirrors it. 3 colour variants. ----
function butterfly(variant) {
  const [a, b] = [[C.fly1a, C.fly1b], [C.fly2a, C.fly2b], [C.fly3a, C.fly3b]][variant % 3];
  const body = geo(), wing = geo();
  blob(body, [0.018, 0.018, 0.09], [0, 0, 0], C.fly, { sides: 5, stacks: 3 });
  blob(body, [0.03, 0.03, 0.03], [0, 0, 0.1], C.fly, { sides: 5, stacks: 3 });
  blob(wing, [0.12, 0.006, 0.09], [0.12, 0, 0.04], a, { sides: 7, stacks: 2, yaw: -0.2 });
  blob(wing, [0.08, 0.006, 0.07], [0.09, -0.002, -0.07], b, { sides: 7, stacks: 2, yaw: 0.25 });
  blob(wing, [0.025, 0.008, 0.025], [0.15, 0.003, 0.05], C.shine, { sides: 5, stacks: 2 });
  return { parts: { body: { g: body, at: [0, 0, 0] }, wing: { g: wing, at: [0.015, 0, 0] } } };
}

// ---- Firefly: a small glowing diamond (emissive in the actor). ----
function firefly() {
  const body = geo();
  blob(body, [0.045, 0.05, 0.045], [0, 0, 0], C.glow, { sides: 5, stacks: 2 });
  return { parts: { body: { g: body, at: [0, 0, 0] } } };
}

// ---- Penguin (T119): a chibi 0.58 m penguin, black back, white belly, orange beak and feet, a little scarf on some. ----
// Parts: body (feet and scarf on it), head (pivot at the neck), flipR / flipL (pivots at the shoulders; they flap). Faces +Z.
function penguin(variant) {
  const body = geo(), head = geo(), flipR = geo(), flipL = geo();
  blob(body, [0.15, 0.19, 0.14], [0, 0.22, 0], C.peng, { sides: 7, stacks: 4 });
  blob(body, [0.105, 0.15, 0.07], [0, 0.2, 0.085], C.pengBelly, { sides: 6, stacks: 3 });
  for (const s of [-1, 1]) blob(body, [0.055, 0.02, 0.09], [s * 0.065, 0.02, 0.06], C.pengFoot, { sides: 5, stacks: 2 });
  blob(body, [0.04, 0.05, 0.05], [0, 0.07, -0.13], C.pengDark, { sides: 5, stacks: 2, pitch: 0.4 }); // tail
  const scarf = [null, C.scarfA, C.scarfB][variant % 3];
  if (scarf) {
    blob(body, [0.155, 0.035, 0.145], [0, 0.375, 0.005], scarf, { sides: 7, stacks: 2 });
    box(body, [0.045, 0.11, 0.02], [0.07, 0.31, 0.11], scarf, { roll: -0.15 });
  }
  blob(head, [0.17, 0.145, 0.15], [0, 0.09, 0.01], C.peng, { sides: 7, stacks: 4 });
  for (const s of [-1, 1]) {
    blob(head, [0.06, 0.07, 0.03], [s * 0.075, 0.1, 0.125], C.pengBelly, { sides: 6, stacks: 2 }); // white face patches
    blob(head, [0.026, 0.034, 0.015], [s * 0.07, 0.105, 0.15], C.pengEye, { sides: 5, stacks: 2 });
    blob(head, [0.02, 0.012, 0.01], [s * 0.115, 0.05, 0.13], C.blush, { sides: 5, stacks: 2 });
  }
  blob(head, [0.04, 0.025, 0.065], [0, 0.055, 0.165], C.pengBeak, { sides: 5, stacks: 2 });
  for (const [g, s] of [[flipR, 1], [flipL, -1]]) blob(g, [0.03, 0.115, 0.07], [s * 0.01, -0.09, 0], C.pengDark, { sides: 6, stacks: 3, roll: -s * 0.12 });
  return { parts: {
    body: { g: body, at: [0, 0, 0] }, head: { g: head, at: [0, 0.36, 0.0] },
    flipR: { g: flipR, at: [0.145, 0.33, 0] }, flipL: { g: flipL, at: [-0.145, 0.33, 0] },
  } };
}

// ---- Seal (T119): a chibi seal lying on its belly, grey-white with dark spots, big dark eyes and whiskers; flippers, a tail, an ice hole. ----
// Parts: body (fore flippers on it), head (pivot at the neck, lifts), tail (the hind flippers, flaps), hole (variant 3-5 only: a dark-blue disc
// on the ice beside it, flat, on the shared material). Faces +Z.
function seal(variant) {
  const col = [C.sealA, C.sealB, C.sealC][variant % 3];
  const body = geo(), head = geo(), tail = geo(), hole = geo();
  blob(body, [0.21, 0.17, 0.42], [0, 0.16, 0], col, { sides: 8, stacks: 4, cBottom: C.sealBelly });
  for (const [x, y, z, sz] of [[0.07, 0.31, -0.1, 1], [-0.08, 0.3, 0.06, 0.85], [0.05, 0.3, 0.18, 0.7]]) blob(body, [0.045 * sz, 0.012, 0.055 * sz], [x, y, z], C.sealSpot, { sides: 5, stacks: 2 });
  for (const s of [-1, 1]) blob(body, [0.12, 0.02, 0.06], [s * 0.22, 0.06, 0.2], col, { sides: 6, stacks: 2, yaw: s * 0.55, roll: -s * 0.15 });
  blob(head, [0.15, 0.135, 0.16], [0, 0.04, 0.09], col, { sides: 7, stacks: 4, cBottom: C.sealBelly });
  blob(head, [0.08, 0.06, 0.07], [0, -0.005, 0.22], C.sealMuzzle, { sides: 6, stacks: 3 });
  blob(head, [0.03, 0.022, 0.02], [0, 0.03, 0.285], C.sealDark, { sides: 5, stacks: 2 });
  for (const s of [-1, 1]) {
    blob(head, [0.034, 0.044, 0.02], [s * 0.078, 0.09, 0.2], C.sealDark, { sides: 6, stacks: 2 });
    blob(head, [0.012, 0.014, 0.01], [s * 0.07, 0.108, 0.218], C.shine, { sides: 4, stacks: 2 });
    for (const dz of [-0.025, 0.025]) box(head, [0.13, 0.006, 0.006], [s * 0.15, -0.005 + dz * 0.5, 0.235], C.sealMuzzle, { yaw: s * (0.25 + dz * 6) });
  }
  for (const s of [-1, 1]) blob(tail, [0.09, 0.018, 0.075], [s * 0.065, 0, -0.06], col, { sides: 6, stacks: 2, yaw: s * 0.35 });
  if (variant >= 3) { // the ice hole: a pale rim, a blue ring and a dark middle (flat, just over the ice)
    blob(hole, [0.62, 0.012, 0.5], [0, 0.012, 0], C.holeRim, { sides: 10, stacks: 2 });
    blob(hole, [0.5, 0.012, 0.4], [0, 0.026, 0], C.holeMid, { sides: 10, stacks: 2 });
    blob(hole, [0.38, 0.012, 0.3], [0, 0.04, 0], C.holeDark, { sides: 10, stacks: 2 });
  }
  const parts = { body: { g: body, at: [0, 0, 0] }, head: { g: head, at: [0, 0.2, 0.34] }, tail: { g: tail, at: [0, 0.1, -0.4] } };
  if (variant >= 3) parts.hole = { g: hole, at: [-0.95, 0, 0.35] };
  return { parts };
}

const BUILDERS = { bunny, fawn, owl, butterfly, firefly, penguin, seal };
export const ANIMAL_LOOKS = Object.keys(BUILDERS);

export function buildAnimal(kind, variant = 0) {
  const b = BUILDERS[kind];
  if (!b) throw new Error(`Unknown animal "${kind}"`);
  return b(variant);
}

export function triangleCount(kind) {
  return Object.values(buildAnimal(kind).parts).reduce((n, p) => n + p.g.p.length / 9, 0);
}
