// T146: the Grand Sundae Fountain from the owner's key art (team/art/dessert-fountain-ref.jpg): the waffle cup on its foot with a rolled
// lip, three scoops (strawberry + vanilla side by side, mint on top) with drip edges, the cherry with its stem, four chocolate drizzle
// streams, the chocolate pool (its polluted swirl follows the river flag), the ring of biscuit blocks. Closed meshes, the tri budget, the
// colliders match the drawing, the standing rule on the rim (and she walks round on it), the pool / column clear of her walk, the audit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, polar, FOUNTAIN } from "../src/world/dessert/hubPlan.js";
import { hubDecor, fountainStack, FOUNT } from "../src/world/dessert/hubDecor.js";
import { newGeo, PALETTE } from "../src/world/dessert/kit.js";
import { fountainTintGeometry, POOL_TINT } from "../src/world/dessert/riverMist.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { rectPoly, pointPolyDist } from "../src/world/area.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const stage = assembleHub(read("../public/stages/candy.json"));
const hub = stage.hub, F = hub.props.fountain, T1 = hub.tiers[1];
const DT = 1 / 60;

// the fountain drawn on its own (fresh geos)
const counts = {}, G = { g: newGeo(counts), glaze: newGeo(counts, { uv: true }), wafer: newGeo(counts, { uv: true }), sponge: newGeo(counts, { uv: true }) };
hubDecor(hub, { ...G, counts });
const K = fountainStack(F, T1.top);
const triList = (geo, part = "fountain") => {
  const out = [];
  for (let t = 0; t < geo.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => geo.indices[t + k]);
    const P = v.map((i) => [geo.positions[i * 3], geo.positions[i * 3 + 1], geo.positions[i * 3 + 2]]);
    if (P.every((p) => Math.hypot(p[0] - F.x, p[2] - F.z) < F.basinR + 0.05)) out.push({ P, n: [geo.normals[v[0] * 3], geo.normals[v[0] * 3 + 1], geo.normals[v[0] * 3 + 2]] });
  }
  return out;
};
// the flat pool sheets (the chocolate and the ripple rings) are open surfaces on purpose; everything else is a closed solid
const flatPool = (t) => t.n[1] > 0.99 && t.P.every((p) => p[1] - T1.top < FOUNTAIN.pool.y + FOUNT.pool.ripple + 1e-6);

test("closed meshes: every solid of the fountain (cup, lip, scoops, cherry, glint, stem, drizzle streams, crowns, biscuit blocks) has every edge shared by exactly two triangles", () => {
  const key = (p) => p.map((x) => Math.round(x * 1e5)).join(",");
  for (const [name, geo] of Object.entries(G)) {
    const edges = new Map();
    let n = 0;
    for (const t of triList(geo)) {
      if (flatPool(t)) continue;
      n++;
      for (let i = 0; i < 3; i++) { const a = key(t.P[i]), b = key(t.P[(i + 1) % 3]), e = a < b ? a + "|" + b : b + "|" + a; edges.set(e, (edges.get(e) || 0) + 1); }
    }
    const bad = [...edges.entries()].filter(([, c]) => c !== 2);
    assert.ok(n > 0, `${name}: drawn`);
    assert.equal(bad.length, 0, `${name}: ${bad.length} open / shared edges of ${edges.size} (first ${bad.slice(0, 2).map((b) => b.join(" x")).join("; ")})`);
  }
});

