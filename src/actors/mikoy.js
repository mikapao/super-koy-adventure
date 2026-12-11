import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";

// Mikoy: an original chibi magical girl, rebuilt from the owner's turnaround (team/art/mikoy-turnaround.jpg).
// Low-poly, flat-shaded facets, coloured per face (vertex colours), with code animation.
// createMikoy(scene, { pose, outfit }?) -> { root, setState(name), update(dt, speed01), meshes, setOutfit(name), outfit() }
//   root     TransformNode at her feet, facing +Z. The caller positions it and sets rotation.y (yaw).
//   setState idle | run | sprint | jump | fall | shoot | hurt | sit (T111: on the sled) (unknown names are ignored).
//   update   dt in seconds; speed01 = horizontal speed / sprint speed (0..1), scales the run cycle.
//            Non-finite or negative dt / speed are treated as 0.
//   pose     optional state name: freezes that pose (for screenshots, ?pose=<state>); setState is ignored.
//   outfit   T123: "dress" (default) | "winter" (pink puffer jacket). Both are built up front with the same 4 materials;
//            setOutfit(name) only enables / disables meshes (no new shaders). `meshes` lists both outfits.
// About 1.15 m to the top of the hair (1.3 m to the bunny-ear tips), 4 materials, ~5.7k triangles.

export const MIKOY_STATES = ["idle", "run", "sprint", "jump", "fall", "shoot", "hurt"];
// T111: "sit" (on the sled) is a state too, but not in MIKOY_STATES (tests pin that list to the 7 walking states): setState / ?pose= accept it.
const ALL_STATES = [...MIKOY_STATES, "sit"];

const C = {
  skin: "#f2d3b5",
  hair: "#3e4457",
  hairIn: "#30343f",  // inside of the hair curtain
  band: "#d9c3df",    // bunny ears (solid pale lilac)
  dress: "#e9a6c4",
  trim: "#f2bdd4",    // sleeve cuffs
  under: "#cf8cad",   // skirt underside
  cape: "#8a63b0",
  capeIn: "#6c4c92",
  legs: "#5f73a3",
  shoe: "#5b72b8",
  strap: "#4a5d9e",
  stick: "#7a5236",
  eye: "#4a4240",     // matte dark grey-brown, as in the reference
  brow: "#3a3234",
  mouth: "#3a2a2e",
  blush: "#e9979a",  // blush centre; fades to the skin at the edge
  nose: "#dcae90",    // nose sides below the tip, and the soft shadow under it (fades to the skin)
  noseUnder: "#c58f74", // underside of the nose
  white: "#ffffff",   // glow meshes: the colour comes from the material
  gold: "#e0b340",
  // T123 winter outfit: the pink quilted puffer jacket (vertex colours on the cloth material, no new material)
  jacket: "#eca9c7",
  jacketLight: "#f4c0d8", // hem band, collar rim
  jacketDark: "#d690b3",  // quilt seams, zip placket, pocket flap edges, cuffs
  frill: "#d68fb3",       // the short skirt frill below the jacket
};
const HEAD_SCALE = 1; // owner 2026-12-02: match the reference exactly

const rgb = (hex) => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b]; };
const COL = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, rgb(v)]));

// Baked facet shading (model space) so the low-poly facets read from any side, also away from the sun.
// Mostly "lit from above", a little from her right, so the back is not much darker than the front (the game camera sees her back).

// ---- Geometry: every triangle gets its own 3 vertices, its face normal and one colour (flat shading) ----
function geo() { return { p: [], n: [], c: [] }; }

// Adds triangle a,b,c. If `expect` is given, the winding is flipped when needed so the normal points along it.
// col: one [r,g,b] for the whole facet, or [[r,g,b] x 3] per vertex (soft gradients: blush, nose).
function tri(g, a, b, c, col, expect) {
  let cols = Array.isArray(col[0]) ? col : [col, col, col];
  // Babylon's face normal (left-handed): cross(a - b, c - b)
  const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2];
  const vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-12) return; // degenerate (apex rings)
  nx /= len; ny /= len; nz /= len;
  if (expect && nx * expect[0] + ny * expect[1] + nz * expect[2] < 0) {
    [b, c] = [c, b];
    cols = [cols[0], cols[2], cols[1]];
    nx = -nx; ny = -ny; nz = -nz;
  }
  const s = 0.82 + 0.16 * ny + 0.08 * nx + 0.03 * nz;
  [a, b, c].forEach((v, i) => {
    g.p.push(v[0], v[1], v[2]);
    g.n.push(nx, ny, nz);
    g.c.push(cols[i][0] * s, cols[i][1] * s, cols[i][2] * s, 1);
  });
}

const sp = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n); // superellipse: n = 2 ellipse, n > 2 boxier
// Soft pleats/ruffles: radius r that swells and dips smoothly `count` times around (a lathe radius function).
const pleat = (r, amp, count, phase = 0) => (th) => r * (1 + amp * Math.cos(count * th + phase));

// Lathe around the Y axis. List outer surfaces top to bottom (that is what makes their normals face out).
// rings: [{ y, r | rx+rz, k?, wave?, a0?, a1?, c? }] (y/rx/rz may be fn(theta)).
// theta is measured from +Z (front) towards +X. o: { sides, n, rot, a0, a1 (partial arc), x, z, c,
// capStart, capEnd, capColor, capStartColor, loop (close the profile back to ring 0), closeEnds (cap the arc ends) }.
function lathe(g, rings, o) {
  const S = o.sides, n = o.n || 2;
  const arc = o.a1 != null;
  const cols = arc ? S + 1 : S;
  const ox = o.x || 0, oz = o.z || 0;
  const list = o.loop ? [...rings, rings[0]] : rings;
  const pts = list.map((r) => {
    const row = [];
    const a0 = r.a0 ?? o.a0 ?? 0, a1 = r.a1 ?? o.a1 ?? Math.PI * 2;
    for (let j = 0; j < cols; j++) {
      const th = (o.rot || 0) + a0 + ((a1 - a0) * j) / S;
      const val = (v) => (typeof v === "function" ? v(th, j) : v);
      const k = (r.k ?? 1) * (r.wave ? 1 + (j % 2 ? r.wave : -r.wave) : 1);
      const rx = val(r.rx ?? r.r) * k, rz = val(r.rz ?? r.r) * k;
      row.push([ox + rx * sp(Math.sin(th), n), val(r.y), oz + rz * sp(Math.cos(th), n)]);
    }
    return row;
  });
  const rad = (v) => Math.hypot(v[0] - ox, v[2] - oz);
  for (let i = 0; i < pts.length - 1; i++) {
    const col = COL[list[i].c || o.c];
    for (let j = 0; j < S; j++) {
      const j2 = (j + 1) % cols;
      const A = pts[i][j], B = pts[i][j2], Cc = pts[i + 1][j2], D = pts[i + 1][j];
      const cx = (A[0] + B[0] + Cc[0] + D[0]) / 4 - ox, cz = (A[2] + B[2] + Cc[2] + D[2]) / 4 - oz;
      const cl = Math.hypot(cx, cz) || 1;
      const dy = (Cc[1] + D[1] - A[1] - B[1]) / 2;
      const dr = (rad(Cc) + rad(D) - rad(A) - rad(B)) / 2;
      const e = [(cx / cl) * -dy, dr, (cz / cl) * -dy];
      tri(g, A, B, Cc, col, e);
      tri(g, A, Cc, D, col, e);
    }
  }
  const cap = (i, other) => {
    const row = pts[i];
    const cy = row.reduce((s, v) => s + v[1], 0) / row.length;
    const ctr = [ox, cy, oz];
    const e = [0, Math.sign(cy - pts[other][0][1]) || 1, 0];
    const col = COL[(i === 0 && o.capStartColor) || o.capColor || list[i].c || o.c];
    for (let j = 0; j < S; j++) tri(g, ctr, row[j], row[(j + 1) % cols], col, e);
  };
  if (o.capStart) cap(0, 1);
  if (o.capEnd) cap(pts.length - 1, pts.length - 2);
  if (arc && o.closeEnds) {
    for (const [j, sgn] of [[0, -1], [S, 1]]) {
      const th = (o.rot || 0) + (j === 0 ? (rings[0].a0 ?? o.a0) : (rings[0].a1 ?? o.a1));
      const e = [sgn * Math.cos(th), 0, -sgn * Math.sin(th)];
      const col = COL[o.c];
      for (let i = 1; i < pts.length - 2; i++) tri(g, pts[0][j], pts[i][j], pts[i + 1][j], col, e);
    }
  }
  return g;
}

