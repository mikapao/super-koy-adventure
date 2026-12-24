// Geometry for the three forest walker looks (T29): grumpy mushroom, pebble sprout, mossy stump.
// Original designs, low-poly and flat-shaded like Mikoy: every triangle has its own 3 vertices, its face normal and one
// colour (vertex colours, soft "lit from above" shading baked in). Pure geometry data, no Babylon.
// buildKind(kind, theme) -> { body, feet, leaf? } ; each part is { p, n, c } (positions, normals, RGBA colours).
//   body  the body with the face, root at the feet, facing +Z
//   feet  ONE foot centred on its origin (the actor places two)
//   leaf  (sprout only) the leaf sprout, origin at its base (it sways)
// T149 dessert looks (gummy, cupcake, candycorn): body only (feet, arms and wrapper are part of the body: one mesh per walker, so the
// actor can draw every walker of a look with one instanced draw call); every part is a closed shell (the face too: no flat decals).

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

// Fixed natural colours; theme colours are used for the small magic accents (bud, flower) and for hit/poof in the actor.
const C = {
  eye: "#3b2d3f", shine: "#ffffff", blush: "#f4a3bf", brow: "#5a3c3a", mouth: "#4a2f35",
  cap: "#e5484d", capDark: "#c93a44", spot: "#fff3dc", stem: "#f6e7cf", gill: "#ecc9a0", shoe: "#9b6b4a",
  stone: "#b7b1c8", stoneDark: "#9a94ad", leaf: "#6fd27e", leafDark: "#4cb866", pebbleFoot: "#7d7690",
  bark: "#9a6b47", barkDark: "#7f5639", wood: "#efd09c", woodRing: "#d9b47e", moss: "#57b86a", mossLight: "#7ccf83",
  stumpFoot: "#6b4630",
  // T119 snow looks: ice-blue / lilac / white (puff) and pale cyan ice (frost)
  puffTop: "#f6f9ff", puffBottom: "#cfd8f4", puffFoot: "#a9bdea", tuft: "#ffffff", hat: "#8ec5f2", hatDark: "#6fa9e0", hatBand: "#b79cf0", cuff: "#f6f9ff",
  pom: "#ffffff", pomBottom: "#dfe6fb", puffEye: "#33305a", puffBlush: "#f6b6d6",
  iceTop: "#eafcff", iceMid: "#c3f1fb", iceLow: "#a6e2f0", iceDark: "#86cde0", iceShard: "#f4feff", iceFoot: "#5fb0c8",
  // T149 dessert looks: a raspberry gummy bear (glossy light core), a mint-striped cupcake with pink frosting and a cherry, a candy corn
  gumTop: "#ff7f9f", gumMid: "#f75f84", gumLow: "#e2456b", gumCore: "#ff9db6", gumShine: "#fff0f4", gumFoot: "#d63d62",
  wrapA: "#8fdcc6", wrapB: "#e9fbf5", wrapRim: "#6fcab0", sponge: "#c98a5a", spongeDark: "#b2734a",
  frost: "#ff9fcf", frostDark: "#f27cb6", frostTip: "#ffc2e0", cherry: "#e5304f", cherryShine: "#ffd0d8", stem: "#6b8a3a",
  sprinkle: ["#ffe066", "#7fd3ff", "#ffffff", "#b9f27c"],
  cornTip: "#fff8ec", cornMid: "#ff9a3c", cornMidDark: "#f2832a", cornBase: "#ffd44f", cornBaseDark: "#f2bd36", cornFoot: "#e9a628",
  candyEye: "#3b2440", candyBrow: "#6a3b48",
};

function geo() { return { p: [], n: [], c: [] }; }

