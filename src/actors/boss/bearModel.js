// T62: the skull-helmet bear boss, as pure geometry (no Babylon, no DOM: Node tests and the glb exporter use it too).
//
//   buildBear(opts?) -> { parts: [{ name, pivot:[x,y,z], positions, colors }], tris }
//     positions: flat, non-indexed triangles in metres, local to the part's pivot (x y z per vertex).
//     colors: one RGBA per vertex, the same for the 3 vertices of a face (flat colour blocking from BEAR_COLORS).
//     Parts: body, head, jaw, armL, armR, legL, legR, tail, skirt (pivot at the joint: shoulder, hip, neck, jaw hinge).
//   opts.pass (1..5, default 5) builds the model as it was after that review pass (dev renders only).
//
// World of the model: metres, y up, +z is forward (the bear faces +Z), the root is at (0,0,0) on the ground between the
// soles of the hind feet. The bear is left-right symmetric: armR / legR are on +x and armL / legL are their mirror images.
// Winding: every face is counter-clockwise seen from outside (right-handed cross product points out), like glTF. The
// Babylon mesh (bear.js) swaps two indices per face because Babylon is left-handed.
//
// Look: early-2000s low poly. Big crisp facets, flat colour per face. The "light" is baked in: fur faces take one of
// three browns, bone one of two, by the angle of the face (and a little hash jitter so the facets read).

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];

export const BEAR_COLORS = {
  furLight: "#a8734c", fur: "#87593c", furDark: "#5d3b29",
  bone: "#eee5cd", boneShade: "#cbbf9f",
  eye: "#ff2a1c", mouth: "#3a1517", nose: "#1c1a1b", fang: "#fffaee",
  leaf: "#628f35", leafDark: "#405f26", belt: "#6b5230",
  claw: "#2a2a2f", earInner: "#c58a63", pad: "#413d40", scar: "#dcaf80",
};
export const BEAR_HEIGHT = 3.4; // nominal: the top of the head including the ears (about 3x Mikoy; test: 3.3 to 3.8 m)

// ---- tiny vector helpers ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const comb = (a, s, b, t) => [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];

// ---- baked "light": colour keys by face angle ----
const LDIR = norm([0, 0.55, 0.83]); // from above and in front (x = 0 keeps the colours left-right symmetric)
const jitter = (c) => { // 0..5, the same for a face and its mirror image (|x|)
  let h = (Math.round(Math.abs(c[0]) * 40) * 73856093) ^ (Math.round(c[1] * 40) * 19349663) ^ (Math.round(c[2] * 40) * 83492791);
  h = (h ^ (h >>> 13)) >>> 0;
  return h % 6;
};
function level3(n, c) { // 0 dark .. 2 light
  const s = dot(n, LDIR);
  let l = s > 0.45 ? 2 : s > -0.4 ? 1 : 0;
  const j = jitter(c);
  if (j === 0 && l > 0) l--; else if (j === 1 && l < 2) l++;
  return l;
}
const furKey = (n, c) => ["furDark", "fur", "furLight"][level3(n, c)];
const boneKey = (n, c) => (level3(n, c) >= 1 ? "bone" : "boneShade");

// ---- building blocks ----
const ctx = { pass: 5 };

function makePart(name, pivot) { return { name, pivot, tris: [] }; }

// Adds a triangle. `ref` is a point inside the solid: the face is turned so that its normal points away from it.
// spec: a palette key, or (n, centre, info) -> key.
function emit(part, a, b, c, spec, ref, info = {}) {
  let n = cross(sub(b, a), sub(c, a));
  const l = len(n);
  if (l < 1e-9) return;
  n = mul(n, 1 / l);
  const cen = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  if (ref && dot(n, sub(cen, ref)) < 0) { const t = b; b = c; c = t; n = mul(n, -1); }
  let key = typeof spec === "function" ? spec(n, cen, info) : spec;
  if (ctx.pass < 2) key = furKey(n, cen); // pass 1 is a clay render: no colour blocking yet
  part.tris.push({ a, b, c, key });
}

