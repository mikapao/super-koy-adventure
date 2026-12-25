// T142: the structure audit of Dessert Town (the hub and the spokes candy-s1..s5). Pure Node (Babylon only through the test resolve hook,
// for the modules that import it: hubGeo.js, signs.js, pieces.js gateGeometry). Builds every static decor piece the game draws from the
// same plan / geometry functions (the spoke looks' items and ground cells, the hub's geometry / land / river, the dessert signs, the end
// gate, the checkpoint totems, the stage pieces the chunks draw) and checks, per piece:
//   - floating: the foot of a piece that stands on something (the bottom edges of its side faces, or its lowest points) is within 0.05 m of,
//     or under, a surface (terrain, path, deck, water, another solid) at every foot sample; a piece whose foot touches nothing is fine
//     only if it is held by another piece (touching it within 0.035 m: a board on its post, a drip on its slab, a rail between posts);
//   - path clipping: nothing drawn stands in her walking volume (0.12 .. 1.2 m over a path / deck / floor top where she can stand) unless
//     a collider fills that spot (she can never be there);
//   - z-fighting: no two pieces share a plane (within 4 mm, facing the same way) with overlapping faces;
//   - slivers: no closed piece is a knife-thin upright plate (< 0.03 m thick, > 0.3 m long);
//   - walls: every wall kind is closed up its whole height at both ends of each face plane (no step, no wedge gap; the T138b rule);
//   - hidden sinking: the drawn top over every collider top she can stand on is within 0.03 m (no drawing over her feet, nothing invisible);
//   - T144 joins (the hub): where a ride or a ramp ends (JOIN.kinds) or the slide's chute runs beside the drum, the strip to the floor / wall
//     it meets is drawn (joinGap: no slot to see the sky / the floor through) and in collision (joinFall: none to fall into); the slide's
//     way in from its start spot is drawn and walkable at the top.
// Pieces meant to hover (clouds, floating marshmallows, the cave's light strings, gems, the key) are tagged and skipped (listed).
//   auditStage(id) -> { id, findings: [{ check, kind, x, y, z, err, note }], counts: { check: n }, hover: { kind: n }, stats }
//   CLI: node team/reports/T142-shots/tools/audit.mjs [--save before|after] [--only candy-s4] [--list 40]
//        --save writes team/reports/T142-shots/audit-<label>.json and rebuilds team/reports/T142-audit.md from the saved snapshots.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = process.env.AUDIT_ROOT ? path.resolve(process.env.AUDIT_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.."); // (AUDIT_ROOT: audit another copy of the game, e.g. the code before the fixes)
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), "utf8"));
export const STAGES = ["candy", "candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"];

const SLOPE_SNAP = 0.4; // collision.js: while grounded she follows a ramp up to this far above her feet (T142b)
export const TOL = {
  float: 0.05,      // a foot may stand this far over a surface
  touch: 0.035,     // a held piece touches its holder within this
  lip: 0.07,        // a foot point this close to another piece's face is on it (a cap's lip, a dot on a face)
  walkLow: 0.12,    // her walking volume starts this far over the floor (low floor bits are fine) ...
  walkEdge: 0.03,   // ... and reaches to the drawn edge (closer than this to the edge is not counted)
  coplanar: 0.004,  // two faces closer than this (same plane, same facing) z-fight
  overlap: 7e-3,    // m2: the overlap that counts (a few square cm of shared plane, about 8 x 8 cm, does not show)
  sliver: 0.03,     // thinner upright plates are knife-thin slivers
  sink: 0.031,      // the T138b standing rule
};
// T144: the join check (check 7): the ramp kinds whose ends (and `sides`) must meet the floor / wall next to them without a slot
export const JOIN = { kinds: ["slide-chute", "slide-runout", "slide-deck", "deck", "bridge", "bridge-landing"], sides: ["slide-chute", "slide-runout"], reach: 1.2, level: 0.4, below: 0.7 };

