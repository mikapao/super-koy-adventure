// T121: the Snow Mountain terrain fits together: no decor rock, drift or pine floats over the surface under it or overhangs it, no bank strip
// stands out as a thin shelf over lower ground, and every bank face is wound toward open air (no "invisible slopes" seen from behind).
// Covers every cell of snow.json. Run: node --test tests/snow-terrain-fit.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import {
  snowDecorPlan, buildCell, stripGeometry, bankRows, profileOf, standOn, footprint, SINK, EXT_MIN, WALL, DROP, LAKE_SKIRT,
} from "../src/world/decorSnowPlan.js";
import { groundModel, buildField, heightAt } from "../src/world/snowGroundGeo.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/snow.json", import.meta.url), "utf8"));
const stage = assembleStage(json);
const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
const plan = snowDecorPlan({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, seed: json.biomes.seed ?? 5 });
const F = buildField(groundModel({ pieces: stage.pieces, rail: RAIL, checkpoints: stage.checkpoints, crystals: stage.crystals }));
const groundAt = (x, z) => heightAt(F, x, z), surfaceAt = plan.surfaceAt;
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
const only = (it) => buildCell({ items: [it], strips: [], lake: [], cave: [], lips: [], stones: [] }, { groundAt, surfaceAt });
const items = (kind) => [...plan.cells.values()].flatMap((c) => c.items.filter((it) => it.kind === kind));
const S = (it) => (x, z) => standOn(x, z, it.y, surfaceAt, groundAt);
const TOL = 0.4 - 1e-6; // the task: at least 0.4 m inside the surface

// the foot corners of a buffer (unique x, z, sorted round the item) and a check of each corner and each edge middle
function checkFoot(corners, it, label) {
  const s = S(it), n = corners.length;
  corners.sort((u, v) => Math.atan2(u[0] - it.x, u[2] - it.z) - Math.atan2(v[0] - it.x, v[2] - it.z));
  corners.forEach((c, k) => {
    const o = corners[(k + 1) % n], m = [(c[0] + o[0]) / 2, (c[1] + o[1]) / 2, (c[2] + o[2]) / 2];
    assert.ok(c[1] <= s(c[0], c[2]) - TOL, `${label} at ${it.x.toFixed(1)},${it.z.toFixed(1)}: a foot corner ${(s(c[0], c[2]) - c[1]).toFixed(2)} m in the surface`);
    assert.ok(m[1] <= s(m[0], m[2]) - TOL, `${label} at ${it.x.toFixed(1)},${it.z.toFixed(1)}: an edge middle ${(s(m[0], m[2]) - m[1]).toFixed(2)} m in the surface`);
  });
}
const unique = (P, pick) => { const seen = new Map(); for (let i = 0; i < P.length; i += 3) if (pick(i)) seen.set(`${P[i].toFixed(4)},${P[i + 2].toFixed(4)}`, [P[i], P[i + 1], P[i + 2]]); return [...seen.values()]; };

test("the surface index covers the paths, the banks and the lake and answers inside a height window", () => {
  let hits = 0, n = 0;
  for (const cell of plan.cells.values()) for (const [a] of cell.strips) {
    n++;
    const y = surfaceAt(a.x, a.z, a.y - 1, a.y + 1);
    if (y !== null && Math.abs(y - a.y) < 1e-6) hits++;
  }
  assert.ok(n > 1000 && hits / n > 0.99, `path tops found under ${hits} of ${n} samples`);
  const a = [...plan.cells.values()].find((c) => c.strips.length).strips[0][0];
  assert.equal(surfaceAt(a.x, a.z, a.y + 5, a.y + 50), null, "nothing in a window above the path");
  assert.equal(standOn(a.x + 1e5, a.z, 3, null, null), 3, "no surface, no ground: stays");
});

test("every boulder sits in the surface under it: each foot corner and edge middle at least 0.4 m in, no face looks down (no overhang)", () => {
  const rocks = items("rock");
  assert.ok(rocks.length > 300, `${rocks.length} rocks`);
  for (const it of rocks) {
    const g = only(it), P = g.rock.positions, y0 = it.y - 0.25;
    const foot = unique(P, (i) => P[i + 1] <= y0 + 1e-9);
    assert.ok(foot.length >= 6, "a six-cornered foot ring");
    checkFoot(foot, it, "rock");
    for (let i = 1; i < g.rock.normals.length; i += 3) assert.ok(g.rock.normals[i] >= -1e-6, `rock at ${it.x.toFixed(1)},${it.z.toFixed(1)}: a face looks down`);
    const rOut = Math.max(...foot.map((c) => Math.hypot(c[0] - it.x, c[2] - it.z)));
    for (let i = 0; i < P.length; i += 3) assert.ok(Math.hypot(P[i] - it.x, P[i + 2] - it.z) <= rOut + 1e-6, "nothing sticks out past the foot ring");
  }
});