// Rings: { pts, c } (c = the ring's centre, used to turn faces outwards).
function ringH(N, cx, cy, cz, rx, rzF, rzB, m = null) { // horizontal ring, vertex 0 at the front (+z), symmetric about x = 0
  const pts = [];
  for (let k = 0; k < N; k++) {
    const th = (2 * Math.PI * k) / N, s = Math.sin(th), co = Math.cos(th), f = m ? m(k, N) : 1;
    pts.push([cx + rx * s * f, cy, cz + (co >= 0 ? rzF : rzB) * co * f]);
  }
  return { pts, c: [cx, cy, cz] };
}
function ringY(N, cx, cy, cz, rx, ryT, ryB) { // ring in the xy plane, vertex 0 at the top, symmetric about x = 0
  const pts = [];
  for (let k = 0; k < N; k++) {
    const th = (2 * Math.PI * k) / N, s = Math.sin(th), co = Math.cos(th);
    pts.push([cx + rx * s, cy + (co >= 0 ? ryT : ryB) * co, cz]);
  }
  return { pts, c: [cx, cy, cz] };
}
function ringA(N, centre, axis, r1, r2, hint = [0, 1, 0]) { // ring around any axis; u = hint x axis, v = axis x u
  const w = norm(axis), u = norm(cross(hint, w)), v = cross(w, u);
  const pts = [];
  for (let k = 0; k < N; k++) {
    const th = (2 * Math.PI * k) / N;
    pts.push(add(centre, add(mul(u, r1 * Math.cos(th)), mul(v, r2 * Math.sin(th)))));
  }
  return { pts, c: centre, u, v, w };
}

// Skins a list of rings with quads (2 triangles each). The diagonal flips at the half way point so that a left-right
// symmetric ring gives a symmetric skin. caps: "start" / "end" / "both" close the ends with a fan (capSpec colour).
function loft(part, rings, spec, caps = "", capSpec = spec) {
  const N = rings[0].pts.length;
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1], ref = mid(A.c, B.c);
    for (let j = 0; j < N; j++) {
      const j2 = (j + 1) % N, info = { i, j };
      const a = A.pts[j], b = A.pts[j2], c = B.pts[j2], d = B.pts[j];
      if (j < N / 2) { emit(part, a, b, c, spec, ref, info); emit(part, a, c, d, spec, ref, info); }
      else { emit(part, a, b, d, spec, ref, info); emit(part, b, c, d, spec, ref, info); }
    }
  }
  const fan = (R, ref) => { for (let j = 0; j < N; j++) emit(part, R.c, R.pts[j], R.pts[(j + 1) % N], capSpec, ref, { cap: true }); };
  if (caps === "start" || caps === "both") fan(rings[0], rings[1].c);
  if (caps === "end" || caps === "both") fan(rings[rings.length - 1], rings[rings.length - 2].c);
}
// Same loft, ending in a single point (apex).
function loftApex(part, rings, apex, spec) {
  loft(part, rings, spec);
  const R = rings[rings.length - 1], N = R.pts.length, ref = mid(rings[0].c, R.c);
  for (let j = 0; j < N; j++) emit(part, R.pts[j], R.pts[(j + 1) % N], apex, spec, ref, { cap: true });
}

// Centre, outward normal and in-plane axis of the loft quad (band i, side j) of a ring list.
function faceOf(rings, i, j) {
  const A = rings[i], B = rings[i + 1], N = A.pts.length, j2 = (j + 1) % N;
  const q = [A.pts[j], A.pts[j2], B.pts[j2], B.pts[j]];
  const c = mul(add(add(q[0], q[1]), add(q[2], q[3])), 0.25);
  let n = norm(add(cross(sub(q[1], q[0]), sub(q[2], q[0])), cross(sub(q[2], q[0]), sub(q[3], q[0]))));
  if (dot(n, sub(c, mid(A.c, B.c))) < 0) n = mul(n, -1);
  const u = norm(sub(mid(B.pts[j], B.pts[j2]), mid(A.pts[j], A.pts[j2]))); // along the band (toward the next ring)
  return { c, n, u };
}