// ---------------------------------------------------------------------------------------------------------------------------------------
// the triangle soup: every triangle with its owner part; parts = connected pieces of one item (or the ground / a stage piece)
class Soup {
  constructor() { this.P = []; this.owner = []; this.parts = []; this.cols = []; }
  // tris: [[a, b, c], ...] with a facing normal hint per tri (n: [x, y, z]) or null (then the winding a, b, c is the front)
  addPart(meta, tris) {
    if (!tris.length) return null;
    const id = this.parts.length, part = { id, ...meta, t0: this.owner.length, n: tris.length };
    for (const { V, n, col } of tris) {
      const [a, b, c] = V;
      this.cols.push(col ? Math.round(col[0] * 255) * 65536 + Math.round(col[1] * 255) * 256 + Math.round(col[2] * 255) : -1);
      let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
      let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const L = Math.hypot(nx, ny, nz) || 1e-12; nx /= L; ny /= L; nz /= L;
      if (n && nx * n[0] + ny * n[1] + nz * n[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      this.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], nx, ny, nz, L / 2);
      this.owner.push(id);
    }
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const { V } of tris) for (const v of V) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); z0 = Math.min(z0, v[2]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); z1 = Math.max(z1, v[2]); }
    part.box = [x0, y0, z0, x1, y1, z1];
    this.parts.push(part);
    return part;
  }
  finish(cell = 2) {
    this.F = Float64Array.from(this.P); this.P = null;
    this.O = Int32Array.from(this.owner); this.owner = null; this.cols = Int32Array.from(this.cols);
    this.cell = cell;
    const grid = new Map(), N = this.O.length;
    for (let t = 0; t < N; t++) {
      const k = t * 13, xs = [this.F[k], this.F[k + 3], this.F[k + 6]], zs = [this.F[k + 2], this.F[k + 5], this.F[k + 8]];
      const i0 = Math.floor((Math.min(...xs) - 0.06) / cell), i1 = Math.floor((Math.max(...xs) + 0.06) / cell);
      const j0 = Math.floor((Math.min(...zs) - 0.06) / cell), j1 = Math.floor((Math.max(...zs) + 0.06) / cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i * 100003 + j; let l = grid.get(key); if (!l) grid.set(key, (l = [])); l.push(t); }
    }
    this.grid = grid;
  }
  cellTris(x, z) { return this.grid.get(Math.floor(x / this.cell) * 100003 + Math.floor(z / this.cell)) || []; }
  tri(t) { const k = t * 13, F = this.F; return [[F[k], F[k + 1], F[k + 2]], [F[k + 3], F[k + 4], F[k + 5]], [F[k + 6], F[k + 7], F[k + 8]]]; }
  ny(t) { return this.F[t * 13 + 10]; }
  // the y where the vertical line (x, z) crosses triangle t, or null
  yAt(t, x, z) {
    const F = this.F, k = t * 13, ny = F[k + 10];
    if (Math.abs(ny) < 1e-6) return null;
    const ax = F[k], az = F[k + 2], bx = F[k + 3], bz = F[k + 5], cx = F[k + 6], cz = F[k + 8];
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-12) return null;
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
    if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) return null;
    return F[k + 1] + (F[k + 4] - F[k + 1]) * u + (F[k + 7] - F[k + 1]) * v;
  }
  // the first triangle the ray from (x, y, z) up (dir 1) or down (-1) meets (skip(t) -> true leaves one out): { t, y } or null
  ray(x, y, z, dir, skip, maxD = 1e9) {
    let best = null;
    for (const t of this.cellTris(x, z)) {
      if (skip && skip(t)) continue;
      const yy = this.yAt(t, x, z);
      if (yy === null) continue;
      const d = (yy - y) * dir;
      if (d < -1e-9 || d > maxD) continue;
      if (!best || d < best.d || (Math.abs(d - best.d) < 1e-9 && this.ny(t) * dir < 0)) best = { t, y: yy, d };
    }
    return best;
  }
}
const dist2PointTri = (p, a, b, c) => { // squared distance from p to the triangle abc (Ericson)
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (q) => { const d = sub(p, q); return dot(d, d); };
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return at([a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at([a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at([b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
};

// does the segment AB cross the triangle (Moller-Trumbore, both ends inclusive)?
function segTri(A, B, [a, b, c]) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det, tv = [A[0] - a[0], A[1] - a[1], A[2] - a[2]], u = (tv[0] * p[0] + tv[1] * p[1] + tv[2] * p[2]) * inv;
  if (u < -1e-6 || u > 1 + 1e-6) return false;
  const q = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
  if (v < -1e-6 || u + v > 1 + 1e-6) return false;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
  return t >= -1e-6 && t <= 1 + 1e-6;
}
// geo ({ positions, normals, indices }) -> [{ V: [a, b, c], n }] (the triangles in their own order; trace labels kept as .label)
function geoTris(g) {
  const out = [];
  if (!g || !g.indices) return out;
  const P = g.positions, N = g.normals, I = g.indices;
  for (let t = 0; t < I.length; t += 3) {
    const v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const a = v(I[t]), b = v(I[t + 1]), c = v(I[t + 2]);
    // (a geo without normals is wound for Babylon (left-handed): its outward normal is (c - a) x (b - a))
    const n = N ? [N[I[t] * 3], N[I[t] * 3 + 1], N[I[t] * 3 + 2]] : (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [-(u[1] * w[2] - u[2] * w[1]), -(u[2] * w[0] - u[0] * w[2]), -(u[0] * w[1] - u[1] * w[0])]; })();
    const C = g.colors, cs = C ? (C.length === P.length ? 3 : 4) : 0, col = C ? [C[I[t] * cs], C[I[t] * cs + 1], C[I[t] * cs + 2]] : null;
    out.push({ V: [a, b, c], n, col, label: g.trace ? g.trace[t / 3] : undefined });
  }
  return out;
}
// split triangles into connected pieces (shared corners, 0.1 mm)
function components(tris) {
  const key = (v) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`;
  const parent = tris.map((_, i) => i), find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const seen = new Map();
  tris.forEach((tr, i) => { for (const v of tr.V) { const k = key(v); if (seen.has(k)) { const a = find(seen.get(k)), b = find(i); if (a !== b) parent[a] = b; } else seen.set(k, i); } });
  const groups = new Map();
  tris.forEach((tr, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(tr); });
  return [...groups.values()];
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// stage loaders: { id, soup, pieces (colliders), floors (where she stands: ribbons + tops), ribbons, hoverKinds, extras }
const LOOK_FILES = { riverbank: ["riverbank.js", "riverbankPlan", "buildRiverbankCell"], meadow: ["meadow.js", "meadowPlan", "buildMeadowCell"], cliffs: ["cliffs.js", "cliffsPlan", "buildCliffsCell"], ruins: ["ruins.js", "ruinsPlan", "buildRuinsCell"], sky: ["skybridge.js", "skyPlan", "buildSkyCell"] };
// what each look's item kinds are: hover = meant to float (skipped, listed); surface = water / cream / crumbs / clouds (a floor, not a subject);
// wall = closed up its height at both ends (the T138b wall rule)
export const KINDS = {
  riverbank: { hover: ["streak"], surface: ["water", "reservoir"], wall: ["curb", "jetty"] }, // (the dam: one face down each side of the dam path, its seams are the next segment)
  meadow: { hover: ["ripple"], surface: [], wall: ["curb"] },
  cliffs: { hover: ["lights"], surface: ["cream", "tunnel"], wall: ["body", "endwall", "slot", "pitwall", "ledge", "parapet"] },
  ruins: { hover: [], surface: ["crumbs"], wall: ["body", "endwall", "pitwall", "courtwall", "pier", "step", "column", "plinth"] },
  sky: { hover: ["cloud", "floatCloud"], surface: [], wall: [] },
  hub: { hover: ["lollipopDisc", "riverMist", "gateSmoke", "balloonEnvelope", "balloonRig"], surface: ["tier1", "tier2", "tier3", "terrain", "river", "streaks", "rapidsWater", "fallsWater", "foamWater", "slideSyrup", "fountainSyrup"], wall: [] },
};
// the geo channels of a look item's build(opaque, glaze, recv, sugar, glow, biscuit)
const CHANNELS = ["opaque", "glaze", "recv", "sugar", "glow", "biscuit"];

let envReady = null;
async function babylonEnv() {
  if (!envReady) envReady = (async () => { const m = await mod("tests/babylon-node.mjs"); await m.loadMikoyEnv(); })();
  return envReady;
}

function stagePieceTris(p) { // the drawn shape of a stage piece the chunks draw (or a collider shape)
  const out = [];
  const quad = (a, b, c, d, n) => { out.push({ V: [a, b, c], n }, { V: [a, c, d], n }); };
  if (p.type === "obox" || p.type === "box") {
    const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), W = (lx, ly, lz) => [p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c];
    const w = p.w / 2, h = p.h / 2, d = p.d / 2;
    quad(W(-w, h, -d), W(w, h, -d), W(w, h, d), W(-w, h, d), [0, 1, 0]);
    quad(W(-w, -h, -d), W(w, -h, -d), W(w, -h, d), W(-w, -h, d), [0, -1, 0]);
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [ax * c + az * s, 0, -ax * s + az * c];
      if (ax) quad(W(ax * w, -h, -d), W(ax * w, -h, d), W(ax * w, h, d), W(ax * w, h, -d), n);
      else quad(W(-w, -h, az * d), W(w, -h, az * d), W(w, h, az * d), W(-w, h, az * d), n);
    }
  } else if (p.type === "disc") {
    const n = 24, top = p.y + p.h / 2, bot = p.y - p.h / 2, P = (k, y) => [p.x + Math.sin((k / n) * 2 * Math.PI) * p.r, y, p.z + Math.cos((k / n) * 2 * Math.PI) * p.r];
    for (let k = 0; k < n; k++) {
      out.push({ V: [[p.x, top, p.z], P(k, top), P(k + 1, top)], n: [0, 1, 0] }, { V: [[p.x, bot, p.z], P(k, bot), P(k + 1, bot)], n: [0, -1, 0] });
      const m = (k + 0.5) / n * 2 * Math.PI; quad(P(k, bot), P(k + 1, bot), P(k + 1, top), P(k, top), [Math.sin(m), 0, Math.cos(m)]);
    }
  } else if (p.type === "ramp") {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz) || 1, lx = -dz / L * p.w / 2, lz = dx / L * p.w / 2;
    const A = [p.from.x + lx, p.from.y, p.from.z + lz], B = [p.from.x - lx, p.from.y, p.from.z - lz], C = [p.to.x - lx, p.to.y, p.to.z - lz], D = [p.to.x + lx, p.to.y, p.to.z + lz];
    quad(A, B, C, D, [0, 1, 0]);
  }
  return out;
}
function ribbonTris(rb, R, step = 0.5) {
  const out = [], n = Math.max(1, Math.ceil(rb.length / step));
  for (let i = 0; i < n; i++) {
    const a = R.ribbonPointAt(rb, (rb.length * i) / n), b = R.ribbonPointAt(rb, (rb.length * (i + 1)) / n);
    const P = (q, t) => [q.x - q.tz * t, q.y, q.z + q.tx * t];
    out.push({ V: [P(a, -rb.hw), P(b, -rb.hw), P(b, rb.hw)], n: [0, 1, 0] }, { V: [P(a, -rb.hw), P(b, rb.hw), P(a, rb.hw)], n: [0, 1, 0] });
  }
  return out;
}

async function loadSpoke(id, json) {
  const { assembleStage } = await mod("src/world/assemble.js");
  const R = await mod("src/world/ribbon.js");
  const [file, planFn, cellFn] = LOOK_FILES[json.spokeLook];
  const L = await mod(`src/world/dessert/${file}`);
  const stage = assembleStage(json);
  const plan = L[planFn]({ ...stage, key: json.key || null });
  const K = KINDS[json.spokeLook];
  const soup = new Soup(), hover = {};
  // the look's items: one part per connected piece of each item
  for (const it of plan.items) {
    const gs = CHANNELS.map((c) => ({ positions: [], normals: [], colors: [], indices: [], counts: {}, part: it.kind, ...(c === "glaze" || c === "biscuit" ? { uvs: [], uvAt: null } : {}) }));
    it.build(...gs);
    const tag = K.hover.includes(it.kind) ? "hover" : K.surface.includes(it.kind) ? "surface" : "stand";
    gs.forEach((g, ch) => {
      for (const tris of components(geoTris(g))) {
        const chTag = tag === "stand" && CHANNELS[ch] === "glaze" ? "surface" : tag; // the glaze: water, cream, crumbs, cloud floor
        soup.addPart({ kind: it.kind, item: it, tag: chTag, src: "look", wall: K.wall.includes(it.kind), channel: CHANNELS[ch] }, tris);
        if (chTag === "hover") hover[it.kind] = (hover[it.kind] || 0) + 1;
      }
    });
  }
  // the ground of every cell (the same cell builder with no items: the drawn ground facets, water / cream / clouds)
  const empty = { ...plan, cells: new Map([...plan.cells.keys()].map((k) => [k, { items: [] }])) };
  for (const k of plan.cells.keys()) {
    const c = L[cellFn](empty, k);
    for (const ch of CHANNELS) if (c[ch] && c[ch].indices.length) soup.addPart({ kind: ch === "glaze" ? "groundWater" : "ground", tag: "ground", src: "ground" }, geoTris(c[ch]));
  }
  // the stage pieces the chunks draw (all but barriers / seams; the sky-bridge draws its own ribbons)
  const ribbons = [];
  await babylonEnv();
  const TR = await mod("src/world/decor/trail.js"), { createWalkTest } = await mod("src/world/decor/edging.js"), { ribbonParts } = await mod("src/world/chunks.js");
  const walkable = createWalkTest(stage.pieces);
  for (const p of stage.pieces) {
    if (p.type === "ribbon") {
      const rb = R.createRibbon(p);
      if (!rb) continue;
      ribbons.push({ rb, piece: p });
      if (p.barrier || p.seam || json.spokeLook === "sky") continue; // (the sky-bridge draws its own decks)
      for (const part of ribbonParts(p)) { const g = TR.trailGeometry(part, { walkable, softEnds: true }); soup.addPart({ kind: "path", tag: "piece", src: "piece", piece: p }, geoTris({ positions: g.positions, indices: g.indices })); }
      continue;
    }
    if (p.barrier || p.seam) continue;
    const g = p.type === "disc" ? TR.stoneGeometry(p, undefined, true) : p.type === "obox" ? TR.blockGeometry(p) : null;
    soup.addPart({ kind: "piece-" + p.type, tag: "piece", src: "piece", piece: p }, g ? geoTris({ positions: g.positions, indices: g.indices }) : stagePieceTris(p));
  }
  // the dessert signs (stage file "signs")
  const { dessertSignGeometry } = await mod("src/world/signs.js");
  for (const sg of json.signs || []) for (const tris of components(geoTris(dessertSignGeometry([sg])))) soup.addPart({ kind: "sign", tag: "stand", src: "sign", sign: sg }, tris);
  // the end gate (pieces.js gateGeometry at the goal) and the checkpoint totems (pieces.js totemSpot beside the checkpoint, as main.js
  // placeCheckpointPillars; T142b: each with its collider, totemPiece, added to the stage's pieces like main.js does)
  const { gateGeometry, totemGeometry, totemSpot, totemPiece } = await mod("src/world/pieces.js");
  const place = (g, at, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return geoTris(g).map(({ V, n }) => ({ V: V.map((v) => [at.x + v[0] * c + v[2] * s, at.y + v[1], at.z - v[0] * s + v[2] * c]), n: n && [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c] })); };
  if (stage.goal) for (const tris of components(place(gateGeometry(), stage.goal, stage.goal.yaw || 0))) soup.addPart({ kind: "endGate", tag: "stand", src: "gate" }, tris);
  const tg = totemGeometry(), totems = [];
  for (const c of stage.checkpoints || []) {
    const at = totemSpot(c, stage.rail.map((q) => [q.x, q.y || 0, q.z]));
    totems.push(totemPiece(at));
    for (const tris of components(place(tg.stone, at, at.yaw))) soup.addPart({ kind: "checkpointTotem", tag: "stand", src: "totem" }, tris);
    hover.checkpointCrystal = (hover.checkpointCrystal || 0) + 1; // (the totem's crystal floats over its cup on purpose)
  }
  if (json.key) hover.key = 1; // the spoke key floats over its pedestal on purpose
  if ((stage.gems || []).length) hover.sugarDrop = stage.gems.length;
  return { id, json, stage, plan, soup, hover, ribbons, pieces: stage.pieces.concat(totems, (await mod("src/logic/gate.js")).gatePieces(stage.goal)), look: json.spokeLook, R };
}

async function loadHub(id, json) {
  await babylonEnv();
  const { assembleHub } = await mod("src/world/dessert/hubPlan.js");
  const kit = await mod("src/world/dessert/kit.js");
  const { hubGeometry } = await mod("src/world/dessert/hubGeo.js");
  const { hubLandGeometry, hubRiverGeometry } = await mod("src/world/dessert/hubLand.js");
  const stage = assembleHub(json), hub = stage.hub;
  kit.TRACE.on = true;
  let geo, land, river;
  try { geo = hubGeometry(hub); land = hubLandGeometry(hub); river = hubRiverGeometry(hub); } finally { kit.TRACE.on = false; }
  const soup = new Soup(), hover = {}, K = KINDS.hub;
  const STRUCT = new Set(["tier1", "tier2", "tier3", "portal", "bridge"]); // the walkable structures (their faces are floors and walls)
  const addGeo = (g, channel, rename = (x) => x) => {
    const byLabel = new Map();
    for (const tr of geoTris(g)) { const lab = rename(tr.label || g.part || "misc", channel); if (!byLabel.has(lab)) byLabel.set(lab, []); byLabel.get(lab).push(tr); }
    for (const [lab, tris] of byLabel) {
      const tag = K.hover.includes(lab) ? "hover" : K.surface.includes(lab) ? (lab === "terrain" ? "ground" : "surface") : STRUCT.has(lab) ? "structure" : "stand";
      if (tag === "ground" || tag === "structure") { soup.addPart({ kind: lab, tag, src: "hub" }, tris); continue; }
      for (const c of components(tris)) { soup.addPart({ kind: lab, tag, src: "hub", channel }, c); if (tag === "hover") hover[lab] = (hover[lab] || 0) + 1; }
    }
  };
  const glazeName = (lab) => ({ slide: "slideSyrup", fountain: "fountainSyrup", river: "river", streaks: "streaks", rapids: "rapidsWater", falls: "fallsWater", foam: "foamWater", lamps: "lampGlobe" }[lab] || lab);
  addGeo(geo.static, "opaque"); addGeo(geo.glaze, "glaze", glazeName); addGeo(geo.wafer, "wafer"); addGeo(geo.rock, "rock"); if (geo.sponge) addGeo(geo.sponge, "sponge"); // (T144: the cake walls' sponge)
  if (geo.cupWafer) addGeo(geo.cupWafer, "wafer"); if (geo.ringSponge) addGeo(geo.ringSponge, "sponge"); // (T146: the fountain's waffle cup and biscuit ring)
  addGeo(land.geo, "land"); addGeo(river.geo, "land"); addGeo(river.glaze, "glaze", glazeName); addGeo(river.rock, "rock");
  { const { riverMistGeometry } = await mod("src/world/dessert/riverMist.js"); addGeo(riverMistGeometry(hub), "mist"); } // T145: the polluted river's mist + swirl tint (hover-tagged: it floats on / over the water on purpose)
  { const { gateSmokeGeometry } = await mod("src/world/dessert/riverMist.js"); addGeo(gateSmokeGeometry(hub), "mist"); } // T153: the pollution smoke on the unfinished gates (hover-tagged: it floats in / over the arches on purpose)
  // T154: the giant balloon on Tier 3 as at story step 5 (shown, its colliders in the pieces): the basket, its berries, mooring ropes and pegs
  // stand (checked); the envelope and its rig (ropes, ring, burner) sway over it (hover-tagged, at rest); AUDIT_BALLOON=0 leaves it out
  if (hub.balloon && process.env.AUDIT_BALLOON !== "0") {
    const { balloonGeometry } = await mod("src/world/dessert/balloonGeo.js");
    kit.TRACE.on = true;
    let bg; try { bg = balloonGeometry(hub.balloon); } finally { kit.TRACE.on = false; }
    addGeo(bg.basket, "opaque"); addGeo(bg.glaze, "glaze");
    const P = [bg.pivot.x, bg.pivot.y, bg.pivot.z];
    addGeo({ ...bg.envelope, positions: bg.envelope.positions.map((v, i) => v + P[i % 3]) }, "cotton");
  }
  // the moving parts at rest (the lift cup at the bottom, the jelly, the cogs) are colliders' looks: left out; the lollipop discs turn (hover)
  for (const l of geo.lollies) { hover.lollipopDisc = (hover.lollipopDisc || 0) + 1; }
  // the cookie cogs at their axles (they turn in place: the axle caps sit on them)
  const at = (g, p) => geoTris(g).map(({ V, n, col }) => ({ V: V.map((v) => [v[0] + p.x, v[1] + p.y, v[2] + p.z]), n, col }));
  soup.addPart({ kind: "cog", tag: "stand", src: "hub", channel: "opaque" }, at(geo.cogA, geo.pivots.cogA));
  soup.addPart({ kind: "cog", tag: "stand", src: "hub", channel: "opaque" }, at(geo.cogB, geo.pivots.cogB));
  // the stage pieces: drawn by the hub geometry itself (not by chunks): only as colliders here
  const { dessertSignGeometry } = await mod("src/world/signs.js");
  for (const sg of hub.signs || []) for (const tris of components(geoTris(dessertSignGeometry([sg])))) soup.addPart({ kind: "sign", tag: "stand", src: "sign", sign: sg }, tris);
  return { id, json, stage, hub, soup, hover, ribbons: [], pieces: hub.balloon && process.env.AUDIT_BALLOON !== "0" ? stage.pieces.concat(hub.balloon.pieces) : stage.pieces, look: "hub" }; // (T154: + the balloon's colliders)
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// the checks
const FLOOR_TAGS = new Set(["ground", "piece", "structure", "surface"]);
const HUB_FLOORS = new Set(["tier1", "tier2", "tier3", "portal-pad", "bridge", "bridge-landing", "threshold", "deck", "macaron-step", "gangplank", "plaza-step", "slide-runout", "drum", "fountain-rim"]); // (T146: the fountain's biscuit blocks: she stands on them)
function floorPieces(S) {
  if (S.look === "hub") return S.pieces.filter((p) => HUB_FLOORS.has(p.tag) && p.type !== "ramp");
  return S.pieces.filter((p) => p.type !== "ribbon" && p.type !== "ramp" && !p.wall && !p.seam);
}
function inPiece(p, x, y, z, pad = 0.05) { // inside a collider (its footprint + pad, its height span)
  if (p.type === "ribbon" || p.seam) return false;
  if (p.type === "ramp") return false;
  if (y < p.y - p.h / 2 - pad || y > p.y + p.h / 2 + pad) return false;
  if (p.type === "disc") return Math.hypot(x - p.x, z - p.z) <= p.r + pad;
  const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), dx = x - p.x, dz = z - p.z;
  return Math.abs(dx * c - dz * s) <= p.w / 2 + pad && Math.abs(dx * s + dz * c) <= p.d / 2 + pad;
}

export async function loadAudit(id) {
  const json = readJson(`public/stages/${id}.json`);
  const S = json.kind === "hub" ? await loadHub(id, json) : await loadSpoke(id, json);
  S.soup.finish(2);
  return S;
}
export async function auditStage(id, S0 = null) {
  const S = S0 || await loadAudit(id);
  const soup = S.soup;
  const cfg = readJson("src/config.json"), H = cfg.player.height;
  const findings = [];
  const add = (check, part, x, y, z, err, note = "") => findings.push({ check, kind: part ? part.kind : "-", x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), err: +err.toFixed(3), note, ...(part && part.item ? { item: [+part.item.x.toFixed(2), +part.item.z.toFixed(2)] } : {}), ...(part && part.box ? { box: part.box.map((v) => +v.toFixed(2)) } : {}) });
  const parts = soup.parts, F = soup.F;
  const subjects = parts.filter((p) => p.tag === "stand");
  const solidSkip = (pid) => (t) => soup.O[t] === pid;

  // ---- per part: welded corners, edges, foot samples ----
  const geomOf = (part) => {
    const vk = new Map(), V = [], E = new Map(), T = [];
    const vid = (x, y, z) => { const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`; let i = vk.get(k); if (i === undefined) { i = V.length; vk.set(k, i); V.push([x, y, z]); } return i; };
    for (let t = part.t0; t < part.t0 + part.n; t++) {
      const k = t * 13, ids = [vid(F[k], F[k + 1], F[k + 2]), vid(F[k + 3], F[k + 4], F[k + 5]), vid(F[k + 6], F[k + 7], F[k + 8])];
      T.push({ t, ids, ny: F[k + 10], cy: (F[k + 1] + F[k + 4] + F[k + 7]) / 3 });
      for (let e = 0; e < 3; e++) { const a = ids[e], b = ids[(e + 1) % 3], key = a < b ? a * 1e7 + b : b * 1e7 + a; if (!E.has(key)) E.set(key, { a: Math.min(a, b), b: Math.max(a, b), tris: [] }); E.get(key).tris.push(T.length - 1); }
    }
    return { V, E, T };
  };

  // 1. floating
  const floatStats = { parts: 0, samples: 0, held: 0 };
  const touchCache = new Map();
  const vertsOf = (part) => { const vs = []; for (let t = part.t0; t < part.t0 + part.n; t++) for (let e = 0; e < 3; e++) vs.push([F[t * 13 + e * 3], F[t * 13 + e * 3 + 1], F[t * 13 + e * 3 + 2]]); return vs; };
  const near = (v, Q) => { // v within TOL.touch of a face of part Q, or inside Q (closed: the first face of Q above faces up, below faces down)
    const r2 = TOL.touch * TOL.touch;
    let up = null, dn = null;
    for (let t = Q.t0; t < Q.t0 + Q.n; t++) {
      const k = t * 13;
      if (dist2PointTri(v, [F[k], F[k + 1], F[k + 2]], [F[k + 3], F[k + 4], F[k + 5]], [F[k + 6], F[k + 7], F[k + 8]]) <= r2) return true;
      const yy = soup.yAt(t, v[0], v[2]);
      if (yy === null) continue;
      if (yy >= v[1] && (!up || yy < up.y)) up = { y: yy, ny: F[k + 10] };
      if (yy <= v[1] && (!dn || yy > dn.y)) dn = { y: yy, ny: F[k + 10] };
    }
    if (up && up.ny > 0.02 && (!dn || dn.ny < -0.02)) return true; // (an open-bottomed shell holds what reaches up into it)
    // inside an upright tube (open at both ends): a level ray from v crosses its walls an odd number of times
    let n = 0;
    for (let t = Q.t0; t < Q.t0 + Q.n; t++) if (segTri(v, [v[0] + 500, v[1] + 1e-4, v[2] + 1e-4 * 3], soup.tri(t))) n++;
    return n % 2 === 1;
  };
  const crosses = (P, Q) => { // does an edge of P pass through a face of Q?
    const qb = Q.box;
    for (let t = P.t0; t < P.t0 + P.n; t++) {
      const V = soup.tri(t);
      for (let e = 0; e < 3; e++) {
        const A = V[e], B = V[(e + 1) % 3];
        if (Math.max(A[0], B[0]) < qb[0] || Math.min(A[0], B[0]) > qb[3] || Math.max(A[1], B[1]) < qb[1] || Math.min(A[1], B[1]) > qb[4] || Math.max(A[2], B[2]) < qb[2] || Math.min(A[2], B[2]) > qb[5]) continue;
        for (let u = Q.t0; u < Q.t0 + Q.n; u++) if (segTri(A, B, soup.tri(u))) return true;
      }
    }
    return false;
  };
  const attachedAt = (v, part, r = TOL.touch) => { // v within r of a face of another (non-ground) piece
    const r2 = r * r;
    for (const t of soup.cellTris(v[0], v[2])) {
      const o = soup.O[t]; if (o === part.id || parts[o].tag === "ground") continue;
      const k = t * 13;
      if (Math.min(F[k + 1], F[k + 4], F[k + 7]) > v[1] + r || Math.max(F[k + 1], F[k + 4], F[k + 7]) < v[1] - r) continue;
      if (dist2PointTri(v, [F[k], F[k + 1], F[k + 2]], [F[k + 3], F[k + 4], F[k + 5]], [F[k + 6], F[k + 7], F[k + 8]]) <= r2) return true;
    }
    return false;
  };
  // does another (non-ground) piece touch this one, or hold a corner inside it, or this one a corner inside another? `lower`: only pieces that
  // reach further down than this one (what holds a piece up: a post under its board, a column round its ring, a deck end under its fascia;
  // not the scoop sitting on it)
  const touches = (part, lower = false) => {
    const ck = part.id * 2 + (lower ? 1 : 0);
    if (touchCache.has(ck)) return touchCache.get(ck);
    const b = part.box, m = TOL.touch, cand = new Set();
    for (let x = b[0] - m; x <= b[3] + m + soup.cell; x += soup.cell) for (let z = b[2] - m; z <= b[5] + m + soup.cell; z += soup.cell) for (const t of soup.cellTris(Math.min(x, b[3] + m), Math.min(z, b[5] + m))) { const o = soup.O[t]; if (o !== part.id) cand.add(o); }
    let hit = false;
    const mine = vertsOf(part);
    for (const o of cand) {
      const Q = parts[o];
      if (Q.tag === "ground") continue; // (the ground is a support, not a holder)
      if (lower && !(Q.box[1] < b[1] - 0.01)) continue;
      const qb = Q.box;
      if (qb[0] > b[3] + m || qb[3] < b[0] - m || qb[1] > b[4] + m || qb[4] < b[1] - m || qb[2] > b[5] + m || qb[5] < b[2] - m) continue;
      if (mine.some((v) => v[0] >= qb[0] - m && v[0] <= qb[3] + m && v[1] >= qb[1] - m && v[1] <= qb[4] + m && v[2] >= qb[2] - m && v[2] <= qb[5] + m && near(v, Q))) { hit = true; break; }
      if (vertsOf(Q).some((v) => v[0] >= b[0] - m && v[0] <= b[3] + m && v[1] >= b[1] - m && v[1] <= b[4] + m && v[2] >= b[2] - m && v[2] <= b[5] + m && near(v, part))) { hit = true; break; }
      if (crosses(part, Q) || crosses(Q, part)) { hit = true; break; } // (faces cutting through each other: a stick through a slab)
    }
    touchCache.set(ck, hit);
    return hit;
  };
  for (const part of subjects) {
    const { V, E, T } = geomOf(part);
    const samples = [];
    // (a foot is near the piece's bottom: the lower edges of a cane's hook or a tube's underside high up are not where it stands)
    const yLo = part.box[1], footTop = yLo + Math.max(0.6, 0.3 * (part.box[4] - yLo));
    for (const e of E.values()) {
      const A = V[e.a], B = V[e.b], my = (A[1] + B[1]) / 2, horiz = Math.hypot(B[0] - A[0], B[2] - A[2]);
      if (Math.min(A[1], B[1]) > footTop) continue;
      if (Math.abs(B[1] - A[1]) > 0.6 * horiz + 1e-6) continue; // (steep edges: drips, poles' corners)
      let above = false, below = false;
      for (const ti of e.tris) { const tr = T[ti]; if (tr.cy > my + 1e-3 && tr.ny > -0.5) above = true; else if (tr.cy < my - 1e-3) below = true; }
      if (!above || below) continue;
      const n = Math.max(1, Math.ceil(horiz / 0.5));
      for (let k = 0; k <= n; k++) { const f = k / n; samples.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]); }
    }
    if (!samples.length) { const minY = Math.min(...V.map((v) => v[1])); for (const v of V) if (v[1] <= minY + 0.01) samples.push(v); }
    // dedupe (1 cm)
    const seen = new Set(), S2 = [];
    for (const s of samples) { const k = `${Math.round(s[0] * 100)},${Math.round(s[1] * 100)},${Math.round(s[2] * 100)}`; if (!seen.has(k)) { seen.add(k); S2.push(s); } }
    floatStats.parts++; floatStats.samples += S2.length;
    let ok = 0, onFloor = 0;
    const off = [];
    for (const s of S2) {
      // on / under a floor (the ground, a path, a drawn stage piece, a hub structure, water): the first floor face above faces up
      const fl = soup.ray(s[0], s[1] - TOL.float, s[2], 1, (t) => !FLOOR_TAGS.has(parts[soup.O[t]].tag), 6);
      if (fl && soup.ny(fl.t) > 0.02) { ok++; if (fl.y < s[1] + 0.6) onFloor++; continue; }
      // on / in another piece: the first face above (of anything else) faces up
      const up = soup.ray(s[0], s[1] - TOL.float, s[2], 1, solidSkip(part.id), 6);
      if (up && soup.ny(up.t) > 0.02) { ok++; continue; }
      if (attachedAt(s, part, TOL.lip)) { ok++; continue; } // (this foot point is on another piece's face, or a small lip over it: a dot on a curb, a drip on a slab, a cap's edge)
      const dn = soup.ray(s[0], s[1] - TOL.float, s[2], -1, solidSkip(part.id));
      off.push({ s, gap: dn ? s[1] - dn.y : Infinity, under: dn ? parts[soup.O[dn.t]] : null, over: up ? parts[soup.O[up.t]].kind : "" });
    }
    if (!off.length) continue;
    // held by the piece it touches (a board on its post, a drip on its slab, a fascia on a deck's end face): then only a foot hovering just
    // over the ground (within 1 m: a prop's downhill side on a slope) is a gap
    // held by a piece it touches (a board on its post, a ring round its column, a fascia on a deck's end face, a drip on its slab, a ball
    // hanging under a beam): fine, unless it also stands on the ground and its other side hovers just over it (a prop on a slope)
    let bad = off;
    if (touches(part)) {
      bad = onFloor ? off.filter((o) => o.under && (o.under.tag === "ground" || o.under.tag === "piece" || o.under.tag === "structure") && o.gap < 1.0) : []; // (over water / cream it is an overhang: a jetty deck on its posts)
      if (!bad.length) { floatStats.held++; continue; }
    }
    const worst = bad.reduce((m, o) => (o.gap > m.gap ? o : m), bad[0]), c = worst.s;
    add(ok ? "gap" : "floating", part, c[0], c[1], c[2], Number.isFinite(worst.gap) ? worst.gap : 99, `${bad.length}/${S2.length} foot samples off (over ${worst.under ? worst.under.kind : "nothing"}${worst.over ? ", under " + worst.over : ""})`);
  }

  // which collider tops she can reach (T142b: a chain from the paths and movers: a top counts when a path, a mover's end or an already
  // reachable top lies within 4.5 m and no lower than top - jumpHeight; two tops out of reach (the gate's pillars, 2.1 m over its slab) do
  // not make each other reachable); the hub: every top (its rides lift her anywhere)
  const R = S.R, J = cfg.player.jumpHeight, tops = floorPieces(S);
  const reach = new Set();
  {
    const ext = (p) => (p.type === "disc" ? p.r : Math.hypot(p.w, p.d) / 2);
    const seeded = (p) => {
      const top = p.y + p.h / 2, e = ext(p);
      if (S.look === "hub") return true;
      for (const { rb, piece } of S.ribbons) { if (piece.wall) continue; const L = R.ribbonLocal(rb, p.x, p.z); if (L && L.s > -e - 4.5 && L.s < rb.length + e + 4.5 && Math.abs(L.t) < rb.hw + e + 4.5 && R.ribbonElevation(rb, L.s) >= top - J) return true; }
      for (const m of S.stage.movers || []) for (const end of [m.from, m.to]) if (end && Math.hypot(end.x - p.x, end.z - p.z) < e + 6 && end.y >= top - J) return true;
      return false;
    };
    for (const p of tops) if (seeded(p)) reach.add(p);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of tops) {
        if (reach.has(p)) continue;
        const top = p.y + p.h / 2, e = ext(p);
        for (const q of reach) { if (Math.hypot(q.x - p.x, q.z - p.z) < e + ext(q) + 4.5 && q.y + q.h / 2 >= top - J && q.y + q.h / 2 < top + 6) { reach.add(p); grew = true; break; } }
      }
    }
  }

  // 2. path clipping: her walking volume over every floor (ribbon strips and walkable collider tops she can reach)
  const walkAt = []; // [{ y(x, z) -> { fy (floor y), pen (metres inside the drawn edge) } or null }]
  for (const { rb, piece } of S.ribbons) if (!piece.wall && !piece.seam) walkAt.push({ kind: "path", box: (() => { const xs = rb.pts.map((q) => q.x), zs = rb.pts.map((q) => q.z); return [Math.min(...xs) - rb.hw, Math.min(...zs) - rb.hw, Math.max(...xs) + rb.hw, Math.max(...zs) + rb.hw]; })(), y: (x, z) => { const L = R.ribbonLocal(rb, x, z); if (!L || !R.ribbonInside(rb, L.s, L.t)) return null; const pen = Math.min(rb.hw - Math.abs(L.t), L.s - R.ribbonStartS(rb, L.t), R.ribbonEndS(rb, L.t) - L.s); return pen > TOL.walkEdge ? { fy: R.ribbonElevation(rb, L.s), pen } : null; } });
  // (a top holds her while her centre is within her radius of it (TIGHT_PAD for a tight one: collision.js), so her floor reaches that far out)
  for (const p of tops) {
    if (!reach.has(p)) continue; // (a top out of her reach is no floor: the gate's pillar tops under the arch)
    const top = p.y + p.h / 2, ex = p.tight ? 0.12 : cfg.player.radius;
    if (p.type === "disc") walkAt.push({ kind: "top", piece: p, box: [p.x - p.r - ex, p.z - p.r - ex, p.x + p.r + ex, p.z + p.r + ex], y: (x, z) => { const pen = p.r - Math.hypot(x - p.x, z - p.z); return pen > -ex ? { fy: top, pen } : null; } });
    else { const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), e = Math.hypot(p.w, p.d) / 2 + ex; walkAt.push({ kind: "top", piece: p, box: [p.x - e, p.z - e, p.x + e, p.z + e], y: (x, z) => { const dx = x - p.x, dz = z - p.z, pen = Math.min(p.w / 2 - Math.abs(dx * c - dz * s), p.d / 2 - Math.abs(dx * s + dz * c)); return pen > -ex ? { fy: top, pen } : null; } }); }
  }
  // (a spot is out of her reach when a collider that overlaps her body's height there (feet + 0.16 .. feet + height) covers it: she is
  // pushed out of its whole footprint, at every height)
  const blocked = (x, fy, z) => S.pieces.some((p) => p.type !== "ribbon" && p.type !== "ramp" && !p.seam && p.y + p.h / 2 > fy + 0.16 && p.y - p.h / 2 < fy + H && inPiece(p, x, p.y, z, 0.05));
  // how far a spot is from the nearest collider that stops her there (its footprint edge): a drawing 3 cm outside a wall is only 3 cm in
  // her way, however wide the floor is
  const blockDist = (x, fy, z) => {
    let best = Infinity;
    for (const p of S.pieces) {
      if (p.type === "ribbon" || p.type === "ramp" || p.seam || !(p.y + p.h / 2 > fy + 0.16 && p.y - p.h / 2 < fy + H)) continue;
      let d;
      if (p.type === "disc") d = Math.hypot(x - p.x, z - p.z) - p.r;
      else { const c = Math.cos(p.yaw || 0), sn = Math.sin(p.yaw || 0), dx = x - p.x, dz = z - p.z, ex = Math.max(0, Math.abs(dx * c - dz * sn) - p.w / 2), ez = Math.max(0, Math.abs(dx * sn + dz * c) - p.d / 2); d = Math.hypot(ex, ez); }
      if (d < best) best = d;
    }
    return best;
  };
  const ramps = S.pieces.filter((p) => p.type === "ramp" && !p.seam);
  const rampAt = (x, z) => { const out = []; for (const p of ramps) { const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz) || 1, a = ((x - p.from.x) * dx + (z - p.from.z) * dz) / L, t = ((x - p.from.x) * -dz + (z - p.from.z) * dx) / L; if (a >= 0 && a <= L && Math.abs(t) <= p.w / 2) out.push(p.from.y + ((p.to.y - p.from.y) * a) / L); } return out; };
  const clipSeen = new Set();
  for (const part of parts) {
    if (part.tag === "ground" || part.tag === "piece" || part.tag === "structure" || part.tag === "surface") continue;
    if (part.kind === "gateSmoke") continue; // T153: the gates' pollution smoke is see-through and has no collider: she walks through it on purpose
    const b = part.box, near = walkAt.filter((w) => b[0] <= w.box[2] && b[3] >= w.box[0] && b[2] <= w.box[3] && b[5] >= w.box[1]);
    if (!near.length) continue;
    let worst = null;
    const test = (x, y, z) => {
      const qs = near.map((w) => w.y(x, z)).concat(rampAt(x, z).map((fy) => ({ fy, pen: -1 })));
      for (const q of qs) {
        if (q === null || q.pen <= TOL.walkEdge) continue; // (the rim a top holds her past its edge only covers the floors under it)
        if (qs.some((o) => o && o.fy > q.fy && o.fy < q.fy + H)) continue; // (a floor a step higher covers this one here: she stands on that; a deck within her height over it: she is never there)
        const h = y - q.fy;
        if (h > TOL.walkLow && h < H && !blocked(x, q.fy, z)) { const d = Math.min(q.pen, blockDist(x, q.fy, z)); if (d > TOL.walkEdge && (!worst || d > worst.d)) worst = { x, y, z, d, fy: q.fy }; }
      }
    };
    for (let t = part.t0; t < part.t0 + part.n; t++) { // corners, edge midpoints and the face centre
      const k = t * 13, A = [F[k], F[k + 1], F[k + 2]], B = [F[k + 3], F[k + 4], F[k + 5]], C = [F[k + 6], F[k + 7], F[k + 8]];
      for (const q of [A, B, C, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2, (B[2] + C[2]) / 2], [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2], [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3]]) test(q[0], q[1], q[2]);
    }
    if (worst) { const key = `${part.kind}:${Math.round(worst.x)},${Math.round(worst.z)}`; if (!clipSeen.has(key)) { clipSeen.add(key); add("pathClip", part, worst.x, worst.y, worst.z, worst.d, `${worst.d.toFixed(2)} m into her walking room (from the walk edge or the nearest collider), ${(worst.y - worst.fy).toFixed(2)} m over the floor`); } }
  }

  // 3. z-fighting: faces of different parts in one plane, facing the same way, overlapping
  {
    const buckets = new Map(), N = soup.O.length;
    for (let t = 0; t < N; t++) {
      const k = t * 13, nx = F[k + 9], ny = F[k + 10], nz = F[k + 11];
      if (F[k + 12] < 1e-6) continue;
      const d = nx * F[k] + ny * F[k + 1] + nz * F[k + 2];
      const key = `${Math.round(nx * 200)},${Math.round(ny * 200)},${Math.round(nz * 200)}`;
      const db = Math.floor(d / TOL.coplanar);
      for (const dd of [db]) { const bk = key + "|" + dd; let l = buckets.get(bk); if (!l) buckets.set(bk, (l = [])); l.push(t); }
    }
    const zSeen = new Set();
    const proj = (t, ax) => { const k = t * 13; const P = [[F[k], F[k + 1], F[k + 2]], [F[k + 3], F[k + 4], F[k + 5]], [F[k + 6], F[k + 7], F[k + 8]]]; return P.map((p) => ax === 0 ? [p[1], p[2]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]); };
    const area2 = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
    const clip = (subj, clipP) => { // convex clip (both ccw)
      let out = subj;
      for (let i = 0; i < clipP.length && out.length; i++) {
        const a = clipP[i], b = clipP[(i + 1) % clipP.length], inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-12;
        const inp = out; out = [];
        for (let j = 0; j < inp.length; j++) {
          const p = inp[j], q = inp[(j + 1) % inp.length], pi = inside(p), qi = inside(q);
          if (pi) out.push(p);
          if (pi !== qi) { const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), d2 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), f = d1 / (d1 - d2); out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); }
        }
      }
      return out;
    };
    const keys = [...buckets.keys()];
    for (const bk of keys) {
      const [nk, dbs] = bk.split("|"), db = +dbs;
      const list = buckets.get(bk), list2 = buckets.get(nk + "|" + (db + 1)) || [];
      const all = list.concat(list2);
      if (all.length < 2) continue;
      const own = new Set(all.map((t) => soup.O[t]));
      if (own.size < 2) continue;
      // a small grid over the plane's dominant axes
      const t0 = all[0], ax = (() => { const k = t0 * 13, a = [Math.abs(F[k + 9]), Math.abs(F[k + 10]), Math.abs(F[k + 11])]; return a.indexOf(Math.max(...a)); })();
      const G = new Map(), gc = 1;
      for (const t of all) { const pr = proj(t, ax), xs = pr.map((p) => p[0]), ys = pr.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / gc); i <= Math.floor(Math.max(...xs) / gc); i++) for (let j = Math.floor(Math.min(...ys) / gc); j <= Math.floor(Math.max(...ys) / gc); j++) { const k = i * 100003 + j; let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(t); } }
      const done = new Set();
      for (const l of G.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const a = l[i], b = l[j], pa = parts[soup.O[a]], pb = parts[soup.O[b]];
        if (pa === pb || (pa.tag === "ground" && pb.tag === "ground")) continue;
        if (pa.kind === "gateSmoke" && pb.kind === "gateSmoke") continue; // T153: the smoke's puffs are blended without depth write: they cannot flicker against each other
        if (soup.cols[a] === soup.cols[b] && (pa.channel || pa.src) === (pb.channel || pb.src)) continue; // (one colour, one material: no flicker)
        if (list2.includes(a) && list2.includes(b)) continue;
        const pk = a < b ? a * 1e7 + b : b * 1e7 + a; if (done.has(pk)) continue; done.add(pk);
        const ka = a * 13, kb = b * 13, da = F[ka + 9] * F[ka] + F[ka + 10] * F[ka + 1] + F[ka + 11] * F[ka + 2], dbb = F[kb + 9] * F[kb] + F[kb + 10] * F[kb + 1] + F[kb + 11] * F[kb + 2];
        if (Math.abs(da - dbb) > TOL.coplanar) continue;
        let A = proj(a, ax), B = proj(b, ax); if (area2(A) < 0) A = A.reverse(); if (area2(B) < 0) B = B.reverse();
        const ov = clip(A, B), ar = ov.length >= 3 ? Math.abs(area2(ov)) : 0;
        if (ar < TOL.overlap) continue;
        const c = soup.tri(a)[0], key = `${[pa.kind, pb.kind].sort().join("/")}:${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
        { const cx = (F[ka] + F[ka + 3] + F[ka + 6]) / 3, cy = (F[ka + 1] + F[ka + 4] + F[ka + 7]) / 3, cz = (F[ka + 2] + F[ka + 5] + F[ka + 8]) / 3, w = soup.ray(cx, cy, cz, 1, (t) => parts[soup.O[t]].tag !== "surface", 3); if (w && soup.ny(w.t) > 0.02) continue; } // (under the opaque water / cream: never seen)
        if (zSeen.has(key)) continue; zSeen.add(key);
        if (process.env.AUDIT_DEBUG) console.log("ZF", JSON.stringify(soup.tri(a).map((v) => v.map((q) => +q.toFixed(3)))), JSON.stringify(soup.tri(b).map((v) => v.map((q) => +q.toFixed(3)))), soup.cols[a], soup.cols[b], pa.id, pb.id);
        add("zfight", pa.kind <= pb.kind ? pa : pb, c[0], c[1], c[2], Math.abs(da - dbb), `${pa.kind} / ${pb.kind}, ${ar.toFixed(4)} m2`);
      }
    }
  }

  // 4. slivers: closed upright plates thinner than TOL.sliver
  for (const part of subjects) {
    const { V, E, T } = geomOf(part);
    if (V.length < 4 || [...E.values()].some((e) => e.tris.length < 2)) continue; // (open shells: decals, sheets)
    const normals = [];
    for (const tr of T) { const k = tr.t * 13; normals.push([F[k + 9], F[k + 10], F[k + 11]]); }
    let thin = null;
    for (const n of normals) {
      if (Math.abs(n[1]) > 0.7) continue;
      let lo = Infinity, hi = -Infinity; for (const v of V) { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; lo = Math.min(lo, d); hi = Math.max(hi, d); }
      if (hi - lo < TOL.sliver && (!thin || hi - lo < thin.w)) thin = { w: hi - lo, n };
    }
    if (!thin || touches(part)) continue; // (a thin strip lying on a board or a face is a decal, not a free knife-thin plate)
    const b = part.box, ext = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    if (ext > 0.3) add("sliver", part, (b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, thin.w, `${ext.toFixed(2)} m long`);
  }

  // 5. walls: closed up their whole height at both ends of each face plane (per item: its parts' upright faces)
  {
    const items = new Map();
    for (const part of parts) if (part.wall && part.tag === "stand" && part.item) { if (!items.has(part.item)) items.set(part.item, []); items.get(part.item).push(part); }
    for (const [it, ps] of items) {
      const tris = []; for (const p of ps) for (let t = p.t0; t < p.t0 + p.n; t++) tris.push(soup.tri(t));
      for (const e of wallEnds(tris)) if (e.gap > 0.002) add("wallGap", ps[0], e.x, e.bottom, e.z, e.gap, `${it.kind} end not closed`);
    }
  }

  // 6. hidden sinking: the drawn top over every collider top she can stand on
  const sinkStats = { samples: 0 };
  const sinkSeen = new Set();
  // (a top counts when she can reach it: `reach` above)
  for (const p of tops) {
    if (p.sign || p.tag === "sign" || !reach.has(p)) continue;
    const top = p.y + p.h / 2, pts = [];
    if (p.type === "disc" && p.r < cfg.player.radius) pts.push([p.x, p.z]); // (a post narrower than her body: only its middle holds her)
    else if (p.type === "disc") { const r = p.r - 0.1; if (r <= 0) continue; for (let rr = 0; rr <= r + 1e-6; rr += Math.max(0.3, r / 4)) for (let a = 0; a < 2 * Math.PI; a += rr > 0 ? Math.min(1, 0.6 / rr) : 7) pts.push([p.x + Math.sin(a) * rr, p.z + Math.cos(a) * rr]); }
    else { const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), W = p.w / 2 - 0.1, D = p.d / 2 - 0.1; if (W <= 0 || D <= 0) continue; const nw = Math.min(12, Math.ceil(W / 0.5)), nd = Math.min(12, Math.ceil(D / 0.5)); for (let i = -nw; i <= nw; i++) for (let j = -nd; j <= nd; j++) { const lx = (W * i) / nw, lz = (D * j) / nd; pts.push([p.x + lx * c + lz * s, p.z - lx * s + lz * c]); } }
    for (const [x, z] of pts) {
      if (S.pieces.some((q) => q !== p && inPiece(q, x, top + 0.08, z, 0))) continue; // (covered by another collider: she cannot stand here)
      // (a higher top holds her here instead: within its footprint + her radius (TIGHT_PAD for a tight one), up to a step over this one)
      if (S.look === "hub" && S.hub && x > S.hub.lift.shaft.x0 && x < S.hub.lift.shaft.x1 && z > S.hub.lift.shaft.z0 && z < S.hub.lift.shaft.z1) continue; // (inside the lift shaft she rides the cup)
      if (rampAt(x, z).some((y) => y > top && y <= top + SLOPE_SNAP)) continue; // (a ramp up to collision.js SLOPE_SNAP higher takes her up: the bridge, the macaron step)
      if (tops.some((q) => { if (q === p) return false; const qt = q.y + q.h / 2; if (!(qt > top && qt <= top + 0.16)) return false; const ex = q.tight ? 0.12 : cfg.player.radius; if (q.type === "disc") return Math.hypot(x - q.x, z - q.z) < q.r + ex; const c = Math.cos(q.yaw || 0), sn = Math.sin(q.yaw || 0), dx = x - q.x, dz = z - q.z; return Math.abs(dx * c - dz * sn) < q.w / 2 + ex && Math.abs(dx * sn + dz * c) < q.d / 2 + ex; })) continue;
      sinkStats.samples++;
      // every up-facing drawn face on the vertical line: one within TOL.sink of the top holds her feet; else a face over her feet (she sinks
      // into the drawing) or none (she stands on nothing drawn)
      let at = false, over = null, under = null;
      for (const t of soup.cellTris(x, z)) {
        if (soup.ny(t) <= 0.02) continue;
        const yy = soup.yAt(t, x, z);
        if (yy === null) continue;
        if (Math.abs(yy - top) <= TOL.sink) { at = true; continue; }
        if (yy > top + TOL.sink && yy < top + H && (!over || yy < over.y)) over = { y: yy, t };
        if (yy < top && (!under || yy > under.y)) under = { y: yy, t };
      }
      if (at && !over) continue;
      let err, note;
      if (over) { err = over.y - top; note = `drawn ${err.toFixed(2)} m over her feet (${parts[soup.O[over.t]].kind})`; }
      else { err = under ? top - under.y : 99; note = `nothing drawn at her feet (${under ? parts[soup.O[under.t]].kind + " " + err.toFixed(2) + " m under" : "nothing under"})`; }
      const key = `${S.pieces.indexOf(p)}`;
      if (sinkSeen.has(key)) continue; sinkSeen.add(key);
      add("sink", { kind: "collider-" + (p.tag || p.type) }, x, top, z, err, `${note}; collider ${p.type} ${p.w || p.r}x${p.d || ""} h ${p.h}${p.barrier ? " barrier" : ""}${Object.keys(p).filter((k) => p[k] === true).map((k) => " " + k).join("")}${p.ruin ? " " + p.ruin : ""}${p.tag ? " " + p.tag : ""}`);
    }
  }
  // T142b: and along every ramp she walks (its centre strip, 0.1 m in from its sides and ends): the drawn top within 0.03 m of the ramp,
  // nothing drawn over her feet (the hub's macaron step was a ramp drawn as a flat macaron)
  for (const p of ramps) {
    const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz), W = p.w / 2 - 0.1;
    if (L < 0.3 || W <= 0) continue;
    const na = Math.max(1, Math.ceil((L - 0.2) / 0.4)), nw = Math.max(1, Math.ceil(W / 0.4));
    for (let i = 0; i <= na; i++) for (let j = -nw; j <= nw; j++) {
      const a = 0.1 + ((L - 0.2) * i) / na, t = (W * j) / nw, x = p.from.x + (dx * a - dz * t) / L, z = p.from.z + (dz * a + dx * t) / L, top = p.from.y + ((p.to.y - p.from.y) * a) / L;
      if (S.pieces.some((q) => inPiece(q, x, top + 0.08, z, 0))) continue; // (covered by a collider)
      if (blockDist(x, top, z) < cfg.player.radius - 0.02) continue; // (a wall beside the ramp keeps her centre further in: the hub bridge's guards)
      if (rampAt(x, z).some((y) => y > top + 1e-6 && y <= top + SLOPE_SNAP)) continue; // (a higher ramp takes her up)
      if (tops.some((q) => { const qt = q.y + q.h / 2; if (!(qt > top && qt <= top + 0.16)) return false; const ex = q.tight ? 0.12 : cfg.player.radius; if (q.type === "disc") return Math.hypot(x - q.x, z - q.z) < q.r + ex; const c = Math.cos(q.yaw || 0), sn = Math.sin(q.yaw || 0), ddx = x - q.x, ddz = z - q.z; return Math.abs(ddx * c - ddz * sn) < q.w / 2 + ex && Math.abs(ddx * sn + ddz * c) < q.d / 2 + ex; })) continue;
      sinkStats.samples++;
      let at = false, over = null, under = null;
      for (const tt of soup.cellTris(x, z)) {
        if (soup.ny(tt) <= 0.02) continue;
        const yy = soup.yAt(tt, x, z);
        if (yy === null) continue;
        if (Math.abs(yy - top) <= TOL.sink) { at = true; continue; }
        if (yy > top + TOL.sink && yy < top + H && (!over || yy < over.y)) over = { y: yy, t: tt };
        if (yy < top && (!under || yy > under.y)) under = { y: yy, t: tt };
      }
      if (at && !over) continue;
      const key = `ramp${S.pieces.indexOf(p)}`;
      if (sinkSeen.has(key)) continue; sinkSeen.add(key);
      const err = over ? over.y - top : under ? top - under.y : 99;
      add("sink", { kind: "ramp-" + (p.tag || (p.ridgeRim ? "ridgeRim" : "ramp")) }, x, top, z, err, over ? `drawn ${err.toFixed(2)} m over her feet (${parts[soup.O[over.t]].kind}) on a ramp` : `nothing drawn at her feet on a ramp (${under ? parts[soup.O[under.t]].kind + " " + err.toFixed(2) + " m under" : "nothing under"})`);
    }
  }

  // 7. T144 joins: where a ride or a ramp ends (or runs beside a wall), the strip between it and the floor or wall it meets is closed, drawn and
  // in collision: no slot she can see the sky / the floor below through, none she can fall into (the hub's slide top was 0.83 m past the Tier 2
  // rim; its chute 0.15 - 0.83 m off the drum it hugs). JOINS lists the ramp kinds: their ends (and for the slide chute, its sides too) are
  // walked outward in 0.1 m steps up to JOIN.reach; the far side is the first drawn wall (a level ray at the edge height + 0.25 m) or the first
  // drawn top within JOIN.level of the edge's height; every step before it must have something drawn within JOIN.below under the edge (else
  // a "joinGap": see-through) and a collider under her (collision.js groundHeight with her radius, or a solid she cannot be in; else a
  // "joinFall"). Plus the slide's ride entry (from the start spot out to the chute, her body's width): drawn and walkable at the top all the way.
  const joinStats = { edges: 0, samples: 0 };
  if (S.look === "hub" && S.hub) {
    const { createWorld } = await mod("src/world/collision.js");
    const world = createWorld({ player: cfg.player, pieces: S.pieces, movers: [] });
    const solidAt = (x, y, z) => S.pieces.some((q) => q.type !== "ramp" && inPiece(q, x, y, z, 0));
    const drawnNear = (x, z, y0, y1) => { for (const t of soup.cellTris(x, z)) { if (parts[soup.O[t]].tag === "hover") continue; const yy = soup.yAt(t, x, z); if (yy !== null && yy >= y0 && yy <= y1) return true; } return false; };
    const topNear = (x, z, y, tol) => { for (const t of soup.cellTris(x, z)) { if (soup.ny(t) <= 0.3 || parts[soup.O[t]].tag === "hover") continue; const yy = soup.yAt(t, x, z); if (yy !== null && Math.abs(yy - y) <= tol) return true; } return false; };
    const wallHit = (E, d, y) => { // the nearest drawn upright face the level segment from E outward (E + 2 cm .. E + reach) crosses: its distance, or null
      const A = [E[0] + d[0] * 0.02, y, E[2] + d[2] * 0.02], B = [E[0] + d[0] * JOIN.reach, y, E[2] + d[2] * JOIN.reach], cand = new Set();
      for (let k = 0; k <= 4; k++) for (const t of soup.cellTris(A[0] + (B[0] - A[0]) * k / 4, A[2] + (B[2] - A[2]) * k / 4)) cand.add(t);
      let best = null;
      for (const t of cand) {
        if (Math.abs(soup.ny(t)) > 0.5 || parts[soup.O[t]].tag === "hover") continue;
        const V = soup.tri(t);
        if (!segTri(A, B, V)) continue;
        // where along: the plane's crossing
        const n = [F[t * 13 + 9], F[t * 13 + 10], F[t * 13 + 11]], den = n[0] * (B[0] - A[0]) + n[2] * (B[2] - A[2]);
        if (Math.abs(den) < 1e-9) continue;
        const u = (n[0] * (V[0][0] - A[0]) + n[1] * (V[0][1] - A[1]) + n[2] * (V[0][2] - A[2])) / den, dist = 0.02 + u * (JOIN.reach - 0.02);
        if (best === null || dist < best) best = dist;
      }
      return best;
    };
    const edge = (kind, E, d, yE) => { // one edge sample: E [x, y, z] on the ramp's edge, d = the outward unit direction (level)
      joinStats.edges++;
      const steps = []; for (let s = 0.05; s <= JOIN.reach + 1e-9; s += 0.1) steps.push(s);
      const wall = wallHit(E, d, yE + 0.25);
      let far = wall;
      for (const s of steps) { if (far !== null && s >= far) break; if (topNear(E[0] + d[0] * s, E[2] + d[2] * s, yE, JOIN.level)) { far = s; break; } }
      if (far === null) return; // an open edge (a drop: the chute's outer side, the bridge's sides)
      for (const s of steps) {
        if (s >= far) break;
        const x = E[0] + d[0] * s, z = E[2] + d[2] * s;
        joinStats.samples++;
        if (!drawnNear(x, z, yE - JOIN.below, yE + 0.5)) { add("joinGap", { kind: "join-" + kind }, x, yE, z, far, `a ${far.toFixed(2)} m wide open slot between the ${kind} and the ${wall !== null && far === wall ? "wall" : "floor"} it meets (nothing drawn within ${JOIN.below} m under the edge)`); return; }
        if (solidAt(x, yE + 0.3, z)) continue; // (she cannot be here)
        const g = world.groundHeight(x, z, yE + 0.3);
        if (!(g >= yE - JOIN.below)) { add("joinFall", { kind: "join-" + kind }, x, yE, z, far, `she falls through at ${s.toFixed(2)} m past the ${kind}'s edge (drawn, but no collider under her)`); return; }
      }
    };
    for (const p of S.pieces) {
      if (p.type !== "ramp" || !JOIN.kinds.includes(p.tag)) continue;
      const dx = p.to.x - p.from.x, dz = p.to.z - p.from.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux, hw = p.w / 2;
      const yAt = (a) => p.from.y + ((p.to.y - p.from.y) * a) / L;
      const nW = Math.max(1, Math.round((2 * hw - 0.1) / 0.25)), nL = Math.max(1, Math.round((L - 0.1) / 0.25));
      for (const [a, dir] of [[0, -1], [L, 1]]) for (let i = 0; i <= nW; i++) { const t = -hw + 0.05 + ((2 * hw - 0.1) * i) / nW; edge(p.tag, [p.from.x + ux * a + nx * t, yAt(a), p.from.z + uz * a + nz * t], [ux * dir, 0, uz * dir], yAt(a)); }
      if (JOIN.sides.includes(p.tag)) for (const sd of [-1, 1]) for (let i = 0; i <= nL; i++) { const a = 0.05 + ((L - 0.1) * i) / nL; edge(p.tag + "-side", [p.from.x + ux * a + nx * sd * hw, yAt(a), p.from.z + uz * a + nz * sd * hw], [nx * sd, 0, nz * sd], yAt(a)); }
    }
    { // the slide's ride entry: from the start spot out to the chute's middle, across her body's width
      const SL = S.hub.slide, b0 = SL.b0 * Math.PI / 180, ux = Math.cos(b0), uz = Math.sin(b0), nx = -uz, nz = ux;
      // (her body's width on the deck / the rim; on the chute its middle: the chute starts at its top bearing)
      entry: for (let r = SL.startR; r <= SL.r + 1e-9; r += 0.1) for (const t of r <= SL.r - SL.w / 2 ? [-0.3, 0, 0.3] : [0]) {
        const x = ux * r + nx * t, z = uz * r + nz * t;
        joinStats.samples++;
        if (!topNear(x, z, SL.y0, 0.05)) { add("joinGap", { kind: "join-slide-entry" }, x, SL.y0, z, r, `nothing drawn at the top (${SL.y0} m) ${r.toFixed(2)} m out on the ride's way from the start spot into the chute`); break entry; }
        const g = world.groundHeight(x, z, SL.y0 + 0.02);
        if (!(Math.abs(g - SL.y0) <= 0.05)) { add("joinFall", { kind: "join-slide-entry" }, x, SL.y0, z, r, `no walk-on top at ${SL.y0} m ${r.toFixed(2)} m out on the ride's way into the chute (ground ${Number.isFinite(g) ? g.toFixed(2) : "none"})`); break entry; }
      }
    }
  }

  // the exceptions by design (listed in the report with their reason; the test prints them)
  const kept = [], exempt = {};
  for (const f of findings) {
    const ex = EXEMPT.find((e) => (!e.stage || e.stage === id) && (!e.checks || e.checks.includes(f.check)) && e.match(f));
    if (ex) { exempt[ex.id] = exempt[ex.id] || { reason: ex.reason, n: 0 }; exempt[ex.id].n++; } else kept.push(f);
  }
  const counts = {}; for (const f of kept) counts[f.check] = (counts[f.check] || 0) + 1;
  return { id, findings: kept, counts, exempt, all: findings.length, hover: S.hover, stats: { parts: parts.length, subjects: subjects.length, tris: soup.O.length, float: floatStats, sink: sinkStats, join: joinStats } };
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// findings left out by design (each with its reason; counted apart in the report, not in the test's zero). T142b: the shared stone gate, the
// checkpoint totems, the S1 stepping / pillar stones, the S3 summit ridge, the S3 cap drip and the hub's macaron step are fixed and checked
// again; only these two stay
export const EXEMPT = [
  { id: "actor-drawn colliders", checks: ["sink"], match: (f) => / drum| medallion/.test(f.note),
    reason: "the bounce drums (S2, the hub's Jelly Bounce Drum) and the seal medallions (S4) are drawn by their actors (actors/hazards.js, seals), not by the static look; their tops are covered by the hub / S2 / S4 actor tests" },
  { id: "hub slide (a ride)", stage: "candy", match: (f) => f.kind === "slide",
    reason: "the Syrup Spiral Slide's thin candy-cane posts and the chute's lips at its run-out stand on Tier 1 without colliders by design (T134: the Tier 1 ring walk passes between the posts); colliders there would change the ride and the ring walk" },
];
function noteSuffix() { return ""; }
void noteSuffix;

