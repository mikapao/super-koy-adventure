// T95: the five village NPCs as pure geometry (no Babylon, no DOM: testable in Node).
// npcGeometry(type) -> { type, height, opaque, emissive, tris, bodyTop, bones, pivots, parents } where opaque / emissive are plain
// { positions, normals, colors, indices, bones } arrays: `bones[i]` is the bone (0..6) the vertex belongs to with weight 1.0 (rigid skinning).
// opaque -> matVillageOpaque (clothes, skin, hair, wood, steel, snowball), emissive -> matVillageEmissive (the elder's lantern core).
//
// Model frame: origin at the centre of the feet (y = 0 = ground), the NPC faces +Z. Babylon is left-handed: the character's own RIGHT
// hand is on +x (it is on the left of the picture when the NPC faces the viewer).
// Bones (owner spec section 1): 0 root, 1 torso (hip pivot 0.45h), 2 head (neck pivot 0.76h, child of torso), 3 armL / 4 armR (shoulder
// pivots 0.72h, +-0.18h, children of torso), 5 legL / 6 legR (hip pivots 0.45h, +-0.08h, children of root).
// Rotation convention (Babylon): a positive rotation about x swings the part's lower end backwards (+x = head nods forward, leg back).

export const NPC_TYPES = ["elder_man", "elder_woman", "adult_man", "adult_woman", "child"];
export const NPC_HEIGHT = { elder_man: 1.35, elder_woman: 1.3, adult_man: 1.45, adult_woman: 1.38, child: 1.0 };
export const BONE_NAMES = ["root", "torso", "head", "armL", "armR", "legL", "legR"];
export const BONE_PARENT = [-1, 0, 1, 1, 1, 0, 0];
export const BONE = { root: 0, torso: 1, head: 2, armL: 3, armR: 4, legL: 5, legR: 6 };
// Owner spec: hip 0.45h, neck 0.76h, shoulders 0.72h at +-0.18h, legs at +-0.08h. The child (big head, short body in his sheet) has the same
// x offsets but lower pivots, so the joints sit where his shoulders and hips are: hip 0.38h, neck 0.62h, shoulders 0.60h.
export const npcPivots = (h, type = "") => {
  const [hip, neck, sh] = type === "child" ? [0.38, 0.62, 0.6] : [0.45, 0.76, 0.72];
  return [[0, 0, 0], [0, hip * h, 0], [0, neck * h, 0], [-0.18 * h, sh * h, 0], [0.18 * h, sh * h, 0], [-0.08 * h, hip * h, 0], [0.08 * h, hip * h, 0]];
};

const hx = (s) => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const avg = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const tone = (n) => (n[1] >= 0 ? 0.92 + 0.1 * n[1] : 0.92 + 0.25 * n[1]) + 0.05 * n[2] - 0.04 * n[0];
const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]; // corner i = (i&1, i>>1&1, i>>2&1)
const ALL = [0, 1, 2, 3, 4, 5];
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const newMesh = () => ({ positions: [], normals: [], colors: [], indices: [], bones: [] });

// A vertical ring (an n-gon): half sizes rx / rz are the distances to the flat sides.
const vr = (y, rx, rz, cx = 0, cz = 0) => ({ c: [cx, y, cz], u: [rx, 0, 0], v: [0, 0, rz] });
// Front (+z) / side (+x) edge of a stack of vertical rings at height y (linear between rings).
function at(rings, y, pick) {
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1];
    if ((y >= a.c[1] && y <= b.c[1]) || (y <= a.c[1] && y >= b.c[1])) { const t = (y - a.c[1]) / ((b.c[1] - a.c[1]) || 1); return pick(a) + (pick(b) - pick(a)) * t; }
  }
  return pick(y < rings[0].c[1] ? rings[0] : rings[rings.length - 1]);
}
const frontZ = (rings, y) => at(rings, y, (r) => r.c[2] + r.v[2]);
const backZ = (rings, y) => at(rings, y, (r) => r.c[2] - r.v[2]);
const sideX = (rings, y) => at(rings, y, (r) => r.c[0] + r.u[0]);

// T97: colour variants (same shapes, other colours). Variant 0 = the sheet; a palette key not listed keeps the sheet colour.
// Keys: adult_man tun/tund (tunic), vest/vestd, hair, beard; adult_woman bl/bld (dress), vest/vestd, mit (mittens), hair/haird;
// child red/redd (parka + beanie), gold/goldd (scarf, pockets, cuff), pom, hair. The elders have a single look.
export const NPC_VARIANTS = {
  elder_man: [{}],
  elder_woman: [{}],
  adult_man: [{}, { tun: "#4F7A45", tund: "#3E6137", vest: "#7A7F86", vestd: "#62676E", hair: "#2A2420", beard: "#3A2E26" }, { tun: "#35629A", tund: "#2A4F7D", vest: "#8A6A3E", vestd: "#6F5330", hair: "#8A6A3A", beard: "#9A7746" }],
  adult_woman: [{}, { bl: "#3F6B4A", bld: "#325739", vest: "#C86A7A", vestd: "#A9566A", mit: "#C86A7A", hair: "#2A2020", haird: "#1F1818" }, { bl: "#4C5A96", bld: "#3C4878", vest: "#D9A85A", vestd: "#B88C45", mit: "#D9A85A", hair: "#B88A4A", haird: "#9A7338" }],
  child: [{}, { red: "#2F6FB5", redd: "#255A96", gold: "#E8D8A0", goldd: "#C9B978", pom: "#F2EBD0", hair: "#2A2020" }, { red: "#3E9158", redd: "#32774A", gold: "#C94A3C", goldd: "#A33A2E", pom: "#D9604F", hair: "#8A5A30" }, { red: "#E0B22E", redd: "#BC9322", gold: "#3E6FB0", goldd: "#315A92", pom: "#5A86C4", hair: "#B88A4A" }],
};
export const npcVariantCount = (type) => (NPC_VARIANTS[type] || [{}]).length;