// A flat shape in the XY plane (star-shaped around (cx, cy)), extruded from z0 to z1. bulge puffs the faces.
// o.frontOnly: only the +Z face (decals on the face: eyes, blush).
function plate(g, pts2, z0, z1, colName, o = {}) {
  const col = COL[colName];
  const cx = o.cx || 0, cy = o.cy || 0, b = o.bulge || 0;
  const F = [cx, cy, z1 + b], Bk = [cx, cy, z0 - b];
  for (let i = 0; i < pts2.length; i++) {
    const a = pts2[i], c = pts2[(i + 1) % pts2.length];
    tri(g, F, [a[0], a[1], z1], [c[0], c[1], z1], col, [0, 0, 1]);
    if (o.frontOnly) continue;
    tri(g, Bk, [a[0], a[1], z0], [c[0], c[1], z0], col, [0, 0, -1]);
    const e = [(a[0] + c[0]) / 2 - cx, (a[1] + c[1]) / 2 - cy, 0];
    tri(g, [a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], col, e);
    tri(g, [a[0], a[1], z0], [c[0], c[1], z1], [a[0], a[1], z1], col, e);
  }
  return g;
}
const ellipse = (rx, ry, k = 8, cy = 0) =>
  Array.from({ length: k }, (_, i) => [rx * Math.sin((i * Math.PI * 2) / k), cy + ry * Math.cos((i * Math.PI * 2) / k)]);
// Vertical capsule (rounded rectangle): half width w, half height h, k segments per round end.
const capsule = (w, h, k = 6) => {
  const end = (cy, a0) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + (i * Math.PI) / k; return [w * Math.cos(a), cy + w * Math.sin(a)]; });
  return [...end(h - w, 0), ...end(-(h - w), Math.PI)];
};
const starPts = (r) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 === 0 ? r : r * 0.45;
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });

// Lathe radius with several cosine waves around: parts = [[amp, count, phase?], ...] (pleats + ruffles).
const wavy = (r, parts) => (th) => r * (1 + parts.reduce((s, [a, k, ph = 0]) => s + a * Math.cos(k * th + ph), 0));

// ---- Face paint: flat shapes laid onto the head skin facets (no relief, like paint on the surface) ----
// Convex polygon `poly` (XY) clipped to triangle a,b,c (XY), Sutherland-Hodgman.
function clipXY(poly, a, b, c) {
  if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b];
  let out = poly;
  for (const [p, q] of [[a, b], [b, c], [c, a]]) {
    const side = (v) => (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]);
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const u = inp[i], v = inp[(i + 1) % inp.length], su = side(u), sv = side(v);
      if (su >= 0) out.push(u);
      if ((su >= 0) !== (sv >= 0)) { const k = su / (su - sv); out.push([u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k]); }
    }
    if (out.length < 3) return [];
  }
  return out;
}
// Front-facing facets of a geometry: [{ a, b, c, n }]
const frontFacets = (s) => {
  const out = [];
  for (let i = 0; i < s.p.length; i += 9) {
    if (s.n[i + 2] < 0.15) continue;
    const v = (k) => [s.p[i + k], s.p[i + k + 1], s.p[i + k + 2]];
    out.push({ a: v(0), b: v(3), c: v(6), n: [s.n[i], s.n[i + 1], s.n[i + 2]] });
  }
  return out;
};
const onPlane = (f, x, y) => f.a[2] - (f.n[0] * (x - f.a[0]) + f.n[1] * (y - f.a[1])) / f.n[2];
// Surface point and facet normal of the skin seen straight from the front at (x, y).
function surfaceAt(facets, x, y) {
  const d = 0.0005, sq = [[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d]];
  for (const f of facets) if (clipXY(sq, f.a, f.b, f.c).length) return { p: [x, y, onPlane(f, x, y)], n: f.n };
  return { p: [x, y, 0], n: [0, 0, 1] };
}
// Paints convex XY polygon `poly` onto the facets, moved `lift` along `dir` (one direction for all pieces, so they stay joined).
function paint(g, facets, poly, colName, lift, dir) {
  for (const f of facets) {
    const piece = clipXY(poly, f.a, f.b, f.c);
    if (!piece.length) continue;
    const v = piece.map(([x, y]) => [x + dir[0] * lift, y + dir[1] * lift, onPlane(f, x, y) + dir[2] * lift]);
    for (let k = 1; k < v.length - 1; k++) tri(g, v[0], v[k], v[k + 1], COL[colName], f.n);
  }
  return g;
}
// Soft round patch: solid colIn inside `core` (0..1 of the radius), then fading linearly to colOut at the
// ellipse rim (rx, ry). Built as k wedges from the centre (each split into a solid core triangle and a fading
// quad), clipped to the facets; the fade is exact because it is linear inside each quad.
// With colOut = skin and the skin material, the rim melts into the face (no visible edge, no ring).
function paintSoft(g, facets, cx, cy, rx, ry, k, colIn, colOut, lift, dir, core = 0) {
  const A = COL[colIn], B = COL[colOut];
  const rim = ellipse(rx, ry, k).map(([x, y]) => [cx + x, cy + y]);
  const at = (p, s) => [cx + (p[0] - cx) * s, cy + (p[1] - cy) * s];
  for (let i = 0; i < k; i++) {
    const p = rim[i], q = rim[(i + 1) % k];
    const ux = p[0] - cx, uy = p[1] - cy, vx = q[0] - cx, vy = q[1] - cy, det = ux * vy - uy * vx;
    const mix = ([x, y]) => {
      const dx = x - cx, dy = y - cy;
      const r = (dx * vy - dy * vx) / det + (ux * dy - uy * dx) / det; // 0 centre .. 1 rim, linear in x, y
      const t = Math.min(1, Math.max(0, (r - core) / (1 - core)));
      return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    };
    const parts = core > 0 ? [[[cx, cy], at(p, core), at(q, core)], [at(p, core), p, q, at(q, core)]] : [[[cx, cy], p, q]];
    for (const poly of parts) {
      for (const f of facets) {
        const piece = clipXY(poly, f.a, f.b, f.c);
        if (!piece.length) continue;
        const v = piece.map(([x, y]) => [x + dir[0] * lift, y + dir[1] * lift, onPlane(f, x, y) + dir[2] * lift]);
        for (let j = 1; j < v.length - 1; j++) tri(g, v[0], v[j], v[j + 1], [mix(piece[0]), mix(piece[j]), mix(piece[j + 1])], f.n);
      }
    }
  }
  return g;
}
// A thin brush stroke along pts (XY) as convex quads; width w(u) with u = 0..1 along the stroke.
function stroke(pts, w) {
  const nrm = pts.map((_, i) => {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)];
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
    const h = w(i / (pts.length - 1)) / 2;
    return [(-dy / l) * h, (dx / l) * h];
  });
  const quads = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], np = nrm[i], nq = nrm[i + 1];
    quads.push([[p[0] + np[0], p[1] + np[1]], [p[0] - np[0], p[1] - np[1]], [q[0] - nq[0], q[1] - nq[1]], [q[0] + nq[0], q[1] + nq[1]]]);
  }
  return quads;
}
// Moves a geometry so `c` becomes its origin (the mesh is then placed at c).
function recentre(g, c) {
  for (let i = 0; i < g.p.length; i += 3) { g.p[i] -= c[0]; g.p[i + 1] -= c[1]; g.p[i + 2] -= c[2]; }
  return g;
}

