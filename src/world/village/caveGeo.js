// T107: pure geometry (no Babylon, no DOM) of the way from the north gate to the cave that leads to Snow Mountain: the trodden path, the
// faceted rock outcrop with its dark arched mouth (3.5 m wide, 3.6 m high), a timber frame with a snow cap, icicles, two lanterns and
// the snowy boulders beside the path. Everything lands in the buffers the village props already use (opaque / snow / emissive / wood of
// propsGeo.js newAcc, and the path ribbon in the snow buffer), so it adds no mesh, no draw call and no material.
// Local frame of the cave: x = sideways (east), y = up, z = north along the path; z = 0 is the plane of the mouth. world = frame at the gate angle.
import { SEED, rng, hex, COL, CAVE_T } from "./terrainGeo.js";
import { addBoulder } from "./groundGeo.js";
import { tri, ctxFor, addLamp, addPath, areaPropsGeometry, trisOf, COL as PCOL, box, newAcc } from "./propsGeo.js";

const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// the opening (counter-clockwise from the left foot over the arch to the right foot) and the outer outline of the facade
export const MOUTH = [[-1.75, 0], [-1.8, 1.6], [-1.5, 2.8], [-0.8, 3.4], [0, 3.6], [0.8, 3.4], [1.5, 2.8], [1.8, 1.6], [1.75, 0]];
export const MOUTH_W = 3.55, MOUTH_H = 3.6, TUNNEL = 1.5;
const OUTLINE = [[-10, -0.3], [-9.5, 3.5], [-7, 7], [-3.5, 9], [0, 10], [3.5, 9.2], [7, 6.8], [9.8, 3.2], [10.5, -0.3]];