export function npcGeometry(type, { variant = 0 } = {}) {
  if (!NPC_HEIGHT[type]) throw new Error("unknown npc type " + type);
  const PAL = (NPC_VARIANTS[type] || [{}])[variant];
  if (!PAL) throw new Error(`unknown variant ${variant} of ${type}`);
  const pc = (k, def) => hx(PAL[k] || def);
  const h = NPC_HEIGHT[type];
  const rng = rngOf(9500 + NPC_TYPES.indexOf(type) * 131);
  const opaque = newMesh(), emissive = newMesh();
  let M = opaque, bone = 0;
  const use = (b) => { bone = BONE[b]; };
  const jc = (c, a = 0.035) => { const k = 1 - a + 2 * a * rng(); return [c[0] * k, c[1] * k, c[2] * k]; };

  // ---- primitives: every triangle has its own 3 vertices, its flat normal, one colour (or 3), the current bone ----
  function tri(a, b, c, col, hint, raw = false) {
    const u = sub(b, a), v = sub(c, a);
    let n = cross(u, v);
    const l = len(n);
    if (l < 1e-10) return;
    n = mul(n, 1 / l);
    let cols = Array.isArray(col[0]) ? col : [col, col, col];
    if (hint && dot(n, hint) < 0) { const t = b; b = c; c = t; n = mul(n, -1); cols = [cols[0], cols[2], cols[1]]; }
    const k0 = M.positions.length / 3, t = raw ? 1 : tone(n);
    // Babylon is left-handed: the vertices go out as a, c, b (the normal stays outward)
    [[a, cols[0]], [c, cols[2]], [b, cols[1]]].forEach(([q, cc]) => {
      M.positions.push(q[0], q[1], q[2]); M.normals.push(n[0], n[1], n[2]);
      M.colors.push(Math.min(1, cc[0] * t), Math.min(1, cc[1] * t), Math.min(1, cc[2] * t), 1);
      M.bones.push(bone);
    });
    M.indices.push(k0, k0 + 1, k0 + 2);
  }
  const quad = (a, b, c, d, col, hint, raw) => { tri(a, b, c, col, hint, raw); tri(a, c, d, col, hint, raw); };
  // an n-gon loft through rings (each { c, u, v }); col: one colour or one per section. capA / capB: colours of the end caps (or null)
  function loft(rings, n, col, o = {}) {
    const amt = o.jit ?? 0.03, s = 1 / Math.cos(Math.PI / n), P = [];
    for (const r of rings) {
      const ring = [];
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) * 2 * Math.PI) / n; ring.push(add(r.c, add(mul(r.u, Math.cos(a) * s), mul(r.v, Math.sin(a) * s)))); }
      P.push(ring);
    }
    const perSection = Array.isArray(col[0]);
    for (let k = 0; k < rings.length - 1; k++) {
      const base = perSection ? col[k] : col;
      const mid = lerp(rings[k].c, rings[k + 1].c, 0.5);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, q = [P[k][i], P[k][j], P[k + 1][j], P[k + 1][i]];
        quad(q[0], q[1], q[2], q[3], jc(base, amt), sub(avg(q), mid));
      }
    }
    const capCol = (c) => (c ? jc(c, amt) : null);
    if (o.capB) { const last = rings.length - 1, cc = capCol(o.capB), hint = sub(rings[last].c, rings[last - 1].c); for (let i = 0; i < n; i++) tri(rings[last].c, P[last][i], P[last][(i + 1) % n], cc, hint); }
    if (o.capA) { const cc = capCol(o.capA), hint = sub(rings[0].c, rings[1].c); for (let i = 0; i < n; i++) tri(rings[0].c, P[0][i], P[0][(i + 1) % n], cc, hint); }
  }
  // A tube between two points (any direction). rA / rB: half widths at the ends; az: depth ratio (box limbs).
  function tube(A, B, rA, rB, n, col, o = {}) {
    const a = norm(sub(B, A)), ref = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = norm(cross(a, ref)), v = norm(cross(a, u)), az = o.az ?? 1;
    const ring = (c, r) => ({ c, u: mul(u, r), v: mul(v, r * az) });
    loft([ring(A, rA), ring(B, rB)], n, col, { capA: o.capA === undefined ? col : o.capA, capB: o.capB === undefined ? col : o.capB, jit: o.jit });
  }
  const bx = (A, B, hw, hd, col, o = {}) => tube(A, B, hw, o.hw2 ?? hw, 4, col, { az: hd / hw, ...o }); // a box along A..B, half width hw (x-ish), depth hd
  // hexahedron from 8 corners (i = x + 2y + 4z bits), faces -a,+a,-b,+b,-c,+c
  function hexa(c, col, faces = ALL, amt = 0.035) {
    const mid = avg(c);
    for (const fi of faces) { const q = FACES[fi].map((i) => c[i]); quad(q[0], q[1], q[2], q[3], jc(col, amt), sub(avg(q), mid)); }
  }
  const cube = (cx, cy, cz, sx, sy, sz, col, faces, amt) => { const c = []; for (let i = 0; i < 8; i++) c.push([cx + (i & 1 ? sx : -sx), cy + (i & 2 ? sy : -sy), cz + (i & 4 ? sz : -sz)]); hexa(c, col, faces, amt); };
  // an oriented box: centre + three half-axis vectors
  const obox = (c0, ax, ay, az, col, faces) => { const c = []; for (let i = 0; i < 8; i++) c.push(add(c0, add(add(mul(ax, i & 1 ? 1 : -1), mul(ay, i & 2 ? 1 : -1)), mul(az, i & 4 ? 1 : -1)))); hexa(c, col, faces); };

  // ---- shared parts ----
  const hY = (f) => f * h;
  const PV = npcPivots(h, type);
  const SK = { elder_man: "#F2C8AA", elder_woman: "#EDBE9F", adult_man: "#EEC1A0", adult_woman: "#F0C5A8", child: "#F3C8AA" }[type];
  const EYE = hx("#1E1E24");
  const skin = hx(SK);

  // head: 8-sided faceted prism with a flat face; returns the ring list so features can sit on the surface
  function head(o) {
    use("head");
    const H = o.y1 - o.y0, f = [[0, 0.62, 0.58], [0.27, 0.93, 0.93], [0.62, 1, 1], [0.88, 0.9, 0.9], [1, 0.55, 0.55]];
    const rings = f.map(([t, kx, kz]) => vr(o.y0 + H * t, o.rx * kx, o.rz * kz, 0, o.cz ?? 0));
    loft(rings, 10, skin, { capA: skin, capB: skin });
    const eyeY = o.y0 + H * (o.eyeT ?? 0.55), ex = o.eyeX, ew = o.eyeW * 1.25, eh = o.eyeH * 1.25;
    for (const s of [-1, 1]) {
      const z = (y) => frontZ(rings, y) + 0.004;
      quad([s * ex - ew, eyeY - eh, z(eyeY - eh)], [s * ex + ew, eyeY - eh, z(eyeY - eh)], [s * ex + ew, eyeY + eh, z(eyeY + eh)], [s * ex - ew, eyeY + eh, z(eyeY + eh)], EYE, [0, 0, 1], true);
      { const hz = (y) => frontZ(rings, y) + 0.006, hxw = ew * 0.32, hyy = eyeY + eh * 0.45; quad([s * ex + ew * 0.15, hyy - eh * 0.3, hz(hyy)], [s * ex + ew * 0.15 + hxw, hyy - eh * 0.3, hz(hyy)], [s * ex + ew * 0.15 + hxw, hyy + eh * 0.3, hz(hyy)], [s * ex + ew * 0.15, hyy + eh * 0.3, hz(hyy)], hx("#F4F4F8"), [0, 0, 1], true); }
      if (o.brow) { const by = eyeY + eh + o.brow[1]; cube(s * ex, by, z(by) + o.brow[2] / 2, ew * 1.5, o.brow[2] * 0.6 + 0.004, o.brow[2], o.brow[0], ALL, 0.02); }
    }
    if (o.ears !== false) for (const s of [-1, 1]) cube(s * (o.rx * 0.97 + 0.004), eyeY - eh * 0.4, (o.cz ?? 0) - 0.004, 0.009 * h, 0.032 * h, 0.022 * h, skin, ALL, 0.03);
    if (o.nose) { const ny = eyeY - eh * 1.6, nz = frontZ(rings, ny); const w = o.nose; cube(0, ny, nz + w * 0.6, w * 0.45, w * 1.1, w * 0.8, hx("#DCA886")); }
    if (o.mouth) { const my = o.y0 + H * 0.24; quad([-o.mouth, my - 0.004, frontZ(rings, my) + 0.004], [o.mouth, my - 0.004, frontZ(rings, my) + 0.004], [o.mouth, my + 0.004, frontZ(rings, my) + 0.004], [-o.mouth, my + 0.004, frontZ(rings, my) + 0.004], hx("#9A5F57"), [0, 0, 1], true); }
    return rings;
  }
  // arms: shoulder S -> elbow E -> wrist W; sleeve tube, cuff band, mitten box (+ thumb)
  function arm(side, o) {
    use(side > 0 ? "armR" : "armL");
    const S = [side * 0.18 * h, PV[3][1], 0], r = o.r ?? 0.05 * h;
    const E = o.elbow(S, side), W = o.wrist(E, side);
    const fa = norm(sub(W, E)), wc = sub(W, mul(fa, o.hand ? 0.0 : 0));
    loft([vr(S[1] + r * 0.35, r * 0.75, r * 0.75, S[0] - side * r * 0.3, S[2]), vr(S[1] - r * 0.1, r * 1.15, r * 1.1, S[0], S[2]), vr(S[1] - r * 0.8, r * 1.05, r * 1.0, S[0], S[2])], 6, o.sleeve, { capA: o.sleeve, capB: null });
    tube(S, E, r * 1.1, r * 0.95, o.n ?? 8, o.sleeve, { capA: o.sleeve, capB: o.sleeve });
    tube(E, lerp(E, wc, 0.72), r * 0.95, r * 0.84, o.n ?? 8, o.sleeve2 ?? o.sleeve, { capA: null, capB: null });
    const cuffA = lerp(E, wc, 0.68);
    tube(cuffA, wc, r * 1.02, r * 1.0, o.n ?? 8, o.cuff ?? o.sleeve, { capA: o.cuff ?? o.sleeve, capB: o.cuff ?? o.sleeve });
    const hl = o.handLen ?? 0.085 * h, hw = o.handW ?? 0.04 * h, hdn = o.handDir ? norm(o.handDir) : fa;
    const H1 = add(wc, mul(hdn, hl));
    bx(wc, H1, hw, hw * 0.78, o.hand, { hw2: hw * 0.85 });
    // thumb
    const side2 = norm(cross(fa, [0, 0, 1])); // sideways (not exact, just away from the forearm)
    const th = add(lerp(wc, H1, 0.4), mul(norm(add(mul(side2, -side), [0, 0, 0.3])), hw * 1.05));
    bx(add(lerp(wc, H1, 0.2), mul(norm(add(mul(side2, -side), [0, 0, 0.3])), hw * 0.7)), th, hw * 0.34, hw * 0.34, o.hand, { hw2: hw * 0.28 });
    return { S, E, W: wc, H: H1, fa };
  }
  // legs: trousers tube (hip -> ankle), boot shaft with a cuff, foot box
  function legs(o) {
    for (const s of [-1, 1]) {
      use(s > 0 ? "legR" : "legL");
      const x = s * 0.08 * h, top = PV[5][1], r = o.r ?? 0.055 * h;
      if (!o.skirted) tube([x, top, 0], [x, 0.19 * h, 0.005 * h], r, r * 0.9, 8, o.trouser, { capA: null, capB: null });
      else tube([x, 0.3 * h, 0], [x, 0.19 * h, 0.005 * h], r * 0.8, r * 0.85, 6, o.sock ?? hx("#6A5A52"), { capA: null, capB: null });
      const bootTop = o.bootTop ?? 0.2 * h;
      tube([x, 0.075 * h, 0], [x, bootTop, 0], r * 1.02, r * 1.0, 8, o.boot, { capA: null, capB: null });
      tube([x, bootTop - 0.012 * h, 0], [x, bootTop + 0.016 * h, 0], r * 1.16, r * 1.16, 8, o.bootCuff ?? o.boot, { capA: o.bootCuff ?? o.boot, capB: o.bootCuff ?? o.boot });
      // foot: toe box + heel block
      cube(x, 0.04 * h, 0.04 * h, r * 0.98, 0.04 * h, 0.095 * h, o.boot, ALL, 0.03);
      cube(x, 0.095 * h, -0.005 * h, r * 0.98, 0.03 * h, 0.05 * h, o.boot, [0, 1, 2, 3, 5], 0.03);
      cube(x, 0.005 * h, 0.045 * h, r * 1.02, 0.005 * h, 0.1 * h, hx("#2c2420"), ALL, 0.02); // sole
    }
  }

  let bodyTopY = 0;
  // ===================================================== per type =====================================================
  if (type === "elder_man") {
    const COAT = hx("#2E4F59"), COATD = hx("#244048"), SC = hx("#7D343B"), TR = hx("#2B3038"), BT = hx("#4A3B32"), MIT = hx("#6E3036"), WH = hx("#ECEFF4"), CAP = hx("#2E4F59"), STICK = hx("#6E4B32"), FR = hx("#4A3525");
    legs({ trouser: TR, boot: BT, bootCuff: hx("#3D3029"), r: 0.052 * h });
    use("torso");
    const rings = [vr(hY(0.3), 0.15 * h, 0.105 * h), vr(hY(0.46), 0.145 * h, 0.1 * h), vr(hY(0.6), 0.14 * h, 0.095 * h), vr(hY(0.7), 0.172 * h, 0.105 * h), vr(hY(0.74), 0.11 * h, 0.085 * h)];
    loft(rings, 8, COAT, { capA: COATD, capB: COAT });
    cube(0, hY(0.5), frontZ(rings, hY(0.5)) + 0.004, 0.012 * h, 0.2 * h, 0.004, COATD, [5], 0.02); // front placket
    for (const s of [-1, 1]) { const px = s * 0.075 * h, py = hY(0.43), pz = frontZ(rings, py); cube(px, py, pz + 0.006, 0.04 * h, 0.012 * h, 0.01, COATD, ALL, 0.02); }
    cube(0, hY(0.3) + 0.01, frontZ(rings, hY(0.3)) + 0.004, 0.14 * h, 0.012 * h, 0.006, COATD, [5], 0.02); // hem line
    // scarf: ring round the neck + hanging tail on the front (character's left = -x)
    loft([vr(hY(0.715), 0.1 * h, 0.085 * h), vr(hY(0.745), 0.095 * h, 0.082 * h), vr(hY(0.775), 0.075 * h, 0.07 * h)], 8, SC, { capA: SC, capB: null });
    obox([-0.035 * h, hY(0.62), frontZ(rings, hY(0.62)) + 0.015 * h], [0.03 * h, 0, 0], [0, 0.1 * h, 0], [0, 0, 0.012 * h], SC);
    obox([-0.06 * h, hY(0.725), frontZ(rings, hY(0.725)) + 0.02 * h], [0.04 * h, 0, 0], [0, 0.025 * h, 0], [0, 0, 0.018 * h], SC);
    // arms (the right arm holds the stick, the left hangs)
    arm(-1, { sleeve: COAT, cuff: hx("#3A6270"), hand: MIT, r: 0.05 * h, elbow: (S) => add(S, [-0.015 * h, -0.2 * h, 0.01 * h]), wrist: (E) => add(E, [0.01 * h, -0.17 * h, 0.03 * h]), handDir: [0, -1, 0.15] });
    const ra = arm(1, { sleeve: COAT, cuff: hx("#3A6270"), hand: MIT, r: 0.05 * h, elbow: (S) => add(S, [0.02 * h, -0.19 * h, 0.04 * h]), wrist: (E) => add(E, [0.0, -0.1 * h, 0.12 * h]), handDir: [0, -0.6, 0.8] });
    // head
    const hr = head({ y0: hY(0.775), y1: hY(0.945), rx: 0.105 * h, rz: 0.095 * h, cz: 0.005 * h, eyeX: 0.04 * h, eyeW: 0.013 * h, eyeH: 0.013 * h, brow: [WH, 0.02 * h, 0.01 * h], nose: 0.026 * h, eyeT: 0.55 });
    use("head");
    // white hair at the sides and back, beard + moustache
    for (const s of [-1, 1]) cube(s * 0.108 * h, hY(0.89), -0.04 * h, 0.009 * h, 0.032 * h, 0.04 * h, WH, ALL, 0.05);
    cube(0, hY(0.88), -0.095 * h, 0.1 * h, 0.055 * h, 0.014 * h, WH, ALL, 0.03);
    // sculpted beard: cheek whiskers, a full lower beard tapering to a point, a swept moustache over a small mouth gap, all in shaded white
    const WH2 = hx("#D9DEE8");
    for (const s of [-1, 1]) loft([vr(hY(0.855), 0.02 * h, 0.05 * h, s * 0.1 * h, 0.03 * h), vr(hY(0.81), 0.022 * h, 0.06 * h, s * 0.098 * h, 0.04 * h), vr(hY(0.775), 0.012 * h, 0.04 * h, s * 0.085 * h, 0.05 * h)], 6, WH2, { capA: WH, capB: WH2 });
    loft([vr(hY(0.8), 0.098 * h, 0.04 * h, 0, 0.066 * h), vr(hY(0.765), 0.09 * h, 0.05 * h, 0, 0.082 * h), vr(hY(0.725), 0.06 * h, 0.05 * h, 0, 0.094 * h), vr(hY(0.69), 0.035 * h, 0.04 * h, 0, 0.1 * h), vr(hY(0.65), 0.008 * h, 0.01 * h, 0, 0.108 * h)], 8, [WH, WH, WH2, WH2], { capA: WH, capB: WH2 });
    for (const s of [-1, 1]) {
      const mz = frontZ(hr, hY(0.832)) + 0.012 * h;
      loft([vr(hY(0.84), 0.004 * h, 0.012 * h, s * 0.004 * h, mz), vr(hY(0.828), 0.04 * h, 0.02 * h, s * 0.04 * h, mz + 0.01 * h), vr(hY(0.81), 0.012 * h, 0.014 * h, s * 0.08 * h, mz - 0.004 * h), vr(hY(0.8), 0.004 * h, 0.008 * h, s * 0.092 * h, mz - 0.012 * h)], 6, WH, { capA: WH, capB: WH2 });
    }
    // flat cap: peaked crown + brim
    loft([vr(hY(0.918), 0.125 * h, 0.112 * h, 0, 0.005 * h), vr(hY(0.95), 0.132 * h, 0.12 * h, 0, 0.008 * h), vr(hY(0.98), 0.11 * h, 0.1 * h, 0, 0.006 * h), vr(hY(0.995), 0.055 * h, 0.055 * h, 0, 0.004 * h)], 8, CAP, { capA: hx("#1F383F"), capB: CAP });
    quad([-0.11 * h, hY(0.93), 0.11 * h], [0.11 * h, hY(0.93), 0.11 * h], [0.095 * h, hY(0.923), 0.2 * h], [-0.095 * h, hY(0.923), 0.2 * h], hx("#243F47"), [0, 1, 0]);
    quad([-0.11 * h, hY(0.93), 0.11 * h], [-0.095 * h, hY(0.923), 0.2 * h], [0.095 * h, hY(0.923), 0.2 * h], [0.11 * h, hY(0.93), 0.11 * h], hx("#1B3037"), [0, -1, 0]);
    // crooked stick in the right hand (from the ground to the hand, a crook at the top, a hanging lantern)
    use("armR");
    const hand = ra.H, sx = hand[0] - 0.012 * h, sz = hand[2] - 0.012 * h, topY = 0.7 * h * 0.97;
    tube([sx, 0.0, sz], [sx - 0.004, 0.34 * h, sz + 0.004], 0.0125 * h, 0.011 * h, 6, STICK, { capA: STICK, capB: null });
    tube([sx - 0.004, 0.34 * h, sz + 0.004], [sx + 0.006, topY, sz - 0.004], 0.011 * h, 0.012 * h, 6, STICK, { capA: null, capB: null });
    tube([sx + 0.006, topY, sz - 0.004], [sx + 0.01, topY + 0.045 * h, sz + 0.03 * h], 0.012 * h, 0.011 * h, 6, STICK, { capA: STICK, capB: null });
    tube([sx + 0.01, topY + 0.045 * h, sz + 0.03 * h], [sx + 0.006, topY + 0.04 * h, sz + 0.075 * h], 0.011 * h, 0.01 * h, 6, STICK, { capA: null, capB: STICK });
    const lx = sx + 0.006, lz = sz + 0.075 * h, ly = 0.4 * h; // lantern (hangs below the crook tip)
    tube([lx, topY + 0.04 * h, lz], [lx, ly + 0.065 * h, lz], 0.004 * h, 0.004 * h, 4, hx("#2d2018"), { capA: null, capB: null });
    cube(lx, ly - 0.004, lz, 0.034 * h, 0.012 * h, 0.034 * h, FR, ALL, 0.02); // base
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cube(lx + cx * 0.03 * h, ly + 0.05 * h, lz + cz * 0.03 * h, 0.006 * h, 0.05 * h, 0.006 * h, FR, ALL, 0.02); // posts
    cube(lx, ly + 0.1 * h, lz, 0.04 * h, 0.01 * h, 0.04 * h, FR, ALL, 0.02); // roof slab
    tube([lx, ly + 0.108 * h, lz], [lx, ly + 0.128 * h, lz], 0.032 * h, 0.01 * h, 4, FR, { capA: null, capB: FR, az: 1 });
    M = emissive; cube(lx, ly + 0.05 * h, lz, 0.026 * h, 0.04 * h, 0.026 * h, hx("#D9B27A"), ALL, 0.02); M = opaque;
    bodyTopY = hY(0.995);
  } else if (type === "elder_woman") {
    const DR = hx("#6B424E"), DRD = hx("#573543"), CR = hx("#DDD6C8"), CF = hx("#9E7580"), BT = hx("#4A3B32"), GR = hx("#C4C7CE"), BK = hx("#7A5438"), BKD = hx("#5E412A");
    legs({ skirted: true, boot: BT, bootCuff: hx("#3D3029"), sock: hx("#5A4A44"), bootTop: 0.17 * h, r: 0.05 * h });
    use("torso");
    const rings = [vr(hY(0.17), 0.215 * h, 0.195 * h), vr(hY(0.3), 0.19 * h, 0.165 * h), vr(hY(0.42), 0.15 * h, 0.125 * h), vr(hY(0.5), 0.125 * h, 0.098 * h), vr(hY(0.6), 0.14 * h, 0.105 * h), vr(hY(0.7), 0.16 * h, 0.105 * h), vr(hY(0.74), 0.1 * h, 0.08 * h)];
    loft(rings, 8, [DRD, DR, DR, DR, DR, DR], { capA: DRD, capB: DR });
    // apron (cream trapezoid on the skirt front), waist band, hem
    const ay0 = hY(0.2), ay1 = hY(0.5), az0 = frontZ(rings, ay0) + 0.008, az1 = frontZ(rings, ay1) + 0.008;
    hexa([[-0.16 * h, ay0, az0 - 0.01], [0.16 * h, ay0, az0 - 0.01], [-0.085 * h, ay1, az1 - 0.01], [0.085 * h, ay1, az1 - 0.01], [-0.16 * h, ay0, az0 + 0.012], [0.16 * h, ay0, az0 + 0.012], [-0.085 * h, ay1, az1 + 0.012], [0.085 * h, ay1, az1 + 0.012]], CR, ALL, 0.03);
    loft([vr(hY(0.495), 0.13 * h, 0.1 * h), vr(hY(0.515), 0.13 * h, 0.1 * h)], 8, CR, { capA: CR, capB: CR });
    loft([vr(hY(0.17), 0.222 * h, 0.202 * h), vr(hY(0.2), 0.215 * h, 0.195 * h)], 8, hx("#7C5260"), { capA: DRD, capB: null });
    // kerchief shoulder cape
    loft([vr(hY(0.72), 0.175 * h, 0.12 * h), vr(hY(0.75), 0.15 * h, 0.105 * h), vr(hY(0.775), 0.09 * h, 0.075 * h)], 8, CR, { capA: CR, capB: null });
    quad([-0.12 * h, hY(0.745), -0.108 * h], [0.12 * h, hY(0.745), -0.108 * h], [0, hY(0.57), -0.118 * h], [0, hY(0.57), -0.118 * h], CR, [0, 0, -1]); // back point
    // front knot
    obox([0, hY(0.73), frontZ(rings, hY(0.73)) + 0.026 * h], [0.03 * h, 0, 0], [0, 0.025 * h, 0], [0, 0, 0.014 * h], CR);
    obox([-0.03 * h, hY(0.7), frontZ(rings, hY(0.73)) + 0.03 * h], [0.018 * h, 0, 0], [0, 0.03 * h, 0], [0, 0, 0.01 * h], CR);
    obox([0.03 * h, hY(0.705), frontZ(rings, hY(0.73)) + 0.03 * h], [0.018 * h, 0, 0], [0, 0.03 * h, 0], [0, 0, 0.01 * h], CR);
    // arms bent forward, hands together on the basket
    const ao = (sd) => ({ sleeve: DR, cuff: CF, hand: CF, r: 0.043 * h, elbow: (S) => add(S, [sd * 0.012 * h, -0.17 * h, 0.07 * h]), wrist: (E) => add(E, [-sd * 0.12 * h, -0.05 * h, 0.1 * h]), handDir: [-sd * 0.6, -0.15, 0.7], handLen: 0.07 * h, handW: 0.036 * h });
    arm(-1, ao(-1)); arm(1, ao(1));
    // basket: tapered octagon + rim + arched handle (in both hands)
    use("armR");
    const by = hY(0.43), bz = 0.24, bh = 0.085 * h;
    loft([vr(by - bh, 0.058 * h, 0.058 * h, 0, bz), vr(by + bh * 0.1, 0.082 * h, 0.082 * h, 0, bz), vr(by + bh, 0.092 * h, 0.092 * h, 0, bz)], 8, [BK, BK], { capA: BKD, capB: null });
    loft([vr(by + bh * 0.8, 0.094 * h, 0.094 * h, 0, bz), vr(by + bh * 1.08, 0.096 * h, 0.096 * h, 0, bz)], 8, hx("#8C6140"), { capA: null, capB: null });
    for (let i = 0; i < 5; i++) { // handle arc across x
      const a0 = (i / 5) * Math.PI, a1 = ((i + 1) / 5) * Math.PI, R = 0.088 * h;
      tube([Math.cos(a0) * R, by + bh + Math.sin(a0) * 0.075 * h, bz], [Math.cos(a1) * R, by + bh + Math.sin(a1) * 0.075 * h, bz], 0.008 * h, 0.008 * h, 4, BKD, { capA: BKD, capB: BKD });
    }
    // head: kerchief hood (cream) with the face in front, grey hair at the brow, a grey bun at the back
    const hr = head({ y0: hY(0.785), y1: hY(0.935), rx: 0.098 * h, rz: 0.09 * h, cz: 0.01 * h, eyeX: 0.04 * h, eyeW: 0.012 * h, eyeH: 0.013 * h, nose: 0.018 * h, mouth: 0.018 * h, eyeT: 0.5, ears: false });
    use("head");
    // brow lines (smile / cheek lines are tiny dark quads)
    for (const s of [-1, 1]) { const cy = hY(0.842); quad([s * 0.062 * h, cy, frontZ(hr, cy) + 0.003], [s * 0.074 * h, cy + 0.006, frontZ(hr, cy) + 0.003], [s * 0.074 * h, cy + 0.01, frontZ(hr, cy) + 0.003], [s * 0.062 * h, cy + 0.004, frontZ(hr, cy) + 0.003], hx("#B98468"), [0, 0, 1], true); }
    loft([vr(hY(0.78), 0.115 * h, 0.075 * h, 0, -0.04 * h), vr(hY(0.86), 0.135 * h, 0.095 * h, 0, -0.035 * h), vr(hY(0.94), 0.125 * h, 0.1 * h, 0, -0.01 * h), vr(hY(0.98), 0.1 * h, 0.108 * h, 0, 0.008 * h), vr(hY(1.01), 0.05 * h, 0.06 * h, 0, 0.0), vr(hY(1.025), 0.02 * h, 0.02 * h, 0, -0.004 * h)], 8, CR, { capA: CR, capB: CR });
    for (const s of [-1, 1]) cube(s * 0.052 * h, hY(0.93), frontZ(hr, hY(0.93)) + 0.002, 0.04 * h, 0.008 * h, 0.01 * h, GR, ALL, 0.03); // grey hair at the brow
    loft([vr(hY(0.835), 0.02 * h, 0.02 * h, 0, -0.16 * h), vr(hY(0.86), 0.05 * h, 0.05 * h, 0, -0.16 * h), vr(hY(0.89), 0.06 * h, 0.06 * h, 0, -0.16 * h), vr(hY(0.92), 0.05 * h, 0.05 * h, 0, -0.16 * h), vr(hY(0.945), 0.02 * h, 0.02 * h, 0, -0.16 * h)], 8, GR, { capA: GR, capB: GR });
    bodyTopY = hY(1.02);
  } else if (type === "adult_man") {
    const TUN = pc("tun", "#B04F34"), TUND = pc("tund", "#8E3F2A"), VEST = pc("vest", "#63432D"), VESTD = pc("vestd", "#4E3423"), TR = hx("#6B4A30"), BT = hx("#23262B"), GL = hx("#6B4A30"), HAIR = pc("hair", "#3D2B1F"), BEARD = pc("beard", "#5A3D29"), HANDLE = hx("#8A6240"), STEEL = hx("#8C96A1"), STEELD = hx("#6D7782");
    legs({ trouser: TR, boot: BT, bootCuff: hx("#1b1d21"), r: 0.052 * h });
    use("torso");
    const rings = [vr(hY(0.37), 0.155 * h, 0.1 * h), vr(hY(0.48), 0.15 * h, 0.095 * h), vr(hY(0.6), 0.155 * h, 0.098 * h), vr(hY(0.71), 0.165 * h, 0.1 * h), vr(hY(0.74), 0.095 * h, 0.075 * h)];
    loft(rings, 8, [TUND, TUN, TUN, TUN], { capA: TUND, capB: TUN });
    cube(0, hY(0.485), frontZ(rings, hY(0.485)) + 0.004, 0.158 * h, 0.01 * h, 0.012, hx("#3B2A1C"), ALL, 0.02); // belt
    // leather vest: back panel, two front panels with a V gap, shoulder straps
    cube(0, hY(0.585), backZ(rings, hY(0.585)) - 0.008, 0.16 * h, 0.12 * h, 0.012, VEST, ALL, 0.03);
    for (const s of [-1, 1]) {
      hexa([[s * 0.158 * h - 0.0, hY(0.47), frontZ(rings, hY(0.47)) - 0.002], [s * 0.026 * h, hY(0.47), frontZ(rings, hY(0.47)) - 0.002], [s * 0.18 * h, hY(0.71), frontZ(rings, hY(0.71)) - 0.002], [s * 0.05 * h, hY(0.715), frontZ(rings, hY(0.715)) - 0.002],
        [s * 0.158 * h, hY(0.47), frontZ(rings, hY(0.47)) + 0.02], [s * 0.026 * h, hY(0.47), frontZ(rings, hY(0.47)) + 0.02], [s * 0.18 * h, hY(0.71), frontZ(rings, hY(0.71)) + 0.02], [s * 0.05 * h, hY(0.715), frontZ(rings, hY(0.715)) + 0.02]].map((p, i) => (s < 0 && i % 2 === 0 ? p : p)), VEST, ALL, 0.03);
      cube(s * 0.168 * h, hY(0.585), 0, 0.012 * h, 0.12 * h, 0.085 * h, VESTD, ALL, 0.03); // side
    }
    cube(0, hY(0.465), frontZ(rings, hY(0.47)) + 0.008, 0.158 * h, 0.018 * h, 0.014, VESTD, ALL, 0.02); // vest hem
    loft([vr(hY(0.715), 0.1 * h, 0.085 * h), vr(hY(0.74), 0.095 * h, 0.08 * h), vr(hY(0.76), 0.075 * h, 0.07 * h)], 8, TUND, { capA: TUND, capB: null }); // shirt collar
    for (const s of [-1, 1]) { for (const yy of [0.52, 0.56, 0.6]) cube(s * 0.168 * h, hY(yy), 0.0, 0.014 * h, 0.005 * h, 0.025 * h, hx("#3B2A1C"), ALL, 0.02); cube(s * 0.07 * h, hY(0.5), frontZ(rings, hY(0.5)) + 0.022, 0.02 * h, 0.022 * h, 0.01, VESTD, ALL, 0.02); }
    for (const s of [-1, 1]) for (const yy of [0.085, 0.14]) cube(s * 0.08 * h, hY(yy), 0.01 * h, 0.06 * h, 0.006 * h, 0.06 * h, hx("#34373d"), ALL, 0.02);
    // arms: left hangs (rust sleeve, tan hand), right raised to the axe
    arm(-1, { sleeve: TUN, sleeve2: TUN, cuff: TUND, hand: hx("#DCA987"), r: 0.052 * h, elbow: (S) => add(S, [-0.025 * h, -0.19 * h, 0.0]), wrist: (E) => add(E, [-0.005 * h, -0.17 * h, 0.04 * h]), handDir: [0, -1, 0.1], handLen: 0.075 * h });
    const hnd = [0.18 * h, 0.77 * h, 0.06 * h], hAx = [0.07 * h, hY(0.935), -0.1 * h], bAx = [0.28 * h, hY(0.65), 0.2 * h];
    arm(1, { sleeve: TUN, sleeve2: TUN, cuff: TUND, hand: hx("#DCA987"), r: 0.052 * h, elbow: () => [0.29 * h, 0.62 * h, 0.05 * h], wrist: () => add(hnd, [0.01 * h, -0.035 * h, 0.0]), handDir: [-0.3, 1, -0.1], handLen: 0.055 * h });
    // axe: handle through the hand, steel head over the shoulder (character's right = +x)
    use("armR");
    tube(hAx, bAx, 0.014 * h, 0.014 * h, 6, HANDLE, { capA: HANDLE, capB: HANDLE });
    const ad = norm(sub(bAx, hAx)), pf = norm([0, 0.35, -0.94]), nz = norm(cross(ad, pf)), c0 = add(hAx, mul(ad, 0.03 * h));
    { const cs = []; for (let q = 0; q < 8; q++) { const flare = q & 2 ? 0.06 : 0.045; cs.push(add(c0, add(add(mul(pf, (q & 2 ? 0.085 : 0.0) * h), mul(ad, (q & 4 ? 1 : -1) * flare * h)), mul(nz, (q & 1 ? 1 : -1) * (q & 2 ? 0.01 : 0.014) * h)))); } hexa(cs, STEEL, ALL, 0.04); } // flared blade
    obox(add(c0, mul(pf, -0.025 * h)), mul(ad, 0.03 * h), mul(pf, 0.025 * h), mul(nz, 0.016 * h), STEELD); // poll
    // head: short dark hair, brow ridges, full beard
    const hr = head({ y0: hY(0.78), y1: hY(0.945), rx: 0.092 * h, rz: 0.086 * h, cz: 0.003 * h, eyeX: 0.037 * h, eyeW: 0.012 * h, eyeH: 0.01 * h, brow: [hx("#2A1D14"), 0.015 * h, 0.012 * h], nose: 0.022 * h, eyeT: 0.62 });
    use("head");
    loft([vr(hY(0.89), 0.1 * h, 0.094 * h, 0, 0.0), vr(hY(0.935), 0.102 * h, 0.096 * h, 0, 0.002 * h), vr(hY(0.97), 0.092 * h, 0.088 * h, 0, 0.0), vr(hY(0.995), 0.055 * h, 0.055 * h, 0, 0.0)], 8, HAIR, { capA: null, capB: HAIR });
    cube(0, hY(0.925), frontZ(hr, hY(0.935)) - 0.002, 0.092 * h, 0.012 * h, 0.012, HAIR, ALL, 0.03); // fringe
    loft([vr(hY(0.845), 0.094 * h, 0.04 * h, 0, 0.06 * h), vr(hY(0.81), 0.096 * h, 0.05 * h, 0, 0.074 * h), vr(hY(0.76), 0.065 * h, 0.04 * h, 0, 0.086 * h), vr(hY(0.735), 0.04 * h, 0.03 * h, 0, 0.088 * h)], 8, BEARD, { capA: BEARD, capB: BEARD });
    cube(0, hY(0.835), frontZ(hr, hY(0.835)) + 0.016 * h, 0.04 * h, 0.011 * h, 0.012 * h, hx("#4A3324"), ALL, 0.03); // moustache
    bodyTopY = hY(0.995);
  } else if (type === "adult_woman") {
    const BL = pc("bl", "#2B5863"), BLD = pc("bld", "#224852"), VEST = pc("vest", "#B58938"), VESTD = pc("vestd", "#9B7430"), CR = hx("#E3DCCB"), AP = hx("#DDD6C8"), BT = hx("#2B2E33"), BTC = hx("#5A4234"), MIT = pc("mit", "#A67B37"), HAIR = pc("hair", "#5C3E2B"), HAIRD = pc("haird", "#4B3223"), BARK = hx("#7D5436"), CUT = hx("#C9A478");
    legs({ skirted: true, boot: BT, bootCuff: BTC, sock: hx("#6A5A52"), bootTop: 0.18 * h, r: 0.05 * h });
    use("torso");
    const rings = [vr(hY(0.17), 0.2 * h, 0.17 * h), vr(hY(0.3), 0.17 * h, 0.14 * h), vr(hY(0.42), 0.14 * h, 0.115 * h), vr(hY(0.5), 0.12 * h, 0.095 * h), vr(hY(0.6), 0.14 * h, 0.1 * h), vr(hY(0.7), 0.16 * h, 0.103 * h), vr(hY(0.74), 0.1 * h, 0.078 * h)];
    loft(rings, 8, [BLD, BL, BL, BL, BL, BL], { capA: BLD, capB: BL });
    cube(0, hY(0.5), frontZ(rings, hY(0.5)) + 0.006, 0.125 * h, 0.012 * h, 0.01, hx("#6A4A32"), ALL, 0.02); // belt
    // vest: ochre, cream edge, over the blouse (back panel + two front panels, open at the sides)
    cube(0, hY(0.6), backZ(rings, hY(0.6)) - 0.008, 0.115 * h, 0.1 * h, 0.01, VEST, ALL, 0.03);
    for (const s of [-1, 1]) {
      cube(s * 0.08 * h, hY(0.6), frontZ(rings, hY(0.6)) + 0.008, 0.052 * h, 0.1 * h, 0.01, VEST, ALL, 0.03);
      cube(s * 0.136 * h, hY(0.6), 0.0, 0.008 * h, 0.1 * h, 0.07 * h, VESTD, ALL, 0.03);
      cube(s * 0.125 * h, hY(0.724), 0.0, 0.032 * h, 0.008 * h, 0.088 * h, VESTD, ALL, 0.03); // shoulder strap
    }
    cube(0, hY(0.5), frontZ(rings, hY(0.5)) + 0.012, 0.125 * h, 0.012 * h, 0.01, CR, ALL, 0.02); // vest cream hem
    // apron + scarf
    const ay0 = hY(0.21), ay1 = hY(0.5), az0 = frontZ(rings, ay0) + 0.008, az1 = frontZ(rings, ay1) + 0.008;
    hexa([[-0.15 * h, ay0, az0 - 0.01], [0.15 * h, ay0, az0 - 0.01], [-0.085 * h, ay1, az1 - 0.01], [0.085 * h, ay1, az1 - 0.01], [-0.15 * h, ay0, az0 + 0.012], [0.15 * h, ay0, az0 + 0.012], [-0.085 * h, ay1, az1 + 0.012], [0.085 * h, ay1, az1 + 0.012]], AP, ALL, 0.03);
    loft([vr(hY(0.715), 0.1 * h, 0.085 * h), vr(hY(0.74), 0.098 * h, 0.083 * h), vr(hY(0.775), 0.08 * h, 0.07 * h)], 8, CR, { capA: CR, capB: null });
    obox([0.03 * h, hY(0.675), frontZ(rings, hY(0.7)) + 0.016 * h], [0.025 * h, 0, 0], [0, 0.04 * h, 0], [0, 0, 0.01 * h], CR);
    // arms: right hangs, left is bent and cradles the firewood
    const sl = { sleeve: BL, cuff: CR, hand: MIT, r: 0.044 * h };
    arm(1, { ...sl, elbow: (S) => add(S, [0.02 * h, -0.19 * h, 0.01 * h]), wrist: (E) => add(E, [0.005 * h, -0.16 * h, 0.03 * h]), handDir: [0, -1, 0.1], handLen: 0.075 * h });
    arm(-1, { ...sl, elbow: (S) => add(S, [-0.03 * h, -0.17 * h, 0.03 * h]), wrist: (E) => add(E, [0.0, -0.12 * h, 0.09 * h]), handDir: [0, -0.5, 0.85], handLen: 0.07 * h });
    use("armL");
    // firewood bundle held under the left arm: 4 hexagonal logs lying along z (cut ends cream), a band
    const bx0 = -0.185 * h, by0 = hY(0.37), bz0 = 0.1 * h;
    for (const [dx, dy] of [[-0.022, 0.0], [0.022, 0.0], [-0.0, 0.04], [0.0, -0.036]]) tube([bx0 + dx * h, by0 + dy * h, bz0 - 0.1 * h], [bx0 + dx * h, by0 + dy * h, bz0 + 0.115 * h], 0.021 * h, 0.021 * h, 6, BARK, { capA: CUT, capB: CUT });
    tube([bx0 - 0.03 * h, by0, bz0 + 0.0], [bx0 + 0.03 * h, by0, bz0 + 0.0], 0.001, 0.001, 4, hx("#4a3324"), { capA: null, capB: null });
    // head: parted brown hair, braid down the back
    const hr = head({ y0: hY(0.78), y1: hY(0.945), rx: 0.097 * h, rz: 0.09 * h, cz: 0.004 * h, eyeX: 0.039 * h, eyeW: 0.012 * h, eyeH: 0.013 * h, brow: [hx("#4B3223"), 0.016 * h, 0.006 * h], nose: 0.016 * h, mouth: 0.015 * h, eyeT: 0.52 });
    use("head");
    loft([vr(hY(0.83), 0.108 * h, 0.09 * h, 0, -0.02 * h), vr(hY(0.9), 0.111 * h, 0.085 * h, 0, -0.016 * h), vr(hY(0.955), 0.108 * h, 0.108 * h, 0, 0), vr(hY(0.985), 0.075 * h, 0.078 * h, 0, 0), vr(hY(1.0), 0.032 * h, 0.032 * h, 0, 0)], 8, HAIR, { capA: HAIRD, capB: HAIR });
    for (const s of [-1, 1]) { // hair framing the forehead (parted in the middle)
      hexa([[s * 0.0, hY(0.94), frontZ(hr, hY(0.94)) - 0.004], [s * 0.098 * h, hY(0.94), frontZ(hr, hY(0.94)) - 0.004], [s * 0.0, hY(0.915), frontZ(hr, hY(0.915)) - 0.004], [s * 0.098 * h, hY(0.86), frontZ(hr, hY(0.86)) - 0.004],
        [s * 0.0, hY(0.95), frontZ(hr, hY(0.94)) + 0.012], [s * 0.098 * h, hY(0.95), frontZ(hr, hY(0.94)) + 0.012], [s * 0.0, hY(0.925), frontZ(hr, hY(0.915)) + 0.012], [s * 0.098 * h, hY(0.86), frontZ(hr, hY(0.86)) + 0.006]], HAIR, ALL, 0.03);
    }
    for (let i = 0; i < 4; i++) { // 4-segment braid
      const y0 = hY(0.88 - i * 0.075), y1 = hY(0.88 - (i + 1) * 0.075), r0 = (0.036 - i * 0.004) * h, r1 = (0.036 - (i + 1) * 0.004) * h, z = -0.118 * h - i * 0.004 * h;
      loft([vr(y0, r0, r0, 0, z), vr(y0 - 0.012 * h, r0 * 1.15, r0 * 1.15, 0, z), vr(y1 + 0.012 * h, r1 * 1.15, r1 * 1.15, 0, z - 0.004 * h), vr(y1, r1, r1, 0, z - 0.004 * h)], 6, i % 2 ? HAIRD : HAIR, { capA: null, capB: i === 3 ? HAIRD : null });
    }
    bodyTopY = hY(0.995);
  } else { // child (big head, short body: joints lower than the adults', see npcPivots)
    const RED = pc("red", "#B83B32"), REDD = pc("redd", "#9E3028"), CR = hx("#E3DCCB"), GOLD = pc("gold", "#C99A3E"), GOLDD = pc("goldd", "#B58533"), POM = pc("pom", "#D4A74A"), TR = hx("#4F3A2C"), BT = hx("#5E4433"), HAIR = pc("hair", "#5A3B28"), SNOW = hx("#F2F6FA");
    legs({ trouser: TR, boot: BT, bootCuff: hx("#4a3627"), bootTop: 0.18 * h, r: 0.055 * h });
    use("torso");
    const rings = [vr(hY(0.27), 0.185 * h, 0.14 * h), vr(hY(0.38), 0.18 * h, 0.135 * h), vr(hY(0.5), 0.17 * h, 0.125 * h), vr(hY(0.58), 0.17 * h, 0.12 * h), vr(hY(0.62), 0.12 * h, 0.095 * h)];
    loft(rings, 8, [RED, RED, RED, RED], { capA: REDD, capB: RED });
    loft([vr(hY(0.255), 0.19 * h, 0.145 * h), vr(hY(0.3), 0.188 * h, 0.143 * h)], 8, CR, { capA: CR, capB: null }); // hem band
    cube(0, hY(0.44), frontZ(rings, hY(0.44)) + 0.004, 0.013 * h, 0.15 * h, 0.006, CR, [5], 0.02); // zipper strip
    for (const s of [-1, 1]) { // slanted gold pockets
      const py = hY(0.4), pz = frontZ(rings, py);
      obox([s * 0.1 * h, py, pz + 0.008], [0.032 * h, s * 0.012 * h, 0], [0, 0.007 * h, 0], [0, 0, 0.006], GOLD);
    }
    for (const yy of [0.34, 0.44, 0.54]) cube(0.03 * h, hY(yy), frontZ(rings, hY(yy)) + 0.01, 0.007 * h, 0.007 * h, 0.006, GOLD, ALL, 0.02);
    loft([vr(hY(0.5), 0.17 * h, 0.13 * h), vr(hY(0.55), 0.178 * h, 0.14 * h), vr(hY(0.6), 0.155 * h, 0.13 * h), vr(hY(0.625), 0.11 * h, 0.1 * h)], 8, GOLD, { capA: GOLD, capB: null }); // scarf
    obox([0.055 * h, hY(0.48), frontZ(rings, hY(0.52)) + 0.02 * h], [0.03 * h, 0, 0], [0, 0.09 * h, 0], [0, 0, 0.012 * h], GOLD); // scarf tail
    const sl = { sleeve: RED, cuff: CR, hand: REDD, r: 0.05 * h, handLen: 0.07 * h, handW: 0.04 * h };
    arm(-1, { ...sl, elbow: (S) => add(S, [-0.03 * h, -0.15 * h, 0.0]), wrist: (E) => add(E, [-0.005 * h, -0.12 * h, 0.03 * h]), handDir: [0, -1, 0.1] });
    const ra = arm(1, { ...sl, elbow: (S) => add(S, [0.03 * h, -0.15 * h, 0.01]), wrist: (E) => add(E, [0.015 * h, -0.11 * h, 0.06 * h]), handDir: [0, -1, 0.25] });
    use("armR");
    const sb = add(ra.H, [0.035 * h, -0.005 * h, 0.01 * h]), sr = 0.05 * h; // snowball: a faceted white lump
    loft([vr(sb[1] - sr * 0.9, sr * 0.5, sr * 0.5, sb[0], sb[2]), vr(sb[1] - sr * 0.3, sr * 0.95, sr * 0.95, sb[0], sb[2]), vr(sb[1] + sr * 0.4, sr * 0.9, sr * 0.9, sb[0], sb[2]), vr(sb[1] + sr * 0.9, sr * 0.45, sr * 0.45, sb[0], sb[2])], 6, SNOW, { capA: SNOW, capB: SNOW, jit: 0.04 });
    // head: big round child head, brown hair fringe, red beanie with a gold cuff and pom-pom
    const hr = head({ y0: hY(0.595), y1: hY(0.84), rx: 0.15 * h, rz: 0.138 * h, cz: 0.0, eyeX: 0.062 * h, eyeW: 0.019 * h, eyeH: 0.03 * h, nose: 0.018 * h, mouth: 0.018 * h, eyeT: 0.45 });
    use("head");
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; cube(Math.sin(a) * 0.19 * h, hY(0.8), Math.cos(a) * 0.178 * h - 0.005 * h, 0.006 * h, 0.026 * h, 0.006 * h, GOLDD, ALL, 0.02); } // cuff ribbing
    for (const s of [-1, 1]) cube(s * 0.148 * h, hY(0.73), -0.02 * h, 0.008 * h, 0.05 * h, 0.09 * h, HAIR, ALL, 0.03); // side hair
    cube(0, hY(0.755), frontZ(hr, hY(0.755)) + 0.003, 0.13 * h, 0.02 * h, 0.01, HAIR, ALL, 0.03); // fringe
    cube(-0.05 * h, hY(0.725), frontZ(hr, hY(0.725)) + 0.003, 0.055 * h, 0.014 * h, 0.01, HAIR, ALL, 0.03);
    cube(0.075 * h, hY(0.73), frontZ(hr, hY(0.73)) + 0.003, 0.04 * h, 0.012 * h, 0.01, HAIR, ALL, 0.03);
    loft([vr(hY(0.77), 0.172 * h, 0.16 * h, 0, -0.005 * h), vr(hY(0.835), 0.182 * h, 0.17 * h, 0, -0.005 * h)], 8, GOLD, { capA: GOLDD, capB: GOLD }); // cuff
    loft([vr(hY(0.835), 0.172 * h, 0.16 * h, 0, -0.005 * h), vr(hY(0.88), 0.16 * h, 0.15 * h, 0, -0.004 * h), vr(hY(0.92), 0.125 * h, 0.12 * h, 0, -0.002 * h), vr(hY(0.95), 0.07 * h, 0.068 * h, 0, 0), vr(hY(0.962), 0.03 * h, 0.03 * h, 0, 0)], 8, RED, { capA: null, capB: RED });
    loft([vr(hY(0.95), 0.014 * h, 0.014 * h, 0, 0), vr(hY(0.962), 0.04 * h, 0.04 * h, 0, 0), vr(hY(0.985), 0.038 * h, 0.038 * h, 0, 0), vr(hY(1.0), 0.014 * h, 0.014 * h, 0, 0)], 6, POM, { capA: POM, capB: POM });
    bodyTopY = hY(1.0);
  }

  // pass 2: bigger heads (the head bone's vertices grow about a point just above the neck; the child's head is already big)
  const HEAD_K = { elder_man: 1.3, elder_woman: 1.28, adult_man: 1.32, adult_woman: 1.32, child: 1.12 }[type];
  const anchor = bodyTopY - 0.35 * (bodyTopY - PV[2][1]);
  for (const m of [opaque, emissive]) for (let i = 0; i < m.bones.length; i++) if (m.bones[i] === 2) { m.positions[i * 3] *= HEAD_K; m.positions[i * 3 + 1] = anchor + (m.positions[i * 3 + 1] - anchor) * HEAD_K; m.positions[i * 3 + 2] *= HEAD_K; }
  bodyTopY = anchor + (bodyTopY - anchor) * HEAD_K;
  const tris = (opaque.indices.length + emissive.indices.length) / 3;
  return { type, height: h, opaque, emissive, tris, bodyTop: bodyTopY, bones: BONE_NAMES, parents: BONE_PARENT, pivots: npcPivots(h, type) };
}

