// T81: the snow village layout (src/world/area.js, public/stages/village.json): positions, the clearance rules, porch
// steps, the boundary clamp (circle + bridge corridor + landing), collision of the greybox pieces, NPC spots, the spine rail.
// Pure: no Babylon. Run: node --test tests/area.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleArea, areaProblems, clampToArea, inGateway, inCave, caveDestination, polyDist, rectPoly, pointPolyDist } from "../src/world/area.js";
import { createWorld } from "../src/world/collision.js";
import { assembleStage } from "../src/world/assemble.js";
import { closestOnRail } from "../src/logic/rail.js";
import { areaPaths } from "../src/world/village/propsGeo.js"; // T88

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const PR = cfg.player.radius;
const json = read("../public/stages/village.json");
const area = assembleArea(json);
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const hallB = area.buildings.find((b) => b.kind === "hall");
const houses = area.buildings.filter((b) => b.kind === "house");

test("village.json is an area stage on the snow theme without decor", () => {
  assert.equal(json.kind, "area");
  assert.equal(json.theme, "snow");
  assert.equal(json.decor, false);
  assert.strictEqual(assembleStage(json), json); // the rail assembler leaves it alone
});

test("assembleArea: stage shape (no goal, killY -5, spawn on the bridge landing end, facing north)", () => {
  assert.equal(area.kind, "area");
  assert.equal(area.goal, null);
  assert.equal(area.killY, -5);
  assert.deepEqual(area.checkpoints, []);
  near(area.spawn.x, 0); near(area.spawn.z, -46); near(area.spawn.y, 0);
  near(Math.sin(area.spawn.yaw), 0); near(Math.cos(area.spawn.yaw), 1); // yaw 0: north
  assert.ok(Array.isArray(area.pieces) && area.pieces.length > 10);
  assert.ok(area.npcSpots.length === 6 && area.buildings.length === 6);
});

test("buildings: hall and five houses at the specified places, sizes and facing", () => {
  // T85: the clock-tower hall: model origin at (0, 7) facing south; the footprint (main + wing + tower) is 11.5 x 9.5, centred 0.25 m toward the back
  near(hallB.model.x, 0); near(hallB.model.z, 7); near(hallB.x, 0); near(hallB.z, 7.25); near(hallB.w, 11.5); near(hallB.d, 9.5); near(hallB.h, 8.5);
  near(Math.cos(hallB.yaw), -1); // front faces south
  const want = { a: [45, 20, 5.6, 4.8], b: [115, 21, 6.2, 5.0], c: [245, 21, 5.0, 4.4], d: [315, 20, 5.8, 5.4], e: [78, 22, 5.4, 4.6] }; // T83: footprints of the five cabin variants
  for (const [id, [angle, dist, hw, hd]] of Object.entries(want)) {
    const h = houses.find((q) => q.id === id);
    const a = (angle * Math.PI) / 180;
    near(h.x, dist * Math.sin(a), 1e-9); near(h.z, dist * Math.cos(a), 1e-9);
    near(h.w, hw); near(h.d, hd); near(h.h, 3.6);
    // the front (local +z) points at the plaza centre
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    near(fx * h.x + fz * h.z, -dist, 1e-9);
  }
});

test("clearance: buildings >= 3.0 m from each other and from the edge; props >= 1.5 m from everything", () => {
  assert.deepEqual(areaProblems(area), []);
  let min = Infinity;
  for (let i = 0; i < area.buildings.length; i++) {
    const b = area.buildings[i];
    min = Math.min(min, 32 - Math.max(...b.poly.map((p) => Math.hypot(p[0], p[1]))));
    for (let j = i + 1; j < area.buildings.length; j++) min = Math.min(min, polyDist(b.poly, area.buildings[j].poly));
  }
  assert.ok(min >= 3.0, `building clearance ${min}`);
  const well = area.props.find((p) => p.id === "well").circle, hearth = area.props.find((p) => p.id === "hearth").poly;
  const solid = [...area.buildings.map((b) => b.poly), ...area.pieces.filter((p) => p.tag === "step").map(rectPoly)];
  for (const poly of solid) {
    assert.ok(pointPolyDist([well.x, well.z], poly) - well.r >= 1.5);
    assert.ok(polyDist(hearth, poly) >= 1.5);
  }
});