// A flat polygon lying on a surface: centre c, outward normal n, axis u, half sizes (hu along u, hv across), rotated by
// `ang` in the plane, lifted `off` metres off the surface. sides 4 = rectangle, 6 = hexagon (fan).
function patch(part, c, n, u, hu, hv, off, key, ang = 0, sides = 4) {
  const v0 = cross(n, u);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const U = add(mul(u, ca), mul(v0, sa)), V = add(mul(u, -sa), mul(v0, ca));
  const base = add(c, mul(n, off));
  const pts = [];
  for (let k = 0; k < sides; k++) {
    const th = sides === 4 ? Math.PI / 4 + (Math.PI / 2) * k : (2 * Math.PI * k) / sides;
    const r = sides === 4 ? Math.SQRT2 : 1;
    pts.push(add(base, add(mul(U, hu * r * Math.cos(th)), mul(V, hv * r * Math.sin(th)))));
  }
  const ref = sub(base, n);
  for (let k = 1; k < sides - 1; k++) emit(part, pts[0], pts[k], pts[k + 1], key, ref, { patch: true });
}

// A spike (claw / tooth): a pyramid with `sides` sides standing on `base` and pointing along `dir`.
function spike(part, base, dir, up, w, length, sides, key) {
  const d = norm(dir), s = norm(cross(up, d)), u = norm(cross(d, s));
  const tip = add(base, mul(d, length));
  const pts = [];
  for (let k = 0; k < sides; k++) {
    const th = (2 * Math.PI * k) / sides;
    pts.push(add(base, add(mul(s, w * Math.cos(th)), mul(u, w * Math.sin(th)))));
  }
  for (let k = 0; k < sides; k++) emit(part, pts[k], pts[(k + 1) % sides], tip, key, base, { spike: true });
}

// Mirror a list of triangles across x = 0 (x -> -x, winding reversed so faces still point out).
const mirrorTris = (tris) => tris.map((t) => ({ a: [-t.a[0], t.a[1], t.a[2]], b: [-t.c[0], t.c[1], t.c[2]], c: [-t.b[0], t.b[1], t.b[2]], key: t.key }));
const mirrorPoint = (p) => [-p[0], p[1], p[2]];