// the pose of one NPC: rotations (radians, [x, y, z]) per bone plus a root bob. state: "idle" | "walk" | "nod".
// t: seconds (idle / nod: seconds since the state began) or the walk phase in radians (walk).
// The walk swings legs and arms opposite by sin(phase) * 0.45; the elder woman's arms stay on the basket (bob only), the arms that hold
// a prop swing less.
const ARM_SWING = { elder_man: [1, 0.2], elder_woman: [0, 0], adult_man: [1, 0], adult_woman: [0.25, 1], child: [1, 0.6] }; // [left, right] (R = character's right = +x)
export const NPC_LIMIT = 0.6;
export function npcPose(type, state, t = 0) {
  const k = ARM_SWING[type] || [1, 1];
  t = Number.isFinite(t) ? t : 0;
  const p = { rootY: 0, torso: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0] };
  const br = Math.sin(t * 1.7);
  if (state === "walk") {
    const s = Math.sin(t) * 0.45;
    p.legR[0] = -s; p.legL[0] = s;
    p.armR[0] = s * k[1]; p.armL[0] = -s * k[0];
    p.rootY = 0.012 * h0(type) * (1 + Math.cos(2 * t)) * 0.5;
    p.torso[0] = 0.04; p.torso[1] = 0.05 * Math.sin(t) * (type === "elder_woman" ? 0.3 : 1);
    p.head[0] = -0.02; p.head[1] = -p.torso[1] * 0.6;
  } else {
    p.torso[0] = 0.012 * br; p.head[0] = 0.02 * Math.sin(t * 1.7 + 0.6);
    p.armL[2] = -0.012 * br * (k[0] ? 1 : 0); p.armR[2] = 0.012 * br * (k[1] ? 1 : 0);
    p.rootY = 0.003 * (1 + br);
  }
  if (state === "nod") { const e = Math.min(1, Math.max(0, t / 1.0)); p.head[0] += 0.3 * Math.abs(Math.sin(Math.PI * 2 * e)); }
  return p;
}
const h0 = (type) => NPC_HEIGHT[type] || 1.3;