// Triangle a,b,c with one colour. If `expect` is given the winding is flipped so the normal points along it.
function tri(g, a, b, c, col, expect) {
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // Babylon face normal: cross(a - b, c - b)
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return;
  nx /= len; ny /= len; nz /= len;
  if (expect && nx * expect[0] + ny * expect[1] + nz * expect[2] < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
  for (const v of [a, b, c]) { g.p.push(v[0], v[1], v[2]); g.n.push(nx, ny, nz); g.c.push(col[0], col[1], col[2], 1); }
}

// Rotates (pitch about X: +Y leans to +Z; roll about Z: +X side up; then yaw about Y: +Z turns to +X) and moves the
// vertices added since `from` (a vertex index).
function place(g, from, { pitch = 0, roll = 0, yaw = 0, at = [0, 0, 0] } = {}) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const rot = (x, y, z) => {
    [y, z] = [y * cp - z * sp, y * sp + z * cp];
    [x, y] = [x * cr - y * sr, x * sr + y * cr];
    return [x * cy + z * sy, y, -x * sy + z * cy];
  };
  for (let i = from * 3; i < g.p.length; i += 3) {
    const p = rot(g.p[i], g.p[i + 1], g.p[i + 2]);
    const n = rot(g.n[i], g.n[i + 1], g.n[i + 2]);
    g.p[i] = p[0] + at[0]; g.p[i + 1] = p[1] + at[1]; g.p[i + 2] = p[2] + at[2];
    g.n[i] = n[0]; g.n[i + 1] = n[1]; g.n[i + 2] = n[2];
  }
}
const mark = (g) => g.p.length / 3;

// Lathe around Y. rings top to bottom (outer surface): { y, r | rx+rz (number or fn(theta, j)), c (band colour), oz? }.
// A ring with r = 0 closes the shape (apex). theta is measured from +Z (front) towards +X.
function lathe(g, rings, sides, rot = 0) {
  const pts = rings.map((ring) => {
    const row = [];
    for (let j = 0; j < sides; j++) {
      const th = rot + (Math.PI * 2 * j) / sides;
      const val = (v) => (typeof v === "function" ? v(th, j) : v);
      const rx = val(ring.rx ?? ring.r), rz = val(ring.rz ?? ring.r);
      row.push([rx * Math.sin(th) + (ring.ox || 0), ring.y, rz * Math.cos(th) + (ring.oz || 0)]);
    }
    return row;
  });
  const rad = (v) => Math.hypot(v[0], v[2]);
  for (let i = 0; i < pts.length - 1; i++) {
    const cf = typeof rings[i].c === "function" ? rings[i].c : null; // T149: c may be fn(j) -> hex (per-facet stripes)
    const col0 = cf ? null : rgb(rings[i].c);
    for (let j = 0; j < sides; j++) {
      const col = cf ? rgb(cf(j)) : col0;
      const j2 = (j + 1) % sides;
      const A = pts[i][j], B = pts[i][j2], Cc = pts[i + 1][j2], D = pts[i + 1][j];
      const cx = (A[0] + B[0] + Cc[0] + D[0]) / 4, cz = (A[2] + B[2] + Cc[2] + D[2]) / 4;
      const cl = Math.hypot(cx, cz) || 1;
      const dy = (Cc[1] + D[1] - A[1] - B[1]) / 2;
      const dr = (rad(Cc) + rad(D) - rad(A) - rad(B)) / 2;
      const e = [(cx / cl) * -dy, dr, (cz / cl) * -dy];
      tri(g, A, B, Cc, col, e);
      tri(g, A, Cc, D, col, e);
    }
  }
  return g;
}

// Low-poly ellipsoid centred on the origin. jitter (0..) makes it lumpy (deterministic).
function ellipsoid(g, rx, ry, rz, sides, stacks, c, jitter = 0, cBottom = c) {
  const rings = [];
  for (let i = 0; i <= stacks; i++) {
    const ph = (Math.PI * i) / stacks, s = Math.sin(ph);
    const k = (j) => 1 + jitter * Math.sin(i * 12.9898 + j * 78.233) * (i > 0 && i < stacks ? 1 : 0);
    rings.push({ y: ry * Math.cos(ph), rx: (th, j) => rx * s * k(j), rz: (th, j) => rz * s * k(j), c: i < stacks / 2 ? c : cBottom });
  }
  return lathe(g, rings, sides);
}

function box(g, w, h, d, c) {
  const x = w / 2, y = h / 2, z = d / 2, col = rgb(c);
  const v = (sx, sy, sz) => [sx * x, sy * y, sz * z];
  const quad = (a, b, cc, dd, n) => { tri(g, a, b, cc, col, n); tri(g, a, cc, dd, col, n); };
  quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), [0, 0, 1]);
  quad(v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), [0, 0, -1]);
  quad(v(-1, 1, -1), v(1, 1, -1), v(1, 1, 1), v(-1, 1, 1), [0, 1, 0]);
  quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), [0, -1, 0]);
  quad(v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1), [1, 0, 0]);
  quad(v(-1, -1, -1), v(-1, 1, -1), v(-1, 1, 1), v(-1, -1, 1), [-1, 0, 0]);
  return g;
}