// the T138b wall rule: the upright faces of one item grouped by plane; at both ends of each plane the faces cover one unbroken height range
export function wallEnds(tris) {
  const planes = new Map();
  for (const V of tris) {
    const u = [V[1][0] - V[0][0], V[1][1] - V[0][1], V[1][2] - V[0][2]], v = [V[2][0] - V[0][0], V[2][1] - V[0][1], V[2][2] - V[0][2]];
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0]; const L = Math.hypot(nx, ny, nz);
    if (L < 1e-9) continue; nx /= L; ny /= L; nz /= L;
    if (Math.abs(ny) > 0.05) continue;
    const h = Math.hypot(nx, nz); nx /= h; nz /= h; if (nx < -1e-9 || (Math.abs(nx) < 1e-9 && nz < 0)) { nx = -nx; nz = -nz; }
    const key = [nx * 1000, nz * 1000, (nx * V[0][0] + nz * V[0][2]) * 100].map((c) => Math.round(c) + 0).join(",");
    if (!planes.has(key)) planes.set(key, { nx, nz, tris: [] });
    planes.get(key).tris.push(V);
  }
  const out = [];
  for (const pl of planes.values()) {
    const U = (p) => -pl.nz * p[0] + pl.nx * p[2], us = pl.tris.flatMap((V) => V.map(U)), ends = [Math.min(...us), Math.max(...us)];
    if (ends[1] - ends[0] < 0.05) continue;
    for (const ue of ends) {
      const iv = [];
      for (const V of pl.tris) { const at = V.filter((p) => Math.abs(U(p) - ue) < 1e-4); if (at.length >= 2) iv.push([Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[1]))]); }
      if (!iv.length) continue;
      iv.sort((a, b) => a[0] - b[0]);
      let top = iv[0][1], gap = 0;
      for (const [lo, hi] of iv.slice(1)) { if (lo > top + 1e-3) gap = Math.max(gap, lo - top); top = Math.max(top, hi); }
      const p = pl.tris.flatMap((V) => V).find((q) => Math.abs(U(q) - ue) < 1e-4);
      out.push({ x: p[0], z: p[2], bottom: iv[0][0], top, gap });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// the report