// area = assembleArea output. Returns { acc (opaque / snow / emissive / wood buffers), path ({ snow }), tris, items }.
export function caveGeometry(area) {
  const B = area.areaBounds, R = B.radius, T0 = B.cave ? B.cave.t : CAVE_T, ga = B.gateAngle, c = Math.cos(ga), s = Math.sin(ga);
  const W = (lat, y, t) => [lat * c + t * s, y, -lat * s + t * c]; // gate frame (lateral, up, along) -> world
  const acc = newAcc(), rnd = rng(SEED + 1070);
  const rock = acc.opaque, snow = acc.snow;
  const slate = hex(COL.slate), lilac = hex(COL.lilac), peak = hex(COL.peak), dark = hex("#1B1F33"), black = hex("#05060B"), ice = hex(COL.ice);
  const sun = [0.45, 0.6, 0.66], sunLen = Math.hypot(...sun);
  const items = { boulders: [], pines: [] };

  // -- the path: straight north from under the gate arch to the mouth (3 m wide, the village path colours), flaring into the gate path --
  const p0 = W(0, 0, R - 0.4), p1 = W(0, 0, T0 - 0.6);
  const path = { snow: { positions: [], normals: [], colors: [], indices: [] } };
  addPath(path.snow, { name: "cave", width: 3.0, pts: [[p0[0], p0[2]], [p1[0], p1[2]]], join: { start: true, end: true } }, { y: 0.06, seed: 11 });

  // -- the outcrop: facade rings (mouth -> middle -> outline), a back roof (outline -> ridge -> ground), the tunnel --
  const P = (lx, ly, lz) => W(lx, ly, T0 + lz);
  // a faceted triangle of the rock mass: colour from its light and slope (steep-ish upward faces carry snow); the normal points toward `hint`
  const facet = (a, b, cc, hint) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...n) || 1;
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) n = n.map((v) => -v);
    const ny = n[1] / l, lit = clamp01(((n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]) / (l * sunLen)) * 1.3 + 0.15);
    const cy = (a[1] + b[1] + cc[1]) / 3, sn = clamp01((ny - 0.38) * 4 + (cy > 6 ? 0.4 : 0));
    const rockC = mix(slate, lilac, lit), snowC = mix(shade(peak, 0.86), peak, lit);
    tri(rock, a, b, cc, shade(mix(rockC, snowC, sn), 0.9 + 0.2 * rnd()), hint);
  };
  const quad = (a, b, cc, d, hint) => { facet(a, b, cc, hint); facet(a, cc, d, hint); };
  const jit = (v, k) => v + (rnd() - 0.5) * k;
  const O = MOUTH.map(([x, y]) => P(x, y, 0));
  const Mid = MOUTH.map(([x, y], i) => {
    const o = OUTLINE[i], f = 0.5 + 0.08 * (rnd() - 0.5);
    return P(x + (o[0] - x) * f + (i && i < 8 ? jit(0, 0.6) : 0), Math.max(-0.2, y + (o[1] - y) * f + (i && i < 8 ? jit(0, 0.8) : 0)), jit(-0.2, 1.4) - 0.5 * Math.sin((i / 8) * Math.PI));
  });
  const Out = OUTLINE.map(([x, y], i) => P(jit(x, i && i < 8 ? 0.8 : 0), y + (i && i < 8 ? jit(0, 0.8) : 0), jit(0.9, 1.2)));
  const face = [0, 0.25, -1];
  for (let i = 0; i < 8; i++) {
    quad(O[i], O[i + 1], Mid[i + 1], Mid[i], face);
    quad(Mid[i], Mid[i + 1], Out[i + 1], Out[i], face);
  }
  // the back and the roof: outline -> ridge row -> the ground behind (closed against the hill)
  const Ridge = OUTLINE.map(([x, y], i) => P(x * 0.78 + jit(0, 0.6), y * 0.94, 6.5 + jit(0, 1.5) + (i === 4 ? 0.5 : 0)));
  const Back = OUTLINE.map(([x], i) => P(x * 0.5 + jit(0, 0.8), -0.3, 12.5 + jit(0, 1.0)));
  for (let i = 0; i < 8; i++) {
    quad(Out[i], Out[i + 1], Ridge[i + 1], Ridge[i], [0, 1, 0.25]);
    quad(Ridge[i], Ridge[i + 1], Back[i + 1], Back[i], [0, 0.6, 1]);
  }
  // the tunnel: dark walls to z = TUNNEL, a dark floor and a black back wall (nothing lit shows through)
  const Oi = MOUTH.map(([x, y]) => P(x * 0.96, y * 0.97, TUNNEL));
  const mid = P(0, 1.7, TUNNEL / 2);
  for (let i = 0; i < 8; i++) {
    const m = [(O[i][0] + O[i + 1][0] + Oi[i][0] + Oi[i + 1][0]) / 4, (O[i][1] + O[i + 1][1]) / 2, (O[i][2] + O[i + 1][2] + Oi[i][2] + Oi[i + 1][2]) / 4];
    const hint = [mid[0] - m[0], mid[1] - m[1], mid[2] - m[2]], k = shade(dark, 0.8 + 0.4 * rnd());
    tri(rock, O[i], O[i + 1], Oi[i + 1], k, hint); tri(rock, O[i], Oi[i + 1], Oi[i], k, hint);
  }
  const back = P(0, 1.7, TUNNEL), inward = W(0, 0, -1);
  for (let i = 0; i < 9; i++) tri(rock, Oi[i], Oi[(i + 1) % 9], back, black, inward); // the 9th closes the foot
  tri(rock, P(-1.75, 0.05, 0), P(1.75, 0.05, 0), P(1.75, 0.05, TUNNEL), dark, [0, 1, 0]); tri(rock, P(-1.75, 0.05, 0), P(1.75, 0.05, TUNNEL), P(-1.75, 0.05, TUNNEL), dark, [0, 1, 0]);

  // -- the timber frame (two posts and a beam with a snow cap), icicles under the arch, the sign board's blank plank --
  const at = W(0, 0, T0 - 0.35), fk = ctxFor(acc, { x: at[0], z: at[2], yaw: ga });
  for (const sx of [-1, 1]) {
    fk.put("wood", box(sx * 2.05, 1.95, 0, 0.34, 3.9, 0.34), PCOL_C("wood"));
    fk.put("opaque", box(sx * 2.05, 0.12, 0, 0.6, 0.24, 0.6), PCOL_C("stoneDark"), { top: PCOL_C("stone") });
  }
  fk.put("wood", box(0, 3.95, 0, 4.9, 0.38, 0.46), PCOL_C("woodDark"));
  fk.put("wood", box(0, 4.35, 0, 4.5, 0.34, 0.4), PCOL_C("wood"));
  fk.put("snow", box(0, 4.62, 0, 4.9, 0.2, 0.62), PCOL_C("snow"));
  for (const sx of [-1, 1]) fk.put("wood", box(sx * 1.55, 3.45, 0, 0.14, 1.0, 0.14, 0), PCOL_C("woodDark"));
  for (const [lx, ly, h] of [[-1.2, 3.0, 0.55], [-0.45, 3.45, 0.7], [0.3, 3.5, 0.45], [0.95, 3.15, 0.6], [1.4, 2.7, 0.4]]) {
    const top = P(lx, ly, -0.05), tip = P(lx + 0.02, ly - h, -0.05), a = [0.07, 0, 0], b = [-0.035, 0, 0.06], d = [-0.035, 0, -0.06];
    const ring = [a, b, d].map((o) => [top[0] + o[0] * c + o[2] * s, top[1], top[2] - o[0] * s + o[2] * c]);
    for (let i = 0; i < 3; i++) tri(snow, ring[i], ring[(i + 1) % 3], tip, shade(ice, 0.95 + 0.1 * (i % 2)), [ring[i][0] - top[0], -0.2, ring[i][2] - top[2]]);
  }
  // two lanterns on posts either side of the mouth (the village street lamp, its lantern turned toward the path)
  for (const sx of [-1, 1]) { const q = W(sx * 2.9, 0, T0 - 2.1); addLamp(acc, { x: q[0], z: q[2], yaw: ga + (sx < 0 ? 0 : Math.PI) }); }

  // -- snowy boulders beside the path (never on it: >= 2.8 m from the centre line) and two big ones framing the mouth --
  const boulder = (lat, t, r, h) => {
    const q = W(lat, 0, t), b = { x: q[0], y: -0.08, z: q[2], r, h, yaw: rnd() * 6.28 };
    addBoulder(rock, snow, b, rnd); items.boulders.push(b);
  };
  for (const [lat, t, r, h] of [[-4.6, T0 - 3.2, 1.6, 1.7], [4.8, T0 - 3.6, 1.8, 1.9], [-6.3, T0 - 6.5, 1.1, 1.0], [6.6, T0 - 7.5, 1.0, 0.9]]) boulder(lat, t, r, h);
  let t = T0 - 9;
  for (let i = 0; i < 5; i++, t -= 3.4 + 2.2 * rnd()) {
    const r = 0.45 + 0.5 * rnd(), side = i % 2 ? 1 : -1;
    boulder(side * (3.0 + r * 1.2 + 1.6 * rnd()), t, r, 0.4 + 0.45 * rnd());
  }
  return { acc, path, tris: trisOf(acc) + path.snow.indices.length / 3, items };
}

// the cave's colours from propsGeo's palette (hex -> rgba), lazily so the module cycle with propsGeo.js never matters
const colCache = {};
function PCOL_C(k) { return colCache[k] || (colCache[k] = hex(PCOL[k])); }

// areaPropsGeometry (propsGeo.js) plus the cave: same result shape { props, paths, tris } with the cave's rock, wood, lanterns, snow and the
// path merged in (props.js builds the meshes from it).
export function areaPropsWithCave(area, opts) {
  const base = areaPropsGeometry(area, opts);
  if (!area.areaBounds.cave) return base;
  const cave = caveGeometry(area);
  const into = (dst, src) => { const k0 = dst.positions.length / 3; for (const key of ["positions", "normals", "colors"]) for (const v of src[key]) dst[key].push(v); for (const i of src.indices) dst.indices.push(i + k0); };
  for (const key of ["opaque", "snow", "emissive", "wood"]) into(base.props[key], cave.acc[key]);
  into(base.paths.snow, cave.path.snow);
  const props = { ...base.props, tris: trisOf(base.props) }, paths = { ...base.paths, tris: base.paths.tris + cave.path.snow.indices.length / 3 };
  return { props, paths, tris: props.tris + paths.tris, cave };
}