// Flat ellipse facing +Z (blush).
function disc(g, rx, ry, k, c) {
  const col = rgb(c);
  for (let i = 0; i < k; i++) {
    const a0 = (Math.PI * 2 * i) / k, a1 = (Math.PI * 2 * (i + 1)) / k;
    tri(g, [0, 0, 0], [rx * Math.cos(a0), ry * Math.sin(a0), 0], [rx * Math.cos(a1), ry * Math.sin(a1), 0], col, [0, 0, 1]);
  }
  return g;
}

// A little frown: an arch (upside-down U) facing +Z, centred on its top. r = arch radius, w = line width.
function frown(g, r, w, c, segs = 4, spread = 1.1) {
  const col = rgb(c);
  const pt = (a, rr) => [rr * Math.cos(a), rr * Math.sin(a) - r, 0];
  for (let i = 0; i < segs; i++) {
    const a0 = Math.PI / 2 - spread + (2 * spread * i) / segs, a1 = Math.PI / 2 - spread + (2 * spread * (i + 1)) / segs;
    tri(g, pt(a0, r - w / 2), pt(a0, r + w / 2), pt(a1, r + w / 2), col, [0, 0, 1]);
    tri(g, pt(a0, r - w / 2), pt(a1, r + w / 2), pt(a1, r - w / 2), col, [0, 0, 1]);
  }
  return g;
}

// The shared face: two big eyes with a shine, grumpy brows (inner ends lower), a small frown and blush.
// Placed on a round surface: f = { y, r (surface radius at y), eye (half spacing, radians), size, browTilt, mouthY, mouthR }.
function face(g, f) {
  const s = f.size;
  const onSurface = (build, th, y, out = 0) => {
    const m = mark(g);
    build();
    place(g, m, { yaw: th, at: [Math.sin(th) * (f.r + out), y, Math.cos(th) * (f.r + out)] });
  };
  for (const side of [-1, 1]) {
    const th = side * f.eye;
    onSurface(() => {
      ellipsoid(g, 0.07 * s, 0.09 * s, 0.04 * s, 8, 3, C.eye);
      const m = mark(g);
      ellipsoid(g, 0.026 * s, 0.03 * s, 0.012 * s, 5, 2, C.shine);
      place(g, m, { at: [-0.022 * s, 0.032 * s, 0.035 * s] });
    }, th, f.y, -0.01);
    if (!f.noBrow) onSurface(() => {
      const m = mark(g);
      box(g, 0.11 * s, 0.026 * s, 0.03 * s, C.brow);
      place(g, m, { roll: side * f.browTilt });
    }, th * 1.05, f.y + 0.13 * s, 0.005);
    onSurface(() => disc(g, 0.055 * s, 0.03 * s, 6, C.blush), side * f.eye * 1.75, f.y - 0.085 * s, 0.006);
  }
  onSurface(() => {
    const m = mark(g);
    frown(g, f.mouthR, 0.02 * s, C.mouth);
    if (f.smile) place(g, m, { roll: Math.PI }); // T119: the snow looks smile (the arch turned upside down)
  }, 0, f.mouthY, 0.008);
}

// Baked facet shading (model space): mostly lit from above, so the low-poly facets read from any side.
function shade(g) {
  for (let i = 0, v = 0; i < g.p.length; i += 3, v += 4) {
    const s = 0.82 + 0.16 * g.n[i + 1] + 0.08 * g.n[i] + 0.03 * g.n[i + 2];
    g.c[v] = Math.min(1, g.c[v] * s); g.c[v + 1] = Math.min(1, g.c[v + 1] * s); g.c[v + 2] = Math.min(1, g.c[v + 2] * s);
  }
  return g;
}

