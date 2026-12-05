// Stream crossing look at a gapRun `brook` gap (T56). Pure (no Babylon, no DOM): flat-shaded geometry in the decor's
// lit mesh (decor/index.js appends it to the chunk's `solid`, so it costs no draw call and no new shader).
//
//   brookGeometry(b) -> { p, n, c, uv }   b = a stage `brooks` entry { x, y, z, yaw, gap, angle, width } (natural.js)
//     - bright lip: a row of pale flat stones along each end line of the gap (tops just above the path, faces down
//       to the water), so the edges read as light rocky rims instead of dark earth walls;
//     - broken little bridge: on each side of the gap, two mossy wooden posts just outside the path edges with a
//       snapped rail stub, and two short snapped plank stubs lying on the path end and poking out over the gap.
//   Wood parts carry the shared wood texture (uv.v + WOOD_FLAG, like the trees' trunks); stones and moss point at the
//   ground texture's white texel. Visual only: no collision (the stones and planks stick up at most ~0.1 m).
// The end lines are the cut lines of the platforms (ribbon startCut / endCut): at lateral offset t (+ = left) the near
// end sits at s = -gap / 2 + k t and the far end at s = +gap / 2 + k t along the path from the gap centre, k = tan(angle).
import { tri, rgb, mix, frustum, geo, blob, wuv } from "./models.js";
import { WOOD_FLAG } from "../textures/wood.js";
import { NEUTRAL_UV as GROUND_NEUTRAL_UV } from "../textures/ground.js";
import { brookFrame } from "./ground.js";

export const BROOK_COLORS = {
  stone: ["#ece7f3", "#ddd6ea", "#f3eee2", "#d8d2e6"], stoneFace: "#c9c1d9", stoneLow: "#a49cb8",
  post: "#8a5f44", postDark: "#5e3f2f", plank: "#c79a74", plankDark: "#a87c5e", moss: "#4cc47e", mossLight: "#6fdc94",
};
const C = BROOK_COLORS;
export const LIP = { up: 0.035, depth: 0.4, over: 0.06, face: 0.62, slab: 0.85 };

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const add3 = (a, b, f = 1) => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f];

// A wooden slab from A to B (its long axis, may tilt), `w` wide (horizontal, across), `th` thick, wood grain along it.
// tipCut (m): the B end is snapped at a slant (one corner shorter), so it reads as broken.
function plank(g, A, B, w, th, col, tipCut = 0) {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return;
  const d = [dx / len, dy / len, dz / len], hl = Math.hypot(d[0], d[2]) || 1;
  const s = [-d[2] / hl * w / 2, 0, d[0] / hl * w / 2]; // across, horizontal
  const up = [0, th, 0];
  const bL = add3(B, d, -tipCut); // the left corner of the snapped end is shorter
  const c = {
    a0: add3(A, s, -1), a1: add3(A, s, 1), b0: add3(bL, s, -1), b1: add3(B, s, 1),
  };
  const top = (q) => add3(q, up);
  const W = (q, along) => wuv(g, along, (q === c.a0 || q === c.b0 ? 0 : w) + (A[0] * 3.1 + A[2] * 1.7) % 1);
  const lenL = len - tipCut;
  const dark = mix(col, [0, 0, 0], 0.25);
  // top, bottom
  tri(g, top(c.a0), top(c.a1), top(c.b1), col, [0, 1, 0], [W(c.a0, 0), W(c.a1, 0), W(c.b1, len)]);
  tri(g, top(c.a0), top(c.b1), top(c.b0), col, [0, 1, 0], [W(c.a0, 0), W(c.b1, len), W(c.b0, lenL)]);
  tri(g, c.a0, c.b1, c.a1, dark, [0, -1, 0], [W(c.a0, 0), W(c.b1, len), W(c.a1, 0)]);
  tri(g, c.a0, c.b0, c.b1, dark, [0, -1, 0], [W(c.a0, 0), W(c.b0, lenL), W(c.b1, len)]);
  // sides and ends
  const quad = (p, q, out, u0, u1) => {
    tri(g, p, q, top(q), dark, out, [wuv(g, u0, 0), wuv(g, u1, 0), wuv(g, u1, th)]);
    tri(g, p, top(q), top(p), dark, out, [wuv(g, u0, 0), wuv(g, u1, th), wuv(g, u0, th)]);
  };
  quad(c.a0, c.b0, [-s[0], 0, -s[2]], 0, lenL);
  quad(c.a1, c.b1, [s[0], 0, s[2]], 0, len);
  quad(c.b0, c.b1, d, 0, w);
  quad(c.a0, c.a1, [-d[0], -d[1], -d[2]], 0, w);
}

