// T140: the look of Spoke 5 Candy Cane Sky-Bridge (pure geometry: no Babylon, no DOM; tested in Node). Biome sheet row 5 sky-bridge kit
// (team/plans/dessert-world-biome-list.html: peppermint rails, bridge segments, candy canes, licorice rope ladders as decor only), the map's
// "high decks over a cloud floor" (team/plans/dessert-spoke-maps.html S5). Built from the shared kit (kit.js) in palette colours.
//
//   skyPlan(stage)     stage = assembleStage(candy-s5.json) (+ `skybridge` from the file). Returns the plan: the decor items sorted into SB.cell m
//                      cells, the fall floor (groundAt(x, z): the cloud floor's height everywhere; main.js resets a fall once she sinks 1.5 m
//                      into it), the turning pinwheel on the carousel's post (spinners: spokeDecor.js turns it), zoneAt(d) (the map station).
//   buildSkyCell(plan, key) -> { opaque, glaze, recv, sugar, glow, biscuit, tris, counts }: the cell's cloud floor and items. glaze = the cotton-
//                      candy cloud floor with planar uvs (matSpokeGlaze with the cloud texture, cloudTex.js; it drifts very slowly); biscuit =
//                      the baked biscuit deck planks, the island's cookie top, the arena floor (matSpokeBiscuit, receivers: walkable); sugar =
//                      the wafer and chocolate planks, the frosting trims, the peppermint rails and candy canes, the clouds she hops on, the
//                      frosting steps, the phase pads (matSpokeSugar, receivers: her shadow shows); opaque = the pillars' shadowed parts
//                      under the decks, the hub summit far behind, the floating marshmallow clouds, the candy-cane spires and lollipops
//                      rising out of the clouds (matSpokeOpaque); recv, glow = none.
//
// The stage's ribbons are the decks: the look draws every ribbon itself (SPOKE_LOOKS.sky.ownDecks: stage.js builds no chunk meshes for them):
// a plank deck at the ribbon's own height (biscuit / wafer / chocolate per map station; the wind decks are chocolate-bar planks), its top
// reaching SB.rim m past a closed (railed) edge as a frosting trim, never past an open edge (the wind decks: what is drawn is where she stands);
// fascia and underside (a closed slab), candy-cane pillars with spiral stripes under it down into the clouds, candy-cane rail posts and
// peppermint rails along every closed edge (none on the wind planks: T116). A ribbon's stretch that lies inside a wider ribbon (the joins) is
// not drawn twice. The raw pieces of the file (json.skybridge) are drawn over their collision shapes: the marshmallow clouds of the hop chain,
// the round cookie island, the gumball machines, the wafer gate and the candy-cane arches, the pinwheel post, the frosting steps, the arena.
import { col, newGeo, tri, quad, UP, DOWN, frustum, box, ball, stick, facetY, facetLow } from "./kit.js";
import { createRibbon, ribbonPointAt, ribbonLocal, ribbonEdgeOpen, ribbonElevation } from "../ribbon.js";
import { closestOnRail } from "../../logic/rail.js";
import { biscuitUVs } from "./biscuitTex.js";
import { pinwheelGeo } from "./ruins.js";
export { biscuitImage } from "./biscuitTex.js";
export { cloudImage } from "./cloudTex.js";
import { CLOUD } from "./cloudTex.js";

export const SB = {
  cell: 100,                // metres per decor cell (built near Mikoy, dropped when far: spokeDecor.js)
  cloudY: 10,               // the cloud floor (the file's skybridge.cloudY wins)
  mapLen: 310,
  rim: 0.25,                // the frosting trim: the drawn deck top reaches this far past a closed (railed) edge
  deckT: 0.45,              // deck slab thickness
  plank: 1.0,               // plank length along a deck; groove: the darker strip at each plank's end
  groove: 0.06,
  railH: 0.95,              // rail height over the deck; posts about every postEvery m
  postEvery: 4.0,
  pillarEvery: 17,          // a candy-cane pillar under a deck about every 17 m (one at least)
  pillarR: 0.42,
  grid: [8, 5],             // cloud floor quads per cell side (near the route / far)
  flow: { rate: 0.0035 },   // the cloud floor drifts (u offset per second)
  styles: { 1: "biscuit", 2: "wafer", 3: "choc", 4: "biscuit", 5: "biscuit", 6: "biscuit", 7: "wafer", 8: "biscuit", 9: "biscuit" }, // deck planks per map station
};
const DEG = Math.PI / 180;
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash2 = (ix, iy, seed) => { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c + (d - c) * sx - a - (b - a) * sx) * sy;
}
export const cellKey = (x, z) => `${Math.floor(x / SB.cell)},${Math.floor(z / SB.cell)}`;
const lineDist = (pts, x, z) => { let best = Infinity; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u)); } return best; };

/** The drawn cloud floor's height at (x, z): soft billows round cloudY (+-0.8 m). The fall floor is the flat cloudY under it (groundAt). */
export function cloudFloorAt(x, z, cloudY = SB.cloudY) {
  return cloudY + (noise2(x / 22, z / 22, 7) - 0.5) * 1.2 + (noise2(x / 7, z / 7, 9) - 0.5) * 0.4;
}

// ---- small builders ----
// A closed square beam from a to b ([x, y, z]), t thick.
function beam(g, a, b, t, colour) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1e-6) return;
  const u = d.map((v) => v / L), ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]];
  const pl = Math.hypot(...p); p = p.map((v) => (v / pl) * (t / 2));
  const q = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  const Cc = (o, i, j) => [o[0] + p[0] * i + q[0] * j, o[1] + p[1] * i + q[1] * j, o[2] + p[2] * i + q[2] * j];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]], cc = col(colour);
  for (let k = 0; k < 4; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4], m = [p[0] * (i0 + i1) + q[0] * (j0 + j1), p[1] * (i0 + i1) + q[1] * (j0 + j1), p[2] * (i0 + i1) + q[2] * (j0 + j1)];
    quad(g, Cc(a, i0, j0), Cc(a, i1, j1), Cc(b, i1, j1), Cc(b, i0, j0), cc, m);
  }
  quad(g, ...ring.map(([i, j]) => Cc(a, i, j)), cc, u.map((v) => -v));
  quad(g, ...ring.map(([i, j]) => Cc(b, i, j)), cc, u);
}
// A peppermint rail from a to b: one closed square bar (t thick) whose four sides change red / white in bands of about `band` m.
function pepRail(g, a, b, t = 0.12, band = 0.85) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  if (L < 1e-6) return;
  const u = d.map((v) => v / L), ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let p = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]];
  const pl = Math.hypot(...p); p = p.map((v) => (v / pl) * (t / 2));
  const q = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  const Cc = (o, i, j) => [o[0] + p[0] * i + q[0] * j, o[1] + p[1] * i + q[1] * j, o[2] + p[2] * i + q[2] * j];
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]], n = Math.max(1, Math.round(L / band)), P = (f) => [a[0] + d[0] * f, a[1] + d[1] * f, a[2] + d[2] * f];
  for (let s = 0; s < n; s++) {
    const A = P(s / n), B = P((s + 1) / n), cc = col(s % 2 ? "pepW" : "pepR");
    for (let k = 0; k < 4; k++) { const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % 4], m = [p[0] * (i0 + i1) + q[0] * (j0 + j1), p[1] * (i0 + i1) + q[1] * (j0 + j1), p[2] * (i0 + i1) + q[2] * (j0 + j1)]; quad(g, Cc(A, i0, j0), Cc(A, i1, j1), Cc(B, i1, j1), Cc(B, i0, j0), cc, m); }
  }
  quad(g, ...ring.map(([i, j]) => Cc(a, i, j)), col("pepR"), u.map((v) => -v));
  quad(g, ...ring.map(([i, j]) => Cc(b, i, j)), col(n % 2 ? "pepR" : "pepW"), u);
}
/**
 * A candy cane tube along an axis polyline (pts [[x, y, z], ...]), radius r: n strips round it (red / white), each strip turning round the axis
 * as it goes (2 PI per `pitch` m of axis): real spiral stripes. Closed: both ends capped (pepW). o: { n (even, 6), pitch (2.4), seg, cap }.
 */