function summary(results, label = "t142b") {
  const lines = [];
  for (const r of results) {
    const by = {}; for (const f of r.findings) { const k = `${f.check} ${f.kind}`; (by[k] || (by[k] = [])).push(f); }
    lines.push(`### ${r.id}: ${r.findings.length} findings`);
    lines.push("");
    if (r.exempt && Object.keys(r.exempt).length) lines.push(`${label === "t142b" ? "Left out by design (not counted, see the list at the top)" : "Outside T142's files at the time (not counted; T142b fixed all but the two left out by design)"}: ${Object.entries(r.exempt).map(([k, v]) => `${k} ${v.n}`).join(", ")}.`, "");
    lines.push(`Checked ${r.stats.subjects} standing pieces (${r.stats.parts} parts, ${r.stats.tris} triangles; ${r.stats.float.samples} foot samples, ${r.stats.float.held} pieces held by another), ${r.stats.sink.samples} collider-top samples. Hover-tagged (skipped): ${Object.entries(r.hover).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}.`);
    lines.push("");
    if (!r.findings.length) { lines.push("No findings."); lines.push(""); continue; }
    lines.push("| check | kind | count | worst error (m) | at (x, y, z) | note |");
    lines.push("|---|---|---|---|---|---|");
    for (const [k, list] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
      const w = list.reduce((m, f) => (f.err > m.err ? f : m), list[0]);
      const [check, kind] = k.split(" ");
      lines.push(`| ${check} | ${kind} | ${list.length} | ${w.err} | (${w.x}, ${w.y}, ${w.z}) | ${w.note} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
// the T142b section of the report (the exceptions T142 could not fix in its files: what each was and how T142b fixed it)
const T142B_NOTE = [
  "## T142b: the T142 exceptions fixed (2026-12-24)",
  "",
  "After its fixes T142 counted 235 findings apart: 216 outside its files (stone gates 148, S3 summit ridge 34, checkpoint totems 17, S1 stones 14, hub macaron step 2, S3 frosting 1) and 19 left out by design (the hub slide 10, actor-drawn colliders 9). T142b fixed the 216 and removed them from the exception list (the test checks them again); `audit-t142b.json` is the run after.",
  "",
  "- **Stone gate** (pieces.js gateGeometry, every stage's end gate and the 5 hub gates): the slabs and pillar stones are drawn inside their colliders (logic/gate.js GATE; corners only pulled in, tops within 0.03 m), the lower slab has a 0.42 m foundation (GATE_FOOT: it meets the ground where the path ends or slopes under the 5 x 3.4 m base, and stays inside a sky-bridge deck), the paving is inlaid (0.02 m proud), the loose tiles on the ground are gone and the leaf fans moved from the slabs to the arch's shoulders and keystone (over her head).",
  "- **Checkpoint totems** (main.js placeCheckpointPillars): solid now (pieces.js totemSpot / totemPiece: a turned box round the stone, its buried foot to the cup's rim, added to the stage's pieces, so every world rebuild keeps it); same spot and look as before on every stage.",
  "- **S1 stepping stones and rock-candy pillars**: trail.js stoneGeometry draws a `tight` or `pillar` stone fitted (rim on the disc's edge, centre 0.015 m proud, no bevel past the rim); the macaron shells are as wide as where she stands (radius + 0.12 m tight pad, was 1.04 r + 0.15) and their top is 0.02 m over the stone (was 0.05 m); the pillars' crystal column has 18 facets on the collider's edge (was 1.1 r + 0.14, 0.28 m past it).",
  "- **S3 summit ridge** (make-s3.mjs): each tight slab is split: the inset upper slab from 1.25 m over the plaza to the rim, and a full-width `tight` foot (the drawn ridge exactly) from the plaza up to 1.25 m; from the plaza her side stops at the drawn face.",
  "- **S3 frosting over the tunnel's holes**: it was one drip of the summit cupcake's cap hanging 1.0 m over the rim walk's bank where the walk comes in (no tunnel hole there): cliffs.js leaves out a cap drip whose tip would hang over a path or its banks within 1.5 m (2 drips).",
  "- **Hub drum's macaron step**: a stack of two flat macarons, each a flat disc collider (tops 0.12 and 0.24 m, then the drum at 0.35 m: every rise under the 0.15 m walk-on ledge), drawn exactly (hubPlan MACARON_STACK, hubGeo).",
  "- **The audit itself**: a collider top counts as a floor only when she can reach it through a chain from the paths and movers (two tops out of reach no longer make each other reachable: the gate's pillar tops, 2.1 m over its slab); a ramp up to collision.js SLOPE_SNAP (0.4 m, was 0.2 m) over a top takes her up; every ramp she walks is now sampled too (the drawn top within 0.03 m; this found the hub drawbridge's chocolate pieces 0.05 m proud, now 0.025 m).",
];
export function writeReport() {
  const out = ["# T142 structure audit (Dessert Town hub + spokes S1-S5)", "", "Tool: `team/reports/T142-shots/tools/audit.mjs` (test: `tests/dessert-structure.test.mjs`). Checks: floating / gap (foot samples within 0.05 m of a surface or held by a touching piece), pathClip (drawing inside her walking volume 0.12-1.2 m over a floor, no collider there), zfight (coplanar same-facing overlap within 4 mm), sliver (closed upright plate < 0.03 m), wallGap (a wall end not closed up its height), sink (the drawn top over a standable collider top off by > 0.03 m).", ""];
  out.push("## Left out by design (counted apart, listed per stage)", "");
  for (const e of EXEMPT) out.push(`- **${e.id}**: ${e.reason}.`);
  out.push("", ...T142B_NOTE, "");
  for (const label of ["before", "after", "t142b"]) {
    const f = path.join(OUT, `team/reports/T142-shots/audit-${label}.json`);
    if (!existsSync(f)) continue;
    const results = JSON.parse(readFileSync(f, "utf8"));
    out.push(`## ${{ before: "Before the fixes (T142)", after: "After the fixes (T142)", t142b: "After T142b (the exceptions fixed and checked)" }[label]}`, "");
    out.push("| stage | findings | " + ["floating", "gap", "pathClip", "zfight", "sliver", "wallGap", "sink"].join(" | ") + " |");
    out.push("|---|---|---|---|---|---|---|---|---|");
    for (const r of results) out.push(`| ${r.id} | ${r.findings.length} | ${["floating", "gap", "pathClip", "zfight", "sliver", "wallGap", "sink"].map((c) => r.counts[c] || 0).join(" | ")} |`);
    out.push("", summary(results, label));
  }
  writeFileSync(path.join(OUT, "team/reports/T142-audit.md"), out.join("\n") + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2), arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const only = arg("--only"), save = arg("--save"), list = +(arg("--list") || 0);
  const results = [];
  for (const id of STAGES) {
    if (only && !only.split(",").includes(id)) continue;
    const t0 = Date.now();
    const r = await auditStage(id);
    results.push(r);
    console.log(`${id}: ${r.findings.length} findings ${JSON.stringify(r.counts)} (${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.stats.subjects} pieces, ${r.stats.tris} tris) hover ${JSON.stringify(r.hover)}`);
    if (list) {
      const by = {}; for (const f of r.findings) { const k = `${f.check} ${f.kind}`; (by[k] || (by[k] = [])).push(f); }
      for (const [k, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
        console.log(`  ${k}: ${l.length}`);
        for (const f of l.sort((a, b) => b.err - a.err).slice(0, list)) console.log(`     err ${f.err} at (${f.x}, ${f.y}, ${f.z}) ${f.note}${f.box ? " box " + f.box.join(",") : ""}`);
      }
    }
  }
  if (save) { writeFileSync(path.join(OUT, `team/reports/T142-shots/audit-${save}.json`), JSON.stringify(results.map((r) => ({ id: r.id, findings: r.findings, counts: r.counts, exempt: r.exempt, hover: r.hover, stats: r.stats })), null, 1)); writeReport(); }
}
