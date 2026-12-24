// T149 checks: the three dessert walker looks (src/actors/enemies/models.js gummy / cupcake / candycorn, LOOK in src/actors/enemies/index.js)
// and the walkers spread over Dessert Town spokes 1-5 (raw `enemies` in public/stages/candy-s1..s5.json, made by the spoke generators with
// team/reports/T149-shots/tools/walkers.mjs). Pure: geometry data, the assembler, the collision world and logic/enemy.js; the rules are checked
// here on their own (not with the generator's helper).
// Run: node --test tests/dessert-enemies.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createWorld } from "../src/world/collision.js";
import { platformAt } from "../src/logic/movers.js";
import { keySpot } from "../src/logic/dessertKeys.js";
import { ENEMY, ENEMY_KINDS, SNOW_ENEMY_KINDS, createEnemy, damageEnemy, updateEnemy, canHurt } from "../src/logic/enemy.js";
import { ENEMY_LOOKS, SNOW_LOOKS, DESSERT_LOOKS, buildKind, triangleCount } from "../src/actors/enemies/models.js";
import { resolveTheme } from "../src/world/themes.js";

const theme = resolveTheme("dessert");
const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const indexSrc = readFileSync(new URL("../src/actors/enemies/index.js", import.meta.url), "utf8");
const mainSrc = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
const spoke = (n) => JSON.parse(readFileSync(new URL(`../public/stages/candy-s${n}.json`, import.meta.url), "utf8"));
const DESSERT = ["gummy", "cupcake", "candycorn"];
// Per spoke: the walker count and kinds (each spoke its own mix: the counts per kind differ between every two spokes)
const EXPECT = {
  1: { gummy: 5, candycorn: 3 },
  2: { cupcake: 5, gummy: 3 },
  3: { cupcake: 11, candycorn: 2 },
  4: { candycorn: 6, gummy: 3 },
  5: { gummy: 2, cupcake: 3 },
};
// The keep-off rules (metres; measured from the walker's patrol line, which it never leaves by more than LEASH)
const LEASH = 1, KEEP = 7, SPAWN = 10, HAZARD = 6, ZONE = 6, RING = 3, STEP = 0.3, FLAT = 0.06, EDGE = 3.5;
const HOP_FLAGS = ["tight", "pillar", "catch", "stair", "stone", "drum", "super", "pad", "liftLow", "pitFace", "pinwheelPost", "choc", "bridge", "gateLanding", "deadEnd"];

// LOOK numbers from the source (index.js imports Babylon, so it is read, not imported)
function lookOf(kind) {
  const m = new RegExp(`\\n  ${kind}: \\{([^}]*)\\}`).exec(indexSrc);
  assert.ok(m, `LOOK.${kind} in index.js`);
  const num = (k) => { const q = new RegExp(`\\b${k}: (-?[\\d.]+)`).exec(m[1]); return q ? +q[1] : undefined; };
  return { body: m[1], radius: num("radius"), height: num("height"), pace: num("pace"), step: num("step"), hop: num("hop"), wobble: num("wobble") };
}

// ---- the looks ----

test("T149 looks: three dessert kinds next to the forest and snow ones (those unchanged)", () => {
  assert.deepEqual([...DESSERT_LOOKS].sort(), [...DESSERT].sort());
  assert.deepEqual([...ENEMY_LOOKS].sort(), ["mushroom", "sprout", "stump"], "forest looks unchanged");
  assert.deepEqual([...SNOW_LOOKS].sort(), ["frost", "puff"], "snow looks unchanged");
  assert.deepEqual(Object.keys(ENEMY_KINDS).sort(), ["mushroom", "sprout", "stump"]);
  assert.deepEqual(Object.keys(SNOW_ENEMY_KINDS).sort(), ["frost", "puff"]);
});