test("clearance check rejects an overlapping layout (a house pushed against the hall)", () => {
  const bad = structuredClone(json);
  bad.area.houses[0] = { id: "a", angle: 45, dist: 9 };
  assert.throws(() => assembleArea(bad), /apart|from/);
  const edge = structuredClone(json);
  edge.area.houses[4] = { id: "e", angle: 78, dist: 28 };
  assert.throws(() => assembleArea(edge), /edge/);
  const sector = structuredClone(json);
  sector.area.houses[0] = { id: "a", angle: 175, dist: 20 };
  assert.throws(() => assembleArea(sector), /sector/);
});

test("porch steps: each riser <= 0.15 m (LEDGE) and they stay in front of the door, x within -2.5..2.5", () => {
  const steps = area.pieces.filter((p) => p.tag === "step");
  assert.ok(steps.length >= 2 && steps.length <= 3);
  const tops = steps.map((p) => ({ top: p.y + p.h / 2, z: p.z })).sort((a, b) => a.z - b.z); // far from the hall first (T85: the tower front is z = 7 - 4.5 = 2.5)
  let prev = 0;
  for (const s of tops) { assert.ok(s.top - prev <= 0.15 + 1e-9, `riser ${s.top - prev}`); assert.ok(s.top > prev); prev = s.top; }
  for (const p of steps) { assert.ok(p.x - p.w / 2 >= -2.2 - 1e-9 && p.x + p.w / 2 <= 1e-9); assert.ok(p.z < 2.5 + 1e-9); } // T85: the stair is 2.2 m wide at x -2.2..0 (the tower is at the front-left of the model), in front of the tower (z = 2.5)
});

test("walking: she climbs the porch steps and is stopped by the hall wall", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const pos = { x: -1.1, y: 0, z: -1.5 }; // T85: straight north up the stair, in front of the tower doors
  for (let i = 0; i < 300; i++) { world.move(pos, 0, -1, 2, 0.02); }
  assert.ok(pos.z <= 2.5 - PR + 1e-3 && pos.z > 1.8, `z ${pos.z}`);
  assert.ok(pos.y > 0.4 && pos.y < 0.45, `y ${pos.y}`);
});

test("collision: houses, hall, hearth and well are solid; the bridge rails hold her on the deck", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const walk = (x, z, vx, vz, steps = 400, y = 0) => { const pos = { x, y, z }; for (let i = 0; i < steps; i++) world.move(pos, vx, -1, vz, 0.02); return pos; };
  assert.ok(walk(-9, 5, 4, 0).x <= -5.5 - PR + 1e-3); // into the hall's west wall
  const h = houses.find((q) => q.id === "a");
  { // walks into house a's turned wall: never inside it (slides along)
    const pos = { x: h.x - 8, y: 0, z: h.z };
    for (let i = 0; i < 400; i++) { world.move(pos, 4, -1, 0, 0.02); assert.ok(pointPolyDist([pos.x, pos.z], h.poly) >= PR - 1e-3, `inside house a at step ${i}`); }
  }
  const w = walk(-8, -3, 4, 0);
  assert.ok(w.x <= -3.5 - 1.1 - PR + 1e-3, `well ${w.x}`);
  const hearth = walk(9, -2, -4, 0);
  assert.ok(hearth.x >= 5.5 + 1.1 + PR - 1e-3, `hearth ${hearth.x}`);
  for (const dir of [-1, 1]) { // no clamp here: the rails alone keep her on the deck
    const q = walk(0, -39, dir * 4, 0, 400, 1.0); // T89: the crest of the arch (z -39) is 1.0 m up
    assert.ok(Math.abs(q.x) <= 2.0 - PR + 1e-3, `rail ${q.x}`);
    assert.ok(q.y > 0.95, "still on the deck");
  }
});