export function caneTube(g, pts, r, o = {}) {
  const n = o.n || 6, pitch = o.pitch || 2.4, seg = o.seg || Math.max(0.12, pitch / n);
  const A = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.max(1, Math.ceil(L / seg));
    for (let k = i === 0 ? 0 : 1; k <= m; k++) A.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m, a[2] + ((b[2] - a[2]) * k) / m]);
  }
  if (A.length < 2) return;
  const T = A.map((p, i) => { const q0 = A[Math.max(0, i - 1)], q1 = A[Math.min(A.length - 1, i + 1)], d = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); });
  const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], nz = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  let N = nz(cr(T[0], Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rings = [];
  let u = 0;
  for (let i = 0; i < A.length; i++) {
    if (i > 0) { u += Math.hypot(A[i][0] - A[i - 1][0], A[i][1] - A[i - 1][1], A[i][2] - A[i - 1][2]); const t = T[i], d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2]; N = nz([N[0] - t[0] * d, N[1] - t[1] * d, N[2] - t[2] * d]); }
    const B = cr(T[i], N), tw = (2 * Math.PI * u) / pitch;
    rings.push(Array.from({ length: n }, (_, k) => { const th = (2 * Math.PI * k) / n + tw, c = Math.cos(th) * r, s = Math.sin(th) * r; return [A[i][0] + N[0] * c + B[0] * s, A[i][1] + N[1] * c + B[1] * s, A[i][2] + N[2] * c + B[2] * s]; }));
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % n], c = rings[i + 1][(k + 1) % n], d = rings[i + 1][k], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], ax = [(A[i][0] + A[i + 1][0]) / 2, (A[i][1] + A[i + 1][1]) / 2, (A[i][2] + A[i + 1][2]) / 2];
    quad(g, a, b, c, d, k % 2 ? "pepW" : "caneR", [m[0] - ax[0], m[1] - ax[1], m[2] - ax[2]]);
  }
  for (const [i, sg] of [[0, -1], [rings.length - 1, 1]]) for (let k = 0; k < n; k++) tri(g, A[i], rings[i][k], rings[i][(k + 1) % n], o.cap || "pepW", T[i].map((v) => v * sg));
}
// A candy-cane rail post standing on (x, y, z): a spiral cane r 0.07 up to y + h with a white knob.
function canePostS(g, x, y, z, h = SB.railH + 0.08) { caneTube(g, [[x, y - 0.02, z], [x, y + h, z]], 0.07, { n: 4, pitch: 1.6, seg: 0.4 }); }
// a puffy cloud cluster (decor): a few balls round (x, y, z), size s
function puff(g, x, y, z, s, seed, colours = ["marsh", "meadow", "marsh", "lavB"], seg = 8) {
  const rr = rng(seed);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 2 * Math.PI + rr(), d = k ? s * (0.55 + rr() * 0.35) : 0, r = s * (k ? 0.55 + rr() * 0.3 : 0.85); ball(g, x + Math.cos(a) * d, y + (k ? -s * 0.15 : 0), z + Math.sin(a) * d, r, seg, col(colours[k % colours.length]), { sy: 0.72 }); }
}

// ---- the plan ----
export function skyPlan(stage) {
  const Sf = stage.skybridge || {};
  const cloudY = Number.isFinite(Sf.cloudY) ? Sf.cloudY : SB.cloudY;
  const rail = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < rail.length; i++) cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][2] - rail[i - 1][2]));
  const railLen = cum[cum.length - 1];
  const zones = Array.isArray(Sf.zones) && Sf.zones.length ? Sf.zones : [[0, 1]];
  const zoneAt = (dRail) => { let z = zones[0][1]; for (const [d0, name] of zones) if (dRail >= d0) z = name; return z; };
  const ribbons = [];
  for (const p of stage.pieces) {
    if (p.type !== "ribbon" || p.barrier) continue;
    const rb = createRibbon(p);
    if (rb) ribbons.push({ piece: p, rb, wind: !!p.bridge });
  }
  const plan = { stage, Sf, cloudY, rail, rail2: rail.map((p) => [p[0], p[2]]), cum, railLen, zoneAt, ribbons, cells: new Map(), spinners: [] };
  plan.groundAt = () => cloudY; // the cloud floor everywhere under the decks: a fall into it costs a heart (main.js, T115 / T131)
  if (Sf.pinwheel) plan.spinners.push({ x: Sf.pinwheel.x, y: Sf.pinwheel.top + 0.18, z: Sf.pinwheel.z, r: 1.25, flat: true, base: cloudY });
  plan.items = planItems(plan);
  for (const it of plan.items) {
    const home = it.route ? closestOnRail(plan.rail, { x: it.x, z: it.z }).point : it; // (the route's items go to the cell of their nearest rail point: fewer meshes a cell)
    const k = cellKey(home.x, home.z);
    if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    plan.cells.get(k).items.push(it);
  }
  const xs = rail.map((p) => p[0]), zs = rail.map((p) => p[2]), reach = 170;
  for (let i = Math.floor((Math.min(...xs) - reach) / SB.cell); i <= Math.floor((Math.max(...xs) + reach) / SB.cell); i++)
    for (let j = Math.floor((Math.min(...zs) - reach) / SB.cell); j <= Math.floor((Math.max(...zs) + reach) / SB.cell); j++) {
      const k = `${i},${j}`;
      if (!plan.cells.has(k)) plan.cells.set(k, { items: [] });
    }
  return plan;
}

// Where a ribbon's centre line runs inside another ribbon that is at least as wide, at the same height (a join): [[s0, s1], ...].
function coveredRanges(R, ribbons) {
  const out = [], rb = R.rb, step = 0.05;
  let open = null;
  for (let s = 0; s <= rb.length + 1e-9; s += step) {
    const q = ribbonPointAt(rb, s);
    const inOther = ribbons.some((O) => O !== R && O.rb.hw >= rb.hw - 1e-6 && (() => { const L = ribbonLocal(O.rb, q.x, q.z); return L && L.s > 0.02 && L.s < O.rb.length - 0.02 && Math.abs(L.t) < O.rb.hw - 0.05 && Math.abs(ribbonElevation(O.rb, L.s) - q.y) < 0.05; })());
    if (inOther && open === null) open = Math.max(0, s - step / 2);
    if (!inOther && open !== null) { out.push([open, s - step / 2]); open = null; }
  }
  if (open !== null) out.push([open, rb.length]);
  // snap the boundaries onto the exact crossing (bisection on the other ribbon's end line)
  return out.map(([a, b]) => [a < 0.03 ? 0 : a, b > rb.length - 0.03 ? rb.length : b]);
}
// does another ribbon carry on beyond this ribbon end (no end cap, no rail across it)?
function endJoined(R, ribbons, atStart) {
  const rb = R.rb, s = atStart ? 0 : rb.length, q = ribbonPointAt(rb, s), d = atStart ? -0.3 : 0.3, x = q.x + q.tx * d, z = q.z + q.tz * d;
  return ribbons.some((O) => O !== R && (() => { const L = ribbonLocal(O.rb, x, z); return L && L.s >= -0.01 && L.s <= O.rb.length + 0.01 && Math.abs(L.t) <= O.rb.hw && Math.abs(ribbonElevation(O.rb, L.s) - q.y) < 0.3; })());
}