// ---- 1. Grumpy mushroom (medium): chubby cream stem with the face, a red droopy-tipped cap with cream spots ----
function mushroom() {
  const g = geo();
  lathe(g, [
    { y: 0.76, r: 0, c: C.stem }, { y: 0.76, r: 0.3, c: C.stem }, { y: 0.6, r: 0.4, c: C.stem },
    { y: 0.42, r: 0.43, c: C.stem }, { y: 0.24, r: 0.39, c: C.stem }, { y: 0.1, r: 0.29, c: C.stem }, { y: 0.08, r: 0 },
  ], 10);
  const rim = (th) => 0.68 * (1 + 0.05 * Math.cos(6 * th));
  lathe(g, [
    { y: 1.25, r: 0, oz: -0.07, c: C.cap }, { y: 1.22, r: 0.1, oz: -0.06, c: C.cap }, { y: 1.1, r: 0.29, oz: -0.02, c: C.cap },
    { y: 0.9, r: 0.5, c: C.cap }, { y: 0.76, r: rim, c: C.capDark }, { y: 0.72, r: (th) => rim(th) * 0.92, c: C.gill },
    { y: 0.78, r: 0.3, c: C.gill }, { y: 0.79, r: 0 },
  ], 12);
  // Cream spots, lying on the cap (pitched to its slope).
  for (const [th, y, r, tilt, sz] of [[0.25, 0.99, 0.42, 0.85, 1], [-0.9, 0.97, 0.44, 0.85, 0.8], [1.5, 0.95, 0.45, 0.85, 1.1],
    [2.7, 0.99, 0.42, 0.85, 0.9], [-2.2, 0.95, 0.45, 0.85, 1.05], [4.1, 1.16, 0.2, 1.15, 0.75]]) {
    const m = mark(g);
    ellipsoid(g, 0.09 * sz, 0.07 * sz, 0.02, 6, 2, C.spot);
    place(g, m, { pitch: -tilt, yaw: th, at: [Math.sin(th) * r, y, Math.cos(th) * r] });
  }
  face(g, { y: 0.47, r: 0.425, eye: 0.33, size: 1, browTilt: 0.32, mouthY: 0.31, mouthR: 0.06 });
  const feet = ellipsoid(geo(), 0.13, 0.08, 0.17, 7, 3, C.shoe);
  return { body: shade(g), feet: shade(feet) };
}

// ---- 2. Pebble sprout (small): a round lumpy stone with a two-leaf sprout and a tiny bud on top ----
function sprout(theme) {
  const g = geo();
  const m = mark(g);
  ellipsoid(g, 0.4, 0.31, 0.37, 8, 5, C.stone, 0.06, C.stoneDark);
  place(g, m, { at: [0, 0.37, 0] });
  face(g, { y: 0.4, r: 0.355, eye: 0.36, size: 0.85, browTilt: 0.22, mouthY: 0.27, mouthR: 0.045 });
  const leaf = geo();
  lathe(leaf, [{ y: 0.2, r: 0, c: C.leafDark }, { y: 0.2, r: 0.022, c: C.leafDark }, { y: -0.02, r: 0.03, c: C.leafDark }, { y: -0.02, r: 0 }], 5);
  for (const side of [-1, 1]) {
    const k = mark(leaf);
    ellipsoid(leaf, 0.14, 0.022, 0.065, 6, 2, C.leaf, 0, C.leafDark);
    place(leaf, k, { roll: side * 0.45, yaw: 0.25, at: [side * 0.12, 0.23, 0] });
  }
  const b = mark(leaf);
  ellipsoid(leaf, 0.045, 0.055, 0.045, 6, 3, theme.enemy);
  place(leaf, b, { at: [0, 0.24, 0] });
  const feet = ellipsoid(geo(), 0.09, 0.05, 0.11, 6, 3, C.pebbleFoot);
  return { body: shade(g), feet: shade(feet), leaf: shade(leaf) };
}