test("clampToArea: inside points stay, outside points land inside the shape (circle + bridge corridor + landing)", () => {
  const B = area.areaBounds;
  const inside = (x, z) => {
    if (Math.hypot(x, z) <= 32 - PR + 1e-9) return true;
    const t = -z, lat = -x; // bridge at 180 deg: t = -z, lat = -x
    if (Math.abs(lat) <= 2 - PR + 1e-9 && t >= 29 && t <= 47) return true;
    return Math.abs(lat) <= 7 - PR + 1e-9 && t >= 46 + PR - 1e-9 && t <= 58 - PR + 1e-9; // T89: the clearing is 14 x 12
  };
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let moved = 0;
  for (let i = 0; i < 4000; i++) {
    const pos = { x: (rnd() - 0.5) * 140, z: (rnd() - 0.5) * 140 };
    const was = { ...pos };
    const did = clampToArea(pos, B, PR);
    assert.ok(inside(pos.x, pos.z), `leaked from ${was.x},${was.z} to ${pos.x},${pos.z}`);
    if (!did) assert.deepEqual(pos, was);
    if (did) moved++;
    assert.equal(clampToArea(pos, B, PR), false, "idempotent");
  }
  assert.ok(moved > 1000);
});

test("clamp: the bridge corridor is open end to end, the sides and the circle are closed", () => {
  const B = area.areaBounds;
  const at = (x, z) => { const p = { x, z }; clampToArea(p, B, PR); return p; };
  // walking up the bridge: nothing moves her
  for (let z = -57; z <= 31; z += 0.5) { const p = at(0, z); near(p.x, 0); near(p.z, z); }
  assert.ok(Math.abs(at(5, -40).x) <= 1.65 + 1e-9); // off the bridge side
  near(at(5, -40).z, -40);
  near(Math.hypot(at(40, 0).x, at(40, 0).z), 32 - PR, 1e-9);
  near(Math.hypot(at(-30, 30).x, at(-30, 30).z), 32 - PR, 1e-9);
  assert.ok(at(0, -62).z >= -58 + PR - 1e-9); // beyond the clearing's end
  assert.ok(at(9, -50).x <= 7 - PR + 1e-9);
});

test("bot walk: she tries to leave the circle in 36 directions (with collision and the clamp) and stays in", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const pos = { x: Math.sin(a) * 2, y: 0, z: Math.cos(a) * 2 - 1 };
    if (Math.hypot(pos.x - 5.5, pos.z + 2) < 2 || Math.hypot(pos.x + 3.5, pos.z + 3) < 2) pos.z -= 3; // not inside a prop
    for (let i = 0; i < 1500; i++) {
      world.move(pos, Math.sin(a) * 7, -1, Math.cos(a) * 7, 1 / 60);
      clampToArea(pos, area.areaBounds, PR);
      assert.ok(Math.hypot(pos.x, pos.z) <= 32 - PR + 1e-6 || Math.abs(pos.x) <= 1.65 + 1e-6, `left at direction ${k}: ${pos.x},${pos.z}`);
      assert.ok(pos.y > -0.5);
    }
  }
});

test("NPC spots: the elder on the plaza, one spot 1.5 m in front of each house door", () => {
  const elder = area.npcSpots.find((n) => n.id === "elder");
  near(elder.x, 0); near(elder.z, -1);
  for (const h of houses) {
    const s = area.npcSpots.find((n) => n.id === `house-${h.id}`);
    assert.ok(s, `spot for ${h.id}`);
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const front = (s.x - h.x) * fx + (s.z - h.z) * fz; // along the facing direction from the centre
    near(front, h.d / 2 + 1.5, 1e-9);
    near((s.x - h.x) * fz - (s.z - h.z) * fx, 0, 1e-9); // on the door's centre line
    for (const b of area.buildings) assert.ok(pointPolyDist([s.x, s.z], b.poly) > 1.4, "spot is outside every building");
  }
});

test("spine rail: bridge start -> gate gap -> plaza centre -> hall door", () => {
  const r = area.rail;
  assert.equal(r.length, 4);
  near(r[0].z, -46); near(r[1].z, -32); near(r[2].x, 0); near(r[2].z, 0); near(r[3].x, -1.1); near(r[3].z, 0.9); // T85: the foot of the hall stair in front of the doors
  const t = closestOnRail(r.map((p) => [p.x, p.y, p.z]), { x: 0, z: -40 }).tangent;
  near(t.z, 1); // along the rail = north (the spawn faces north)
});