// the ribbon that carries on beyond this ribbon end (or null)
function joinedWith(R, ribbons, atStart) {
  const rb = R.rb, s = atStart ? 0 : rb.length, q = ribbonPointAt(rb, s), d = atStart ? -0.3 : 0.3, x = q.x + q.tx * d, z = q.z + q.tz * d;
  return ribbons.find((O) => O !== R && (() => { const L = ribbonLocal(O.rb, x, z); return L && L.s >= -0.01 && L.s <= O.rb.length + 0.01 && Math.abs(L.t) <= O.rb.hw && Math.abs(ribbonElevation(O.rb, L.s) - q.y) < 0.3; })()) || null;
}
// the plank colours of a deck style: [top A, top B, groove, side, bottom], which geo the top goes in ("biscuit" | "sugar")
const STYLE_COLS = {
  biscuit: { top: ["biscuit", "waffle"], groove: "grahamD", side: "graham", bottom: "grahamD", geo: "biscuit" },
  wafer: { top: ["wafer", "waferL"], groove: "waferTan", side: "waferB", bottom: "waferTan", geo: "sugar" },
  choc: { top: ["choc", "cocoa"], groove: "cocoaD", side: "cocoa", bottom: "cocoaD", geo: "sugar" },
  chocBar: { top: ["choc", "choc"], groove: "cocoaD", side: "cocoa", bottom: "cocoaD", geo: "sugar" },
};