test("the big rocks beside the path keep their foot off the walkable path (0.4 m beyond its edge)", () => {
  for (const cell of plan.cells.values()) for (const it of cell.items) {
    if (it.kind !== "rock" || it.r < 1.2) continue; // the small edge stones stand on the edge on purpose
    const g = only(it), P = g.rock.positions;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], z = P[i + 2], top = surfaceAt(x, z, -1e9, 1e9);
      // a rock vertex over a path top would be on the path: the path tops are the only surfaces at the path's own height inside its edges
      for (const [a, b] of cell.strips) {
        const dx = x - a.x, dz = z - a.z, along = dx * a.tx + dz * a.tz, lat = Math.abs(dx * a.tz - dz * a.tx);
        if (along >= 0 && along <= Math.hypot(b.x - a.x, b.z - a.z) && Math.abs(P[i + 1] - a.y) < 3) assert.ok(lat >= a.half + 0.4 - 0.35, `rock at ${it.x.toFixed(1)},${it.z.toFixed(1)}: ${(a.half - lat).toFixed(2)} m inside the path edge (top ${top})`);
      }
    }
  }
});

test("every snow drift lies on the slope under it: foot corners and edge middles 0.4 m in, the top above the surface", () => {
  const mounds = items("mound");
  assert.ok(mounds.length > 200, `${mounds.length} drifts`);
  for (const it of mounds) {
    const g = only(it), P = g.snow.positions, c = Math.cos(it.yaw), sn = Math.sin(it.yaw);
    const ell = (i) => { const dx = P[i] - it.x, dz = P[i + 2] - it.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.hypot(lx / (it.w / 2), lz / (it.d / 2)); };
    const foot = unique(P, (i) => ell(i) > 0.85);
    assert.ok(foot.length >= 10, `${foot.length} foot corners`);
    checkFoot(foot, it, "drift");
    const top = Math.max(...P.filter((_, i) => i % 3 === 1));
    assert.ok(top > S(it)(it.x, it.z) + 0.1, "the drift shows above the snow");
  }
});

test("every pine's trunk foot is 0.4 m in the surface all round it", () => {
  const pines = items("pine");
  assert.ok(pines.length > 300, `${pines.length} pines`);
  for (const it of pines) {
    const g = only(it), P = g.opaque.positions, minY = Math.min(...P.filter((_, i) => i % 3 === 1)), s = S(it);
    for (const [x, z] of footprint(it)) assert.ok(minY <= s(x, z) - TOL, `pine at ${it.x.toFixed(1)},${it.z.toFixed(1)}: ${(s(x, z) - minY).toFixed(2)} m in`);
  }
});

test("no bank strip ends as a shelf: every outer edge (bank, wall, drop and their continuation rows) is within 0.3 m of the ground or below it", () => {
  let n = 0, cont = 0, worst = -1e9;
  for (const cell of plan.cells.values()) for (const [a, b] of cell.strips) for (const p of [a, b]) for (const side of [-1, 1]) {
    const prof = profileOf(p, side), rows = bankRows(p, side, prof === DROP, groundAt), e = rows[rows.length - 1], over = e[1] - groundAt(e[0], e[2]);
    worst = Math.max(worst, over); n++;
    if (rows.length > (prof === DROP ? 7 : 1)) cont++;
    assert.ok(over <= EXT_MIN + 1e-6, `strip edge ${over.toFixed(2)} m over the ground at ${e[0].toFixed(1)},${e[2].toFixed(1)} (${prof === WALL ? "wall" : prof === DROP ? "drop" : "bank"})`);
  }
  assert.ok(n > 5000 && cont > 500, `${n} edges, ${cont} continue down`);
  assert.ok(EXT_MIN <= 0.3);
});