test("the key art's parts: a waffle cup with a lip, strawberry + vanilla side by side and mint on top, a cherry with a stem, four drizzle streams into the pool, a pool, a ring of biscuit blocks", () => {
  const hasCol = (geo, c) => { for (let i = 0; i < geo.colors.length; i += 4) if ([0, 1, 2].every((k) => Math.abs(geo.colors[i + k] - c[k]) < 1e-9)) return true; return false; };
  assert.ok(hasCol(G.wafer, PALETTE[FOUNT.colour.cup]), "the waffle cup on the wafer geo (the waffle grid)");
  for (const c of ["straw", "van", "mint", "cherry", "crust", "waffle"]) assert.ok(hasCol(G.g, PALETTE[c]), `opaque ${c}`);
  for (const c of ["choc", "cocoa"]) assert.ok(hasCol(G.glaze, PALETTE[c]), `glaze ${c} (pool, drizzles)`);
  for (const c of ["biscuit", "graham", "grahamD"]) assert.ok(hasCol(G.sponge, PALETTE[c]), `biscuit block ${c}`);
  // the cup's uvs: a whole number of waffle tiles round it (no seam), one groove per facet edge
  assert.ok(Number.isInteger(FOUNT.cup.uTiles) && (FOUNT.cup.n / FOUNT.cup.uTiles) % 1 === 0 || Number.isInteger((FOUNT.cup.uTiles * 4) / FOUNT.cup.n));
  assert.ok(G.wafer.uvs.every(Number.isFinite) && G.sponge.uvs.every(Number.isFinite));
  // the sponge crumb: every block face maps inside one sponge layer (no cream stripe): v between 1 m and 4 m of the cake (spongeTex rows)
  for (let i = 1; i < G.sponge.uvs.length; i += 2) assert.ok(G.sponge.uvs[i] * 28 > 0.9 && G.sponge.uvs[i] * 28 < 3.7, `block v ${G.sponge.uvs[i]}`);
  // proportions (the key art): the cup 2-2.5 x Koy's height with the scoops on top; the pool wide and low
  const koy = cfg.player.height, cherryTop = K.cherry.y + K.cherry.r - T1.top;
  assert.ok(K.cup.y1 - T1.top > koy && cherryTop >= 2.4 * koy && cherryTop <= 3.2 * koy, `cup ${(K.cup.y1 - T1.top).toFixed(2)} m, cherry top ${cherryTop.toFixed(2)} m (Koy ${koy})`);
  assert.ok(F.basinR * 2 > 1.9 * cherryTop && F.ring.every((b) => b.top < 0.5), "the pool wider than the fountain is tall, its rim low");
  assert.ok(K.cup.r1 / F.basinR > 0.25 && K.cup.r1 / F.basinR < 0.4, "the cup's rim about a third of the pool's");
  // strawberry left, vanilla right as seen from the key art's camera (the `face` bearing)
  const view = polar(-1, F.face), right = [view.z, -view.x]; // looking along -face; the viewer's right (Babylon, left-handed)
  const [s1, s2, mint] = K.scoops, side = (q) => (q.x - F.x) * right[0] + (q.z - F.z) * right[1];
  assert.ok(side(s1) < -0.2 && side(s2) > 0.2 && Math.abs(side(mint)) < 1e-9, "strawberry left, vanilla right, mint in the middle");
  // four drizzle streams: from inside the scoops under the mint scoop, out over the rim's lip and down into the pool
  assert.equal(K.drizzles.length, 4);
  const inside = (q, p) => ((p[0] - q.x) ** 2 + (p[2] - q.z) ** 2) / q.r ** 2 + ((p[1] - q.y) / (q.r * q.sy)) ** 2 < 1;
  for (const d of K.drizzles) {
    const p0 = d.pts[0], end = d.pts[d.pts.length - 1], rim = d.pts.find((p) => p[1] <= K.cup.y1 + 0.02);
    assert.ok(inside(mint, p0) && p0[1] < mint.y, "starts under the mint scoop, inside it");
    assert.ok(Math.hypot(rim[0] - F.x, rim[2] - F.z) - K.drizzleR > K.cup.r1 + K.lip + 0.01, "passes outside the rolled lip");
    assert.ok(end[1] < K.poolY && end[1] > T1.top - 0.05, "ends in the pool");
    assert.ok(Math.max(...d.pts.map((p) => p[1])) > K.cup.y1 + 0.5, "arcs over the cup like a dome cage");
  }
});

test("budget: the fountain within T134b's 830 + 2,500 triangles, the hub (walkable + rides) <= 30,000", async () => {
  assert.ok(counts.fountain <= 830 + 2500, `fountain ${counts.fountain}`);
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  assert.equal(g.counts.fountain, counts.fountain);
  assert.ok(g.tris <= 30000, `hub ${g.tris}`);
  assert.ok(fountainTintGeometry(F.scale).tris <= 160, "the pool tint (on the mist material, not in the hub budget)");
  console.log(`  fountain ${counts.fountain} tris, hub ${g.tris}`);
});