// ---- the items ----
function planItems(plan) {
  const { ribbons, Sf, cloudY, stage } = plan;
  const items = [];
  let route = true;
  const add = (x, z, kind, build, uv = null) => items.push({ x, z, kind, build, uv, route });
  const rnd = rng(5140);
  const dOf = (x, z) => closestOnRail(plan.rail, { x, z }).t;
  const styleAt = (x, z, wind) => (wind ? "chocBar" : SB.styles[plan.zoneAt(dOf(x, z))] || "biscuit");
  const arena = Sf.arena || null;
  const inArena = (x, z, pad = 0) => !!arena && Math.hypot(x - arena.x, z - arena.z) < arena.r + pad;
  // T142: a rail post standing where she walks on ANOTHER floor (a joining deck, the arena, a landing) is in her way: those posts are left out
  const floorPieces = (stage.pieces || []).filter((q) => (q.type === "disc" || q.type === "obox") && !q.wall);
  const onOtherFloor = (x, z, y, self) => {
    if (inArena(x, z, 0.5) && Math.abs(arena.y - y) < 0.6 && self.rb.hw < arena.r) { const d = Math.hypot(x - arena.x, z - arena.z); if (d < arena.r + 0.45) return true; }
    for (const R2 of ribbons) { if (R2 === self) continue; const L = ribbonLocal(R2.rb, x, z); if (L && L.s > -0.2 && L.s < R2.rb.length + 0.2 && Math.abs(L.t) < R2.rb.hw + 0.25 && Math.abs(ribbonPointAt(R2.rb, L.s).y - y) < 0.6) return true; }
    for (const q of floorPieces) { const top = q.y + q.h / 2; if (Math.abs(top - y) > 0.6) continue; if (q.type === "disc") { if (Math.hypot(x - q.x, z - q.z) < q.r + 0.4) return true; continue; } const c = Math.cos(q.yaw || 0), sn = Math.sin(q.yaw || 0), dx = x - q.x, dz = z - q.z; if (Math.abs(dx * c - dz * sn) < q.w / 2 + 0.4 && Math.abs(dx * sn + dz * c) < q.d / 2 + 0.4) return true; }
    return false;
  };

  // -- the decks: every ribbon, in pieces of about 12 m (one item each: its own uv frame, its own cell) --
  for (const R of ribbons) {
    const { rb } = R, cov = coveredRanges(R, ribbons), covered = (s) => cov.some(([a, b]) => s > a + 1e-6 && s < b - 1e-6);
    const n = Math.max(1, Math.ceil(rb.length / SB.plank)), S = new Set();
    for (let i = 0; i <= n; i++) S.add(+((rb.length * i) / n).toFixed(6));
    for (const [a, b] of cov) { S.add(+a.toFixed(6)); S.add(+b.toFixed(6)); }
    const ss = [...S].sort((a, b) => a - b);
    // smoothed points (the tangent from +-0.3 m, so curved edges stay smooth)
    const P = (s) => { const q = ribbonPointAt(rb, s), a = ribbonPointAt(rb, Math.max(0, s - 0.3)), b = ribbonPointAt(rb, Math.min(rb.length, s + 0.3)), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: q.x, y: q.y, z: q.z, tx: dx / l, tz: dz / l }; };
    const joinedA = endJoined(R, ribbons, true), joinedB = endJoined(R, ribbons, false);
    const pieces = [];
    let cur = null;
    for (let i = 0; i < ss.length - 1; i++) {
      const s0 = ss[i], s1 = ss[i + 1], sm = (s0 + s1) / 2;
      if (s1 - s0 < 1e-4 || covered(sm)) { cur = null; continue; }
      if (!cur || cur.len > 12) { cur = { iv: [], len: 0 }; pieces.push(cur); }
      cur.iv.push([s0, s1, i]); cur.len += s1 - s0;
    }
    pieces.forEach((pc, pi) => {
      const mid = P((pc.iv[0][0] + pc.iv[pc.iv.length - 1][1]) / 2), style = styleAt(mid.x, mid.z, R.wind), C = STYLE_COLS[style];
      const atStart = pc.iv[0][0] < 1e-6, atEnd = pc.iv[pc.iv.length - 1][1] > rb.length - 1e-6;
      add(mid.x, mid.z, "deck", (opaque, glaze, recv, sugar, glow, biscuit) => {
        const top = C.geo === "biscuit" ? biscuit : sugar;
        const edge = (s, side) => (ribbonEdgeOpen(rb, s, side) ? rb.hw : rb.hw + SB.rim); // (+1 = left)
        const lift = (ribbons.indexOf(R) % 2) * 0.006; // (T142: every other deck 6 mm higher: where two decks overlap at a join they shared a plane)
        const W = (q, lat, dy = 0) => [q.x - q.tz * lat, q.y + dy + lift, q.z + q.tx * lat]; // lat > 0 = left
        for (const [s0, s1, k] of pc.iv) {
          const a = P(s0), b = P(s1), sg = Math.max(s0, s1 - SB.groove), g = P(sg), smid = (s0 + s1) / 2;
          const lo = Math.min(edge(smid, 1), rb.hw), ro = Math.min(edge(smid, -1), rb.hw), lw = edge(smid, 1), rw = edge(smid, -1);
          const cTop = C.top[k % 2];
          // the walking top (plank + groove), between the ribbon's edges
          quad(top, W(a, lo), W(a, -ro), W(g, -ro), W(g, lo), col(cTop), UP);
          if (s1 - sg > 1e-4) quad(top, W(g, lo), W(g, -ro), W(b, -ro), W(b, lo), col(C.groove), UP);
          // the frosting trim past a closed edge (in the sugar mesh)
          if (lw > rb.hw + 1e-6) quad(sugar, W(a, rb.hw), W(a, lw), W(b, lw), W(b, rb.hw), col("frost"), UP);
          if (rw > rb.hw + 1e-6) quad(sugar, W(a, -rb.hw), W(a, -rw), W(b, -rw), W(b, -rb.hw), col("frost"), UP);
          // fascia (both sides) and underside: the slab is closed
          quad(top, W(a, lw), W(b, lw), W(b, lw, -SB.deckT), W(a, lw, -SB.deckT), col(C.side), [-(a.tz + b.tz) / 2, 0, (a.tx + b.tx) / 2]);
          quad(top, W(a, -rw), W(b, -rw), W(b, -rw, -SB.deckT), W(a, -rw, -SB.deckT), col(C.side), [(a.tz + b.tz) / 2, 0, -(a.tx + b.tx) / 2]);
          quad(opaque, W(a, lw, -SB.deckT), W(a, -rw, -SB.deckT), W(b, -rw, -SB.deckT), W(b, lw, -SB.deckT), col(C.bottom), DOWN);
          if (s1 - s0 > 0.4 && k % 3 === 0 && lw > rb.hw + 1e-6) { const m = P(smid), drop = 0.16 + 0.08 * ((k * 7) % 3) / 2; tri(sugar, W(m, lw + 0.012, -0.02), W(P(Math.min(s1, smid + 0.25)), lw + 0.012, -0.02), W(P(smid + 0.12), lw + 0.012, -drop), col("frost"), [-m.tz, 0, m.tx]); } // a frosting drip over the fascia
        }
        // closed slab ends: wherever the deck stops (a stretch inside a wider ribbon, an open end over a gap, the start / the goal pad's end)
        for (const [s, sg] of [[pc.iv[0][0], -1], [pc.iv[pc.iv.length - 1][1], 1]]) {
          const isEnd = sg < 0 ? atStart : atEnd, joined = sg < 0 ? joinedA : joinedB;
          if (isEnd && joined) continue;
          if (!isEnd && !covered(s + sg * 0.05)) continue; // (a cut between two pieces of the same deck)
          const q = P(s), lw = edge(s, 1), rw = edge(s, -1);
          quad(top, W(q, lw), W(q, -rw), W(q, -rw, -SB.deckT), W(q, lw, -SB.deckT), col(C.side), [q.tx * sg, 0, q.tz * sg]);
        }
        // rails along the closed edges (posts on the trim; none along an open edge or over a covered stretch; posts closer on a tight curve so
        // the straight rail between two posts never cuts in over the walk), across a closed, unjoined end, and a short step rail where a
        // narrower deck joins this one (along this deck's end line, outside it: its closed end beside the narrower deck is a wall)
        const railRun = (side, a0, a1) => {
          if (a1 - a0 < 0.3) return;
          const ss2 = [a0]; let last = P(a0), acc = 0;
          for (let s = a0 + 0.25; s < a1 - 0.6; s += 0.25) { const q = P(s); acc += 0.25; const turn = Math.abs(Math.atan2(q.tx * last.tz - q.tz * last.tx, q.tx * last.tx + q.tz * last.tz)); if (acc >= SB.postEvery || turn > 7 * DEG) { ss2.push(s); last = q; acc = 0; } }
          ss2.push(a1);
          const pts = ss2.map((s) => W(P(s), side * (rb.hw + 0.17))), ok = pts.map((p) => !onOtherFloor(p[0], p[2], p[1], R)); // (T142: none on another floor)
          pts.forEach((p, i) => { if (ok[i]) canePostS(sugar, p[0], p[1], p[2]); });
          for (let i = 0; i < pts.length - 1; i++) if (ok[i] && ok[i + 1]) pepRail(sugar, [pts[i][0], pts[i][1] + SB.railH, pts[i][2]], [pts[i + 1][0], pts[i + 1][1] + SB.railH, pts[i + 1][2]]);
        };
        for (const side of [1, -1]) {
          let r0 = null, r1 = null;
          for (const [s0, s1] of pc.iv) {
            const closed = !ribbonEdgeOpen(rb, (s0 + s1) / 2, side);
            if (!closed) { if (r0 !== null) railRun(side, r0, r1); r0 = null; continue; }
            if (r0 === null) r0 = s0 > 1e-6 && covered(s0 - 0.05) ? s0 + 0.12 : s0;
            r1 = s1 < rb.length - 1e-6 && covered(s1 + 0.05) ? s1 - 0.12 : s1;
          }
          if (r0 !== null) railRun(side, r0, r1);
        }
        for (const [s, isEnd, open, joined, sg] of [[0, atStart, rb.openStart, joinedA, -1], [rb.length, atEnd, rb.openEnd, joinedB, 1]]) {
          if (!isEnd || open) continue;
          const q = P(s), off = (d) => ({ ...q, x: q.x + q.tx * d, z: q.z + q.tz * d });
          if (!joined) {
            const d = sg * 0.06, a = W(off(d), rb.hw + 0.17), b = W(off(d), -(rb.hw + 0.17)); // (T142: just past the end line, not 0.12 m in over the deck)
            if (onOtherFloor(a[0], a[2], a[1], R) || onOtherFloor(b[0], b[2], b[1], R) || onOtherFloor(q.x + q.tx * sg * 0.6, q.z + q.tz * sg * 0.6, q.y, R)) continue; // (T142: no rail across an end that another floor carries on from)
            canePostS(sugar, ...a); canePostS(sugar, ...b);
            pepRail(sugar, [a[0], a[1] + SB.railH, a[2]], [b[0], b[1] + SB.railH, b[2]]);
            continue;
          }
          const other = joinedWith(R, ribbons, sg < 0);
          if (!other || other.rb.hw >= rb.hw - 1e-6) continue;
          for (const side of [1, -1]) {
            const a = W(off(sg * 0.12), side * (other.rb.hw + 0.12)), b = W(off(sg * 0.12), side * (rb.hw + 0.12));
            canePostS(sugar, ...a);
            pepRail(sugar, [a[0], a[1] + SB.railH, a[2]], [b[0], b[1] + SB.railH, b[2]]);
          }
        }
        void glaze; void recv; void glow;
      }, { top: { ox: mid.x, oz: mid.z, yaw: Math.atan2(mid.tx, mid.tz) } });
      void pi;
    });
    // the candy-cane pillars under the deck (down into the clouds), each with a chocolate cross beam under the slab
    const spans = [];
    { let a = null; for (let i = 0; i < ss.length - 1; i++) { const sm = (ss[i] + ss[i + 1]) / 2; if (!covered(sm)) { if (a === null) a = ss[i]; } else if (a !== null) { spans.push([a, ss[i]]); a = null; } } if (a !== null) spans.push([a, rb.length]); }
    for (const [a, b] of spans) {
      const L = b - a, m = Math.max(1, Math.round(L / SB.pillarEvery));
      for (let k = 0; k < m; k++) {
        const s = a + (L * (k + 0.5)) / m, q = P(s);
        if (inArena(q.x, q.z, 1)) continue;
        add(q.x, q.z, "pillar", (opaque, glaze, recv, sugar) => {
          const y0 = q.y - SB.deckT, lx = -q.tz, lz = q.tx, hw = rb.hw * 0.92;
          caneTube(opaque, [[q.x, cloudY - 3, q.z], [q.x, y0, q.z]], SB.pillarR, { n: 6, pitch: 6, seg: 1.0 });
          beam(opaque, [q.x + lx * hw, y0 - 0.17, q.z + lz * hw], [q.x - lx * hw, y0 - 0.17, q.z - lz * hw], 0.32, "cocoa");
          void sugar;
        });
      }
    }
  }

  // -- the marshmallow clouds of the hop chain: a flat cotton-candy top at the collision top (tight discs), a puffy underside inside it --
  for (const c of Sf.clouds || []) add(c.x, c.z, "cloud", (opaque, glaze, recv, sugar) => {
    const n = 16, rr = rng(Math.round(c.x * 31 + c.z * 7));
    frustum(sugar, c.x, c.z, c.r * 0.92, c.r, c.y - 0.22, c.y, n, col("marsh"), { top: col("marsh") }); // (the top: exactly the disc)
    frustum(sugar, c.x, c.z, c.r * 0.7, c.r * 0.92, c.y - 0.55, c.y - 0.22, n, col("meadow"), { bottom: col("meadow") });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 2 * Math.PI + rr(), d = c.r * 0.45; ball(sugar, c.x + Math.cos(a) * d, c.y - 0.62, c.z + Math.sin(a) * d, c.r * 0.38, 8, col(k % 2 ? "lavB" : "meadow"), { sy: 0.7 }); }
  });

  // -- the cookie island (the rest stop): a round baked cookie top, a frosting ring at the same height, sprinkles, a cloud under it, a lamp --
  for (const I of Sf.islands || []) add(I.x, I.z, "island", (opaque, glaze, recv, sugar, glow, biscuit) => {
    const n = 22, ri = I.r - 0.38;
    for (let k = 0; k < n; k++) { // the cookie top, the frosting ring (flush with it) and the cookie's side down to its cloud
      const a0 = (k / n) * 2 * Math.PI, a1 = ((k + 1) / n) * 2 * Math.PI, P = (r, a, y) => [I.x + Math.sin(a) * r, y, I.z + Math.cos(a) * r];
      tri(biscuit, [I.x, I.y, I.z], P(ri, a0, I.y), P(ri, a1, I.y), col("biscuit"), UP);
      quad(sugar, P(ri, a0, I.y), P(I.r, a0, I.y), P(I.r, a1, I.y), P(ri, a1, I.y), col(k % 2 ? "straw" : "meadow"), UP);
      quad(biscuit, P(I.r, a0, I.y), P(I.r, a1, I.y), P(I.r, a1, I.y - 0.5), P(I.r, a0, I.y - 0.5), col("graham"), [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)]);
      tri(biscuit, [I.x, I.y - 0.5, I.z], P(I.r, a0, I.y - 0.5), P(I.r, a1, I.y - 0.5), col("grahamD"), DOWN);
      if (k % 2 === 0) { const am = (a0 + a1) / 2, A = P(I.r + 0.012, a0 + 0.04, I.y - 0.02), B = P(I.r + 0.012, a1 - 0.04, I.y - 0.02), M = P(I.r + 0.012, am, I.y - 0.2 - 0.06 * (k % 3)); tri(sugar, A, B, M, col("straw"), [Math.sin(am), 0, Math.cos(am)]); }
    }
    const rr = rng(77);
    for (let k = 0; k < 14; k++) { const a = rr() * 2 * Math.PI, d = 0.4 + rr() * (ri - 0.7), x = I.x + Math.sin(a) * d, z = I.z + Math.cos(a) * d, an = rr() * 3; beam(sugar, [x - Math.cos(an) * 0.1, I.y + 0.01, z - Math.sin(an) * 0.1], [x + Math.cos(an) * 0.1, I.y + 0.01, z + Math.sin(an) * 0.1], 0.03, ["lemon", "mint", "pepR", "lav", "pepW"][k % 5]); }
    puff(opaque, I.x, I.y - 0.6 - I.r * 0.85 * 0.85 * 0.72, I.z, I.r * 0.85, 41, ["marsh", "meadow", "lavB", "marsh"], 9); // the cloud it floats on (its top stays under the cookie)
    if (I.lamp) { // a lollipop lamp on the island's edge (a striped cane stick, a glowing swirl lollipop)
      caneTube(sugar, [[I.lamp.x, I.y - 0.02, I.lamp.z], [I.lamp.x, I.y + 2.6, I.lamp.z]], 0.1, { n: 4, pitch: 1.1, seg: 0.34 });
      const w = pinwheelGeo(0.55, { n: 12 }), base = sugar.positions.length / 3;
      for (let i = 0; i < w.positions.length; i += 3) { sugar.positions.push(I.lamp.x + w.positions[i], I.y + 3.05 + w.positions[i + 1], I.lamp.z + w.positions[i + 2]); sugar.normals.push(w.normals[i], w.normals[i + 1], w.normals[i + 2]); }
      for (const v of w.colors) sugar.colors.push(v);
      for (const i of w.indices) sugar.indices.push(i + base);
      sugar.counts.lamp = (sugar.counts.lamp || 0) + w.indices.length / 3;
    }
  }, { top: { ox: I.x, oz: I.z, yaw: 0 } });

  // -- the gumball machines on the patrol deck's left edge: a red base, a glass globe of gumballs, a chute toward the deck --
  for (const M of Sf.gumballs || []) add(M.x, M.z, "gumMachine", (opaque, glaze, recv, sugar) => {
    const f = [Math.sin(M.yaw), Math.cos(M.yaw)], r = [Math.cos(M.yaw), -Math.sin(M.yaw)]; // forward, right (the chute points right: onto the deck)
    frustum(sugar, M.x, M.z, 0.55, 0.42, M.y - 0.02, M.y + 0.9, 10, col("cherry"), { top: col("cherry") });
    frustum(sugar, M.x, M.z, 0.3, 0.3, M.y + 0.9, M.y + 1.02, 10, col("lemon"), { top: col("lemon") });
    ball(sugar, M.x, M.y + 1.62, M.z, 0.62, 10, col("cyan"));
    for (let k = 0; k < 6; k++) { const a = k * 1.1, d = 0.32; ball(sugar, M.x + Math.cos(a) * d, M.y + 1.45 + (k % 3) * 0.14, M.z + Math.sin(a) * d, 0.17, 6, col(["pepR", "mint", "lemon", "mag", "lav", "straw"][k])); }
    frustum(sugar, M.x, M.z, 0.3, 0.14, M.y + 2.2, M.y + 2.42, 8, col("cherry"), { top: col("cherry") });
    box(sugar, M.x + r[0] * 0.33, M.y + 0.42, M.z + r[1] * 0.33, 0.42, 0.36, 0.42, M.yaw + Math.PI / 2, col("lemon")); // the chute (T142: 3 cm out of the collider, not 0.3 m into her way)
    void f; void opaque;
  });

  // -- deck A: the wafer gate and two candy-cane arches over it --
  if (Sf.gate) add(Sf.gate.x, Sf.gate.z, "waferGate", (opaque, glaze, recv, sugar) => {
    const G = Sf.gate, r = [Math.cos(G.yaw), -Math.sin(G.yaw)], hw = G.hw - 0.15, h = G.h;
    for (const sd of [-1, 1]) {
      const x = G.x + r[0] * sd * hw, z = G.z + r[1] * sd * hw;
      for (let k = 0; k < 6; k++) box(sugar, x, G.y + (h * (k + 0.5)) / 6, z, 0.7, h / 6, 0.7, G.yaw, col(k % 2 ? "waferL" : "wafer"));
      box(sugar, x, G.y + h + 0.12, z, 0.86, 0.24, 0.86, G.yaw, col("meadow")); // a frosting cap
    }
    const L = 2 * hw + 1.2;
    box(sugar, G.x, G.y + h + 0.62, G.z, L, 0.8, 0.9, G.yaw, col("waferL"));
    box(sugar, G.x, G.y + h + 1.12, G.z, L + 0.1, 0.2, 1.0, G.yaw, col("straw"));
    for (let k = 0; k < 9; k++) { const t = -L / 2 + 0.3 + ((L - 0.6) * k) / 8, x = G.x + r[0] * t, z = G.z + r[1] * t, fx = Math.sin(G.yaw) * 0.5, fz = Math.cos(G.yaw) * 0.5; for (const s of [-1, 1]) tri(sugar, [x - r[0] * 0.18 + fx * s * 1.02, G.y + h + 1.03, z - r[1] * 0.18 + fz * s * 1.02], [x + r[0] * 0.18 + fx * s * 1.02, G.y + h + 1.03, z + r[1] * 0.18 + fz * s * 1.02], [x + fx * s * 1.02, G.y + h + 0.7 - 0.12 * (k % 2), z + fz * s * 1.02], col("straw"), [fx * s, 0, fz * s]); }
    ball(sugar, G.x, G.y + h + 1.5, G.z, 0.42, 8, col("cherry"));
  });
  for (const A of Sf.arches || []) add(A.x, A.z, "caneArch", (opaque, glaze, recv, sugar) => {
    const r = [Math.cos(A.yaw), -Math.sin(A.yaw)], hw = A.hw - 0.12, up = 2.4, pts = [];
    pts.push([A.x - r[0] * hw, A.y - 0.02, A.z - r[1] * hw]);
    for (let k = 0; k <= 12; k++) { const a = Math.PI - (k / 12) * Math.PI, x = Math.cos(a) * hw, y = up + Math.sin(a) * hw; pts.push([A.x + r[0] * x, A.y + y, A.z + r[1] * x]); }
    pts.push([A.x + r[0] * hw, A.y - 0.02, A.z + r[1] * hw]);
    caneTube(sugar, pts, 0.15, { n: 6, pitch: 1.4, seg: 0.34 });
    // two licorice ropes hang from the arch's top down to the rail posts beside it (decor: they reach the rails, not the walk)
    for (const sd of [-1, 1]) stick(sugar, [A.x + r[0] * sd * hw * 0.5, A.y + up + hw * 0.86, A.z + r[1] * sd * hw * 0.5], [A.x + r[0] * sd * (A.hw + 0.12), A.y + SB.railH + 0.05, A.z + r[1] * sd * (A.hw + 0.12)], 0.06, col("licorice"));
  });

  // -- the pinwheel carousel's post: a candy cane up out of the clouds (its turning pinwheel on top: spinners) --
  if (Sf.pinwheel) add(Sf.pinwheel.x, Sf.pinwheel.z, "pinPost", (opaque, glaze, recv, sugar) => {
    const W = Sf.pinwheel;
    caneTube(opaque, [[W.x, cloudY - 3, W.z], [W.x, W.y - 0.6, W.z]], 0.35, { n: 6, pitch: 6, seg: 1.0 });
    caneTube(sugar, [[W.x, W.y - 0.62, W.z], [W.x, W.top, W.z]], 0.35, { n: 6, pitch: 1.8, seg: 0.3 });
    frustum(sugar, W.x, W.z, 0.42, 0.42, W.top, W.top + 0.16, 10, col("lemon"), { top: col("lemon"), bottom: col("lemon") });
  });

  // -- the frosting stairs: macaron steps (a pastel shell, a cream band in the riser), drawn rim to rim; wafer stringers and peppermint rails --
  if (Sf.steps && Sf.steps.length) {
    const ST = Sf.stairs, MAC = ["straw", "mint", "lav", "lemon"];
    for (const s of Sf.steps) add(s.x, s.z, "step", (opaque, glaze, recv, sugar) => {
      const c = col(MAC[s.k % 4]), w = s.w + 2 * SB.rim, f = [Math.sin(s.yaw), Math.cos(s.yaw)];
      const ins = s.k % 2 ? 0.009 : 0; // (T142: every other step a hair narrower: neighbours overlap and shared their side planes)
      box(sugar, s.x, s.top - s.t / 2, s.z, w - 2 * ins, s.t, s.d - ins, s.yaw, c);
      // the cream band across the riser (a thin closed bar just in front of the shell, under the top edge)
      const r = [Math.cos(s.yaw), -Math.sin(s.yaw)], fx = -f[0] * (s.d / 2 + 0.012), fz = -f[1] * (s.d / 2 + 0.012);
      beam(sugar, [s.x + fx - r[0] * (w / 2 - 0.05), s.top - 0.07, s.z + fz - r[1] * (w / 2 - 0.05)], [s.x + fx + r[0] * (w / 2 - 0.05), s.top - 0.07, s.z + fz + r[1] * (w / 2 - 0.05)], 0.05, "van");
    });
    add((ST.x0 + ST.x1) / 2, (ST.z0 + ST.z1) / 2, "stairFrame", (opaque, glaze, recv, sugar) => {
      const r = [Math.cos(ST.yaw), -Math.sin(ST.yaw)], hw = ST.w / 2 + SB.rim - 0.12, first = Sf.steps[0], last = Sf.steps[Sf.steps.length - 1];
      for (const sd of [-1, 1]) {
        const A = [ST.x0 + r[0] * sd * (hw - 0.05), ST.y0 - 0.6, ST.z0 + r[1] * sd * (hw - 0.05)], B = [ST.x1 + r[0] * sd * (hw - 0.05), ST.y1 - 0.6, ST.z1 + r[1] * sd * (hw - 0.05)];
        beam(opaque, A, B, 0.5, "waferB"); // the wafer stringers under the steps' ends
        // posts on the steps' trims, a sloped peppermint rail
        const n = 7, pts = [];
        for (let k = 0; k <= n; k++) { const st = Sf.steps[Math.min(Sf.steps.length - 1, Math.round((k / n) * (Sf.steps.length - 1)))]; pts.push([st.x + r[0] * sd * (ST.w / 2 + 0.12), st.top, st.z + r[1] * sd * (ST.w / 2 + 0.12)]); }
        for (const p of pts) canePostS(sugar, p[0], p[1], p[2]);
        for (let k = 0; k < n; k++) pepRail(sugar, [pts[k][0], pts[k][1] + SB.railH, pts[k][2]], [pts[k + 1][0], pts[k + 1][1] + SB.railH, pts[k + 1][2]]);
      }
      for (const f of [1 / 3, 2 / 3]) { const x = ST.x0 + (ST.x1 - ST.x0) * f, z = ST.z0 + (ST.z1 - ST.z0) * f, y = ST.y0 + (ST.y1 - ST.y0) * f - 0.85; caneTube(opaque, [[x, cloudY - 3, z], [x, y, z]], SB.pillarR, { n: 6, pitch: 6, seg: 1.0 }); beam(opaque, [x - r[0] * hw, y + 0.1, z - r[1] * hw], [x + r[0] * hw, y + 0.1, z + r[1] * hw], 0.32, "cocoa"); }
      void first; void last;
    });
  }

  // -- the arena deck: a round biscuit floor (notched where the goal pad's deck lies on it), a frosting rim band, candy-cane posts and
  // peppermint rails round the rim (open at the stairs and the goal pad), the 3 phase pads marked, a frosting cone under it into the clouds --
  if (arena) {
    const A = arena, n = 48, ring = A.r - 0.45, fx = Math.sin(A.yaw), fz = Math.cos(A.yaw), rx = Math.cos(A.yaw), rz = -Math.sin(A.yaw);
    const goal = ribbons.find((R) => { const q = ribbonPointAt(R.rb, 0); return Math.hypot(q.x - A.x, q.z - A.z) < A.r; });
    const notchHw = goal ? goal.rb.hw + SB.rim : 0, notchAlong = goal ? (() => { const q = ribbonPointAt(goal.rb, 0); return (q.x - A.x) * fx + (q.z - A.z) * fz; })() : Infinity;
    const local = (x, z) => ({ a: (x - A.x) * fx + (z - A.z) * fz, l: (x - A.x) * rx + (z - A.z) * rz });
    const inNotch = (x, z) => { const q = local(x, z); return q.a > notchAlong - 1e-6 && Math.abs(q.l) < notchHw - 1e-6; };
    add(A.x, A.z, "arena", (opaque, glaze, recv, sugar, glow, biscuit) => {
      // the floor: a fan of radius `ring` (it ends where the goal pad's deck starts, so the two never overlap); the frosting band from `ring`
      // to the rim + the trim (flush with the floor), each band quad clipped to the outside of the goal pad's drawn deck (three convex parts:
      // left of it, right of it, before it); the slab's side round the rim; its underside
      const R0 = Math.min(ring, notchAlong), Pq = (r, t, y) => [A.x + Math.sin(t) * r, y, A.z + Math.cos(t) * r], ang = (k) => (k / n) * 2 * Math.PI;
      for (let k = 0; k < n; k++) tri(biscuit, [A.x, A.y, A.z], Pq(R0, ang(k), A.y), Pq(R0, ang(k + 1), A.y), col("biscuit"), UP);
      const half = (poly, f) => { const out = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q); if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; };
      const parts = [[(p) => local(p[0], p[1]).l - notchHw], [(p) => -local(p[0], p[1]).l - notchHw], [(p) => notchAlong - local(p[0], p[1]).a, (p) => notchHw - local(p[0], p[1]).l, (p) => notchHw + local(p[0], p[1]).l]];
      for (let k = 0; k < n; k++) {
        const t0 = ang(k), t1 = ang(k + 1), Q = [Pq(R0, t0, 0), Pq(A.r + SB.rim, t0, 0), Pq(A.r + SB.rim, t1, 0), Pq(R0, t1, 0)].map((p) => [p[0], p[2]]);
        const cc = col(k % 2 ? "frost" : "meadow");
        const mq = local((Q[0][0] + Q[2][0]) / 2, (Q[0][1] + Q[2][1]) / 2);
        if (!goal || mq.a < 0 || Math.abs(mq.l) > notchHw + 2.5) quad(sugar, ...Q.map((p) => [p[0], A.y, p[1]]), cc, UP);
        else for (const fs of parts) { let c = Q; for (const f of fs) c = half(c, f); if (c.length >= 3) for (let i = 1; i < c.length - 1; i++) tri(sugar, [c[0][0], A.y, c[0][1]], [c[i][0], A.y, c[i][1]], [c[i + 1][0], A.y, c[i + 1][1]], cc, UP); }
        quad(biscuit, Pq(A.r + SB.rim, t0, A.y), Pq(A.r + SB.rim, t1, A.y), Pq(A.r + SB.rim, t1, A.y - A.h), Pq(A.r + SB.rim, t0, A.y - A.h), col("graham"), [Math.sin((t0 + t1) / 2), 0, Math.cos((t0 + t1) / 2)]);
        if (k % 2 === 0) { const tm = (t0 + t1) / 2; tri(sugar, Pq(A.r + SB.rim + 0.012, t0 + 0.02, A.y - 0.02), Pq(A.r + SB.rim + 0.012, t1 - 0.02, A.y - 0.02), Pq(A.r + SB.rim + 0.012, tm, A.y - 0.28 - 0.08 * (k % 3)), col("frost"), [Math.sin(tm), 0, Math.cos(tm)]); }
      }
      frustum(opaque, A.x, A.z, 2.2, A.r + SB.rim, A.y - 9, A.y - A.h, 24, col("meadow"), { bottom: col("straw"), top: null }); // the frosting cone under the deck
      for (let k = 0; k < 24; k += 2) { const t = (k / 24) * 2 * Math.PI + 0.1, R1 = A.r + SB.rim + 0.02, R2 = 2.6; tri(opaque, [A.x + Math.sin(t - 0.1) * R1, A.y - A.h - 0.01, A.z + Math.cos(t - 0.1) * R1], [A.x + Math.sin(t + 0.1) * R1, A.y - A.h - 0.01, A.z + Math.cos(t + 0.1) * R1], [A.x + Math.sin(t) * R2, A.y - 8.2, A.z + Math.cos(t) * R2], col("frost"), [Math.sin(t), -0.6, Math.cos(t)]); } // swirl ribs
      caneTube(opaque, [[A.x, cloudY - 3, A.z], [A.x, A.y - 8.9, A.z]], 1.1, { n: 8, pitch: 6 });
      // candy-cane posts and peppermint rails round the rim (on the trim), with the openings
      for (const [a0, a1] of A.arcs) {
        const m = Math.max(1, Math.round(((a1 - a0) * (A.r + 0.12)) / SB.postEvery)), pts = [];
        for (let k = 0; k <= m; k++) { const t = a0 + ((a1 - a0) * k) / m; pts.push([A.x + Math.sin(t) * (A.r + 0.2), A.y, A.z + Math.cos(t) * (A.r + 0.2)]); } // (T142: 8 cm further out: the rail reached into her room)
        for (const p of pts) canePostS(sugar, p[0], p[1], p[2]);
        for (let k = 0; k < m; k++) pepRail(sugar, [pts[k][0], pts[k][1] + SB.railH, pts[k][2]], [pts[k + 1][0], pts[k + 1][1] + SB.railH, pts[k + 1][2]]);
        for (const p of [pts[0], pts[pts.length - 1]]) caneTube(sugar, [[p[0], A.y - 0.02, p[2]], [p[0], A.y + 2.2, p[2]]], 0.16, { n: 6, pitch: 1.2, seg: 0.3 }); // tall gate canes at the openings
      }
      // the 3 phase pads: a coloured disc just over the floor, a white ring, n dots (marked only; the boss is a later milestone)
      for (const pd of A.pads || []) {
        const cc = ["lemon", "mint", "straw"][(pd.n - 1) % 3];
        frustum(sugar, pd.x, pd.z, pd.r, pd.r, A.y - 0.02, A.y + 0.016, 18, col(cc), { top: col(cc) }); // (T142: the pad, its ring and dots 9-11 mm apart: no near-shared planes)
        for (let k = 0; k < 18; k++) { const t0 = (k / 18) * 2 * Math.PI, t1 = ((k + 1) / 18) * 2 * Math.PI, Pq = (r, t) => [pd.x + Math.sin(t) * r, A.y + 0.027, pd.z + Math.cos(t) * r]; quad(sugar, Pq(pd.r - 0.28, t0), Pq(pd.r - 0.1, t0), Pq(pd.r - 0.1, t1), Pq(pd.r - 0.28, t1), col("pepW"), UP); }
        for (let k = 0; k < pd.n; k++) { const off = (k - (pd.n - 1) / 2) * 0.45; frustum(sugar, pd.x + rx * off, pd.z + rz * off, 0.16, 0.16, A.y + 0.01, A.y + 0.027, 8, col("pepW"), { top: col("pepW") }); }
      }
    }, { top: { ox: A.x, oz: A.z, yaw: A.yaw } });
  }

  // -- the hub's summit far behind the start: Tier 3 (a frosted cake) with its cherry, Tier 2's top poking out of the clouds --
  {
    const s0 = stage.rail[0], yaw = Math.atan2(stage.rail[1].x - s0.x, stage.rail[1].z - s0.z), hx = s0.x - Math.sin(yaw) * 15, hz = s0.z - Math.cos(yaw) * 15;
    route = false;
    add(hx, hz, "hubSummit", (opaque) => {
      frustum(opaque, hx, hz, 20, 20, cloudY - 2, 12, 12, col("van"), { top: col("frost"), rot: 15 });
      frustum(opaque, hx, hz, 12, 12, 12, 27.6, 12, col("straw"), { top: col("frost"), rot: 15, alt: [col("straw"), col("meadow")] });
      frustum(opaque, hx, hz, 12.3, 12.3, 26.4, 27.6, 12, col("frost"), { rot: 15 });
      ball(opaque, hx, 30.4, hz + 1, 2.2, 12, col("cherry"));
      stick(opaque, [hx, 32.4, hz + 1], [hx + 0.6, 34.2, hz + 1.4], 0.16, col("cocoa"));
    });
  }

  // -- landmarks: candy-cane spires and lollipops rising out of the cloud sea, floating marshmallow clouds (all away from the decks) --
  route = false;
  const xs = plan.rail.map((p) => p[0]), zs = plan.rail.map((p) => p[2]);
  const X0 = Math.min(...xs) - 90, X1 = Math.max(...xs) + 90, Z0 = Math.min(...zs) - 40, Z1 = Math.max(...zs) + 90;
  const nearRail = (x, z) => lineDist(plan.rail2, x, z);
  const marks = [];
  for (let k = 0; k < 2000 && marks.length < 22; k++) {
    const kind = ["spire", "float", "lolly", "float", "spire", "float", "lolly", "float"][marks.length % 8];
    const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0), d = nearRail(x, z), r = kind === "spire" ? 4 : kind === "lolly" ? 4 : 7;
    if (d < (kind === "float" ? 24 : 20) || d > 95 || marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + r + 10)) continue;
    if (Math.hypot(x - (stage.rail[0].x), z - (stage.rail[0].z - 15)) < 30) continue; // (the hub summit's place)
    marks.push({ x, z, r, kind, s: 0.8 + rnd() * 0.5, seed: k });
  }
  for (const m of marks) {
    const rr = rng(m.seed + 3), S = m.s;
    if (m.kind === "spire") add(m.x, m.z, "spire", (opaque) => { // a giant candy cane out of the clouds with its hook
      const h = (26 + rr() * 14) * S, R = 1.1 * S, hk = 3.2 * S, yaw = rr() * 6.28, c = Math.cos(yaw), s = Math.sin(yaw), pts = [[m.x, cloudY - 3, m.z], [m.x, cloudY + h, m.z]];
      for (let k = 1; k <= 8; k++) { const a = (k / 8) * Math.PI; pts.push([m.x + c * hk * (1 - Math.cos(a)), cloudY + h + hk * Math.sin(a), m.z - s * hk * (1 - Math.cos(a))]); }
      pts.push([m.x + c * 2 * hk, cloudY + h - 1.6 * S, m.z - s * 2 * hk]);
      caneTube(opaque, pts, R, { n: 6, pitch: 6 * S, seg: 1.0 * S });
    });
    else if (m.kind === "lolly") add(m.x, m.z, "lolly", (opaque) => { // a swirl lollipop on a stick, standing in the clouds
      const h = (10 + rr() * 8) * S, R = 3.2 * S, yaw = rr() * 6.28, c = Math.cos(yaw), s = Math.sin(yaw);
      stick(opaque, [m.x, cloudY - 2, m.z], [m.x, cloudY + h - R * 0.4, m.z], 0.5 * S, col("stick"));
      const w = pinwheelGeo(R, { n: 16 }), base = opaque.positions.length / 3;
      for (let i = 0; i < w.positions.length; i += 3) { const lx = w.positions[i], ly = w.positions[i + 1], lz = w.positions[i + 2]; opaque.positions.push(m.x + lx * c + lz * s, cloudY + h + ly, m.z - lx * s + lz * c); const nx = w.normals[i], ny = w.normals[i + 1], nz = w.normals[i + 2]; opaque.normals.push(nx * c + nz * s, ny, -nx * s + nz * c); }
      for (const v of w.colors) opaque.colors.push(v);
      for (const i of w.indices) opaque.indices.push(i + base);
      opaque.counts.lolly = (opaque.counts.lolly || 0) + w.indices.length / 3;
    });
    else add(m.x, m.z, "floatCloud", (opaque) => puff(opaque, m.x, 26 + rr() * 22, m.z, 4.2 * S, m.seed, ["marsh", "meadow", "marsh", "lavB", "cyan"], 7)); // a marshmallow cloud drifting high in the sky
  }
  return items;
}