// ---- 3. Mossy stump (large, slow): a ridged tree stump with rings on top, moss lumps, a twig and tiny feet ----
function stump(theme) {
  const g = geo();
  const ridge = (r) => (th, j) => r * (j % 2 ? 1.035 : 0.965);
  lathe(g, [
    { y: 1.16, r: 0, c: C.wood }, { y: 1.16, r: 0.16, c: C.woodRing }, { y: 1.16, r: 0.26, c: C.wood },
    { y: 1.16, r: 0.42, c: C.barkDark }, { y: 1.12, r: ridge(0.55), c: C.bark }, { y: 0.8, r: ridge(0.53), c: C.bark },
    { y: 0.4, r: ridge(0.55), c: C.bark }, { y: 0.24, r: ridge(0.59), c: C.barkDark },
    { y: 0.15, r: (th, j) => 0.62 * (j % 2 ? 1.05 : 0.95), c: C.barkDark }, { y: 0.14, r: 0 },
  ], 10);
  // Moss lumps over the rim (sides and back), with one tiny theme-coloured flower.
  for (const [th, y, r, sz, c] of [[1.3, 1.13, 0.46, 1, C.moss], [2.3, 1.14, 0.42, 1.2, C.mossLight], [3.3, 1.12, 0.46, 1, C.moss],
    [-2.3, 1.13, 0.44, 1.1, C.mossLight], [-1.5, 1.06, 0.5, 0.8, C.moss]]) {
    const m = mark(g);
    ellipsoid(g, 0.23 * sz, 0.11 * sz, 0.17 * sz, 6, 3, c, 0.15);
    place(g, m, { yaw: th, at: [Math.sin(th) * r, y, Math.cos(th) * r] });
  }
  let m = mark(g);
  ellipsoid(g, 0.05, 0.04, 0.05, 5, 2, theme.gem);
  place(g, m, { at: [Math.sin(2.3) * 0.42, 1.25, Math.cos(2.3) * 0.42] });
  // A little twig with one leaf on the right side.
  m = mark(g);
  lathe(g, [{ y: 0.26, r: 0, c: C.barkDark }, { y: 0.26, r: 0.03, c: C.barkDark }, { y: 0, r: 0.05, c: C.bark }, { y: 0, r: 0 }], 5);
  const k = mark(g);
  ellipsoid(g, 0.1, 0.018, 0.05, 6, 2, C.leaf, 0, C.leafDark);
  place(g, k, { roll: 0.5, at: [0.07, 0.25, 0] });
  place(g, m, { roll: -0.9, yaw: 1.2, at: [Math.sin(1.2) * 0.5, 0.78, Math.cos(1.2) * 0.5] });
  face(g, { y: 0.66, r: 0.535, eye: 0.3, size: 1.25, browTilt: 0.26, mouthY: 0.45, mouthR: 0.075 });
  const feet = ellipsoid(geo(), 0.13, 0.08, 0.17, 7, 3, C.stumpFoot);
  return { body: shade(g), feet: shade(feet) };
}

// ---- 4. Snowball puff (small, hops like the sprout): a fluffy ice-blue-white ball with big eyes, a knitted hat with a pompom ----
function puff() {
  const g = geo();
  const cy = 0.45; // ball centre height
  let m = mark(g);
  ellipsoid(g, 0.46, 0.42, 0.44, 9, 5, C.puffTop, 0.045, C.puffBottom);
  place(g, m, { at: [0, cy, 0] });
  // little fur tufts round the belly (white bumps) and two cheeks of fluff
  for (const [th, y, sz] of [[1.0, 0.22, 1.1], [2.5, 0.22, 1], [-1.0, 0.22, 1.05], [-2.5, 0.24, 1]]) {
    m = mark(g);
    ellipsoid(g, 0.1 * sz, 0.085 * sz, 0.09 * sz, 5, 2, C.tuft, 0.1);
    place(g, m, { yaw: th, at: [Math.sin(th) * 0.44, y, Math.cos(th) * 0.42] });
  }
  face(g, { y: 0.47, r: 0.43, eye: 0.33, size: 1.15, browTilt: -0.2, noBrow: true, smile: true, mouthY: 0.31, mouthR: 0.05 });
  // the knitted hat: a dome with a stripe and a rolled cuff, sitting a little crooked on the top
  const h = mark(g);
  lathe(g, [
    { y: 0.7, r: 0, c: C.hat }, { y: 0.68, r: 0.08, c: C.hat }, { y: 0.58, r: 0.2, c: C.hatDark }, { y: 0.5, r: 0.29, c: C.hatBand },
    { y: 0.42, r: 0.36, c: C.hat }, { y: 0.3, r: 0.42, c: C.cuff }, { y: 0.2, r: 0.435, c: C.cuff }, { y: 0.19, r: 0 },
  ], 8);
  place(g, h, { pitch: 0.1, roll: 0.09, at: [0, cy, 0] });
  const feet = ellipsoid(geo(), 0.1, 0.06, 0.12, 6, 3, C.puffFoot);
  const pom = geo(); // the pompom on the hat (it sways)
  ellipsoid(pom, 0.11, 0.1, 0.11, 7, 3, C.pom, 0.12, C.pomBottom);
  place(pom, 0, { at: [0, 0.1, 0] });
  return { body: shade(g), feet: shade(feet), leaf: shade(pom) };
}