export function brookGeometry(b) {
  const g = geo(GROUND_NEUTRAL_UV, WOOD_FLAG);
  const f = brookFrame(b), hw = (b.width || 6) / 2, y = b.y, k = f.k;
  const T = [f.T[0], 0, f.T[1]], N = [f.N[0], 0, f.N[1]];
  const seed = b.x * 0.71 + b.z * 1.37;
  // point on the end line `sEnd` (-gap/2 near, +gap/2 far) at lateral t, `inward` m back onto the platform, height dy
  const at = (sEnd, inward, t, dy) => {
    const s = sEnd + k * t + inward;
    return [b.x + T[0] * s + N[0] * t, y + dy, b.z + T[2] * s + N[2] * t];
  };
  for (const [sEnd, dir] of [[-b.gap / 2, -1], [b.gap / 2, 1]]) { // dir: from the end line back onto its platform
    const inDir = [T[0] * dir, 0, T[2] * dir], outDir = [-inDir[0], 0, -inDir[2]];
    // ---- bright lip: pale flat stones along the end line
    const span = 2 * (hw + 0.12), n = Math.max(3, Math.round(span / LIP.slab));
    for (let i = 0; i < n; i++) {
      const h = hash(seed + i * 3.7 + dir * 11.1);
      const t0 = -hw - 0.12 + (span * i) / n + 0.02, t1 = -hw - 0.12 + (span * (i + 1)) / n - 0.02;
      const depth = LIP.depth + 0.14 * h, top = LIP.up + 0.015 * hash(seed + i * 5.3 + dir);
      const o0 = at(sEnd, -LIP.over * dir, t0, top), o1 = at(sEnd, -LIP.over * dir, t1, top);
      const i0 = add3(o0, inDir, depth + LIP.over), i1 = add3(o1, inDir, depth * (0.85 + 0.3 * hash(seed + i)) + LIP.over);
      const col = rgb(C.stone[Math.floor(h * C.stone.length) % C.stone.length]);
      tri(g, i0, i1, o1, col, [0, 1, 0]);
      tri(g, i0, o1, o0, col, [0, 1, 0]);
      // the front face, down to just under the water, bulging out a little at mid height
      const face = rgb(C.stoneFace), low = rgb(C.stoneLow);
      const m0 = add3(add3(o0, outDir, 0.04), [0, -LIP.face * 0.45, 0]), m1 = add3(add3(o1, outDir, 0.04), [0, -LIP.face * 0.45, 0]);
      const l0 = add3(o0, [0, -LIP.face - top, 0]), l1 = add3(o1, [0, -LIP.face - top, 0]);
      tri(g, o0, o1, m1, [col, col, face], outDir);
      tri(g, o0, m1, m0, [col, face, face], outDir);
      tri(g, m0, m1, l1, [face, face, low], outDir);
      tri(g, m0, l1, l0, [face, low, low], outDir);
      // slab sides (seen through the small joints)
      const sideL = [-N[0], 0, -N[2]];
      tri(g, i0, o0, m0, face, sideL); tri(g, i0, m0, add3(i0, [0, -0.12, 0]), face, sideL);
      tri(g, i1, o1, m1, face, N); tri(g, i1, m1, add3(i1, [0, -0.12, 0]), face, N);
    }
    // ---- broken little bridge: two mossy posts just outside the path edges
    for (const side of [-1, 1]) {
      const h = hash(seed + side * 7.3 + dir * 2.9);
      const base = at(sEnd, 0.22 * dir, side * (hw + 0.3), 0);
      const top = 0.85 + 0.2 * h;
      frustum(g, { r0: 0.14, r1: 0.11, y0: y - 1.0, y1: y + top, x0: base[0], z0: base[2], x1: base[0], z1: base[2], sides: 6, c0: C.postDark, c1: C.post, wood: true });
      blob(g, [0.16, 0.08, 0.16], [base[0], y + top + 0.02, base[2]], C.moss, { sides: 6, stacks: 2, yaw: h * 6 });
      const lump = add3(base, outDir, 0.1);
      blob(g, [0.1, 0.2, 0.09], [lump[0], y + top * 0.45, lump[2]], C.mossLight, { sides: 5, stacks: 2, yaw: h * 4 });
      // snapped rail stub: from the post top out over the gap, sagging a little
      const r0 = [base[0], y + top - 0.12, base[2]], r1 = add3(add3(r0, outDir, 0.42 + 0.12 * h), [0, -0.1, 0]);
      plank(g, add3(r0, inDir, 0.06), r1, 0.09, 0.07, rgb(C.plankDark), 0.05);
    }
    // ---- two snapped plank stubs lying on the path end, poking out over the gap and tipping down
    for (const t of [-hw * 0.42, hw * 0.3]) {
      const h = hash(seed + t * 3.3 + dir * 5.1);
      const tt = t + (h - 0.5) * 0.4;
      const A = at(sEnd, (0.55 + 0.15 * h) * dir, tt, 0.045), B = at(sEnd, -(0.26 + 0.1 * h) * dir, tt, -0.02);
      plank(g, A, B, 0.24, 0.055, mix(rgb(C.plank), rgb(C.plankDark), h * 0.6), 0.08 + 0.06 * h);
    }
  }
  return g;
}
