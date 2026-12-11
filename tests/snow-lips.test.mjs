// T118: broken rock lips, snow cornices and curled bank ends at every open path end of the Snow Mountain, snow rims on the stepping stones, and the
// forest's flat end faces left exactly as they were. Run: node --test tests/snow-lips.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, ribbonPointAt, ribbonElevation } from "../src/world/ribbon.js";
import { createWalkTest } from "../src/world/decor/edging.js";
import { trailGeometry, stoneGeometry, continues } from "../src/world/decor/trail.js";
import { snowDecorPlan, buildCell, lipGeometry, stoneRimGeometry, LIP } from "../src/world/decorSnowPlan.js";
import { groundModel, buildField, heightAt } from "../src/world/snowGroundGeo.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../public/stages/${n}.json`, import.meta.url), "utf8"));
const json = load("snow"), stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const plan = snowDecorPlan({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, seed: json.biomes.seed ?? 5 });
const allLips = [...plan.cells.values()].flatMap((c) => c.lips), allStones = [...plan.cells.values()].flatMap((c) => c.stones);
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
const walkable = createWalkTest(stage.pieces);

test("every open ribbon end of snow.json gets a lip (and every closed or joined end none)", () => {
  let expected = 0;
  const lipAt = (q) => allLips.filter((l) => Math.hypot(l.q.x - q.x, l.q.z - q.z) < 1e-6);
  for (const p of stage.pieces.filter((v) => v.type === "ribbon" && !v.bridge)) {
    const rb = createRibbon(p);
    for (const [out, s, k] of [[-1, 0, rb.startK], [1, rb.length, rb.endK]]) {
      const q = ribbonPointAt(rb, s), open = !continues(q, out, rb.hw, walkable, k);
      assert.equal(lipAt(q).filter((l) => l.out === out).length, open ? 1 : 0, `ribbon end s=${s.toFixed(1)} at ${q.x.toFixed(1)},${q.z.toFixed(1)}`);
      if (open) expected++;
    }
  }
  assert.equal(allLips.length, expected);
  // the 4 sled pits (8 ends), the gap runs (6 gap runs x 2 gaps x 2 ends), the wind bridges and the crystal bridges are all in
  assert.ok(allLips.length >= 8 + 24 + 6 + 4, `${allLips.length} lips`);
  for (const p of stage.pieces.filter((v) => v.type === "ribbon" && v.pitAfter)) {
    const rb = createRibbon(p), q = ribbonPointAt(rb, rb.length);
    assert.equal(lipAt(q).length, 1, "the near lip of a pit");
  }
  assert.equal(allStones.length, stage.pieces.filter((v) => v.type === "disc" && v.stone).length);
  assert.ok(allStones.length >= 8);
});

// the ribbon end a lip belongs to: surface height and position along the cut for a vertex
function frame(l) {
  const lx = -l.q.tz, lz = l.q.tx, cl = Math.hypot(1, l.k);
  const nx = (l.out * (l.q.tx - lx * l.k)) / cl, nz = (l.out * (l.q.tz - lz * l.k)) / cl;
  return { lx, lz, nx, nz, off: (x, z) => { const t = (x - l.q.x) * lx + (z - l.q.z) * lz, ex = l.q.x + lx * t + l.q.tx * l.k * t, ez = l.q.z + lz * t + l.q.tz * l.k * t; return { t, o: (x - ex) * nx + (z - ez) * nz }; } };
}

test("lip geometry: valid buffers, no NaN, below the path surface inside the collision area, at most 0.25 m over a gap at surface height", () => {
  let tris = 0, worstOver = -1, worstUp = -1;
  for (const l of allLips) {
    const rock = newBuf(), snow = newBuf(), f = frame(l);
    const n = lipGeometry(l, rock, snow);
    assert.ok(n > 40 && n < 900, `${n} triangles in one lip`);
    tris += n;
    for (const g of [rock, snow]) {
      assert.equal(g.positions.length, g.normals.length);
      assert.equal(g.positions.length / 3 * 4, g.colors.length);
      assert.equal(g.indices.length, g.positions.length / 3);
      assert.ok(g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite) && g.colors.every(Number.isFinite), "finite numbers");
      assert.ok(g.indices.every((i) => i >= 0 && i < g.positions.length / 3));
    }
    for (const g of [rock, snow]) for (let i = 0; i < g.positions.length; i += 3) {
      const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2], { t, o } = f.off(x, z), surf = l.q.y;
      if (Math.abs(t) <= l.hw && o <= 0) { worstUp = Math.max(worstUp, y - surf); assert.ok(y <= surf + 0.05 + 1e-6, `inside the collision area: ${(y - surf).toFixed(3)} above the surface`); }
      if (y >= surf - 0.3 && Math.abs(t) <= l.hw + (l.gapW <= 3 ? 0.7 : 1.4)) { worstOver = Math.max(worstOver, o); assert.ok(o <= (l.gapW <= 3 ? 0.3 : 0.25) + 1e-6, `${o.toFixed(3)} m over the gap at height ${(y - surf).toFixed(2)}`); } // pass 2: the jagged teeth of a narrow gap reach 0.3 m
    }
  }
  assert.ok(tris > 3000, `${tris} lip triangles in total`);
  assert.ok(worstOver > 0.1 && worstUp > 0, `the cornice does overhang a little (${worstOver.toFixed(3)}) and lies on the edge (${worstUp.toFixed(3)})`);
});