for (const kind of DESSERT) {
  test(`T149 ${kind}: one closed body (every edge in exactly two triangles, one each way), well formed, <= 600 triangles, standing on y 0`, () => {
    const k = buildKind(kind, theme);
    assert.equal(k.feet, null, "no separate feet (one mesh = one instanced draw call)");
    assert.equal(k.leaf, undefined);
    const g = k.body;
    assert.equal(g.p.length % 9, 0);
    assert.equal(g.n.length, g.p.length);
    assert.equal(g.c.length, (g.p.length / 3) * 4);
    for (const v of g.p.concat(g.n)) assert.ok(Number.isFinite(v));
    for (const v of g.c) assert.ok(v >= 0 && v <= 1);
    const tris = g.p.length / 9;
    assert.equal(triangleCount(kind, theme), tris);
    assert.ok(tris <= 600, `${kind} ${tris} triangles`);
    const key = (i) => [g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]].map((v) => Math.round(v * 1e5)).join(",");
    const dir = new Map();
    for (let t = 0; t < tris; t++) {
      const v = [key(t * 3), key(t * 3 + 1), key(t * 3 + 2)];
      for (let e = 0; e < 3; e++) { const d = v[e] + ">" + v[(e + 1) % 3]; dir.set(d, (dir.get(d) || 0) + 1); }
    }
    let open = 0;
    for (const [d, c] of dir) { const [a, b] = d.split(">"); if (c !== 1 || dir.get(b + ">" + a) !== 1) open++; }
    assert.equal(open, 0, `${kind}: ${open} open or doubled edges`);
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < g.p.length; i += 3) { y0 = Math.min(y0, g.p[i]); y1 = Math.max(y1, g.p[i]); }
    assert.ok(y0 > -0.01 && y0 < 0.06, `${kind} stands on its base (min y ${y0.toFixed(3)})`);
    assert.ok(y1 > 0.9 && y1 < 1.4, `${kind} height ${y1.toFixed(2)} m (about the forest walkers)`);
    for (let i = 0; i < g.n.length; i += 3) assert.ok(Math.abs(Math.hypot(g.n[i], g.n[i + 1], g.n[i + 2]) - 1) < 1e-6, "unit normals");
  });
}

test("T149 rules: 4 shots each (logic/enemy.js treats a dessert look as its default kind), contact like every walker, calm numbers", () => {
  for (const kind of DESSERT) {
    const e = createEnemy({ kind, x: 0, z: 0 });
    assert.equal(e.hp, 4, `${kind} hp`);
    for (let k = 0; k < 3; k++) assert.equal(damageEnemy(e, 1), "hit");
    assert.equal(damageEnemy(e, 1), "defeated", `${kind}: the 4th shot defeats it`);
    assert.equal(canHurt(createEnemy({ kind, x: 0, z: 0 })), true, "a touch costs a heart (main.js enemy contact)");
  }
  // index.js keeps the dessert look (createEnemy would make it a mushroom look) and has calm LOOK numbers: never faster or jumpier than the forest
  assert.match(indexSrc, /if \(DESSERT\.has\(def\.kind\)\) e\.kind = def\.kind;/);
  const forest = ["mushroom", "sprout", "stump"].map(lookOf);
  for (const kind of DESSERT) {
    const l = lookOf(kind);
    assert.match(l.body, /inst: true/, `${kind}: instanced`);
    assert.match(l.body, /gait: "(bounce|waddle)"/);
    assert.ok(l.pace <= 1, `${kind} pace ${l.pace}`);
    assert.ok(l.step <= Math.max(...forest.map((f) => f.step)), `${kind} step rate ${l.step}`);
    assert.ok(l.hop <= Math.max(...forest.map((f) => f.hop)) + 0.05, `${kind} hop ${l.hop}`);
    assert.ok(l.radius >= 0.4 && l.radius <= 0.6 && l.height >= 0.9 && l.height <= 1.3, `${kind} touch size`);
  }
  assert.equal(ENEMY.aggroRange, 6); assert.equal(ENEMY.hopSpeed, 1.5); assert.equal(ENEMY.patrolSpeed, 0.8); // the T29 numbers
});

test("T149 drawing: one instanced draw per look, the hit tint on plain copies made with the look, all before the shader warm-up; the leash rule", () => {
  assert.match(indexSrc, /t\.body\.createInstance\(/, "walkers of an inst look are instances");
  assert.match(indexSrc, /renderOverlay = true/, "the tint copies wear the overlay for good (no shader switch in play)");
  assert.match(indexSrc, /for \(let n = 0; n < FLASH_COPIES; n\+\+\)/);
  assert.match(indexSrc, /patrolDistance\(it\.leash, e\.x, e\.z\) > it\.leashR\) \{ e\.x = px; e\.z = pz; \}/, "a walker never leaves its leash");
  assert.doesNotMatch(indexSrc, /mat\.clone|material\.clone/, "no material clone");
  const load = mainSrc.indexOf("enemies = createEnemies(scene"), warm = mainSrc.indexOf("const warm = await warmShaders(scene, { shadows: nearShadows, samples })");
  assert.ok(load > 0 && warm > load, "the walkers (and their tint copies) exist before the warm-up");
  assert.match(mainSrc, /get\("model"\) === "enemy"\) return enemyViewer\(\)/, "dev viewer ?model=enemy");
});