// ---- 5. Frost block (medium, slow and sturdy): a faceted pale-cyan ice cube with two dot eyes, ice shards on top and stubby feet ----
function frost() {
  const g = geo();
  lathe(g, [
    { y: 1.04, r: 0, c: C.iceTop }, { y: 1.04, r: 0.4, c: C.iceTop }, { y: 0.94, r: 0.58, c: C.iceMid }, { y: 0.58, r: 0.585, c: C.iceLow },
    { y: 0.22, r: 0.58, c: C.iceDark }, { y: 0.12, r: 0.48, c: C.iceDark }, { y: 0.11, r: 0 },
  ], 4, Math.PI / 4);
  // ice shards on top (four-sided spikes of different heights)
  for (const [x, z, hgt, w] of [[-0.14, -0.1, 0.3, 0.075], [0.12, -0.04, 0.22, 0.06], [0.0, 0.12, 0.16, 0.05]]) {
    const m = mark(g);
    lathe(g, [{ y: hgt, r: 0, c: C.iceShard }, { y: 0, r: w, c: C.iceTop }, { y: -0.02, r: 0 }], 4, Math.PI / 4);
    place(g, m, { at: [x, 1.03, z] });
  }
  // the face on the front plane (half side 0.41): dot eyes with a shine, a tiny smile and blush
  const front = 0.41;
  for (const side of [-1, 1]) {
    let m = mark(g);
    ellipsoid(g, 0.062, 0.075, 0.03, 8, 3, C.eye);
    place(g, m, { at: [side * 0.17, 0.66, front] });
    m = mark(g);
    ellipsoid(g, 0.02, 0.024, 0.012, 5, 2, C.shine);
    place(g, m, { at: [side * 0.17 - 0.02, 0.685, front + 0.026] });
    m = mark(g);
    disc(g, 0.07, 0.04, 6, C.blush);
    place(g, m, { at: [side * 0.3, 0.54, front + 0.006] });
  }
  const sm = mark(g);
  frown(g, 0.05, 0.02, C.mouth);
  place(g, sm, { roll: Math.PI, at: [0, 0.46, front + 0.008] });
  const feet = ellipsoid(geo(), 0.14, 0.08, 0.16, 6, 3, C.iceFoot);
  return { body: shade(g), feet: shade(feet) };
}

// ---- T149 dessert looks: closed parts only ----
// The candy face: two big eyes with a shine, grumpy brows (inner ends lower), round blush and a small pouty frown, every bit a closed
// little solid (ellipsoids / boxes), sunk a touch into the surface. Placed like face(): f = { y, r (surface radius at y), eye (half spacing,
// radians), size, browTilt, mouthY, mouthR, rz? (front radius when the body is not round: an ellipse rx = r, rz), slope? (dr / dy of the
// body near the face: the brows, blush and mouth above / below the eyes follow it; slopeUp? the same above the eyes, where it differs) }.
function candyFace(g, f) {
  const s = f.size;
  const surf = (th, y) => (f.rz ? 1 / Math.hypot(Math.sin(th) / f.r, Math.cos(th) / f.rz) : f.r) * (1 + (((y > f.y && f.slopeUp !== undefined ? f.slopeUp : f.slope) || 0) * (y - f.y)) / f.r);
  const onSurface = (build, th, y, out = 0) => {
    const m = mark(g);
    build();
    const r = surf(th, y) + out;
    place(g, m, { yaw: th, at: [Math.sin(th) * r, y, Math.cos(th) * r] });
  };
  for (const side of [-1, 1]) {
    const th = side * f.eye;
    onSurface(() => {
      ellipsoid(g, 0.075 * s, 0.095 * s, 0.045 * s, 8, 3, C.candyEye);
      const m = mark(g);
      ellipsoid(g, 0.028 * s, 0.032 * s, 0.014 * s, 5, 2, C.shine);
      place(g, m, { at: [-0.022 * s, 0.034 * s, 0.038 * s] });
    }, th, f.y, -0.012);
    onSurface(() => {
      const m = mark(g);
      box(g, 0.11 * s, 0.026 * s, 0.03 * s, C.candyBrow);
      place(g, m, { roll: side * f.browTilt });
    }, th * 1.05, f.y + 0.135 * s, 0.002);
    onSurface(() => ellipsoid(g, 0.058 * s, 0.032 * s, 0.014 * s, 6, 2, C.blush), side * f.eye * 1.75, f.y - 0.09 * s, -0.004);
  }
  // the pout: three short bars along an arch (upside-down U), centre on top
  onSurface(() => {
    const r = f.mouthR, w = 0.022 * s;
    for (const a of [-0.75, 0, 0.75]) {
      const m = mark(g);
      box(g, r * 0.95, w, 0.024 * s, C.mouth);
      place(g, m, { roll: -a * 0.9, at: [Math.sin(a) * r, Math.cos(a) * r - r, 0] });
    }
  }, 0, f.mouthY, -0.004);
}