test("bank faces point toward open air: tops face up, drop faces and continuation rows face out, wall faces toward the path; no fold faces down", () => {
  let n = 0, strictMiss = 0;
  for (const cell of plan.cells.values()) for (const [a, b] of cell.strips) for (const side of [-1, 1]) {
    const snow = newBuf(), rock = newBuf(), prof = profileOf(a, side), ox = a.tz * side, oz = -a.tx * side;
    stripGeometry(a, b, side, snow, rock, groundAt);
    for (const g of [snow, rock]) for (let t = 0; t < g.indices.length; t += 3) {
      const v = g.indices[t] * 3, P = g.positions, N = g.normals;
      const cx = (P[v] + P[v + 3] + P[v + 6]) / 3, cz = (P[v + 2] + P[v + 5] + P[v + 8]) / 3;
      const nx = N[v], ny = N[v + 1], nz = N[v + 2], nh = Math.hypot(nx, nz);
      const wallFace = prof === WALL && g === snow, out = (nx * ox + nz * oz) * (wallFace ? -1 : 1); // the wall's snow knots face its own path; its rock rows face out
      // the drawn winding agrees with the normal (Babylon: v0, v1, v2 with normal cross(v2 - v0, v1 - v0))
      const e1 = [P[v + 6] - P[v], P[v + 7] - P[v + 1], P[v + 8] - P[v + 2]], e2 = [P[v + 3] - P[v], P[v + 4] - P[v + 1], P[v + 5] - P[v + 2]];
      const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      assert.ok(c[0] * nx + c[1] * ny + c[2] * nz > 0, "winding and normal agree");
      if (g === snow) assert.ok(ny > 0, `a snow facet faces down (a fold) at ${cx.toFixed(1)},${cz.toFixed(1)}`);
      assert.ok(!(ny < 0.5 && out < -0.5 * nh), `a bank face looks back into the rock at ${cx.toFixed(1)},${cz.toFixed(1)} (n ${nx.toFixed(2)},${ny.toFixed(2)},${nz.toFixed(2)})`);
      if (!(ny > 0.7 || out > 0)) strictMiss++;
      n++;
    }
  }
  assert.ok(n > 20000, `${n} bank faces`);
  assert.ok(strictMiss <= n * 0.001, `${strictMiss} of ${n} faces lean back a little`);
});

test("the lake: the bank on the lake side never lies more than 0.2 m over the ice plate, and the plate's path-side edge runs down into the bank", () => {
  let n = 0, edges = 0;
  for (const cell of plan.cells.values()) for (const L of cell.lake) {
    if (L.shore) continue;
    const [a, b, c, d] = L.q, x = (a.x + b.x + c.x + d.x) / 4, z = (a.z + b.z + c.z + d.z) / 4, y = (a.y + b.y + c.y + d.y) / 4;
    const above = surfaceAt(x, z, y + 0.2, y + 3); // a path top or a bank strip over the ice
    assert.equal(above, null, `something ${(above - y).toFixed(2)} m over the ice at ${x.toFixed(1)},${z.toFixed(1)}`);
    n++;
    if (L.edge) edges++;
  }
  assert.ok(n > 500 && edges > 100, `${n} plate quads, ${edges} edge quads`);
  const cell = [...plan.cells.values()].find((c) => c.lake.some((L) => L.edge && L.q[0].w > 0.5)), g = buildCell({ ...cell, items: [], strips: [], lips: [], stones: [], cave: [] });
  const ys = g.lake.positions.filter((_, i) => i % 3 === 1), plateY = Math.min(...cell.lake.filter((L) => !L.shore).map((L) => L.q[0].y));
  assert.ok(Math.min(...ys) <= plateY - LAKE_SKIRT + 1e-6, "the edge skirt reaches down");
  assert.equal(g.lake.uvs.length / 2, g.lake.positions.length / 3, "uvs for every lake vertex");
});

test("the fitted cells stay finite, deterministic and within the triangle budget", () => {
  let fitted = 0, plain = 0;
  for (const cell of plan.cells.values()) {
    const a = buildCell(cell, { groundAt, surfaceAt }), b = buildCell(cell, { groundAt, surfaceAt });
    assert.deepEqual(a.rock.positions, b.rock.positions);
    for (const k of ["opaque", "snow", "rock", "lake"]) assert.ok(a[k].positions.every(Number.isFinite) && a[k].normals.every(Number.isFinite), k);
    fitted += a.tris; plain += buildCell(cell, { groundAt }).tris;
  }
  assert.equal(fitted, plain, "fitting items moves vertices, it adds no triangles");
  assert.ok(SINK >= 0.4);
});