test("north gate: pillars and the door slab are solid and sit beyond the walkable circle", () => {
  const gate = area.pieces.filter((p) => String(p.tag).startsWith("gate"));
  assert.ok(gate.length >= 4);
  for (const p of gate) assert.ok(p.z - p.d / 2 >= 32 + PR - 1e-9 - 0.0, `${p.tag} starts at ${p.z - p.d / 2}`);
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const pos = { x: 0, y: 0, z: 28 };
  for (let i = 0; i < 300; i++) { world.move(pos, 0, -1, 4, 0.02); }
  assert.ok(pos.z <= 32.4 - PR + 1e-3, `door stops her at ${pos.z}`);
});

// ---- T100: the north gate opens (door slab out of the collision, an arch region in the clamp) ----
test("T100 gate closed: the door slab stops her and the clamp keeps her inside the circle (gateOpen false)", () => {
  assert.equal(area.areaBounds.gateOpen, false);
  const p = { x: 0, z: 40 };
  assert.equal(clampToArea(p, area.areaBounds, PR), true);
  near(Math.hypot(p.x, p.z), 32 - PR, 1e-6);
  assert.equal(inGateway({ x: 0, y: 0, z: 33.6 }, area.areaBounds), false, "closed gate: never in the gateway");
});

test("T100 gate open: she walks through the arch between the pillars, not through the pillars or beside the arch", () => {
  const bounds = { ...area.areaBounds, gateOpen: true };
  const open = area.pieces.filter((q) => q.tag !== "gate-door");
  assert.ok(open.length === area.pieces.length - 1 && area.pieces.some((q) => q.tag === "gate-door"));
  const world = createWorld({ player: cfg.player, pieces: open });
  const pos = { x: 0, y: 0, z: 28 };
  for (let i = 0; i < 400; i++) { world.move(pos, 0, -1, 4, 0.02); clampToArea(pos, bounds, PR); }
  assert.ok(pos.z > 33.2, `walked through the doorway to z ${pos.z}`);
  assert.ok(pos.z <= bounds.cave.t + 2 - PR + 1e-6, `stops at the end of the cave corridor (${pos.z})`); // T107: the gate region continues to the cave
  assert.ok(Math.abs(pos.y) < 0.05, `stays on the ground under the arch (y ${pos.y})`);
  assert.equal(inGateway(pos, bounds), true);
  // beside the arch (outside the pillars) she is pushed back to the circle
  const side = { x: 5, z: 36 };
  assert.equal(clampToArea(side, bounds, PR), true);
  assert.ok(Math.hypot(side.x, side.z) <= 32 + 1e-6 || Math.abs(side.x) <= 2.1, "the clamp never lets her stand beside the arch");
  // aiming at a pillar: the clamp slides her into the opening, she never stands inside a pillar (|lat| 2.1..3.5, t 32.4..33.8)
  const p2 = { x: 2.8, y: 0, z: 28 };
  for (let i = 0; i < 300; i++) { world.move(p2, 0, -1, 4, 0.02); clampToArea(p2, bounds, PR); }
  assert.ok(Math.abs(p2.x) <= 2.1 - PR + 1e-6 || p2.z < 32.4 - PR + 1e-3, `not inside the pillar (x ${p2.x}, z ${p2.z})`);
});

test("T100 inGateway: only between the pillars and past their front face", () => {
  const b = { ...area.areaBounds, gateOpen: true };
  assert.equal(inGateway({ x: 0, y: 0, z: 31 }, b), false);
  assert.equal(inGateway({ x: 0, y: 0, z: 33.6 }, b), true);
  assert.equal(inGateway({ x: 3, y: 0, z: 33.6 }, b), false);
});