// ---- 6. Gummy bear (small, bouncy): a glossy raspberry gummy with round ears, stubby arms and feet, a light jelly core and a shine ----
function gummy() {
  const g = geo();
  lathe(g, [
    { y: 0.97, r: 0, c: C.gumTop }, { y: 0.95, r: 0.15, c: C.gumTop }, { y: 0.88, r: 0.28, c: C.gumTop }, { y: 0.76, r: 0.35, c: C.gumTop },
    { y: 0.63, r: 0.33, c: C.gumMid }, { y: 0.52, r: 0.37, c: C.gumMid }, { y: 0.33, r: 0.42, c: C.gumMid }, { y: 0.15, r: 0.39, c: C.gumLow },
    { y: 0.05, r: 0.27, c: C.gumLow }, { y: 0.04, r: 0 },
  ], 10);
  let m;
  for (const side of [-1, 1]) {
    m = mark(g); // ears
    ellipsoid(g, 0.11, 0.105, 0.075, 7, 3, C.gumTop, 0, C.gumMid);
    place(g, m, { roll: -side * 0.35, at: [side * 0.25, 0.93, -0.03] });
    m = mark(g); // stubby arms
    ellipsoid(g, 0.1, 0.15, 0.1, 6, 3, C.gumMid, 0, C.gumLow);
    place(g, m, { roll: side * 0.55, pitch: 0.25, at: [side * 0.41, 0.36, 0.06] });
    m = mark(g); // feet
    ellipsoid(g, 0.13, 0.07, 0.16, 7, 3, C.gumFoot);
    place(g, m, { at: [side * 0.17, 0.07, 0.08] });
  }
  // the light jelly core on the belly and two glossy shine streaks (the "see-through" gummy look)
  m = mark(g);
  ellipsoid(g, 0.2, 0.16, 0.05, 8, 3, C.gumCore);
  place(g, m, { pitch: 0.12, at: [0, 0.31, 0.385] });
  m = mark(g);
  ellipsoid(g, 0.04, 0.11, 0.02, 5, 2, C.gumShine);
  place(g, m, { yaw: -0.75, pitch: -0.25, roll: 0.35, at: [Math.sin(-0.75) * 0.33, 0.82, Math.cos(-0.75) * 0.33] });
  m = mark(g);
  ellipsoid(g, 0.03, 0.07, 0.016, 5, 2, C.gumShine);
  place(g, m, { yaw: -0.9, roll: 0.2, at: [Math.sin(-0.9) * 0.41, 0.37, Math.cos(-0.9) * 0.41] });
  candyFace(g, { y: 0.72, r: 0.345, slopeUp: -0.42, eye: 0.36, size: 0.95, browTilt: 0.3, mouthY: 0.6, mouthR: 0.045 });
  return { body: shade(g), feet: null };
}