// ---- the spokes ----

function contextOf(json) {
  const st = assembleStage(json);
  const world = createWorld({ player: cfg.player, pieces: st.pieces, movers: [] });
  const keep = [];
  st.checkpoints.forEach((c, i) => keep.push({ x: c.x, z: c.z, r: KEEP, what: `checkpoint ${i + 1}` }));
  (st.signs || []).forEach((s) => keep.push({ x: s.x, z: s.z, r: KEEP, what: `sign ${s.id}` }));
  keep.push({ x: st.goal.x, z: st.goal.z, r: KEEP, what: "end gate" });
  if (json.key) { const k = keySpot(st.goal, json.key); keep.push({ x: k.x, z: k.z, r: KEEP, what: "key" }); }
  keep.push({ x: st.spawn.x, z: st.spawn.z, r: SPAWN, what: "spawn" });
  const haz = [];
  st.movers.forEach((m, i) => { const pts = []; for (let k = 0; k <= 48; k++) pts.push(platformAt(m, ((m.period || 6) * k) / 48)); for (let k = 1; k < pts.length; k++) haz.push({ a: pts[k - 1], b: pts[k], pad: Math.hypot(m.w || 1, m.d || 1) / 2, what: `mover ${i} (${m.look || m.relay || "platform"})` }); });
  (st.rollers || []).forEach((r, i) => haz.push({ a: r.from, b: r.to, pad: (r.length || 1) / 2 + (r.radius || 0.5), what: `roller ${i}` }));
  (st.wind || []).forEach((w, i) => { const ux = Math.sin(w.yaw), uz = Math.cos(w.yaw); haz.push({ a: { x: w.x - ux * w.hl, z: w.z - uz * w.hl }, b: { x: w.x + ux * w.hl, z: w.z + uz * w.hl }, pad: w.hw, what: `wind zone ${i}` }); });
  for (const p of st.pieces) {
    const hop = HOP_FLAGS.some((f) => p[f]) || p.seal !== undefined;
    if (p.type === "ribbon") {
      const P = p.points, half = p.width / 2;
      if (p.openStart) haz.push({ a: P[0], b: P[0], pad: half, what: "open ribbon start (a gap)" });
      if (p.openEnd) haz.push({ a: P[P.length - 1], b: P[P.length - 1], pad: half, what: "open ribbon end (a gap)" });
      if (hop) for (let k = 1; k < P.length; k++) haz.push({ a: P[k - 1], b: P[k], pad: half, what: "hop ribbon" });
    } else if (hop) haz.push({ a: p, b: p, pad: p.type === "disc" ? p.r : Math.hypot(p.w || 0, p.d || 0) / 2, what: "hop / stair / pillar / tight piece" });
  }
  return { st, world, keep, haz, zones: (json.cameraZones || []).filter((z) => Array.isArray(z.poly)) };
}
const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / L2)); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); };
const segSeg = (a, b, c, d) => Math.min(segDist(a.x, a.z, c, d), segDist(b.x, b.z, c, d), segDist(c.x, c.z, a, b), segDist(d.x, d.z, a, b));
const inPoly = (poly, x, z) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };

const SP = [1, 2, 3, 4, 5].map((n) => { const json = spoke(n); return { n, json, ctx: contextOf(json) }; });

test("T149 spokes: every spoke has its dessert walkers (count and kinds per spoke, each spoke its own mix), raw enemies only", () => {
  const mixes = new Set();
  for (const { n, json, ctx } of SP) {
    assert.equal(json.enemyDensity, 0, `S${n}: no forest roadside patrols`);
    assert.equal(json.enemyKinds, undefined);
    const kinds = {};
    for (const e of ctx.st.enemies) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    assert.deepEqual(kinds, EXPECT[n], `S${n} walkers`);
    assert.ok(Object.keys(kinds).length === 2, `S${n}: two looks`);
    mixes.add(JSON.stringify(Object.entries(kinds).sort()));
    console.log(`# S${n}: ${ctx.st.enemies.length} walkers ${JSON.stringify(kinds)}`);
  }
  assert.equal(mixes.size, 5, "every spoke its own mix");
});