// ---- T88: props (lamps, signpost, snowmen, arch posts) ----
test("props: every small prop keeps >= 3.0 m of walkway to buildings and the plaza props, and the NPC spots stay free (>= 1.5 m)", () => {
  assert.deepEqual(areaProblems(area), []);
  const small = area.props.filter((p) => p.small);
  assert.ok(small.length >= 10, `${small.length} small props`);
  for (const p of small) {
    for (const n of area.npcSpots) assert.ok(Math.hypot(p.circle.x - n.x, p.circle.z - n.z) - p.circle.r >= 1.5, `${p.id} / ${n.id}`);
    for (const q of area.props) if (q !== p && !q.mound) { // T94: the mounds have their own 2.5 m rule
      const d = q.circle ? Math.hypot(p.circle.x - q.circle.x, p.circle.z - q.circle.z) - p.circle.r - q.circle.r : polyDist([[p.circle.x - p.circle.r, p.circle.z], [p.circle.x + p.circle.r, p.circle.z], [p.circle.x, p.circle.z + p.circle.r], [p.circle.x, p.circle.z - p.circle.r]], q.poly);
      assert.ok(d >= 3.0 - 1e-9, `${p.id} / ${q.id} ${d}`);
    }
  }
});

test("walk check: along the paths (bridge -> plaza ring -> hall steps -> north gate -> each house stoop) nothing snags on a prop", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const bridge = { x: 0, y: 0, z: -46 };
  for (let i = 0; i < 900 && bridge.z < -33; i++) world.move(bridge, 0, -1, 4, 0.02); // the bridge from the spawn, through the arch gap, to the village
  assert.ok(bridge.z >= -33 && Math.abs(bridge.x) < 0.01, `bridge end ${bridge.x},${bridge.z}`);
  for (const path of areaPaths(area)) {
    const pos = { x: path.pts[0][0], y: 0, z: path.pts[0][1] };
    for (const [tx, tz] of path.pts.slice(1)) {
      for (let i = 0; i < 400; i++) {
        const dx = tx - pos.x, dz = tz - pos.z, l = Math.hypot(dx, dz);
        if (l < 0.25) break;
        world.move(pos, (dx / l) * 4, -1, (dz / l) * 4, 0.02);
      }
      assert.ok(Math.hypot(tx - pos.x, tz - pos.z) < 0.5, `${path.name}: stuck at ${pos.x.toFixed(2)},${pos.z.toFixed(2)} on the way to ${tx.toFixed(2)},${tz.toFixed(2)}`);
    }
  }
});

test("collision: lamps, the signpost, snowmen and the bridge-arch posts are solid", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const lamp = area.pieces.find((p) => p.tag === "lamp");
  const pos = { x: lamp.x - 3, y: 0, z: lamp.z };
  for (let i = 0; i < 300; i++) world.move(pos, 4, -1, 0, 0.02);
  assert.ok(pos.x <= lamp.x - lamp.r - PR + 1e-3, `lamp ${pos.x}`);
  const post = area.pieces.find((p) => p.tag === "arch-post" && p.x > 0);
  const q = { x: post.x + 2, y: 0, z: post.z };
  for (let i = 0; i < 300; i++) world.move(q, -4, -1, 0, 0.02);
  assert.ok(q.x >= post.x + post.w / 2 + PR - 1e-3, `post ${q.x}`);
  const through = { x: 0, y: 0, z: -29 }; // the gap between the posts stays open
  for (let i = 0; i < 300; i++) world.move(through, 0, -1, -2, 0.02);
  assert.ok(through.z < -31.5, `through the arch ${through.z}`);
});

// ---- T94: solid snow mounds ----
const mounds = area.props.filter((p) => p.mound);
const moundDefs = json.area.props.filter((p) => p.type === "mound");
test("mounds (T94): 10-13 of them, varied (1.2-3.0 m across, 0.5-1.1 m high, round and oval), all in the stage file", () => {
  assert.ok(mounds.length >= 10 && mounds.length <= 13, `${mounds.length} mounds`);
  assert.equal(mounds.length, moundDefs.length);
  const wide = moundDefs.map((m) => Math.max(m.w, m.d)), low = moundDefs.map((m) => m.h);
  for (const m of moundDefs) { assert.ok(Math.min(m.w, m.d) >= 1.2 && Math.max(m.w, m.d) <= 3.0 && m.h >= 0.5 && m.h <= 1.1, JSON.stringify(m)); assert.ok(Number.isFinite(m.seed)); }
  assert.ok(Math.max(...wide) - Math.min(...wide) >= 1.2 && Math.max(...low) - Math.min(...low) >= 0.4, "sizes vary");
  assert.ok(moundDefs.some((m) => Math.abs(m.w - m.d) < 0.1) && moundDefs.some((m) => Math.abs(m.w - m.d) > 0.6), "round and oval");
});