test("colliders match the shape: the column holds every drawn part of the cup, scoops and streams (out of her jump), the ring's boxes cover each block and no more", () => {
  const col = stage.pieces.filter((p) => p.tag === "fountain"), rim = stage.pieces.filter((p) => p.tag === "fountain-rim");
  assert.equal(col.length, 1); assert.equal(rim.length, 3 * F.ring.length);
  const C = col[0], cTop = C.y + C.h / 2;
  assert.ok(Math.abs(C.x - F.x) < 1e-9 && Math.abs(C.z - F.z) < 1e-9 && Math.abs(C.y - C.h / 2 - T1.top) < 1e-9);
  // everything drawn but the ring and the flat pool sheets is inside the column (+1 cm)
  for (const geo of [G.g, G.glaze, G.wafer]) for (const t of triList(geo)) {
    if (flatPool(t)) continue;
    for (const p of t.P) assert.ok(Math.hypot(p[0] - F.x, p[2] - F.z) <= C.r + 0.01, `drawn at r ${Math.hypot(p[0] - F.x, p[2] - F.z).toFixed(3)} outside the column ${C.r.toFixed(3)}`);
  }
  // its top is out of her jump from the highest rim block, and under the cherry's top (it does not stick out over the drawing)
  const hiTop = Math.max(...F.ring.map((b) => b.top));
  assert.ok(cTop > T1.top + hiTop + cfg.player.jumpHeight + 0.2 && cTop < K.cherry.y + K.cherry.r, `column top ${cTop.toFixed(2)}`);
  // the ring: the three boxes of a block reach no further than 3 cm past its drawn trapezoid, and together cover it
  F.ring.forEach((b, i) => {
    const boxes = rim.slice(i * 3, i * 3 + 3), trap = b.corners;
    for (const q of boxes) {
      assert.ok(Math.abs(q.y + q.h / 2 - (T1.top + b.top)) < 1e-9 && Math.abs(q.y - q.h / 2 - T1.top) < 1e-9, "from the floor up to the drawn top");
      for (const c of rectPoly(q)) assert.ok(pointPolyDist(c, trap) <= 0.03, `block ${i}: a collider corner ${pointPolyDist(c, trap).toFixed(3)} m past the drawing`);
    }
    const inBox = (x, z) => boxes.some((q) => pointPolyDist([x, z], rectPoly(q)) <= 1e-6);
    for (let u = 0.02; u <= 0.98; u += 0.12) for (let v = 0.02; v <= 0.98; v += 0.12) {
      const A = trap[0], B = trap[1], Cc = trap[2], D = trap[3]; // inner-left, outer-left, outer-right, inner-right: bilinear over the trapezoid
      const lx = A[0] + (D[0] - A[0]) * u, lz = A[1] + (D[1] - A[1]) * u, hx = B[0] + (Cc[0] - B[0]) * u, hz = B[1] + (Cc[1] - B[1]) * u;
      assert.ok(inBox(lx + (hx - lx) * v, lz + (hz - lz) * v), `block ${i}: drawn top at (${u.toFixed(2)}, ${v.toFixed(2)}) not held`);
    }
    // the drawn top is the standing height: the block's highest vertex is its top
    let hi = -Infinity;
    for (let k = 0; k < G.sponge.positions.length / 3; k++) if (pointPolyDist([G.sponge.positions[k * 3], G.sponge.positions[k * 3 + 2]], trap) <= 1e-6) hi = Math.max(hi, G.sponge.positions[k * 3 + 1]);
    assert.ok(Math.abs(hi - (T1.top + b.top)) < 1e-9, `block ${i}: drawn top ${hi} vs ${b.top}`);
  });
  // neighbours: small gaps, heights within a walk-on step
  F.ring.forEach((b, i) => { const n = F.ring[(i + 1) % F.ring.length]; assert.ok(Math.abs(b.top - n.top) <= 0.1 + 1e-9); });
});

