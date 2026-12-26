// T161: the structure audit of the castle stage (candy-castle) with the T142 checks (team/reports/T142-shots/tools/audit.mjs auditStage: floating,
// path clipping, z-fighting, slivers, hidden sinking). The T142 loaders know the hub and the spoke looks; the castle is drawn by its own look
// (src/world/dessert/castle.js), so this file loads it the same way: every static piece the game draws, from the same geometry functions
// (castleGeo.js castleGeometry with the kit's part trace, the door leaves in their OPEN pose with the 5 keys in, the plaque rings, the cauldron's
// liquid, the moored balloon (balloonGeo.js), the checkpoint totems), the stage file's colliders + the totems' + the open door's, the pier ribbon.
// Tags: the building shell and the floors are "structure" (walkable / walls: supports, not subjects), the island / the dock's rock "ground",
// the cloud sea "surface"; everything else stands and is checked. Hover-tagged (meant to float, listed): the cloud puffs, the spotlight cones
// (see-through, they end 5 m over the floor), the bubbles, the balloon's envelope and rig, the checkpoint crystals, the gems. Not drawn into the
// soup: the smoke (camera-facing sprites, decoration) and the sky dome.
//   loadCastleAudit() -> S (the auditStage input)        CLI: node team/reports/T161-shots/tools/castle-audit.mjs [--list 20]
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { auditStage } from "../../T142-shots/tools/audit.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), "utf8"));
export const CASTLE_ID = "candy-castle";

// ---- the triangle soup (the T142 tool's Soup, geoTris and components; they are not exported there) ----
class Soup {
  constructor() { this.P = []; this.owner = []; this.parts = []; this.cols = []; }
  addPart(meta, tris) {
    if (!tris.length) return null;
    const id = this.parts.length, part = { id, ...meta, t0: this.owner.length, n: tris.length };
    for (const { V, n, col } of tris) {
      const [a, b, c] = V;
      this.cols.push(col ? Math.round(col[0] * 255) * 65536 + Math.round(col[1] * 255) * 256 + Math.round(col[2] * 255) : -1);
      let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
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
      const i0 = Math.floor((Math.min(...xs) - 0.06) / cell), i1 = Math.floor((Math.max(...xs) + 0.06) / cell), j0 = Math.floor((Math.min(...zs) - 0.06) / cell), j1 = Math.floor((Math.max(...zs) + 0.06) / cell);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i * 100003 + j; let l = grid.get(key); if (!l) grid.set(key, (l = [])); l.push(t); }
    }
    this.grid = grid;
  }
  cellTris(x, z) { return this.grid.get(Math.floor(x / this.cell) * 100003 + Math.floor(z / this.cell)) || []; }
  tri(t) { const k = t * 13, F = this.F; return [[F[k], F[k + 1], F[k + 2]], [F[k + 3], F[k + 4], F[k + 5]], [F[k + 6], F[k + 7], F[k + 8]]]; }
  ny(t) { return this.F[t * 13 + 10]; }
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
function geoTris(g, xf = null) {
  const out = [];
  if (!g || !g.indices) return out;
  const P = g.positions, N = g.normals, I = g.indices, C = g.colors, cs = C ? (C.length === P.length ? 3 : 4) : 0;
  for (let t = 0; t < I.length; t += 3) {
    const v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], nn = (i) => [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
    let V = [v(I[t]), v(I[t + 1]), v(I[t + 2])], n = N ? nn(I[t]) : null;
    if (xf) { V = V.map(xf.p); n = n && xf.n(n); }
    out.push({ V, n, col: C ? [C[I[t] * cs], C[I[t] * cs + 1], C[I[t] * cs + 2]] : null, label: g.trace ? g.trace[t / 3] : undefined });
  }
  return out;
}
function components(tris) {
  const key = (v) => `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`;
  const parent = tris.map((_, i) => i), find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const seen = new Map();
  tris.forEach((tr, i) => { for (const v of tr.V) { const k = key(v); if (seen.has(k)) { const a = find(seen.get(k)), b = find(i); if (a !== b) parent[a] = b; } else seen.set(k, i); } });
  const groups = new Map();
  tris.forEach((tr, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(tr); });
  return [...groups.values()];
}
// a rotation about y by a (Babylon's rotation.y: local (x, z) -> (x cos + z sin, -x sin + z cos)) and a move
const yTurn = (a, at) => { const c = Math.cos(a), s = Math.sin(a); return { p: (v) => [at[0] + v[0] * c + v[2] * s, at[1] + v[1], at[2] - v[0] * s + v[2] * c], n: (n) => [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c] }; };

// what each traced part is (castleGeo.js part names)
export const CASTLE_TAGS = {
  structure: ["castleShell", "doorArch", "tympanum", "hingePost", "hallwayWall", "vault", "hallWall", "ceiling", "proscenium", "curtain", "forecourt", "threshold", "pierDeck", "hallwayFloor", "carpet", "hallFloor", "stageRing", "stage"],
  ground: ["island", "dockRock"],
  surface: ["cloudSea", "dockDeck"], // (the dock deck under the moored balloon is tagged as the hub tags its Tier 3 under the same balloon: "surface")
  hover: ["cloudPuff", "spotBeam", "bubbles", "balloonEnvelope", "balloonRig"],
};
const tagOf = (lab) => (CASTLE_TAGS.structure.includes(lab) ? "structure" : CASTLE_TAGS.ground.includes(lab) ? "ground" : CASTLE_TAGS.surface.includes(lab) ? "surface" : CASTLE_TAGS.hover.includes(lab) ? "hover" : "stand");