test("mounds (T94): >= 1.0 m clear of every path ribbon, 2.5 m walkway to buildings / props / each other, NPC spots free, inside r 30", () => {
  assert.deepEqual(areaProblems(area), []);
  const paths = areaPaths(area);
  for (const m of mounds) {
    for (const path of paths) {
      let best = Infinity;
      for (let i = 1; i < path.pts.length; i++) { // dense walk along each segment
        const a = path.pts[i - 1], b = path.pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2));
        for (let k = 0; k <= n; k++) best = Math.min(best, pointPolyDist([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], m.poly));
      }
      assert.ok(best - (path.width || 2.7) / 2 >= 1.0, `${m.id} ${path.name} ${(best - (path.width || 2.7) / 2).toFixed(2)}`);
    }
    for (const b of area.buildings) assert.ok(polyDist(m.poly, b.poly) >= 2.5, `${m.id} / ${b.id}`);
    for (const q of area.props) if (q !== m) assert.ok((q.circle ? pointPolyDist([q.circle.x, q.circle.z], m.poly) - q.circle.r : polyDist(q.poly, m.poly)) >= 2.5, `${m.id} / ${q.id}`);
    for (const n of area.npcSpots) assert.ok(pointPolyDist([n.x, n.z], m.poly) >= 1.5, `${m.id} / ${n.id}`);
    assert.ok(Math.max(...m.poly.map((p) => Math.hypot(p[0], p[1]))) <= 30, `${m.id} r`);
  }
});

test("mounds (T94): the check rejects a mound on a path, against a house, or on top of another mound", () => {
  const bad = (m) => { const j = structuredClone(json); j.area.props.push({ type: "mound", w: 2, d: 2, h: 0.7, seed: 1, ...m }); return j; };
  assert.throws(() => assembleArea(bad({ x: 0, z: -12 })), /path/); // on the bridge path / plaza ring
  assert.throws(() => assembleArea(bad({ x: 14.5, z: 14.5 })), /from/); // next to a house
  assert.throws(() => assembleArea(bad({ x: moundDefs[0].x + 1, z: moundDefs[0].z })), /mound/);
});

test("mounds (T94): solid: walking at the centre of each mound from 6 sides stops outside it, and she cannot cross it", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  for (const d of moundDefs) {
    const cs = Math.cos(d.yaw), sn = Math.sin(d.yaw), top = d.h * 0.6;
    assert.ok(top > 0.15, "higher than LEDGE");
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
      const pos = { x: d.x + sx * 5, y: 0, z: d.z + sz * 5 };
      for (let i = 0; i < 300; i++) {
        world.move(pos, -sx * 3, -1, -sz * 3, 0.02);
        const lx = (pos.x - d.x) * cs - (pos.z - d.z) * sn, lz = (pos.x - d.x) * sn + (pos.z - d.z) * cs; // into the mound's own frame
        const e = (lx / (d.w / 2)) ** 2 + (lz / (d.d / 2)) ** 2;
        assert.ok(e >= 0.55 && pos.y < 0.1, `${d.x},${d.z} side ${k} step ${i}: inside (${e.toFixed(2)}, y ${pos.y.toFixed(2)})`);
      }
    }
  }
});

test("mounds (T94): every path is still walkable end to end with the mounds in place (the T88 walk, plus the elder's plaza)", () => {
  const world = createWorld({ player: cfg.player, pieces: area.pieces });
  const pos = { x: 0, y: 0, z: -1 };
  for (const [tx, tz] of [[8, -10], [-8, -10], [-1.1, 0.5], [0, -20], [0, -29]]) {
    for (let i = 0; i < 600; i++) { const dx = tx - pos.x, dz = tz - pos.z, l = Math.hypot(dx, dz); if (l < 0.3) break; world.move(pos, (dx / l) * 4, -1, (dz / l) * 4, 0.02); }
    assert.ok(Math.hypot(tx - pos.x, tz - pos.z) < 0.8, `stuck at ${pos.x.toFixed(2)},${pos.z.toFixed(2)} on the way to ${tx},${tz}`);
  }
});