test("standing rule on the rim: she lands on every block at its drawn top, walks the whole ring on the blocks, hops into the pool and wades round the cup", () => {
  const world = createWorld({ player: cfg.player, pieces: stage.pieces, movers: [hub.lift.mover] });
  for (const b of F.ring) {
    const pos = { x: b.x, y: b.top + 1.2, z: b.z };
    for (let i = 0; i < 120; i++) world.move(pos, 0, -6, 0, DT);
    assert.ok(Math.abs(pos.y - (T1.top + b.top)) <= 0.031, `block ${b.i}: stands at ${pos.y.toFixed(3)} (top ${b.top})`);
  }
  // round the ring on the tops (no jumps: every step between blocks is a walk-on ledge)
  const ctrl = createController(cfg), mid = (b) => (b.rIn + b.rOut) / 2;
  const start = F.ring[0], pos = { x: start.x, y: T1.top + start.top + 0.02, z: start.z };
  let minY = Infinity;
  for (let k = 1; k <= F.ring.length * 4; k++) {
    const a = start.a + (k * 360) / (F.ring.length * 4), b = F.ring.reduce((m, q) => (Math.abs(((q.a - a + 540) % 360) - 180) < Math.abs(((m.a - a + 540) % 360) - 180) ? q : m)), p = polar(mid(b), a);
    const wp = { x: F.x + p.x, z: F.z + p.z };
    for (let t = 0; Math.hypot(wp.x - pos.x, wp.z - pos.z) > 0.15; t += DT) {
      const dx = wp.x - pos.x, dz = wp.z - pos.z, d = Math.hypot(dx, dz), g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: dx / d, moveY: dz / d, jumpPressed: false, jumpHeld: false, sprint: false }, DT, g);
      world.move(pos, out.vx * 0.5, out.vy, out.vz * 0.5, DT);
      minY = Math.min(minY, pos.y);
      assert.ok(t < 10, `stuck on the rim near bearing ${a.toFixed(0)} at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
    }
  }
  assert.ok(minY >= T1.top + Math.min(...F.ring.map((b) => b.top)) - 0.031, `she stayed on the rim (lowest ${minY.toFixed(3)})`);
  // the pool: between the column and the blocks she stands on the courtyard floor (the chocolate 0.015 m over it: within the 0.031 m rule)
  const C = stage.pieces.find((p) => p.tag === "fountain"), rIn = Math.min(...F.ring.map((b) => b.rIn));
  assert.ok(rIn - C.r > 2 * cfg.player.radius + 0.1, `the pool walk ${(rIn - C.r).toFixed(2)} m wide`);
  assert.ok(FOUNTAIN.pool.y <= 0.031 && POOL_TINT.y <= 0.031, "the pool and its tint within the standing rule over the floor");
  const r = (C.r + rIn) / 2;
  for (let a = 0; a < 360; a += 10) {
    const p = polar(r, a), q = { x: F.x + p.x, y: 0.5, z: F.z + p.z };
    for (let i = 0; i < 90; i++) world.move(q, 0, -6, 0, DT);
    assert.ok(Math.abs(q.y - T1.top) < 1e-6, `in the pool at bearing ${a}: feet ${q.y.toFixed(3)}`);
  }
});

test("the spot: Tier 1 at bearing 38 (r 26.1: 0.3 m out from T134's 25.8 for the bigger ring), clear of the slide chute and the courtyard's edge, no rim cupcake crowding it", () => {
  assert.equal(F.bearing, 38); assert.ok(Math.abs(Math.hypot(F.x, F.z) - 26.1) < 1e-9);
  for (const b of hub.props.borders) assert.ok(Math.hypot(b.x - F.x, b.z - F.z) - b.r - F.basinR >= 0.6, "a rim cupcake crowds the fountain");
});

test("pool tint: the T145 swirl band on the same material (one mesh, made before the warm-up), on while polluted, off when the river is clean, turning slowly", async () => {
  const T = fountainTintGeometry(F.scale);
  for (let i = 0; i < T.positions.length; i += 3) assert.ok(Math.hypot(T.positions[i], T.positions[i + 2]) <= F.basinR, "inside the ring");
  const src = readFileSync(new URL("../src/world/dessert/hubGeo.js", import.meta.url), "utf8");
  assert.ok(/poolTint\.material = mistMat;/.test(src) && !/new StandardMaterial\("matDessertFountain/.test(src), "the mist material: no new shader");
  assert.ok(!/setRiverClean\(on\) \{[^\n]*new Mesh/.test(src), "made with the look (before main.js's shader warm-up), only switched later");
  const env = await loadMikoyEnv();
  if (!globalThis.document) globalThis.document = { body: { style: {} } };
  const { buildHubLook } = await import("../src/world/dessert/hubGeo.js");
  const scene = new env.Scene(new env.NullEngine());
  const look = buildHubLook(scene, stage);
  const tint = scene.getMeshByName("dessert-fountain-tint");
  assert.ok(tint && look.meshes.includes(tint) && tint.material.name === "matDessertMist");
  assert.ok(tint.isEnabled(false) && look.mistInfo().pool === true, "polluted by default");
  look.setRiverClean(true);
  assert.ok(!tint.isEnabled(false) && look.mistInfo().pool === false, "clean: off");
  look.setRiverClean(false);
  assert.ok(tint.isEnabled(false), "polluted: on again");
  assert.ok(Math.abs(tint.position.x - F.x) < 1e-9 && Math.abs(tint.position.z - F.z) < 1e-9 && Math.abs(tint.position.y - (T1.top + POOL_TINT.y)) < 1e-9);
  look.dispose();
  assert.ok(!scene.getMeshByName("dessert-fountain-tint"), "disposed with the look");
});