// ---- one cell: the cloud floor under it, its items ----
// ---- T142: the drawn cloud floor (the cell's facets) ----
function groundGrid(plan, key) {
  if (!plan.grids) plan.grids = new Map();
  let gr = plan.grids.get(key);
  if (gr) return gr;
  const [ci, cj] = key.split(",").map(Number), x0 = ci * SB.cell, z0 = cj * SB.cell, cy = plan.cloudY;
  let near = Infinity;
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) near = Math.min(near, lineDist(plan.rail2, x0 + (a * SB.cell) / 4, z0 + (b * SB.cell) / 4));
  const n = near < 40 ? SB.grid[0] : SB.grid[1], G = SB.cell / n, H = [];
  for (let i = 0; i <= n; i++) { H.push([]); for (let j = 0; j <= n; j++) H[i].push(cloudFloorAt(x0 + i * G, z0 + j * G, cy)); }
  gr = { x0, z0, n, G, H, near, h: (i, j) => H[i][j] };
  plan.grids.set(key, gr);
  return gr;
}
/** T142: the height of the drawn cloud floor facet at (x, z). */
export function drawnGroundAt(plan, x, z) { return facetY(groundGrid(plan, cellKey(x, z)), x, z); }

export function buildSkyCell(plan, key) {
  const cell = plan.cells.get(key);
  const counts = {};
  const opaque = newGeo(counts), glaze = newGeo(counts, { uv: true }), recv = newGeo(counts), sugar = newGeo(counts), glow = newGeo(counts), biscuit = newGeo(counts, { uv: true });
  if (!cell) return { opaque, glaze, recv, sugar, glow, biscuit, tris: 0 };
  const [ci, cj] = key.split(",").map(Number), x0 = ci * SB.cell, z0 = cj * SB.cell, cy = plan.cloudY;
  glaze.part = "clouds";
  glaze.uvAt = (q) => [q[0] / CLOUD.tile, q[2] / CLOUD.tile]; // planar: the cloud texture runs on seamlessly across cells
  const { n, G, H, near } = groundGrid(plan, key); // T142: shared with drawnGroundAt (the pillars reach into these facets)
  // the cloud floor's tint blends smoothly between the pastel palette colours (per-vertex colours from a soft world noise: no patches, no seams
  // at the cell borders); each triangle keeps its own vertices and normal (flat facets like the kit)
  const tint = (x, z) => {
    const a = noise2(x / 70, z / 70, 21), b = noise2(x / 31, z / 31, 24), cs = [col("marsh"), col("meadow"), col("lavB"), col("cyan")];
    const w = [1.0, Math.max(0, a - 0.45) * 2.4, Math.max(0, 0.5 - a) * 2.2, Math.max(0, b - 0.55) * 2.0], sw = w.reduce((u, v) => u + v, 0);
    return [0, 1, 2].map((c) => cs.reduce((u, cc, k) => u + cc[c] * w[k], 0) / sw);
  };
  const vtri = (A, B, C) => { // (a tri() with per-vertex colours; the corners written a, c, b like kit.js tri for Babylon's front face)
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (nn[1] < 0) { const t = B; B = C; C = t; nn = nn.map((q) => -q); }
    const l = Math.hypot(...nn) || 1, k0 = glaze.positions.length / 3;
    for (const q of [A, C, B]) { const c = tint(q[0], q[2]), uv = glaze.uvAt(q); glaze.positions.push(...q); glaze.normals.push(nn[0] / l, nn[1] / l, nn[2] / l); glaze.colors.push(c[0], c[1], c[2], 1); glaze.uvs.push(uv[0], uv[1]); }
    glaze.indices.push(k0, k0 + 1, k0 + 2);
    glaze.counts.clouds = (glaze.counts.clouds || 0) + 1;
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const P = (a, b) => [x0 + (i + a) * G, H[i + a][j + b], z0 + (j + b) * G];
    vtri(P(0, 0), P(1, 0), P(1, 1));
    vtri(P(0, 0), P(1, 1), P(0, 1));
  }
  if (n < SB.grid[0]) { // a coarser cell: a skirt down its borders hides slits where a finer neighbour's border bends
    for (let i = 0; i < n; i++) for (const [i0, j0, i1, j1, out] of [[i, 0, i + 1, 0, [0, 0, -1]], [i, n, i + 1, n, [0, 0, 1]], [0, i, 0, i + 1, [-1, 0, 0]], [n, i, n, i + 1, [1, 0, 0]]]) {
      const a = [x0 + i0 * G, H[i0][j0], z0 + j0 * G], b = [x0 + i1 * G, H[i1][j1], z0 + j1 * G];
      quad(glaze, a, b, [b[0], b[1] - 1.2, b[2]], [a[0], a[1] - 1.2, a[2]], col("marsh"), out);
    }
  }
  if (near < 70) { // cotton-candy billows on the cloud floor near the route (the same drifting texture)
    const rr = rng(ci * 7919 + cj * 104729 + 5);
    for (let k = 0; k < 4; k++) { const x = x0 + rr() * SB.cell, z = z0 + rr() * SB.cell, r = 3 + rr() * 5; ball(glaze, x, cloudFloorAt(x, z, cy) - r * 0.35, z, r, 9, col(k % 3 === 0 ? "meadow" : "marsh"), { sy: 0.5, half: true }); }
  }
  for (const it of cell.items) {
    for (const g of [opaque, glaze, recv, sugar, glow, biscuit]) g.part = it.kind;
    const t0 = biscuit.indices.length / 3;
    it.build(opaque, glaze, recv, sugar, glow, biscuit);
    biscuitUVs(biscuit, t0, biscuit.indices.length / 3, it.uv || {}); // the baked surface's uvs, face by face (holes stay square)
  }
  const tris = (opaque.indices.length + glaze.indices.length + recv.indices.length + sugar.indices.length + glow.indices.length + biscuit.indices.length) / 3;
  return { opaque, glaze, recv, sugar, glow, biscuit, tris, counts };
}