// ---- T107: the way from the north gate to the cave ----
const wayWorld = (open) => createWorld({ player: cfg.player, pieces: open ? area.pieces.filter((q) => q.tag !== "gate-door") : area.pieces });
const walkNorth = (world, bounds, x0, z0, steps = 1500) => {
  const pos = { x: x0, y: 0, z: z0 }, ys = [0];
  for (let i = 0; i < steps; i++) { world.move(pos, 0, -1, 4, 0.02); clampToArea(pos, bounds, PR); ys.push(pos.y); }
  return { pos, ys };
};
test("T107 cave: the mouth stands 26 m beyond the village edge, straight north of the gate", () => {
  const c = area.areaBounds.cave;
  assert.equal(c.t, 58);
  assert.ok(c.trigger > c.t && c.trigger < c.t + 1.5);
  assert.ok(area.areaBounds.gateRect.t1 >= c.trigger + 1, "the corridor reaches past the trigger line");
});
test("T107 corridor closed: before the gate opens she stays in the circle and never reaches the cave", () => {
  const b = { ...area.areaBounds, gateOpen: false };
  const { pos } = walkNorth(wayWorld(false), b, 0, 28);
  assert.ok(Math.hypot(pos.x, pos.z) <= 32 - PR + 1e-6, `stopped at ${pos.z}`);
  assert.equal(inCave({ x: 0, y: 0, z: 59 }, b), false, "closed gate: never in the cave");
  const far = { x: 0, z: 50 };
  assert.equal(clampToArea(far, b, PR), true);
  assert.ok(Math.hypot(far.x, far.z) <= 32 + 1e-6);
});
test("T107 corridor open: from under the gate she walks level (no step > 0.15 m) along the path into the cave mouth", () => {
  const b = { ...area.areaBounds, gateOpen: true };
  const { pos, ys } = walkNorth(wayWorld(true), b, 0, 28);
  assert.ok(pos.z > b.cave.trigger, `reached z ${pos.z}`);
  assert.ok(Math.abs(pos.x) < 0.01, "straight north");
  let worst = 0;
  for (let i = 1; i < ys.length; i++) worst = Math.max(worst, Math.abs(ys[i] - ys[i - 1]));
  assert.ok(worst <= 0.15, `largest height step ${worst}`);
  assert.ok(ys.every((y) => Math.abs(y) < 0.05), "level ground");
  assert.equal(inCave(pos, b), true);
  // the corridor walls: beside the path she is pushed back in, never off the way
  for (const z of [38, 46, 54]) { const q = { x: 4, z }; assert.equal(clampToArea(q, b, PR), true); assert.ok(Math.abs(q.x) <= 2.1 - PR + 1e-6, `x ${q.x}`); }
  // not through the gate sides, and the path is walkable all the way between the pillars and the mouth
  for (let z = 33; z <= 59; z += 0.5) assert.ok(wayWorld(true).groundHeight(0, z, 1) <= 0.05 && wayWorld(true).groundHeight(0, z, 1) >= -0.05, `ground at z ${z}`);
});
test("T107 cave trigger: only inside the mouth, past the trigger line and between the walls", () => {
  const b = { ...area.areaBounds, gateOpen: true };
  assert.equal(inCave({ x: 0, y: 0, z: 40 }, b), false);
  assert.equal(inCave({ x: 0, y: 0, z: b.cave.t - 0.5 }, b), false);
  assert.equal(inCave({ x: 0, y: 0, z: b.cave.trigger + 0.1 }, b), true);
  assert.equal(inCave({ x: 3, y: 0, z: b.cave.trigger + 0.1 }, b), false);
  assert.equal(inGateway({ x: 0, y: 0, z: 33.6 }, b), true, "the arch itself is still a gateway but no longer the trigger");
});
test("T107 stage switch decision: the real map (file + flag) goes to Snow Mountain, otherwise coming soon", () => {
  assert.equal(caveDestination(true, true), "snow");
  assert.equal(caveDestination(true, false), "soon");
  assert.equal(caveDestination(false, true), "soon");
  assert.equal(caveDestination(undefined, undefined), "soon");
});