// ---- the bear ----
export function buildBear(opts = {}) {
  const pass = opts.pass || 5;
  ctx.pass = pass;

  const lerpRow = (rows, key, t) => { // rows: arrays whose [key] is the position; linear interpolation of the rest
    for (let i = 0; i < rows.length - 1; i++) {
      const a0 = rows[i], b0 = rows[i + 1];
      if (t >= a0[key] && t <= b0[key]) { const u = (t - a0[key]) / (b0[key] - a0[key] || 1); return a0.map((v, k) => v + (b0[k] - v) * u); }
    }
    return rows[rows.length - 1];
  };
  const upDir = (d) => (Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
  // a faceted fur tuft: a small spike, coloured by its facing like the fur
  const tuft = (part, base, dir, w, length, sides = 3) => spike(part, base, dir, upDir(norm(dir)), w, length, sides, (n, c) => furKey(n, c));
  // a finger or toe: three rings (base, knuckle bump, tip) closed by a tip fan, with its own dark claw
  const digit = (part, base, dir, r, length, clawLen) => {
    const d = norm(dir), hint = upDir(d);
    const rings = [[0, 1], [0.32, 1.2], [0.68, 0.98]].map(([t, k]) => ringA(6, add(base, mul(d, length * t)), d, r * k, r * k * 0.9, hint));
    loftApex(part, rings, add(base, mul(d, length)), (n, c) => furKey(n, c));
    spike(part, add(base, mul(d, length * 0.92)), add(d, [0, -0.4, 0]), upDir(d), r * 0.6, clawLen, 3, "claw");
  };

  // ===== body: hunched torso with pecs, a round belly and a trapezius hump behind the head =====
  const body = makePart("body", [0, 1.5, 0]);
  const pec = (k, N) => (k === 2 || k === N - 2 ? 1.1 : k === 3 || k === N - 3 ? 1.05 : 1);
  const T = [
    ringH(20, 0, 1.08, -0.02, 0.66, 0.46, 0.44),
    ringH(20, 0, 1.36, 0.0, 0.74, 0.54, 0.48),
    ringH(20, 0, 1.62, 0.06, 0.8, 0.64, 0.5),
    ringH(20, 0, 1.9, 0.12, 0.84, 0.72, 0.54),
    ringH(20, 0, 2.15, 0.22, 0.96, 0.74, 0.56, pec),
    ringH(20, 0, 2.38, 0.24, 1.02, 0.7, 0.6, pec),
    ringH(20, 0, 2.58, 0.2, 1.0, 0.56, 0.68),
    ringH(20, 0, 2.74, 0.22, 0.86, 0.46, 0.72),
    ringH(20, 0, 2.86, 0.3, 0.6, 0.4, 0.56),
  ];
  loft(body, T, (n, c) => furKey(n, c), "both");
  for (const [x, y, z, dx, dy, dz] of [[0.2, 2.66, -0.48, 0.2, 0.7, -0.6], [0.5, 2.6, -0.4, 0.5, 0.6, -0.5], [0.34, 2.3, -0.38, 0.3, 0.2, -1]]) {
    for (const sx of [-1, 1]) tuft(body, [sx * x, y, z], [sx * dx, dy, dz], 0.07, 0.2, 4); // fur tufts on the hump and back
  }

  // ===== legs (built on +x, mirrored for the left): thigh, knee, calf bulge, ankle; a sole block; four toes =====
  const legR = makePart("legR", [0.4, 1.17, 0]);
  const L = [
    ringH(12, 0.4, 1.17, -0.02, 0.4, 0.42, 0.42),
    ringH(12, 0.43, 1.0, 0.0, 0.44, 0.46, 0.43),
    ringH(12, 0.43, 0.82, 0.02, 0.45, 0.47, 0.43),
    ringH(12, 0.43, 0.62, 0.06, 0.38, 0.4, 0.38),
    ringH(12, 0.43, 0.42, 0.04, 0.36, 0.38, 0.42),
    ringH(12, 0.43, 0.26, 0.0, 0.29, 0.3, 0.3),
  ];
  loft(legR, L, (n, c) => furKey(n, c));
  const fy = (ry) => 0.02 + 0.866 * ry; // keep every foot ring's flat bottom at y = 0.02
  const F = [
    ringA(8, [0.43, fy(0.17), -0.42], [0, 0, 1], 0.23, 0.17),
    ringA(8, [0.43, fy(0.15), -0.1], [0, 0, 1], 0.34, 0.15),
    ringA(8, [0.43, fy(0.11), 0.14], [0, 0, 1], 0.35, 0.11),
    ringA(8, [0.43, fy(0.09), 0.27], [0, 0, 1], 0.3, 0.09),
  ];
  loft(legR, F, (n, c) => furKey(n, c), "both");
  const TOE_X = [-0.21, -0.07, 0.07, 0.21];
  for (const dx of TOE_X) digit(legR, [0.43 + dx, 0.095, 0.26], [dx * 0.35, -0.08, 1], 0.075, 0.2, 0.17);

  // ===== arms (on +x): deltoid, biceps, elbow, forearm bulge, wrist, palm, four fingers =====
  const armR = makePart("armR", [0.9, 2.4, 0.2]);
  const S = [0.9, 2.4, 0.2];
  const armDir = norm([0.5, -0.8, 0.36]);
  const armAt = (t) => add(S, mul(armDir, t));
  const AR = [[-0.15, 0.42, 0.4], [0.1, 0.5, 0.46], [0.38, 0.46, 0.43], [0.65, 0.46, 0.44], [0.95, 0.38, 0.36], [1.12, 0.38, 0.35], [1.3, 0.32, 0.28], [1.45, 0.24, 0.21], [1.58, 0.34, 0.28], [1.7, 0.34, 0.24]];
  const A = AR.map(([t, a, b]) => ringA(12, armAt(t), armDir, a, b, [0, 0, 1]));
  loft(armR, A, (n, c) => furKey(n, c), "end");
  const palmC = armAt(1.7), palmU = A[9].u, palmV = A[9].v;
  for (const o of [-0.225, -0.075, 0.075, 0.225]) digit(armR, add(palmC, mul(palmU, o)), add(add(armDir, [0, -0.2, 0.1]), mul(palmU, o * 0.8)), 0.075, 0.2, 0.17);
  // fur tufts on the shoulder top and the back of the forearm
  for (const [t, o] of [[0.0, 0.3], [0.1, 0.0], [0.05, -0.3]]) tuft(armR, add(armAt(t), add(mul(A[1].v, 0.46), mul(A[1].u, o))), add(mul(A[1].v, 0.8), [0, 0.5, -0.2]), 0.07, 0.2);
  for (const t of [0.95, 1.12, 1.28]) tuft(armR, add(armAt(t), mul(A[5].u, 0.34)), add(mul(A[5].u, 0.8), mul(armDir, -0.3)), 0.06, 0.18);

  // ===== tail: a stubby wedge with a few tufts =====
  const tail = makePart("tail", [0, 1.1, -0.46]);
  const tdir = norm([0, 0.3, -1]);
  const tc = (t) => add([0, 1.1, -0.46], mul(tdir, t));
  loftApex(tail, [ringA(6, tc(-0.05), tdir, 0.19, 0.17), ringA(6, tc(0.07), tdir, 0.2, 0.18), ringA(6, tc(0.18), tdir, 0.14, 0.12)], tc(0.3), (n, c) => furKey(n, c));
  for (const sx of [-1, 1]) tuft(tail, add(tc(0.08), [sx * 0.15, 0.04, 0]), [sx * 0.8, 0.3, -0.4], 0.05, 0.14, 4);
  tuft(tail, add(tc(0.1), [0, 0.15, 0]), [0, 1, -0.3], 0.05, 0.14, 4);

  // ===== head: fur head under the skull (nape, cheeks), skull helmet, ears, jaw, teeth =====
  const head = makePart("head", [0, 2.85, -0.1]);
  const H = [
    ringY(12, 0, 2.95, -0.42, 0.44, 0.3, 0.3),
    ringY(12, 0, 2.97, -0.1, 0.48, 0.27, 0.31),
    ringY(12, 0, 2.95, 0.2, 0.47, 0.24, 0.32),
    ringY(12, 0, 2.88, 0.45, 0.4, 0.16, 0.28),
    ringY(12, 0, 2.82, 0.62, 0.28, 0.1, 0.22),
  ];
  loft(head, H, (n, c) => furKey(n, c), "start");
  const jaw = makePart("jaw", [0, 2.68, 0.17]);
  for (const sx of [-1, 1]) for (const [x, y, z] of [[0.4, 2.7, 0.15], [0.36, 2.66, 0.32], [0.3, 2.62, 0.5]]) tuft(head, [sx * x, y, z], [sx * 0.5, -1, 0.1], 0.06, 0.2, 4); // cheek tufts under the skull rim

  const SKP = [ // [cy, z, rx, ryT, ryB]: cranium, cheekbones (widest), brow ridge, eyes, bridge, muzzle, nose
    [2.97, -0.2, 0.26, 0.26, 0.2], [3.0, -0.05, 0.38, 0.37, 0.29], [3.0, 0.12, 0.5, 0.4, 0.31], [3.0, 0.28, 0.56, 0.4, 0.32], [2.98, 0.42, 0.5, 0.42, 0.3],
    [2.93, 0.54, 0.42, 0.38, 0.29], [2.86, 0.66, 0.37, 0.3, 0.26], [2.8, 0.78, 0.33, 0.27, 0.22], [2.77, 0.88, 0.3, 0.22, 0.18], [2.76, 0.97, 0.19, 0.12, 0.1],
  ];
  const SK = SKP.map(([cy, z, rx, a, b]) => ringY(20, 0, cy, z, rx, a, b));
  const under = (z, x) => { const r = lerpRow(SKP.map((q) => [q[1], q[0], q[2], q[3], q[4]]), 0, z); return r[1] - r[4] * Math.sqrt(Math.max(0, 1 - (x / r[2]) ** 2)) + 0.05; };
  loft(head, SK, (n, c) => (n[1] < -0.35 && c[2] > 0.5 ? "mouth" : boneKey(n, c)), "both", (n, c) => (c[2] > 0.9 ? "nose" : boneKey(n, c)));
  { // ears: rounded domes behind the skull's rear edge with an inner cup facing forward
    const earDir = norm([0.55, 0.8, -0.15]);
    const earAt = (t) => add([0.5, 3.29, -0.3], mul(earDir, t));
    const ear = [-0.03, 0.03, 0.08, 0.12].map((t, i) => ringA(10, earAt(t), earDir, [0.19, 0.19, 0.17, 0.12][i], [0.19, 0.19, 0.17, 0.12][i], [0, 0, 1]));
    const earT = makePart("ear", [0, 0, 0]);
    loftApex(earT, ear, earAt(0.16), (n, c) => furKey(n, c));
    const fr = norm(sub([0, 0, 1], mul(earDir, earDir[2])));
    patch(earT, add(earAt(0.04), mul(fr, 0.19)), fr, norm(cross(fr, earDir)), 0.1, 0.1, 0.0, "earInner", 0, 10);
    head.tris.push(...earT.tris, ...mirrorTris(earT.tris));
  }
  // lower jaw: hinged at the back of the cheeks, hanging open about 28 degrees; a dark inner mouth, its own teeth
  const ang = (28 * Math.PI) / 180, jd = [0, -Math.sin(ang), Math.cos(ang)];
  const jh = [0, 2.68, 0.17];
  const JR = [[0, 0.36, 0.22], [0.2, 0.37, 0.21], [0.4, 0.34, 0.19], [0.58, 0.29, 0.16], [0.72, 0.22, 0.13]];
  const J = JR.map(([t, a, b]) => ringA(10, add(jh, mul(jd, t)), jd, a, b));
  loft(jaw, J, (n, c) => (n[1] > 0.4 ? "mouth" : furKey(n, c)), "end", "furDark");
  const jtop = (t, x) => { const r = lerpRow(JR, 0, t); return add(add(add(jh, mul(jd, t)), mul(J[0].v, r[2] * 0.85)), [x, 0, 0]); };
  const jup = norm([0, 1, 0.2]);
  for (const x of [-0.1, 0.1]) spike(jaw, jtop(0.5, x), jup, [0, 0, 1], 0.05, 0.3, 4, "fang"); // lower fangs
  for (const x of [-0.075, -0.025, 0.025, 0.075]) spike(jaw, jtop(0.62, x), jup, [0, 0, 1], 0.026, 0.09, 4, "fang"); // lower incisors
  for (const x of [-0.1, 0.1]) spike(jaw, jtop(0.28, x), jup, [0, 0, 1], 0.03, 0.1, 4, "fang"); // lower cheek teeth
  // upper teeth row: four big fangs' worth of canines, incisors and cheek teeth (bases hide inside the skull)
  const dn = [0, -1, 0.1];
  for (const x of [-0.17, 0.17]) spike(head, [x, under(0.7, x), 0.7], dn, [0, 0, 1], 0.07, 0.52, 4, "fang");
  for (const x of [-0.045, 0.045, -0.1, 0.1]) spike(head, [x, under(0.9, x), 0.9], dn, [0, 0, 1], 0.03, 0.1, 4, "fang");
  for (const [x, z] of [[-0.22, 0.52], [0.22, 0.52], [-0.2, 0.6], [0.2, 0.6]]) spike(head, [x, under(z, x), z], dn, [0, 0, 1], 0.035, 0.1, 4, "fang");
  { // eye sockets: a dark hexagon on the front-top of the skull with a glowing red diamond; nostrils on the nose
    const f = faceOf(SK, 4, 4);
    const eyeT = makePart("eye", [0, 0, 0]);
    patch(eyeT, f.c, f.n, f.u, 0.13, 0.12, 0.014, "mouth", 0.2, 6);
    patch(eyeT, f.c, f.n, f.u, 0.085, 0.07, 0.028, "eye", 0.2, 4);
    const nf = faceOf(SK, 8, 1);
    patch(eyeT, nf.c, nf.n, nf.u, 0.04, 0.03, 0.006, "pad", 0, 6);
    head.tris.push(...eyeT.tris, ...mirrorTris(eyeT.tris));
  }

  // ===== leaf skirt (belt of two rows + 12 folded blades, 6 triangles each) =====
  const skirt = makePart("skirt", [0, 1.5, 0]);
  {
    const NL = 12;
    const ringPt = (phi, s, y) => [0.82 * s * Math.sin(phi), y, (Math.cos(phi) >= 0 ? 0.6 : 0.54) * s * Math.cos(phi)];
    const rows = [[1.4, 1.0], [1.35, 1.05], [1.3, 1.0]];
    for (let r = 0; r < 2; r++) for (let k = 0; k < NL; k++) { // belt: a rolled band, two rows of quads
      const p0 = (2 * Math.PI * k) / NL, p1 = (2 * Math.PI * (k + 1)) / NL;
      const a = ringPt(p0, rows[r][1], rows[r][0]), b = ringPt(p1, rows[r][1], rows[r][0]), c = ringPt(p1, rows[r + 1][1], rows[r + 1][0]), d = ringPt(p0, rows[r + 1][1], rows[r + 1][0]);
      const ref = [0, 1.35, 0];
      if (k < NL / 2) { emit(skirt, a, b, c, "belt", ref); emit(skirt, a, c, d, "belt", ref); }
      else { emit(skirt, a, b, d, "belt", ref); emit(skirt, b, c, d, "belt", ref); }
    }
    for (let k = 0; k < NL; k++) { // one ring of broad leaf blades with a centre fold and a slight outward curl at the tip
      const phi = (2 * Math.PI * k) / NL, w = (18 * Math.PI) / 180, s = 1.06 + (k % 2) * 0.06;
      const tipY = 0.6 + 0.2 * (1 - Math.abs(Math.cos(phi)) ** 2);
      const A0 = ringPt(phi - 0.26, s, 1.31), B0 = ringPt(phi + 0.26, s, 1.31), Ct = ringPt(phi, s + 0.02, 1.31);
      const Ml = ringPt(phi - w, s + 0.2, 1.0), Mr = ringPt(phi + w, s + 0.2, 1.0), Cm = ringPt(phi, s + 0.27, 1.0);
      const Tp = ringPt(phi, s + 0.4, tipY + 0.02);
      const ref = [0, 1.0, 0];
      const key = (n, c) => ((k % 2 === 0) === (dot(n, LDIR) > -0.2) ? "leaf" : "leafDark");
      emit(skirt, A0, Ml, Cm, key, ref); emit(skirt, A0, Cm, Ct, key, ref); emit(skirt, Ct, Cm, B0, key, ref); emit(skirt, B0, Cm, Mr, key, ref);
      emit(skirt, Ml, Tp, Cm, key, ref); emit(skirt, Cm, Tp, Mr, key, ref);
    }
  }

  // ===== paw pads and scars =====
  for (const dx of [0, ...TOE_X]) { // heel pad (dx = 0) and one toe pad under each toe
    if (dx === 0) patch(legR, [0.43, 0.004, -0.2], [0, -1, 0], [1, 0, 0], 0.17, 0.16, 0, "pad", 0, 8);
    else patch(legR, [0.43 + dx, 0.004, 0.3], [0, -1, 0], [1, 0, 0], 0.045, 0.08, 0, "pad", 0, 4);
  }
  patch(legR, [0.43, 0.004, 0.1], [0, -1, 0], [1, 0, 0], 0.13, 0.05, 0, "pad", 0, 4); // ball pad
  { // palm pad on the inner face of the hand
    const inward = norm([-1, 0.1, 0.3]);
    patch(armR, add(palmC, add(mul(armDir, -0.04), mul(inward, 0.25))), inward, armDir, 0.12, 0.14, 0, "pad", 0, 6);
  }
  const scarOn = (part, rings, i, j, ang, hu, hv) => {
    const f = faceOf(rings, i, j);
    const t = makePart("tmp", [0, 0, 0]);
    patch(t, f.c, f.n, f.u, hu, hv, 0.02, "scar", ang, 4);
    part.tris.push(...t.tris, ...mirrorTris(t.tris));
  };
  scarOn(body, T, 4, 2, 0.7, 0.24, 0.025);
  scarOn(body, T, 3, 2, 0.55, 0.2, 0.022);
  scarOn(body, T, 5, 8, -0.6, 0.24, 0.025);
  scarOn(body, T, 4, 8, 0.6, 0.2, 0.022);
  {
    const fa = faceOf(A, 2, 0);
    const ta = makePart("tmp", [0, 0, 0]);
    patch(ta, fa.c, fa.n, fa.u, 0.2, 0.025, 0.02, "scar", 0.35, 4);
    armR.tris.push(...ta.tris);
  }

  // the head is thrust forward of the hunched shoulders
  const HEAD_FWD = [0, -0.04, 0.34];
  for (const p of [head, jaw]) {
    p.pivot = add(p.pivot, HEAD_FWD);
    p.tris = p.tris.map((t) => ({ a: add(t.a, HEAD_FWD), b: add(t.b, HEAD_FWD), c: add(t.c, HEAD_FWD), key: t.key }));
  }

  // ===== assemble: mirror the +x limbs, make positions local to each pivot =====
  const armL = makePart("armL", mirrorPoint(armR.pivot));
  armL.tris = mirrorTris(armR.tris);
  const legL = makePart("legL", mirrorPoint(legR.pivot));
  legL.tris = mirrorTris(legR.tris);

  const order = [body, head, jaw, armL, armR, legL, legR, tail];
  order.push(skirt);
  const parts = order.filter((p) => p.tris.length > 0).map((p) => {
    const positions = [], colors = [];
    for (const t of p.tris) {
      for (const v of [t.a, t.b, t.c]) { positions.push(v[0] - p.pivot[0], v[1] - p.pivot[1], v[2] - p.pivot[2]); colors.push(...hex(BEAR_COLORS[t.key])); }
    }
    return { name: p.name, pivot: p.pivot, positions: new Float32Array(positions), colors: new Float32Array(colors) };
  });
  return { parts, tris: parts.reduce((s, p) => s + p.positions.length / 9, 0) };
}

// The model as a flat list of faces in world space (pivot added back): handy for tests and the exporter checks.
export function bearFaces(model) {
  const faces = [];
  for (const p of model.parts) {
    for (let f = 0; f < p.positions.length / 9; f++) {
      const v = [];
      for (let k = 0; k < 3; k++) v.push([p.positions[f * 9 + k * 3] + p.pivot[0], p.positions[f * 9 + k * 3 + 1] + p.pivot[1], p.positions[f * 9 + k * 3 + 2] + p.pivot[2]]);
      faces.push({ part: p.name, v, color: Array.from(p.colors.slice(f * 12, f * 12 + 4)) });
    }
  }
  return faces;
}