// ---- 7. Cupcake (medium, slow waddle): a pleated mint-striped paper cup (the skirt is its feet), a muffin top, a pink frosting swirl,
// a cherry with a stem and a few sprinkles; the grumpy face is on the cup ----
function cupcake() {
  const g = geo();
  const pleat = (r) => (th, j) => r * (j % 2 ? 0.95 : 1.0);
  const stripe = (j) => (j % 2 ? C.wrapB : C.wrapA);
  lathe(g, [
    { y: 0.56, r: 0, c: C.sponge }, { y: 0.56, r: pleat(0.46), c: C.wrapRim }, { y: 0.53, r: pleat(0.48), c: stripe },
    { y: 0.05, r: pleat(0.36), c: C.wrapRim }, { y: 0.02, r: pleat(0.33), c: C.wrapRim }, { y: 0.02, r: 0 },
  ], 12);
  // the muffin top (overflows the cup a little) and the frosting swirl in tiers
  lathe(g, [
    { y: 0.7, r: 0, c: C.sponge }, { y: 0.7, r: 0.42, c: C.sponge }, { y: 0.64, r: 0.52, c: C.sponge }, { y: 0.56, r: 0.5, c: C.spongeDark },
    { y: 0.53, r: 0.44, c: C.spongeDark }, { y: 0.53, r: 0 },
  ], 10);
  lathe(g, [
    { y: 1.04, r: 0, c: C.frostTip }, { y: 0.97, r: 0.13, c: C.frost }, { y: 0.91, r: 0.22, c: C.frostDark },
    { y: 0.88, r: 0.3, c: C.frost }, { y: 0.81, r: 0.33, c: C.frostDark }, { y: 0.77, r: 0.4, c: C.frost }, { y: 0.69, r: 0.46, c: C.frostDark },
    { y: 0.66, r: 0.4, c: C.frostDark }, { y: 0.66, r: 0 },
  ], 10, 0.26);
  // the cherry with a shine and a bent stem
  let m = mark(g);
  ellipsoid(g, 0.11, 0.1, 0.11, 7, 4, C.cherry);
  place(g, m, { at: [0.02, 1.11, 0] });
  m = mark(g);
  ellipsoid(g, 0.03, 0.035, 0.015, 5, 2, C.cherryShine);
  place(g, m, { yaw: -0.5, at: [-0.04, 1.15, 0.1] });
  m = mark(g);
  box(g, 0.025, 0.16, 0.025, C.stem);
  place(g, m, { roll: -0.45, at: [0.06, 1.25, 0] });
  // sprinkles lying on the frosting
  [[0.7, 0.86, 0.31, 0.6], [2.2, 0.8, 0.36, -0.5], [-1.1, 0.8, 0.36, 1.1], [-2.6, 0.9, 0.26, -0.9]].forEach(([th, y, r, rot], k) => {
    const q = mark(g);
    box(g, 0.075, 0.022, 0.022, C.sprinkle[k % C.sprinkle.length]);
    place(g, q, { yaw: th + rot, pitch: -0.5, at: [Math.sin(th) * r, y, Math.cos(th) * r] });
  });
  candyFace(g, { y: 0.32, r: 0.43, slope: 0.25, eye: 0.33, size: 1.05, browTilt: 0.3, mouthY: 0.18, mouthR: 0.05 });
  return { body: shade(g), feet: null };
}

// ---- 8. Candy corn (small hopper): a white-tipped, orange-and-yellow candy-corn kernel (flattened front to back) with tiny arms and feet ----
function candycorn() {
  const g = geo();
  const k = 0.78; // front-back depth vs width
  const ring = (y, r, c) => ({ y, rx: r, rz: r * k, c });
  lathe(g, [
    ring(1.0, 0, C.cornTip), ring(0.98, 0.07, C.cornTip), ring(0.88, 0.15, C.cornTip), ring(0.75, 0.215, C.cornMid),
    ring(0.55, 0.3, C.cornMid), ring(0.4, 0.345, C.cornMidDark), ring(0.38, 0.35, C.cornBase), ring(0.2, 0.38, C.cornBase),
    ring(0.09, 0.35, C.cornBaseDark), ring(0.04, 0.24, C.cornBaseDark), ring(0.03, 0, C.cornBaseDark),
  ], 10);
  for (const side of [-1, 1]) {
    let m = mark(g); // nub arms
    ellipsoid(g, 0.07, 0.11, 0.07, 6, 3, C.cornMid, 0, C.cornMidDark);
    place(g, m, { roll: side * 0.7, at: [side * 0.34, 0.45, 0.02] });
    m = mark(g); // tiny feet
    ellipsoid(g, 0.1, 0.06, 0.13, 6, 3, C.cornFoot);
    place(g, m, { at: [side * 0.15, 0.05, 0.07] });
  }
  candyFace(g, { y: 0.57, r: 0.295, rz: 0.295 * k, slope: -0.3, eye: 0.38, size: 0.88, browTilt: 0.34, mouthY: 0.46, mouthR: 0.042 });
  return { body: shade(g), feet: null };
}

const BUILDERS = { mushroom, sprout, stump };
const SNOW_BUILDERS = { puff, frost };
const DESSERT_BUILDERS = { gummy, cupcake, candycorn }; // T149
export const ENEMY_LOOKS = Object.keys(BUILDERS);
export const SNOW_LOOKS = Object.keys(SNOW_BUILDERS); // T119
export const DESSERT_LOOKS = Object.keys(DESSERT_BUILDERS); // T149: Dessert Town spokes 1-5

export function buildKind(kind, theme) {
  return (BUILDERS[kind] || SNOW_BUILDERS[kind] || DESSERT_BUILDERS[kind] || mushroom)(theme);
}

// Triangle count of one enemy of this kind (body + 2 feet + leaf; the dessert looks are one body).
export function triangleCount(kind, theme) {
  const k = buildKind(kind, theme);
  return (k.body.p.length + (k.feet ? 2 * k.feet.p.length : 0) + (k.leaf ? k.leaf.p.length : 0)) / 9;
}
