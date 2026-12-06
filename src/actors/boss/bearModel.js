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
function ringH(N, cx, cy, cz, rx, rzF, rzB) { // horizontal ring, vertex 0 at the front (+z), symmetric about x = 0
  const pts = [];
  for (let k = 0; k < N; k++) {
    const th = (2 * Math.PI * k) / N, s = Math.sin(th), co = Math.cos(th);
    pts.push([cx + rx * s, cy, cz + (co >= 0 ? rzF : rzB) * co]);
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

  // ===== Pass 1: base mass =====
  // --- body: hunched torso, a heavy barrel that leans forward with a hump of back behind the shoulders ---
  const body = makePart("body", [0, 1.5, 0]);
  const T = [
    ringH(12, 0, 1.08, -0.02, 0.66, 0.46, 0.44),
    ringH(12, 0, 1.36, 0.0, 0.74, 0.54, 0.48),
    ringH(12, 0, 1.78, 0.1, 0.84, 0.7, 0.54),
    ringH(12, 0, 2.15, 0.22, 0.98, 0.72, 0.56),
    ringH(12, 0, 2.5, 0.2, 0.98, 0.54, 0.66),
    ringH(12, 0, 2.78, 0.3, 0.7, 0.42, 0.56),
  ];
  loft(body, T, (n, c) => furKey(n, c), "both");

  // --- legs (built on +x, mirrored for the left): thick short hex legs and a wide flat foot ---
  const legR = makePart("legR", [0.4, 1.17, 0]);
  const L = [
    ringH(8, 0.4, 1.17, -0.02, 0.4, 0.42, 0.42),
    ringH(8, 0.43, 0.86, 0.0, 0.42, 0.44, 0.42),
    ringH(8, 0.43, 0.5, 0.06, 0.36, 0.38, 0.36),
    ringH(8, 0.43, 0.26, 0.0, 0.3, 0.31, 0.31),
  ];
  loft(legR, L, (n, c) => furKey(n, c));
  const fy = (ry) => 0.02 + 0.866 * ry; // keep every foot ring's flat bottom at y = 0.02
  const F = [
    ringA(8, [0.43, fy(0.17), -0.42], [0, 0, 1], 0.23, 0.17),
    ringA(8, [0.43, fy(0.15), -0.1], [0, 0, 1], 0.34, 0.15),
    ringA(8, [0.43, fy(0.1), 0.22], [0, 0, 1], 0.34, 0.1),
    ringA(8, [0.43, fy(0.07), 0.32], [0, 0, 1], 0.26, 0.07),
  ];
  loft(legR, F, (n, c) => furKey(n, c), "both");

  // --- arms (on +x): A-pose, 35 degrees out and swung forward, ending in a big hand ---
  const armR = makePart("armR", [0.9, 2.4, 0.2]);
  const S = [0.9, 2.4, 0.2];
  const armDir = norm([0.5, -0.8, 0.36]);
  const armAt = (t) => add(S, mul(armDir, t));
  const A = [[-0.15, 0.4], [0.2, 0.44], [0.68, 0.41], [1.12, 0.34], [1.38, 0.26], [1.55, 0.33], [1.7, 0.2]].map(([t, r]) => ringA(8, armAt(t), armDir, r, r * 0.92, [0, 0, 1]));
  loft(armR, A, (n, c) => furKey(n, c), "end");

  // --- tail: a stubby wedge peeking out behind ---
  const tail = makePart("tail", [0, 1.1, -0.46]);
  const tdir = norm([0, 0.3, -1]);
  const tc = (t) => add([0, 1.1, -0.46], mul(tdir, t));
  loftApex(tail, [ringA(6, tc(-0.05), tdir, 0.19, 0.17), ringA(6, tc(0.12), tdir, 0.16, 0.14)], tc(0.3), (n, c) => furKey(n, c));

  // --- head: the furry head under the skull (nape, cheeks and chin), the ears and jaw come in pass 2 ---
  const head = makePart("head", [0, 2.85, -0.1]);
  const H = [
    ringY(8, 0, 2.95, -0.42, 0.44, 0.3, 0.3),
    ringY(8, 0, 2.97, -0.05, 0.46, 0.27, 0.3),
    ringY(8, 0, 2.97, 0.3, 0.44, 0.2, 0.3),
    ringY(8, 0, 2.88, 0.65, 0.3, 0.12, 0.22),
  ];
  loft(head, H, (n, c) => furKey(n, c), pass >= 2 ? "start" : "both");
  const jaw = makePart("jaw", [0, 2.68, 0.17]);

  // ===== Pass 2: skull helmet, snout, jaw, fangs, ears =====
  const SK = [
    ringY(12, 0, 2.97, -0.2, 0.26, 0.26, 0.2),
    ringY(12, 0, 3.0, 0.0, 0.4, 0.38, 0.3),
    ringY(12, 0, 3.0, 0.26, 0.54, 0.4, 0.32),
    ringY(12, 0, 2.94, 0.5, 0.44, 0.4, 0.3),
    ringY(12, 0, 2.84, 0.68, 0.37, 0.3, 0.26),
    ringY(12, 0, 2.78, 0.82, 0.31, 0.24, 0.2),
    ringY(12, 0, 2.75, 0.94, 0.19, 0.12, 0.1),
  ];
  if (pass >= 2) {
    // bone on top and sides, dark inner mouth on the underside of the snout; the nose tip is black
    loft(head, SK, (n, c) => (n[1] < -0.35 && c[2] > 0.5 ? "mouth" : boneKey(n, c)), "both", (n, c) => (c[2] > 0.88 ? "nose" : boneKey(n, c)));
    // ears: rounded domes behind the skull's rear edge, tipped outward; never inside the skull
    const earDir = norm([0.55, 0.8, -0.15]);
    const earBase = [0.5, 3.25, -0.3];
    const earAt = (t) => add(earBase, mul(earDir, t));
    const ear = [ringA(8, earAt(-0.03), earDir, 0.19, 0.19, [0, 0, 1]), ringA(8, earAt(0.05), earDir, 0.185, 0.185, [0, 0, 1]), ringA(8, earAt(0.1), earDir, 0.14, 0.14, [0, 0, 1])];
    const earT = makePart("ear", [0, 0, 0]);
    loftApex(earT, ear, earAt(0.15), (n, c) => furKey(n, c));
    // inner ear: a pale-tan face on the front of the dome
    patch(earT, add(earAt(0.06), mul(norm([0.1, -0.1, 1]), 0.13)), norm([0.1, -0.1, 1]), [1, 0.3, 0], 0.1, 0.1, 0.0, "earInner", 0, 8);
    head.tris.push(...earT.tris, ...mirrorTris(earT.tris));

    // lower jaw: hinged at the back of the cheeks, hanging open about 28 degrees
    const ang = (28 * Math.PI) / 180, jd = [0, -Math.sin(ang), Math.cos(ang)];
    const jh = [0, 2.68, 0.17];
    const J = [[0, 0.36, 0.22], [0.25, 0.36, 0.2], [0.5, 0.32, 0.17], [0.68, 0.26, 0.14]].map(([t, a, b]) => ringA(8, add(jh, mul(jd, t)), jd, a, b));
    loft(jaw, J, (n, c) => (n[1] > 0.4 ? "mouth" : furKey(n, c)), "end", "furDark");
    const jv = J[0].v;
    const jtop = (t, x, h) => add(add(add(jh, mul(jd, t)), mul(jv, h)), [x, 0, 0]);
    const jup = norm([0, 1, 0.2]);
    for (const x of [-0.1, 0.1]) spike(jaw, jtop(0.6, x, 0.1), jup, [0, 0, 1], 0.05, 0.3, 4, "fang"); // lower fangs
    for (const x of [-0.045, 0.045]) spike(jaw, jtop(0.64, x, 0.11), jup, [0, 0, 1], 0.03, 0.09, 4, "fang");

    // upper fangs on the snout (the bases hide inside the skull)
    for (const x of [-0.17, 0.17]) spike(head, [x, 2.78, 0.7], [0, -1, 0.1], [0, 0, 1], 0.07, 0.52, 4, "fang");
    for (const x of [-0.05, 0.05]) spike(head, [x, 2.74, 0.84], [0, -1, 0.1], [0, 0, 1], 0.03, 0.1, 4, "fang");
  }
  if (pass >= 4) {
    // eye sockets: a dark hexagon on the front-top of the skull with a glowing red diamond on it
    const f = faceOf(SK, 3, 2);
    const toward = norm(add(f.n, [0, 0.05, 0.55])); // turned to look more forward than the facet
    const eyeT = makePart("eye", [0, 0, 0]);
    patch(eyeT, f.c, f.n, f.u, 0.15, 0.13, 0.012, "mouth", 0.2, 6);
    patch(eyeT, f.c, f.n, f.u, 0.09, 0.075, 0.026, "eye", 0.2, 4);
    void toward;
    head.tris.push(...eyeT.tris, ...mirrorTris(eyeT.tris));
  }

  // ===== Pass 3: leaf skirt and claws =====
  const skirt = makePart("skirt", [0, 1.5, 0]);
  if (pass >= 3) {
    const NL = 12;
    const ringPt = (phi, s, y) => [0.82 * s * Math.sin(phi), y, (Math.cos(phi) >= 0 ? 0.6 : 0.54) * s * Math.cos(phi)];
    const beltTop = 1.4, beltBot = 1.3;
    for (let k = 0; k < NL; k++) { // belt: one band of 12 quads
      const p0 = (2 * Math.PI * k) / NL, p1 = (2 * Math.PI * (k + 1)) / NL;
      const a = ringPt(p0, 1.0, beltTop), b = ringPt(p1, 1.0, beltTop), c = ringPt(p1, 1.0, beltBot), d = ringPt(p0, 1.0, beltBot);
      const ref = [0, 1.35, 0];
      if (k < NL / 2) { emit(skirt, a, b, c, "belt", ref); emit(skirt, a, c, d, "belt", ref); }
      else { emit(skirt, a, b, d, "belt", ref); emit(skirt, b, c, d, "belt", ref); }
    }
    for (let k = 0; k < NL; k++) { // one ring of broad leaf blades: widest a third of the way down, pointed at the bottom
      const phi = (2 * Math.PI * k) / NL, w = (18 * Math.PI) / 180, s = 1.06 + (k % 2) * 0.06;
      const tipY = 0.6 + 0.2 * (1 - Math.abs(Math.cos(phi)) ** 2);
      const A0 = ringPt(phi - 0.26, s, 1.31), B0 = ringPt(phi + 0.26, s, 1.31);
      const Ml = ringPt(phi - w, s + 0.2, 1.0), Mr = ringPt(phi + w, s + 0.2, 1.0);
      const Tp = ringPt(phi, s + 0.32, tipY);
      const ref = [0, 1.0, 0];
      const key = (n, c) => ((k % 2 === 0) === (dot(n, LDIR) > -0.2) ? "leaf" : "leafDark");
      emit(skirt, A0, Ml, B0, key, ref); emit(skirt, Ml, Mr, B0, key, ref); emit(skirt, Ml, Tp, Mr, key, ref);
    }
    // claws: four dark wedges on each foot (pointing forward and a little down) and on each hand
    const toeX = [-0.125, -0.045, 0.045, 0.125];
    for (const dx of toeX) spike(legR, [0.43 + dx, fy(0.07) - 0.01, 0.34], [0, -0.25, 1], [0, 1, 0], 0.045, 0.22, 3, "claw");
    const tipC = armAt(1.7), side = norm(cross([0, 0, 1], armDir)), upv = norm(cross(armDir, side));
    for (const o of [-0.1, -0.035, 0.035, 0.1]) spike(armR, add(tipC, mul(side, o * 1.3)), add(armDir, [0, -0.35, 0.1]), upv, 0.04, 0.26, 3, "claw");
  }

  // ===== Pass 4: scars and paw pads =====
  if (pass >= 4) {
    const pad = (cx, cz, hx, hz) => { // a flat dark pad on the sole, just under the foot
      const c = [cx, 0.004, cz];
      patch(legR, c, [0, -1, 0], [1, 0, 0], hx, hz, 0, "pad", 0, 6);
    };
    pad(0.43, -0.22, 0.15, 0.16);
    for (const dx of toeX4()) patch(legR, [0.43 + dx, 0.004, 0.2], [0, -1, 0], [1, 0, 0], 0.036, 0.055, 0, "pad", 0, 4);

    // scars: pale slashes (mirrored, so the model stays symmetric): two on the chest, two on the back, one on each arm
    const scarOn = (part, rings, i, j, ang, hu, hv) => {
      const f = faceOf(rings, i, j);
      const t = makePart("tmp", [0, 0, 0]);
      patch(t, f.c, f.n, f.u, hu, hv, 0.02, "scar", ang, 4);
      part.tris.push(...t.tris, ...mirrorTris(t.tris));
    };
    scarOn(body, T, 3, 0, 0.7, 0.24, 0.025);
    scarOn(body, T, 2, 0, 0.55, 0.2, 0.022);
    scarOn(body, T, 3, 5, -0.6, 0.24, 0.025);
    scarOn(body, T, 2, 6, 0.6, 0.2, 0.022);
    const fa = faceOf(A, 1, 0);
    const ta = makePart("tmp", [0, 0, 0]);
    patch(ta, fa.c, fa.n, fa.u, 0.22, 0.025, 0.02, "scar", 0.35, 4);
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
  if (pass >= 3) order.push(skirt);
  const parts = order.filter((p) => p.tris.length > 0).map((p) => {
    const positions = [], colors = [];
    for (const t of p.tris) {
      for (const v of [t.a, t.b, t.c]) { positions.push(v[0] - p.pivot[0], v[1] - p.pivot[1], v[2] - p.pivot[2]); colors.push(...hex(BEAR_COLORS[t.key])); }
    }
    return { name: p.name, pivot: p.pivot, positions: new Float32Array(positions), colors: new Float32Array(colors) };
  });
  return { parts, tris: parts.reduce((s, p) => s + p.positions.length / 9, 0) };
}

function toeX4() { return [-0.125, -0.045, 0.045, 0.125]; }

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