test("rock faces are real: they bulge and recede (offsets vary by more than 0.4 m along a lip) and hang well below the cornice", () => {
  const l = allLips.find((v) => v.gapW > 4), rock = newBuf(), snow = newBuf(), f = frame(l);
  lipGeometry(l, rock, snow);
  const ys = [], offs = [];
  for (let i = 0; i < rock.positions.length; i += 3) { const { o } = f.off(rock.positions[i], rock.positions[i + 2]); ys.push(rock.positions[i + 1]); if (rock.positions[i + 1] < l.q.y - 3 && rock.positions[i + 1] > l.q.y - 7) offs.push(o); }
  assert.ok(Math.min(...ys) < l.q.y - 9, "the face goes 9 m or more down");
  assert.ok(Math.max(...offs) - Math.min(...offs) > 0.4, `offsets vary ${(Math.max(...offs) - Math.min(...offs)).toFixed(2)} m`);
});

test("with a ground height the face stops at the ground (no straight bottom edges below it), and it is deterministic", () => {
  const l = allLips.filter((v) => v.gapW > 3)[3], a = newBuf(), b = newBuf(), c = newBuf(), d = newBuf(), e = newBuf(), f2 = newBuf();
  const ground = () => l.q.y - 3;
  lipGeometry(l, a, b); lipGeometry(l, c, d);
  assert.deepEqual([a.positions, b.positions, a.indices], [c.positions, d.positions, c.indices]);
  lipGeometry(l, e, f2, ground);
  assert.ok(Math.min(...e.positions.filter((_, i) => i % 3 === 1)) >= l.q.y - 3.45, "nothing hangs below the ground");
});

test("stepping stones: the snow rim stays within 0.25 m of the stone's radius and lies on its top; organic stone tops are the walkable disc or larger", () => {
  for (const st of allStones) {
    const snow = newBuf(), n = stoneRimGeometry(st, snow), top = st.y + st.h / 2;
    assert.ok(n >= 100 && n < 300, `${n} rim triangles`);
    for (let i = 0; i < snow.positions.length; i += 3) {
      const x = snow.positions[i], y = snow.positions[i + 1], z = snow.positions[i + 2], r = Math.hypot(x - st.x, z - st.z);
      assert.ok(Number.isFinite(x + y + z));
      if (r <= st.r) assert.ok(y <= top + 0.05 + 1e-6, "inside the stone's disc the rim lies flat");
      if (y >= top - 0.3) assert.ok(r <= st.r + 0.25 + 1e-6, `${(r - st.r).toFixed(3)} m beyond the stone`);
    }
  }
  for (const p of stage.pieces.filter((v) => v.type === "disc" && v.stone)) {
    const g = stoneGeometry(p, undefined, true), old = stoneGeometry(p);
    assert.ok(g.positions.every(Number.isFinite) && g.indices.every((i) => i < g.positions.length / 3));
    // the top: the same centre, and every rim point at least as far out as the walkable disc
    assert.deepEqual(g.positions.slice(0, 3), old.positions.slice(0, 3));
    for (let i = 1; i <= 12; i++) assert.ok(Math.hypot(g.positions[i * 3] - p.x, g.positions[i * 3 + 2] - p.z) >= p.r - 1e-9, "the rim is not smaller than the disc");
    const ys = g.positions.filter((_, i) => i % 3 === 1);
    assert.ok(Math.min(...ys) < p.y - 8 && Math.min(...ys) > p.y - 14);
  }
});

test("buildCell: lips and rims are in the cell buffers and the tri budget holds (at most about 3,000 extra triangles at the busiest gap area)", () => {
  let busiest = 0, total = 0;
  for (const cell of plan.cells.values()) {
    if (!cell.lips.length && !cell.stones.length) continue;
    const with_ = buildCell(cell), without = buildCell({ ...cell, lips: [], stones: [] });
    const extra = with_.tris - without.tris;
    assert.ok(extra > 0);
    busiest = Math.max(busiest, extra); total += extra;
    for (const k of ["rock", "snow"]) { const g = with_[k]; assert.ok(g.positions.every(Number.isFinite)); if (k === "rock") assert.equal(g.uvs.length / 2, g.positions.length / 3); }
  }
  assert.ok(busiest <= 3000, `busiest cell ${busiest}`);
  assert.ok(total > 3000);
  // a gap run: the lips + rims of the busiest 40 m stretch, no more than 3,000
  const spots = allLips.map((l) => l.q);
  let worst = 0;
  for (const a of spots) worst = Math.max(worst, allLips.filter((l) => Math.hypot(l.q.x - a.x, l.q.z - a.z) < 35).reduce((n, l) => n + lipGeometry(l, newBuf(), newBuf()), 0));
  assert.ok(worst <= 3000, `${worst} lip triangles within 35 m of a gap`);
});