export async function loadCastleAudit() {
  const { loadMikoyEnv } = await mod("tests/babylon-node.mjs");
  await loadMikoyEnv(); // (pieces.js / keyGeo use Babylon-free code, but pieces.js imports Babylon: the resolve hook)
  const json = readJson(`public/stages/${CASTLE_ID}.json`), L = json.castle;
  const kit = await mod("src/world/dessert/kit.js");
  const G = await mod("src/world/dessert/castleGeo.js"), P = await mod("src/world/dessert/castlePlan.js");
  const R = await mod("src/world/ribbon.js");
  const { keyGeometry } = await mod("src/world/dessert/keyGeo.js");
  const { balloonGeometry } = await mod("src/world/dessert/balloonGeo.js");
  const { totemGeometry, totemSpot, totemPiece } = await mod("src/world/pieces.js");
  const KEY_SCALE = 0.8; // (castle.js CASTLE_LOOK.keyScale, mirrored here: tests/castle-stage.test.mjs checks they match)
  const soup = new Soup(), hover = {};
  const add = (g, channel, xf = null, fixed = null) => {
    const byLabel = new Map();
    for (const tr of geoTris(g, xf)) { const lab = fixed || tr.label || g.part || "misc"; if (!byLabel.has(lab)) byLabel.set(lab, []); byLabel.get(lab).push(tr); }
    for (const [lab, tris] of byLabel) {
      const tag = tagOf(lab);
      if (tag === "structure" || tag === "ground" || tag === "surface") { soup.addPart({ kind: lab, tag, src: "castle", channel }, tris); continue; }
      for (const c of components(tris)) { soup.addPart({ kind: lab, tag, src: "castle", channel }, c); if (tag === "hover") hover[lab] = (hover[lab] || 0) + 1; }
    }
  };
  kit.TRACE.on = true;
  let geo;
  try {
    geo = G.castleGeometry(L);
    for (const ch of ["out", "floorOut", "glazeOut", "floorIn", "inner", "glow", "cloud", "beams"]) add(geo[ch], ch);
    // the door: the leaves open (as on every visit after the keys), the 5 keys in and turned, the plaque rings lit; the cauldron polluted
    for (const sd of [-1, 1]) add(G.doorLeafGeometry(L, sd), "opaque", yTurn(P.leafYaw(L, sd, 1), [sd * L.door.hinge, 0, L.door.z]), "doorLeaf");
    for (const h of P.keyholeSpots(L)) {
      add(G.plaqueGlowGeometry(h), "glow", null, "plaqueGlow");
      const k = keyGeometry(h.colour), at = P.keyFlight(h, h, 1, 1), s = KEY_SCALE, a = -Math.PI / 2; // (turned a quarter, clockwise about z)
      add(k, "glaze", { p: (v) => { const x = v[0] * s, y = v[1] * s; return [at.x + x * Math.cos(a) - y * Math.sin(a), at.y + x * Math.sin(a) + y * Math.cos(a), at.z + v[2] * s]; }, n: (n) => [n[0] * Math.cos(a) - n[1] * Math.sin(a), n[0] * Math.sin(a) + n[1] * Math.cos(a), n[2]] }, "key");
    }
    add(G.cauldronLiquid(L, false), "glow", null, "liquid");
    add(G.bubbleGeometry(L, 0.4), "glow", null, "bubbles");
    // the moored balloon (as the hub's audit: the basket stands; the envelope and its rig sway over it: hover)
    const bg = balloonGeometry(P.castleBalloon(L));
    add(bg.basket, "opaque"); add(bg.glaze, "glaze");
    add({ ...bg.envelope, positions: bg.envelope.positions.map((v, i) => v + [bg.pivot.x, bg.pivot.y, bg.pivot.z][i % 3]) }, "cotton");
  } finally { kit.TRACE.on = false; }
  // the checkpoint totems (main.js placeCheckpointPillars) and their colliders
  const RAIL = json.rail.map((q) => [q.x, q.y || 0, q.z]), tg = totemGeometry(), totems = [];
  const place = (g, at, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return geoTris(g).map(({ V, n }) => ({ V: V.map((v) => [at.x + v[0] * c + v[2] * s, at.y + v[1], at.z - v[0] * s + v[2] * c]), n: n && [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c] })); };
  for (const c of json.checkpoints) {
    const at = totemSpot(c, RAIL);
    totems.push(totemPiece(at));
    for (const tris of components(place(tg.stone, at, at.yaw))) soup.addPart({ kind: "checkpointTotem", tag: "stand", src: "totem" }, tris);
    hover.checkpointCrystal = (hover.checkpointCrystal || 0) + 1;
  }
  hover.sugarDrop = json.gems.length;
  const ribbons = json.pieces.filter((p) => p.type === "ribbon").map((p) => ({ rb: R.createRibbon(p), piece: p }));
  const S = { id: CASTLE_ID, json, stage: { movers: [] }, soup, hover, ribbons, pieces: json.pieces.concat(totems, P.castleDoorPieces(L, true)), look: "castle", R, geo };
  soup.finish(2);
  return S;
}
export async function auditCastle() { return auditStage(CASTLE_ID, await loadCastleAudit()); }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await auditCastle(), n = Number((process.argv.indexOf("--list") > 0 && process.argv[process.argv.indexOf("--list") + 1]) || 30);
  console.log(`${CASTLE_ID}: ${r.stats.subjects} standing pieces, ${r.stats.tris} triangles, ${r.stats.float.samples} foot samples (${r.stats.float.held} held), ${r.stats.sink.samples} collider-top samples; ${r.findings.length} findings ${JSON.stringify(r.counts)}; hover ${JSON.stringify(r.hover)}`);
  for (const f of r.findings.slice(0, n)) console.log(`${f.check} ${f.kind} at (${f.x}, ${f.y}, ${f.z}) ${f.err} ${f.note}${f.box ? " box " + f.box.join(",") : ""}`);
}