test("T149 spokes: every walker patrols about 4 m on flat static ground inside the path (leash band too), no step / pit / ramp within 3 m, no open edge within 3.5 m", () => {
  for (const { n, ctx } of SP) {
    const { world } = ctx;
    for (const [i, e] of ctx.st.enemies.entries()) {
      const tag = `S${n} walker ${i} ${e.kind} (${e.x}, ${e.z})`;
      assert.equal(e.type, "blob"); assert.equal(e.leash, LEASH, tag);
      assert.equal(e.patrol.length, 2, tag);
      const [a, b] = e.patrol, L = Math.hypot(b.x - a.x, b.z - a.z);
      assert.ok(L >= 2.5 && L <= 5.5, `${tag}: patrol ${L.toFixed(2)} m (4 m along the rail, offset to the side: shorter inside a bend, longer outside)`);
      assert.ok(Math.hypot(e.x - (a.x + b.x) / 2, e.z - (a.z + b.z) / 2) < 0.01, `${tag}: starts mid-patrol`);
      assert.ok(Math.abs(world.groundHeight(e.x, e.z, e.y + 0.6) - e.y) < 0.002, `${tag}: y on the ground`);
      const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      for (let k = 0; k <= 16; k++) for (const off of [-LEASH, 0, LEASH]) {
        const x = a.x + ((b.x - a.x) * k) / 16 + nx * off, z = a.z + ((b.z - a.z) * k) / 16 + nz * off;
        const g = world.groundHeight(x, z, e.y + 0.6);
        assert.ok(Math.abs(g - e.y) <= FLAT, `${tag}: ground ${g} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
      for (let k = 0; k <= 4; k++) {
        const cx = a.x + ((b.x - a.x) * k) / 4, cz = a.z + ((b.z - a.z) * k) / 4;
        // an open edge: collision.js distanceToEdge (open ribbon edges / ends; closed ribbon edges are walls: Infinity). On box floors it also
        // counts the seams between boxes, so a short distance must show a real drop on the rings round her: no ground and no wall
        const open = world.distanceToEdge({ x: cx, y: e.y, z: cz }) < EDGE;
        for (let j = 0; j < 24; j++) {
          const an = (Math.PI * 2 * j) / 24;
          for (const r of [RING / 2, RING, EDGE]) {
            const x = cx + Math.sin(an) * r, z = cz + Math.cos(an) * r, g = world.groundHeight(x, z, e.y + 0.6);
            if (g > -Infinity && r <= RING) assert.ok(Math.abs(g - e.y) <= STEP, `${tag}: a step of ${(g - e.y).toFixed(2)} m ${r} m away`);
            if (!open || Math.abs(g - e.y) <= STEP) continue;
            assert.ok(world.groundHeight(x, z, e.y + 20) > e.y + 0.5, `${tag}: an open edge / drop within ${r} m at (${x.toFixed(1)}, ${z.toFixed(1)})`); // only walls beside it
          }
        }
      }
    }
  }
});

test("T149 spokes: no walker near a checkpoint pad, sign, the key, the end gate (>= 6 m even at its leash) or the spawn (>= 9 m)", () => {
  for (const { n, ctx } of SP) {
    for (const [i, e] of ctx.st.enemies.entries()) {
      for (const k of ctx.keep) {
        const d = segDist(k.x, k.z, e.patrol[0], e.patrol[1]);
        assert.ok(d >= k.r, `S${n} walker ${i}: ${k.what} ${d.toFixed(1)} m from its patrol (rule ${k.r})`);
        assert.ok(d - LEASH >= (k.what === "spawn" ? 9 : 6));
      }
    }
  }
});

test("T149 spokes: no walker on or next to a challenge (>= 6 m from every mover's path, roller lane, wind zone, hop / stair / pillar / tight piece, gap end) or a camera-zone edge", () => {
  for (const { n, ctx } of SP) {
    for (const [i, e] of ctx.st.enemies.entries()) {
      const [a, b] = e.patrol;
      for (const h of ctx.haz) {
        const d = segSeg(a, b, h.a, h.b) - h.pad;
        assert.ok(d >= HAZARD, `S${n} walker ${i} ${e.kind}: ${h.what} ${d.toFixed(1)} m`);
      }
      for (const zn of ctx.zones) {
        let d = Infinity;
        for (let k = 0; k < zn.poly.length; k++) { const p = zn.poly[k], q = zn.poly[(k + 1) % zn.poly.length]; d = Math.min(d, segSeg(a, b, { x: p[0], z: p[1] }, { x: q[0], z: q[1] })); }
        assert.ok(d >= ZONE, `S${n} walker ${i}: camera zone ${zn.id} edge ${d.toFixed(1)} m`);
      }
    }
  }
  // S4: the courtyard walkers stand inside its camera zone (the floor between the seal challenges)
  const s4 = SP[3], court = s4.ctx.zones[0];
  const inside = s4.ctx.st.enemies.filter((e) => inPoly(court.poly, e.x, e.z));
  assert.equal(inside.length, 3, "S4: 3 gummies on the courtyard floor");
  assert.ok(inside.every((e) => e.kind === "gummy" && Math.abs(e.y - s4.json.ruins.court.floorY) < 0.01));
  // S5: a cupcake group on the arena deck
  const A = SP[4].json.skybridge.arena, onArena = SP[4].ctx.st.enemies.filter((e) => Math.hypot(e.x - A.x, e.z - A.z) < A.r);
  assert.equal(onArena.length, 3, "S5: 3 cupcakes on the arena");
});

test("T149 spokes: spread out, no swarms (>= 3 m apart, at most 3 within 15 m)", () => {
  for (const { n, ctx } of SP) {
    const E = ctx.st.enemies;
    for (const e of E) {
      const near = E.filter((o) => o !== e && Math.hypot(o.x - e.x, o.z - e.z) < 15);
      assert.ok(near.length <= 2, `S${n}: ${near.length + 1} walkers within 15 m of (${e.x}, ${e.z})`);
      for (const o of near) assert.ok(Math.hypot(o.x - e.x, o.z - e.z) >= 3, `S${n}: two walkers closer than 3 m`);
    }
  }
});

test("T149 spokes: walkers stay on their safe stretch while she stands next to them (leash), and a walk along the rail meets them gently", () => {
  for (const { n, ctx } of SP) {
    const { world, st } = ctx;
    // the index.js rules: logic step, pace, canStand (main.js), leash
    const pace = Object.fromEntries(DESSERT.map((k) => [k, lookOf(k).pace]));
    const run = (playerAt, secs) => {
      const list = st.enemies.map((d) => ({ d, e: createEnemy(d) }));
      let touches = 0, worst = 0;
      const touching = new Set();
      for (let f = 0; f < secs * 60; f++) {
        const p = playerAt(f / 60);
        for (const it of list) {
          const { e, d } = it, px = e.x, pz = e.z;
          updateEnemy(e, 1 / 60, p);
          if (pace[d.kind] !== 1) { e.x = px + (e.x - px) * pace[d.kind]; e.z = pz + (e.z - pz) * pace[d.kind]; }
          if ((e.x !== px || e.z !== pz) && !(world.groundHeight(e.x, e.z, e.y) > e.y - 0.5)) { e.x = px; e.z = pz; }
          if ((e.x !== px || e.z !== pz) && segDist(e.x, e.z, d.patrol[0], d.patrol[1]) > d.leash) { e.x = px; e.z = pz; }
          worst = Math.max(worst, segDist(e.x, e.z, d.patrol[0], d.patrol[1]));
          const t = Math.hypot(e.x - p.x, e.z - p.z) < 0.5 + cfg.player.radius;
          if (t && !touching.has(it)) touches++;
          if (t) touching.add(it); else touching.delete(it);
        }
      }
      return { touches, worst };
    };
    // she stands 2.5 m beside each walker for 20 s: it wobbles and hops at her but stays within its leash
    for (const d of st.enemies) {
      const [a, b] = d.patrol, L = Math.hypot(b.x - a.x, b.z - a.z), p = { x: d.x - ((b.z - a.z) / L) * 2.5, z: d.z + ((b.x - a.x) / L) * 2.5 };
      const r = run(() => p, 20);
      assert.ok(r.worst <= LEASH + 1e-6, `S${n}: leash ${r.worst.toFixed(2)}`);
    }
    // a walk along the rail at walking speed: a few touches at most (calm, no swarm)
    const R = st.rail, cum = [0];
    for (let i = 1; i < R.length; i++) cum.push(cum[i - 1] + Math.hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z));
    const at = (s) => { let i = 1; while (i < R.length - 1 && cum[i] < s) i++; const f = Math.max(0, Math.min(1, (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1))); return { x: R[i - 1].x + (R[i].x - R[i - 1].x) * f, z: R[i - 1].z + (R[i].z - R[i - 1].z) * f }; };
    const total = cum[cum.length - 1], r = run((t) => at(t * cfg.player.walkSpeed), total / cfg.player.walkSpeed);
    console.log(`# S${n}: a straight walk along the rail at ${cfg.player.walkSpeed} m/s touches ${r.touches} of ${st.enemies.length} walkers`);
    assert.ok(r.touches <= Math.ceil(st.enemies.length / 2), `S${n}: ${r.touches} touches`);
  }
});