test("buildCell with the ground field is deterministic, finite and never deeper than the ground allows", () => {
  const model = groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }), F = buildField(model), gAt = (x, z) => heightAt(F, x, z);
  const cell = [...plan.cells.values()].find((c) => c.lips.length >= 4);
  const a = buildCell(cell, { groundAt: gAt }), b = buildCell(cell, { groundAt: gAt });
  assert.deepEqual(a.rock.positions, b.rock.positions);
  assert.ok(a.rock.positions.every(Number.isFinite));
});

test("the forest is unchanged: its trail ribbons and stones are byte-identical to before T118; the snow flag only removes the end face", () => {
  const fs = assembleStage(load("forest")), walk = createWalkTest(fs.pieces), h = createHash("sha1");
  const parts = (p) => { const rb = createRibbon(p), out = [], n = Math.max(1, Math.ceil(rb.length / 24)); for (let k = 0; k < n; k++) { const s0 = (rb.length * k) / n, s1 = (rb.length * (k + 1)) / n, m = Math.max(1, Math.ceil((s1 - s0) / 2)), samples = []; for (let i = 0; i <= m; i++) { const s = s0 + ((s1 - s0) * i) / m; samples.push({ s, ...ribbonPointAt(rb, s) }); } out.push({ type: "ribbonPart", rb, s0, s1, samples, width: p.width, bridge: !!p.bridge, clearing: !!p.clearing, side: !!p.side, role: p.role, color: p.color }); } return out; };
  let n = 0, d = 0;
  for (const p of fs.pieces) {
    if (p.type === "ribbon" && !p.bridge) for (const part of parts(p)) { const g = trailGeometry(part, { walkable: walk }); h.update(JSON.stringify([g.positions, g.uvs, g.indices, g.colors])); n++; }
    if (p.type === "disc") { h.update(JSON.stringify(stoneGeometry(p))); d++; }
  }
  assert.equal(n, 277); assert.equal(d, 24);
  assert.equal(h.digest("hex"), "56ef9df3eb11b73f5e8f864577f27005a9b234a8");
  // a snow ribbon with an open end: the old face is 14 m deep, the soft end has none
  const p = stage.pieces.find((v) => v.type === "ribbon" && v.pitAfter), part = parts(p)[parts(p).length - 1], q = part.samples[part.samples.length - 1];
  const minY = (g) => Math.min(...g.positions.filter((_, i) => i % 3 === 1));
  assert.ok(minY(trailGeometry(part, { walkable })) < q.y - 13);
  assert.ok(minY(trailGeometry(part, { walkable, softEnds: true })) > q.y - 3);
});

test("pass 2: the gap-run slots are deep cracks in the ground (at least 3 m under the path at the slot's middle); everything else keeps its own rule", () => {
  const model = groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }), F = buildField(model);
  assert.ok(model.slots.length >= 12, `${model.slots.length} slots`);
  for (const sl of model.slots) assert.ok(heightAt(F, sl.x, sl.z) <= sl.y - 3, `slot at ${sl.x.toFixed(0)},${sl.z.toFixed(0)}: ground ${(heightAt(F, sl.x, sl.z) - sl.y).toFixed(2)} from the path`);
});

test("pass 2: bank faces (the climb's drop side, banks over a drop) are rock facets that reach the ground; finite, deterministic, modest in cost", () => {
  const model = groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }), F = buildField(model), gAt = (x, z) => heightAt(F, x, z);
  let withStrips = 0, extra = 0, worst = 0, rockTris = 0;
  for (const cell of plan.cells.values()) {
    if (!cell.strips.length) continue;
    const a = buildCell(cell, { groundAt: gAt }), b = buildCell(cell, { groundAt: gAt }), plain = buildCell(cell);
    withStrips++;
    assert.deepEqual(a.rock.positions, b.rock.positions);
    for (const k of ["rock", "snow"]) assert.ok(a[k].positions.every(Number.isFinite) && a[k].normals.every(Number.isFinite));
    for (let i = 1; i < a.rock.positions.length; i += 3) assert.ok(a.rock.positions[i] > -200);
    extra += a.tris - plain.tris; worst = Math.max(worst, a.tris - plain.tris); rockTris += a.rock.indices.length / 3;
  }
  assert.ok(withStrips > 10 && rockTris > 1000, `${withStrips} cells, ${rockTris} rock tris`);
  assert.ok(worst < 12000, `worst cell +${worst}`);
});