export function createMikoy(scene, opts = {}) {
  // ---- Materials: colours come from the vertices; the material sets how much self-light each part gets ----
  const material = (name, emissive) => {
    const m = new StandardMaterial("mikoy-" + name, scene);
    m.diffuseColor = Color3.White();
    m.emissiveColor = new Color3(emissive, emissive, emissive);
    m.specularColor = Color3.Black();
    return m;
  };
  const mat = {
    cloth: material("cloth", 0.8),
    skin: material("skin", 0.85),
    hair: material("hair", 0.95), // dark hair needs more self-light to keep its facets readable
    glow: material("glow", 0),
  };
  const GOLD = Color3.FromHexString(C.gold);
  mat.glow.diffuseColor = GOLD.clone();
  mat.glow.emissiveColor = GOLD.scale(0.75);

  const meshes = [];
  const node = (name, parent, x = 0, y = 0, z = 0) => {
    const n = new TransformNode("mikoy-" + name, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    return n;
  };
  // Turns a geometry into a mesh under `parent` at (x, y, z).
  const build = (name, g, parent, material, x = 0, y = 0, z = 0) => {
    const m = new Mesh("mikoy-" + name, scene);
    const vd = new VertexData();
    vd.positions = g.p;
    vd.normals = g.n;
    vd.colors = g.c;
    vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
    vd.applyToMesh(m);
    m.parent = parent;
    m.position.set(x, y, z);
    m.material = material;
    m.isPickable = false;
    meshes.push(m);
    return m;
  };

  // ---- Skeleton ----
  const NECK_Y = 0.76;
  const root = new TransformNode("mikoy", scene);
  const body = node("body", root);                   // bob, lean, squash (pivot at the feet)
  const head = node("head", body, 0, NECK_Y, 0);     // pivot at the neck
  head.scaling.setAll(HEAD_SCALE);
  const HAIR_PIVOT = [0, 0.27, -0.03];               // in head space: back of the crown
  const hairSway = node("hairSway", head, ...HAIR_PIVOT);
  const CAPE_PIVOT = [0, 0.76, -0.06];               // in body space: back of the neck
  const cape = node("cape", body, ...CAPE_PIVOT);
  const legL = node("legL", body, -0.075, 0.34, 0);
  const legR = node("legR", body, 0.075, 0.34, 0);
  const armL = node("armL", body, -0.15, 0.715, 0);
  const armR = node("armR", body, 0.15, 0.715, 0);   // her right hand (+X when facing +Z) holds the wand

  // ---- Body: bodice, two-tier ruffled skirt, collar ----
  const bodyCloth = geo();
  const BODICE = [
    { y: 0.765, rx: 0.045, rz: 0.04 },
    { y: 0.748, rx: 0.088, rz: 0.066 }, // flatter shoulder line (as in the reference)
    { y: 0.72, rx: 0.123, rz: 0.087 },
    { y: 0.66, rx: 0.12, rz: 0.088 },
    { y: 0.56, rx: 0.106, rz: 0.082 },
    { y: 0.5, rx: 0.106, rz: 0.082 },
  ];
  lathe(bodyCloth, BODICE, { sides: 12, n: 2.4, rot: Math.PI / 12, c: "dress", capStart: true, capEnd: true });
  // Bodice radii [rx, rz] at height y (between its rings), so the collar can lie on it.
  const bodiceAt = (y) => {
    const b = BODICE;
    if (y >= b[0].y) return [b[0].rx, b[0].rz];
    for (let i = 0; i < b.length - 1; i++) {
      if (y <= b[i].y && y >= b[i + 1].y) {
        const k = (b[i].y - y) / (b[i].y - b[i + 1].y);
        return [b[i].rx + (b[i + 1].rx - b[i].rx) * k, b[i].rz + (b[i + 1].rz - b[i].rz) * k];
      }
    }
    return [b[b.length - 1].rx, b[b.length - 1].rz];
  };
  // Two separate tiers. Each: soft pleated shell, then a flatter ruffled frill whose scallops dip where they
  // swell out, then tucked under (darker underside). The upper tier overlaps the top of the lower one.
  const SK = 96, PL = 8, RF = 16; // 12 sides per pleat, 6 per ruffle
  // o.top: colour of the band just under the top (shadow of the tier above); o.frill: colour of the ruffle frill.
  const tier = (y0, r0, y1, r1, hem, ph, rzK, o = {}) => {
    const h = y0 - y1, rz = (r) => r * rzK;
    const ruf = (r) => wavy(r, [[0.04, PL, ph], [0.035, RF]]);
    return [
      { y: y0, rx: r0[0], rz: r0[1] },
      { y: y0 - h * 0.35, rx: wavy(r0[0] + (r1 - r0[0]) * 0.5, [[0.018, PL, ph]]), rz: wavy(rz(r0[0] + (r1 - r0[0]) * 0.5), [[0.018, PL, ph]]), c: o.top },
      { y: y0 - h * 0.75, rx: wavy(r0[0] + (r1 - r0[0]) * 0.85, [[0.03, PL, ph]]), rz: wavy(rz(r0[0] + (r1 - r0[0]) * 0.85), [[0.03, PL, ph]]) },
      { y: y1, rx: wavy(r1, [[0.04, PL, ph]]), rz: wavy(rz(r1), [[0.04, PL, ph]]), c: o.frill },
      { y: (th) => y1 - hem * (0.6 + 0.4 * Math.cos(RF * th)), rx: ruf(r1 * 1.08), rz: ruf(rz(r1 * 1.08)), c: "under" },
      { y: y1 + 0.006, rx: r1 * 0.86, rz: rz(r1 * 0.86), c: "under" },
    ];
  };
  // Upper tier: wider hem that stands out over the lower tier, lighter frill; the lower tier is shaded just under it.
  lathe(bodyCloth, tier(0.568, [0.112, 0.088], 0.425, 0.245, 0.02, 0, 0.74, { frill: "trim" }), { sides: SK, c: "dress", capStart: true });
  lathe(bodyCloth, tier(0.48, [0.15, 0.125], 0.372, 0.24, 0.016, Math.PI, 0.81, { top: "under" }), { sides: SK, c: "dress", capEnd: true, capColor: "under" });
  // Cape collar: a soft, rounded purple wrap around the base of the neck. It follows the bodice surface (a sheet
  // about 1 cm thick with a rolled lower edge), is a wide, flat band across the chest with a shallow dip at the centre
  // (the dress neckline shows), and rises only at the sides onto the shoulder tops so it tucks in under the sleeve puffs.
  // No corners: top and bottom edges are smooth curves. At the back it runs into the top of the cape.
  const front = (th) => Math.max(0, Math.cos(th));
  const side = (th) => Math.sin(th) ** 2;
  const colTop = (th) => 0.769 - 0.012 * front(th) ** 4;
  const colBot = (th) => 0.722 + 0.024 * side(th) ** 6 + 0.004 * front(th) ** 6; // flat across the chest, rises only under the sleeves
  const colAt = (k) => (th) => colTop(th) + (colBot(th) - colTop(th)) * k;
  // ring on the bodice at height yf(th), `off` metres out from it
  const onBodice = (yf, off) => ({
    y: yf,
    rx: (th) => bodiceAt(yf(th))[0] + off,
    rz: (th) => bodiceAt(yf(th))[1] + off,
  });
  lathe(bodyCloth, [
    onBodice(colTop, 0.004),
    onBodice(colAt(0.08), 0.009),
    onBodice(colAt(0.5), 0.012),
    onBodice(colAt(0.88), 0.011),
    onBodice(colBot, 0.007),
    onBodice(colAt(0.92), 0.003),
    onBodice(colAt(0.4), 0.003),
  ], { sides: 32, n: 2.4, loop: true, c: "cape" });
  const dressOnly = [build("bodyCloth", bodyCloth, body, mat.cloth)]; // T123: meshes shown only in the dress
  const winterOnly = [];  // T123: meshes shown only in the winter jacket
  build("neck", lathe(geo(), [{ y: 0.81, r: 0.038 }, { y: 0.73, r: 0.042 }], { sides: 6, c: "skin" }), body, mat.skin);


  // ---- Cape: a thin purple sheet hanging behind her from the neck, a broad A-line trapezoid ----
  // Only slightly curved, so it reads as a thin sheet in profile. As in the reference it hangs from the shoulders
  // with nearly straight sides, falls steeply (close behind the skirt) and ends just below the lower hem; the
  // corners wrap forward a little, so it shows beside the dress from the front. Swings from the neck (the cape node).
  // rows: y, half width w, depth of the centre zc, bend = how far the edges curve forward. u = -1..1 across.
  const CAPE_ROWS = [
    { y: 0.758, w: 0.085, zc: -0.08, bend: 0.026 },
    { y: 0.7, w: 0.162, zc: -0.108, bend: 0.008 },
    { y: 0.56, w: 0.215, zc: -0.165, bend: 0.018 },
    { y: 0.44, w: 0.265, zc: -0.219, bend: 0.036 },
    { y: 0.315, w: 0.305, zc: -0.275, bend: 0.06 },
  ];
  const CAPE_COLS = 10, CAPE_THICK = 0.009;
  const capeG = geo();
  {
    const last = CAPE_ROWS.length - 1;
    // outer (back) surface; the inner surface is CAPE_THICK in front of it
    const P = CAPE_ROWS.map((r, i) => Array.from({ length: CAPE_COLS + 1 }, (_, j) => {
      const u = (2 * j) / CAPE_COLS - 1;
      // the hem curves up a little towards the corners (reference back view)
      return [r.w * u, r.y + (i === last ? 0.01 * u * u : 0), r.zc + r.bend * u * u];
    }));
    const inner = (v) => [v[0], v[1], v[2] + CAPE_THICK];
    for (let i = 0; i < last; i++) {
      for (let j = 0; j < CAPE_COLS; j++) {
        const a = P[i][j], b = P[i][j + 1], c = P[i + 1][j + 1], d = P[i + 1][j];
        tri(capeG, a, b, c, COL.cape, [0, 0, -1]);
        tri(capeG, a, c, d, COL.cape, [0, 0, -1]);
        tri(capeG, inner(a), inner(b), inner(c), COL.capeIn, [0, 0, 1]);
        tri(capeG, inner(a), inner(c), inner(d), COL.capeIn, [0, 0, 1]);
      }
      // side edges
      for (const [j, sx] of [[0, -1], [CAPE_COLS, 1]]) {
        const a = P[i][j], d = P[i + 1][j];
        tri(capeG, a, d, inner(d), COL.cape, [sx, 0, 0]);
        tri(capeG, a, inner(d), inner(a), COL.cape, [sx, 0, 0]);
      }
    }
    // top and bottom edges
    for (const [i, sy] of [[0, 1], [last, -1]]) {
      for (let j = 0; j < CAPE_COLS; j++) {
        const a = P[i][j], b = P[i][j + 1];
        tri(capeG, a, b, inner(b), COL.capeIn, [0, sy, 0]);
        tri(capeG, a, inner(b), inner(a), COL.capeIn, [0, sy, 0]);
      }
    }
  }
  dressOnly.push(build("cape", capeG, cape, mat.cloth, -CAPE_PIVOT[0], -CAPE_PIVOT[1], -CAPE_PIVOT[2]));

  // ---- Legs: leggings, ankle, Mary-Jane shoe with a strap ----
  for (const leg of [legL, legR]) {
    const cloth = geo();
    lathe(cloth, [{ y: 0.02, r: 0.044 }, { y: -0.25, r: 0.039 }], { sides: 6, n: 2.6, rot: Math.PI / 6, c: "legs", capEnd: true });
    // a little longer and rounder than before, reaching further forward (reference side view)
    lathe(cloth, [
      { y: -0.278, rx: 0.044, rz: 0.077 },
      { y: -0.295, rx: 0.053, rz: 0.093 },
      { y: -0.315, rx: 0.057, rz: 0.102 },
      { y: -0.333, rx: 0.055, rz: 0.099 },
      { y: -0.34, rx: 0.049, rz: 0.09 },
    ], { sides: 12, n: 2.3, rot: Math.PI / 12, z: 0.028, c: "shoe", capStart: true, capEnd: true, capColor: "shoe" });
    // the top of the foot shows skin (open shoe), with a strap across
    lathe(cloth, [{ y: -0.2755, rx: 0.034, rz: 0.052 }, { y: -0.2785, rx: 0.039, rz: 0.06 }], { sides: 12, n: 2.3, rot: Math.PI / 12, z: 0.042, c: "skin", capStart: true });
    plate(cloth, [[-0.047, -0.282], [0.047, -0.282], [0.047, -0.269], [-0.047, -0.269]], 0.036, 0.056, "strap", { cy: -0.2755 });
    build("leg", cloth, leg, mat.cloth);
    build("ankle", lathe(geo(), [{ y: -0.245, r: 0.034 }, { y: -0.282, r: 0.032 }], { sides: 6, c: "skin" }), leg, mat.skin);
  }

  // ---- Arms: puffy pleated sleeve with a frilled cuff, blocky arm, mitten hand ----
  // 21 sides = 3 per pleat (a soft ridge and a flat fold). The puff hangs a little outward from the arm (as in the
  // reference), so more of the collar shows between the sleeves; the frilled cuff flares out slightly.
  const hands = [];
  for (const [arm, s] of [[armL, -1], [armR, 1]]) {
    dressOnly.push(build("sleeve", lathe(geo(), [
      { y: 0.045, r: 0.03 },
      { y: 0.036, r: pleat(0.049, 0.03, 7) },
      { y: 0.019, r: pleat(0.061, 0.045, 7) },
      { y: -0.014, r: pleat(0.068, 0.05, 7) },
      { y: -0.047, r: pleat(0.06, 0.035, 7) },
      { y: -0.062, r: 0.053, c: "trim" },
      { y: -0.086, r: pleat(0.056, 0.07, 7, Math.PI), c: "trim" },
    ], { sides: 21, x: s * 0.006, c: "dress", capStart: true, capEnd: true, capColor: "trim" }), arm, mat.cloth));
    dressOnly.push(build("arm", lathe(geo(), [{ y: -0.06, rx: 0.03, rz: 0.029 }, { y: -0.2, rx: 0.028, rz: 0.027 }], { sides: 6, n: 3, rot: Math.PI / 6, c: "skin", capEnd: true }), arm, mat.skin)); // the jacket sleeve covers it
    hands.push(build("hand", lathe(geo(), [
      { y: 0.028, rx: 0.029, rz: 0.025 },
      { y: 0.0, rx: 0.034, rz: 0.028 },
      { y: -0.032, rx: 0.026, rz: 0.021 },
    ], { sides: 6, n: 3, rot: Math.PI / 6, c: "skin", capStart: true, capEnd: true }), arm, mat.skin, 0, -0.225, 0));
  }
  // ---- T123 winter outfit: a pink quilted puffer jacket (owner sheet team/art/mikoy-winter-ref.jpg) ----
  // Replaces the bodice, collar, puffy short sleeves and the cape; head, legs, hands, wand and the animation stay.
  // A rounded, puffy body to the upper skirt with three quilt bulges, a soft stand-up collar open at the front, a zip
  // placket down the middle, two flap pockets, long quilted sleeves to the wrist and a short darker frill below the hem.
  {
    const JS = 18, HALF = Math.PI / JS, JN = 2.4; // 18 sides; rot = HALF puts a flat facet at the front centre (the placket)
    const JACKET = [
      { y: 0.768, rx: 0.05, rz: 0.045 },
      { y: 0.752, rx: 0.1, rz: 0.078 },
      { y: 0.722, rx: 0.138, rz: 0.1 },                    // shoulder
      { y: 0.68, rx: 0.15, rz: 0.11 },                     // quilt bulge 1
      { y: 0.642, rx: 0.142, rz: 0.104, c: "jacketDark" }, // seam 1 (a narrow darker band)
      { y: 0.636, rx: 0.142, rz: 0.104 },
      { y: 0.59, rx: 0.158, rz: 0.118 },                   // bulge 2
      { y: 0.55, rx: 0.151, rz: 0.113, c: "jacketDark" },  // seam 2
      { y: 0.544, rx: 0.151, rz: 0.113 },
      { y: 0.492, rx: 0.166, rz: 0.126 },                  // bulge 3 (the pockets sit below it)
      { y: 0.43, rx: 0.165, rz: 0.125, c: "jacketDark" },  // rolled hem
      { y: 0.412, rx: 0.155, rz: 0.118, c: "jacketDark" }, // hem underside
      { y: 0.432, rx: 0.11, rz: 0.085 },
    ];

    const jg = geo();
    lathe(jg, JACKET, { sides: JS, n: JN, rot: HALF, c: "jacket", capStart: true, capEnd: true, capStartColor: "jacket", capColor: "jacketDark" });
    // Stand-up collar: a soft thick ring around the neck, open at the front (the arc leaves a gap of ~5 cm).
    lathe(jg, [
      { y: 0.784, rx: 0.069, rz: 0.066, c: "jacketLight" },
      { y: 0.736, rx: 0.094, rz: 0.084, c: "jacketDark" },
      { y: 0.742, rx: 0.07, rz: 0.062, c: "jacketDark" },
      { y: 0.784, rx: 0.055, rz: 0.053, c: "jacketLight" },
    ], { sides: 14, n: 2.2, a0: 0.42, a1: Math.PI * 2 - 0.42, loop: true, closeEnds: true, c: "jacket" });
    // Zip placket: a narrow raised strip on the front facet from the collar to the hem. The front facet is flat, so a
    // point at x on ring r lies at z = rz * sp(cos HALF) (the facet's edge between its two vertices).
    const cz = sp(Math.cos(HALF), JN);
    const PW = 0.0085, LIFT = 0.0035;
    const rows = JACKET.slice(2, 11);
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      const p = (r, x, out) => [x, r.y, r.rz * cz + out];
      const [aL, aR, bL, bR] = [p(a, -PW, LIFT), p(a, PW, LIFT), p(b, -PW, LIFT), p(b, PW, LIFT)];
      const e = [0, (b.rz - a.rz) * cz, a.y - b.y]; // out of the facet
      tri(jg, aL, aR, bR, COL.jacketDark, e);
      tri(jg, aL, bR, bL, COL.jacketDark, e);
      for (const [x, sx] of [[-PW, -1], [PW, 1]]) {
        tri(jg, p(a, x, 0), p(a, x, LIFT), p(b, x, LIFT), COL.jacketDark, [sx, 0, 0]);
        tri(jg, p(a, x, 0), p(b, x, LIFT), p(b, x, 0), COL.jacketDark, [sx, 0, 0]);
      }
    }
    // Two flap pockets on the facets either side of the placket, in the band between bulge 3 and the hem band.
    {
      const r0 = JACKET[9], r1 = JACKET[10];
      const vert = (r, th) => [r.rx * sp(Math.sin(th), JN), r.y, r.rz * sp(Math.cos(th), JN)];
      for (const s of [-1, 1]) {
        const th0 = s * HALF, th1 = s * 3 * HALF; // facet next to the front one
        const A = vert(r0, th0), B = vert(r0, th1), D = vert(r1, th0), Cc = vert(r1, th1);
        // bilinear point on the facet: u across (0 = th0 .. 1 = th1), v down (0 = r0 .. 1 = r1)
        const at = (u, v) => [0, 1, 2].map((k) => (A[k] * (1 - u) + B[k] * u) * (1 - v) + (D[k] * (1 - u) + Cc[k] * u) * v);
        const ux = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], vy = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
        let nrm = [ux[1] * vy[2] - ux[2] * vy[1], ux[2] * vy[0] - ux[0] * vy[2], ux[0] * vy[1] - ux[1] * vy[0]];
        const nl = Math.hypot(...nrm);
        nrm = nrm.map((v) => v / nl);
        if (nrm[2] < 0) nrm = nrm.map((v) => -v);
        const off = (q, d) => [q[0] + nrm[0] * d, q[1] + nrm[1] * d, q[2] + nrm[2] * d];
        // the flap: its top edge lies on the jacket, its lower edge stands ~6 mm out (a little wedge)
        const tl = off(at(0.16, 0.22), 0.002), tr = off(at(0.84, 0.22), 0.002);
        const bl = off(at(0.14, 0.62), 0.0065), br = off(at(0.86, 0.62), 0.0065);
        const bl0 = off(at(0.14, 0.62), 0), br0 = off(at(0.86, 0.62), 0);
        tri(jg, tl, tr, br, COL.jacketLight, nrm);
        tri(jg, tl, br, bl, COL.jacketLight, nrm);
        tri(jg, bl, br, br0, COL.jacketDark, [0, -1, 0]);
        tri(jg, bl, br0, bl0, COL.jacketDark, [0, -1, 0]);
        const sideOut = [ux[0] * -1, 0, ux[2] * -1];
        tri(jg, tl, bl, bl0, COL.jacketDark, sideOut);
        tri(jg, tr, br0, br, COL.jacketDark, ux);
      }
    }
    // The short skirt frill that peeks out below the jacket hem (starts inside the jacket, flares out under it).
    const FR = 56, ruf = (r) => wavy(r, [[0.02, 14]]); // soft scallops (4 sides each)
    lathe(jg, [
      { y: 0.45, rx: 0.12, rz: 0.094 },
      { y: 0.408, rx: wavy(0.146, [[0.012, 14]]), rz: wavy(0.112, [[0.012, 14]]) },
      { y: (th) => 0.364 - 0.004 * Math.cos(14 * th), rx: ruf(0.172), rz: ruf(0.136), c: "under" },
      { y: 0.374, rx: 0.15, rz: 0.116, c: "under" },
    ], { sides: FR, c: "frill", capStart: true, capEnd: true, capColor: "under" });
    winterOnly.push(build("jacket", jg, body, mat.cloth));
  }
  // Long quilted sleeves to the wrist (on the arm nodes, so they swing like the arms), a narrower darker cuff; the
  // hands come out of the cuffs. They replace the puff sleeves and hide the skin arm.
  for (const [arm, s] of [[armL, -1], [armR, 1]]) {
    winterOnly.push(build("winterSleeve", lathe(geo(), [
      { y: 0.052, r: 0.03 },
      { y: 0.038, r: 0.056 },
      { y: 0.008, r: 0.064 },
      { y: -0.03, r: 0.055, c: "jacketDark" },
      { y: -0.036, r: 0.054 },
      { y: -0.072, r: 0.058 },
      { y: -0.108, r: 0.05, c: "jacketDark" },
      { y: -0.114, r: 0.049 },
      { y: -0.146, r: 0.052 },
      { y: -0.17, r: 0.046, c: "jacketDark" },
      { y: -0.176, r: 0.042, c: "jacketDark" }, // cuff
      { y: -0.201, r: 0.04 },
    ], { sides: 10, n: 2.2, rot: Math.PI / 10, x: s * 0.004, c: "jacket", capStart: true, capEnd: true, capColor: "jacketDark" }), arm, mat.cloth));
  }
  // Wand in the right hand: brown stick with a gold star. wand.rotation.x aims it (animated).
  const wand = node("wand", armR, 0, -0.225, 0.0);
  wand.rotation.z = -0.3; // fixed outward tilt; rotation.x is animated
  build("wandStick", lathe(geo(), [{ y: 0.19, r: 0.0095 }, { y: -0.035, r: 0.011 }], { sides: 6, c: "stick", capStart: true, capEnd: true }), wand, mat.cloth);
  const wandStar = build("wandStar", plate(geo(), starPts(0.062), -0.012, 0.012, "white", { bulge: 0.012 }), wand, mat.glow, 0, 0.235, 0);
  wandStar.rotation.y = 0.75; // turned towards her side, so the star shows its face in the side views too (as in the reference)

  // ---- Head (head space: y from the neck pivot, before HEAD_SCALE) ----
  // Short, wide face as in the reference: chin raised (a little neck shows), wide soft rounded jaw.
  // 12 sides so the cheeks turn towards the sides (face paint shows in profile).
  const HEAD_RINGS = [
    { y: 0.03, rx: 0.078, rz: 0.088 },
    { y: 0.046, rx: 0.108, rz: 0.108 },
    { y: 0.072, rx: 0.125, rz: 0.12 },
    { y: 0.105, rx: 0.132, rz: 0.126 },
    { y: 0.15, rx: 0.133, rz: 0.127 },
    { y: 0.22, rx: 0.128, rz: 0.124 },
    { y: 0.29, rx: 0.11, rz: 0.105 },
    { y: 0.33, rx: 0.06, rz: 0.06 },
  ];
  const skinG = lathe(geo(), HEAD_RINGS.slice().reverse(), { sides: 12, n: 2.4, rot: Math.PI / 12, c: "skin", capStart: true, capEnd: true });
  build("headSkin", skinG, head, mat.skin);
  const facets = frontFacets(skinG);

  // Face paint (as in the reference): matte capsule eyes (no highlight), thick straight brows just under the fringe,
  // soft wide blush, a tiny nose shade, small U smile. Placed on the short face (fringe y 0.19, chin y 0.03).
  const EYE_Y = 0.151, EYE_X = 0.053;
  const eyes = [];
  for (const s of [-1, 1]) {
    const ex = s * EYE_X;
    const c = surfaceAt(facets, ex, EYE_Y);
    // eye: a vertical capsule (rounded rectangle), origin at the eye centre so the blink squashes it
    const eg = paint(geo(), facets, capsule(0.0098, 0.0175, 6).map(([x, y]) => [ex + x, EYE_Y + y]), "eye", 0.0012, c.n);
    eyes.push(build("eye", recentre(eg, c.p), head, mat.cloth, ...c.p));
    // thick, nearly straight brow just under the fringe
    const bp = Array.from({ length: 5 }, (_, i) => { const u = i / 4 - 0.5; return [ex + s * u * 0.034, 0.1795 + 0.0012 * (1 - 4 * u * u)]; });
    const bg = geo();
    for (const q of stroke(bp, (u) => 0.0072 * (0.7 + 0.3 * Math.sin(Math.PI * u)))) paint(bg, facets, q, "brow", 0.0012, c.n);
    build("brow", bg, head, mat.cloth);
    // soft blush, wider than tall, fading outward into the skin (no edge, no ring)
    const bx = s * 0.077, by = 0.103;
    build("blush", paintSoft(geo(), facets, bx, by, 0.039, 0.021, 16, "blush", "skin", 0.0012, surfaceAt(facets, bx, by).n, 0.3), head, mat.skin);
  }
  // Small low-poly nose between the eyes and the smile, a little below eye level: a faceted wedge standing out of
  // the face (two skin side facets catch the light differently), a darker underside, and a soft shadow below it.
  {
    const ng = geo();
    const on = (x, y, out = 0) => { const s = surfaceAt(facets, x, y); return [x + s.n[0] * out, y + s.n[1] * out, s.p[2] - 0.001 + s.n[2] * out]; };
    const top = on(0, 0.136), l = on(-0.0125, 0.108), r = on(0.0125, 0.108);
    const tip = on(0, 0.111, 0.015), bl = on(-0.007, 0.104), br = on(0.007, 0.104);
    tri(ng, top, l, tip, COL.skin, [-0.7, 0.2, 0.7]);
    tri(ng, top, tip, r, COL.skin, [0.7, 0.2, 0.7]);
    tri(ng, l, bl, tip, COL.nose, [-0.4, -0.6, 0.7]);
    tri(ng, r, tip, br, COL.nose, [0.4, -0.6, 0.7]);
    tri(ng, bl, br, tip, COL.noseUnder, [0, -1, 0.3]);
    paintSoft(ng, facets, 0, 0.1, 0.016, 0.007, 10, "nose", "skin", 0.0012, [0, 0, 1], 0.2);
    build("nose", ng, head, mat.skin);
  }
  // Smile: a small, narrow U-curve, thinner at the ends
  const smile = Array.from({ length: 13 }, (_, i) => { const x = -0.03 + 0.005 * i; return [x, 0.078 + 13 * x * x]; });
  const mg = geo();
  for (const q of stroke(smile, (u) => 0.005 * (0.45 + 0.55 * Math.sin(Math.PI * u)))) paint(mg, facets, q, "mouth", 0.0012, [0, 0, 1]);
  build("mouth", mg, head, mat.cloth);

  // ---- Hair: rounded crown with a blunt, even fringe close over the face, plus a curtain down the back (swings) ----
  // The fringe sits low, just above the brows (short face). The dome is a low, slightly boxy crown (a superellipse
  // profile, flatter on top as in the reference), with more rings near the top so its outline stays smooth.
  const BANGS = 0.19, HAIR_Z = -0.012, HAIR_N = 2.4;
  const DOME_BASE = 0.215, DOME_TOP = 0.356, DOME_P = 2.6, DOME_RX = 0.168, DOME_RZ = 0.15;
  // dome radius factor at height y (1 at the base, 0 at the top)
  const domeK = (y) => {
    const t = Math.min(1, Math.max(0, (y - DOME_BASE) / (DOME_TOP - DOME_BASE)));
    return (1 - t ** DOME_P) ** (1 / DOME_P);
  };
  const domeRing = (y) => ({ y, rx: DOME_RX * domeK(y), rz: DOME_RZ * domeK(y) });
  const DOME = [
    ...[0.985, 0.94, 0.86, 0.75, 0.61, 0.44, 0.24, 0].map((t) => domeRing(DOME_BASE + t * (DOME_TOP - DOME_BASE))),
    { y: BANGS, rx: DOME_RX, rz: DOME_RZ },
  ];
  // Fringe edge: a small upward triangular notch above her left brow (-X, the viewer's right from the front).
  const SPLIT = -Math.PI / 8; // vertex 28 of 32 (x about -0.064)
  const fringeY = (th) => (Math.abs(Math.atan2(Math.sin(th), Math.cos(th)) - SPLIT) < 0.01 ? BANGS + 0.018 : BANGS);
  build("hairTop", lathe(geo(), [...DOME.slice(0, -1), { ...DOME[DOME.length - 1], y: fringeY }],
    { sides: 32, n: HAIR_N, z: HAIR_Z, c: "hair", capStart: true, capEnd: true, capStartColor: "hair", capColor: "hairIn" }), head, mat.hair);
  const hairBottom = (th) => {
    const u = (1 - Math.cos(th)) / 2; // 0 front .. 1 back
    return -0.02 - 0.06 * Math.max(0, (u - 0.2) / 0.8) ** 1.3;
  };
  // Same shape and centre as the dome (superellipse HAIR_N around HAIR_Z), starting inside the dome and coming out
  // just over its surface, so the dome flows into the curtain without a ledge.
  const curtain = geo();
  const domeOff = (y, d) => ({ y, rx: DOME_RX * domeK(y) + d, rz: DOME_RZ * domeK(y) + d, c: "hair" });
  lathe(curtain, [
    domeOff(0.3, -0.002),
    domeOff(0.26, 0.001),
    domeOff(0.215, 0.0012),
    { y: 0.14, rx: 0.1712, rz: 0.1545, c: "hair" },
    { y: (th) => (0.14 + hairBottom(th)) / 2, rx: 0.175, rz: 0.158, c: "hair" },
    { y: hairBottom, rx: 0.186, rz: 0.16, c: "hairIn" }, // the lower ends flare out towards the shoulders
    { y: hairBottom, rx: 0.164, rz: 0.138, c: "hairIn" },
    { y: 0.2, rx: 0.14, rz: 0.118, c: "hairIn" },
  ], { sides: 24, n: HAIR_N, z: HAIR_Z, a0: 1.45, a1: Math.PI * 2 - 1.45, loop: true, closeEnds: true, c: "hair" });
  build("hairBack", curtain, hairSway, mat.hair, -HAIR_PIVOT[0], -HAIR_PIVOT[1], -HAIR_PIVOT[2]);

  // ---- Two bunny ears rising out of the hair (the hairband itself stays hidden inside the hair volume) ----
  // The ears stand on a band line in a plane tilted back; bandPoint() finds that line on the dome surface.
  const BAND = { yc: 0.2, zc: -0.01, tilt: 0.3, sink: 0.01 };
  const inDome = (x, y, z) => {
    if (y > DOME[0].y) return false;
    let rx = DOME[DOME.length - 1].rx, rz = DOME[DOME.length - 1].rz;
    for (let i = 0; i < DOME.length - 1; i++) {
      const a = DOME[i], b = DOME[i + 1];
      if (y <= a.y && y >= b.y) { const t = (a.y - y) / (a.y - b.y); rx = a.rx + (b.rx - a.rx) * t; rz = a.rz + (b.rz - a.rz) * t; break; }
    }
    return (Math.abs(x) / rx) ** HAIR_N + (Math.abs(z - HAIR_Z) / rz) ** HAIR_N < 1;
  };
  const bandPoint = (a) => {
    const d = [Math.sin(a), Math.cos(a) * Math.cos(BAND.tilt), -Math.cos(a) * Math.sin(BAND.tilt)];
    const at = (t) => [d[0] * t, BAND.yc + d[1] * t, BAND.zc + d[2] * t];
    let lo = 0, hi = 0.4;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (inDome(...at(m))) lo = m; else hi = m; }
    return at(lo + BAND.sink);
  };
  // Ear outline: rounded tip, tapering cleanly to a narrow base (the base is buried in the hair).
  const earShape = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI * 2) / 12;
    const y = 0.07 - 0.07 * Math.cos(a);
    return [0.035 * Math.sin(a) * (0.45 + 0.55 * Math.min(1, y / 0.08)), y * 1.15];
  });
  for (const s of [-1, 1]) {
    const p = bandPoint(s * 0.24);
    const ear = node("ear", head, p[0], p[1] - 0.035, p[2]);
    ear.rotation.set(-0.12, 0, -s * 0.34); // angled slightly outward
    build("ear", plate(geo(), earShape, -0.01, 0.01, "band", { cy: 0.08, bulge: 0.006 }), ear, mat.cloth);
  }

  // ---- Animation ----
  const REST = {
    bodyY: 0, lean: 0, sqY: 1, sqXZ: 1, headX: 0, headZ: 0, hairX: 0.03, hairZ: 0, capeX: 0.04, capeZ: 0,
    legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -0.24, armRz: 0.24, wand: 0.75, glow: 0, eyeY: 1,
  };
  const J = { ...REST };     // current joint values (blended)
  // T123: in the puffy winter jacket the arms hang a little further out (radians added to armLz / armRz), so the
  // quilted sleeves clear the wider jacket body. 0 in the dress (unchanged).
  const WINTER_ARM_OUT = 0.12;
  let armOut = 0;
  const T = { ...REST };     // target pose this frame
  const frozen = ALL_STATES.includes(opts.pose) ? opts.pose : null;
  let state = frozen || "idle";
  let stateT = 0;   // time in the current state
  let t = 0;        // running clock
  let cycle = 0;    // run cycle phase
  let spring = 0, springV = 0; // squash (-) / stretch (+) impulse

  function setState(name) {
    if (frozen || name === state || !ALL_STATES.includes(name)) return;
    const wasAir = state === "jump" || state === "fall";
    if (name === "jump") { spring = -0.16; springV = 7; }
    else if (wasAir && name !== "fall") { spring = -0.14; springV = 0; } // landing squash
    state = name;
    stateT = 0;
  }

  function locomotion(speed01) {
    const on = Math.min(1, speed01 * 4);
    const amp = (0.3 + 0.6 * speed01) * Math.min(1, speed01 * 6);
    const s = Math.sin(cycle);
    T.legL = amp * s;
    T.legR = -amp * s;
    T.armLx = -amp * 0.9 * s;
    T.armRx = amp * 0.9 * s;
    T.bodyY = 0.035 * Math.abs(Math.cos(cycle)) * Math.min(1, speed01 * 3);
    T.lean = (0.1 + 0.15 * speed01) * Math.min(1, speed01 * 5);
    T.headX = -T.lean * 0.4;
    // hair and cape trail behind and flutter a little with the steps
    T.hairX = 0.03 + (0.1 + 0.12 * speed01) * on + 0.03 * Math.sin(cycle * 2);
    T.hairZ = 0.03 * Math.sin(cycle) * on;
    T.capeX = 0.04 + (0.15 + 0.3 * speed01) * on + 0.05 * Math.sin(cycle * 2 + 0.6);
    T.capeZ = 0.03 * Math.sin(cycle + 0.4) * on;
  }

  function pose(speed01) {
    Object.assign(T, REST);
    const breathe = Math.sin(t * 2.2);
    switch (state) {
      case "idle":
        T.bodyY = 0.006 * breathe;
        T.sqY = 1 + 0.012 * breathe;
        T.sqXZ = 1 - 0.006 * breathe;
        T.headZ = 0.04 * Math.sin(t * 1.1);
        T.hairZ = 0.02 * Math.sin(t * 1.3);
        T.hairX = 0.03 + 0.02 * Math.sin(t * 1.7);
        T.capeX = 0.04 + 0.02 * Math.sin(t * 1.5 + 1);
        T.armLx = 0.05 * breathe;
        T.armRx = -0.05 * breathe;
        break;
      case "run":
      case "sprint":
        locomotion(speed01);
        if (state === "sprint") { T.lean += 0.08; T.armLz = -0.34; T.armRz = 0.34; }
        break;
      case "jump":
        T.legL = -0.6; T.legR = 0.25;
        T.bodyY = 0.03; // tucked feet: lift a little so the back toe stays above the ground line
        T.armLx = -2.3; T.armRx = -2.3; T.armLz = -0.45; T.armRz = 0.45;
        T.headX = -0.1;
        T.hairX = -0.1;
        T.capeX = 0.2;
        T.wand = Math.PI;
        break;
      case "fall": {
        const f = Math.sin(t * 8);
        T.legL = -0.3; T.legR = 0.2;
        T.bodyY = 0.02;
        T.armLx = -1.5 + 0.15 * f; T.armRx = -1.5 - 0.15 * f; T.armLz = -0.9; T.armRz = 0.9;
        T.hairX = -0.18 + 0.04 * f;      // hair lifts while falling
        T.capeX = 0.45 + 0.06 * f;       // cape billows up behind
        T.sqY = 1.04; T.sqXZ = 0.98;
        T.wand = Math.PI;
        break;
      }
      case "shoot":
        locomotion(speed01);
        T.armRx = -1.5; T.armRz = 0.05;
        T.armLx = 0.35; T.armLz = -0.34;
        T.lean += 0.06;
        T.wand = Math.PI; // wand points straight ahead, along the arm
        T.glow = 1;
        break;
      case "sit": { // T111: sitting on the sled, legs straight out in front, both hands on the front rope, hair and cape streaming back
        const sway = Math.sin(t * 3.1);
        T.bodyY = -0.17;
        T.legL = -1.42; T.legR = -1.42;
        T.armLx = -0.95; T.armRx = -0.95; T.armLz = -0.16; T.armRz = 0.16;
        T.lean = -0.06;
        T.headX = 0.04;
        T.hairX = 0.22 + 0.04 * sway;
        T.capeX = 0.5 + 0.05 * sway;
        T.wand = Math.PI;
        break;
      }
      case "hurt": {
        const wob = Math.sin(stateT * 18) * Math.exp(-stateT * 6);
        T.lean = -0.3;
        T.bodyY = 0.025; // small hop back, keeps the heels above the ground while leaning back
        T.headX = -0.2;
        T.headZ = 0.12 * wob;
        T.armLx = -0.8; T.armRx = -0.8; T.armLz = -0.9; T.armRz = 0.9;
        T.legL = -0.3;
        T.hairX = -0.08;
        T.capeX = 0.05; // was -0.05: swung the cape into the skirt (T18 clipping check)
        T.eyeY = 0.25; // eyes squeezed shut
        break;
      }
    }
    // Leaning forward tips the toes down: lift the body by a matching amount
    if (T.lean > 0) T.bodyY += 0.08 * Math.sin(T.lean);
    // Gentle blink every few seconds (not while hurt)
    if (state !== "hurt" && t % 3.7 < 0.12) T.eyeY = 0.15;
  }

  function apply() {
    const sq = spring;
    body.position.y = J.bodyY;
    body.rotation.x = J.lean;
    body.scaling.set(J.sqXZ * (1 - sq * 0.5), J.sqY * (1 + sq), J.sqXZ * (1 - sq * 0.5));
    head.rotation.set(J.headX, 0, J.headZ);
    hairSway.rotation.set(J.hairX, 0, J.hairZ);
    cape.rotation.set(J.capeX, 0, J.capeZ);
    legL.rotation.x = J.legL;
    legR.rotation.x = J.legR;
    armL.rotation.set(J.armLx, 0, J.armLz - armOut);
    armR.rotation.set(J.armRx, 0, J.armRz + armOut);
    wand.rotation.x = J.wand;
    const pulse = J.glow * (0.7 + 0.15 * Math.sin(t * 20));
    wandStar.scaling.setAll(1 + pulse);
    hands[1].scaling.setAll(1 + 0.25 * J.glow);
    const e = 0.75 + 0.35 * J.glow;
    mat.glow.emissiveColor.set(Math.min(1, GOLD.r * e), Math.min(1, GOLD.g * e), Math.min(1, GOLD.b * e + 0.2 * J.glow));
    for (const eye of eyes) eye.scaling.y = J.eyeY;
  }

  function update(dt, speed01 = 0) {
    if (frozen) {
      // Fixed moment of the frozen pose: mid-stride for run/sprint, stretched for jump.
      t = 0.6; stateT = 0.05;
      const sp01 = { run: 0.57, sprint: 1, shoot: 0 }[frozen] ?? 0;
      cycle = Math.PI / 2;
      pose(sp01);
      Object.assign(J, T);
      spring = frozen === "jump" ? 0.1 : 0;
      apply();
      return;
    }
    // NaN guard: bad inputs count as "no time passed" / "standing still"
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
    speed01 = Number.isFinite(speed01) ? Math.max(0, Math.min(1, speed01)) : 0;
    t += dt;
    stateT += dt;
    cycle = (cycle + dt * (7 + 6 * speed01) * (speed01 > 0.03 ? 1 : 0)) % (Math.PI * 200);
    pose(speed01);
    const k = 1 - Math.exp(-18 * dt);
    for (const key in J) J[key] += (T[key] - J[key]) * k;
    // Squash/stretch spring
    springV += (-180 * spring - 14 * springV) * dt;
    spring += springV * dt;
    apply();
  }

  // ---- T123: outfit swap (only enables / disables meshes: the same materials, so no shader compiles) ----
  let outfit = "dress";
  function setOutfit(name) {
    if (name !== "dress" && name !== "winter") return outfit;
    outfit = name;
    for (const m of dressOnly) m.setEnabled(name === "dress");
    for (const m of winterOnly) m.setEnabled(name === "winter");
    armOut = name === "winter" ? WINTER_ARM_OUT : 0;
    apply();
    return outfit;
  }
  setOutfit(opts.outfit === "winter" ? "winter" : "dress");

  update(0, 0);
  return { root, setState, update, meshes, setOutfit, outfit: () => outfit };
}
