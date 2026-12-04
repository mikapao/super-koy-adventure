// T06 checks on public/stages/forest-greybox.json: schema, gaps along the rail, enemy defs, and respawn points.
// No Babylon imports. Physics uses the real src/logic/controller.js and src/world/collision.js.
// Run: node --test tests/forest-stage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { THEMES } from "../src/world/themes.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const forest = read("../public/stages/forest-greybox.json");
const FIXED = 1 / 120;

// Rail as [x, y, z] points, like buildStage() does.
const RAIL = forest.rail.map((p) => [p.x, p.y || 0, p.z]);

// Highest walkable surface (box tops and ramp heights, walls excluded) under the point (x, z).
// Returns -Infinity when nothing is under the point.
function topAt(x, z, pieces = forest.pieces) {
  let best = -Infinity;
  for (const p of pieces) {
    if (p.type === "ramp") {
      const x0 = Math.min(p.from.x, p.to.x), x1 = Math.max(p.from.x, p.to.x);
      const z0 = p.from.z - p.w / 2, z1 = p.from.z + p.w / 2;
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
        const y = p.from.y + ((p.to.y - p.from.y) * (x - p.from.x)) / (p.to.x - p.from.x);
        best = Math.max(best, y);
      }
    } else if (!p.wall) {
      if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) best = Math.max(best, p.y + p.h / 2);
    }
  }
  return best;
}

// Point at arc length t along the rail (xz) and its y. Extrapolates nothing; clamps to the ends.
function railSegments(points) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 1e-9) continue;
    segs.push({ a, b, len, start: acc });
    acc += len;
  }
  return { segs, total: acc };
}
function railAt(segs, t) {
  const s = segs.find((q) => t <= q.start + q.len) || segs[segs.length - 1];
  const f = Math.max(0, Math.min(1, (t - s.start) / s.len));
  return { x: s.a[0] + (s.b[0] - s.a[0]) * f, y: s.a[1] + (s.b[1] - s.a[1]) * f, z: s.a[2] + (s.b[2] - s.a[2]) * f };
}

// ---- schema ----

test("forest schema: required top-level keys are present with the right types", () => {
  assert.equal(forest.id, "forest");
  assert.equal(typeof forest.name, "string");
  assert.ok(forest.theme, "theme");
  if (typeof forest.theme === "string") {
    // T19: a string theme must name a THEMES key (src/world/themes.js).
    assert.ok(Object.hasOwn(THEMES, forest.theme), `theme "${forest.theme}" names a THEMES key`);
  } else {
    // Old object form: sky gradient, ground and wall are required.
    for (const k of ["sky", "ground", "wall"]) assert.ok(forest.theme[k], `theme.${k}`);
    assert.equal(forest.theme.sky.length, 2, "sky gradient has 2 colours");
  }
  for (const k of ["x", "y", "z"]) assert.equal(typeof forest.spawn[k], "number", `spawn.${k}`);
  assert.equal(typeof forest.killY, "number");
  assert.ok(Array.isArray(forest.rail) && forest.rail.length >= 2, "rail");
  assert.ok(Array.isArray(forest.pieces) && forest.pieces.length > 0, "pieces");
  assert.ok(Array.isArray(forest.checkpoints), "checkpoints");
  assert.ok(forest.goal && typeof forest.goal.x === "number", "goal");
  assert.ok(Array.isArray(forest.enemies), "enemies");
});

test("forest schema: every piece is a box or ramp with numeric geometry", () => {
  for (const [i, p] of forest.pieces.entries()) {
    if (p.type === "box") {
      for (const k of ["x", "y", "z", "w", "h", "d"]) assert.equal(typeof p[k], "number", `piece ${i} box.${k}`);
      assert.ok(p.w > 0 && p.h > 0 && p.d > 0, `piece ${i} box has positive size`);
    } else if (p.type === "ramp") {
      for (const k of ["x", "y", "z"]) {
        assert.equal(typeof p.from[k], "number", `piece ${i} ramp.from.${k}`);
        assert.equal(typeof p.to[k], "number", `piece ${i} ramp.to.${k}`);
      }
      assert.ok(p.w > 0, `piece ${i} ramp width`);
    } else {
      assert.fail(`piece ${i} has unknown type ${p.type}`);
    }
  }
});

test("forest schema: spawn lies on the rail, rail starts just behind it, and rail ends at the goal (within its radius)", () => {
  // The rail starts at z=0 and spawn is at z=2, so spawn is 2 m along the first leg (not the rail start).
  const first = RAIL[0], last = RAIL[RAIL.length - 1];
  const { segs } = railSegments(RAIL);
  let nearest = Infinity;
  for (const s of segs) {
    const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2];
    const u = Math.max(0, Math.min(1, ((forest.spawn.x - s.a[0]) * dx + (forest.spawn.z - s.a[2]) * dz) / (s.len * s.len)));
    nearest = Math.min(nearest, Math.hypot(forest.spawn.x - (s.a[0] + dx * u), forest.spawn.z - (s.a[2] + dz * u)));
  }
  assert.ok(nearest < 0.01, `spawn is ${nearest.toFixed(3)} m from the rail`);
  assert.ok(Math.hypot(first[0] - forest.spawn.x, first[2] - forest.spawn.z) <= 2.5, "rail start is behind spawn, close by");
  assert.ok(Math.hypot(last[0] - forest.goal.x, last[2] - forest.goal.z) <= 1.5, "rail end is within the goal radius");
});

test("forest schema: 5 checkpoints, each with numeric x, y, z", () => {
  assert.equal(forest.checkpoints.length, 5);
  for (const [i, c] of forest.checkpoints.entries()) {
    for (const k of ["x", "y", "z"]) assert.equal(typeof c[k], "number", `checkpoint ${i}.${k}`);
  }
});

test("forest schema: total rail length is about 250 m (259 m expected from the Coder notes)", () => {
  const { total } = railSegments(RAIL);
  assert.ok(total > 240 && total < 270, `rail length ${total.toFixed(2)} m`);
});

test("forest schema: 4-6 enemy defs, each a blob with a 2+ point patrol", () => {
  assert.ok(forest.enemies.length >= 4 && forest.enemies.length <= 6, `enemy count ${forest.enemies.length}`);
  for (const [i, e] of forest.enemies.entries()) {
    assert.equal(e.type, "blob", `enemy ${i} type`);
    for (const k of ["x", "y", "z"]) assert.equal(typeof e[k], "number", `enemy ${i}.${k}`);
    assert.ok(Array.isArray(e.patrol) && e.patrol.length >= 2, `enemy ${i} patrol`);
    for (const pt of e.patrol) assert.ok(typeof pt.x === "number" && typeof pt.z === "number", `enemy ${i} patrol point`);
  }
});

test("forest schema: each enemy and its patrol ends stand on a walkable piece at least 12 m wide", () => {
  // The Coder placed them on the 24 m meadow. Width is the piece's extent across x (box w, ramp w as depth).
  const widthAt = (x, z) => {
    let w = 0;
    for (const p of forest.pieces) {
      if (p.type === "box" && !p.wall && Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) {
        w = Math.max(w, p.w);
      }
    }
    return w;
  };
  for (const [i, e] of forest.enemies.entries()) {
    const pts = [{ x: e.x, z: e.z }, ...e.patrol];
    for (const pt of pts) {
      assert.ok(topAt(pt.x, pt.z) > -Infinity, `enemy ${i} point (${pt.x}, ${pt.z}) is on no walkable piece`);
      assert.ok(widthAt(pt.x, pt.z) >= 12, `enemy ${i} point (${pt.x}, ${pt.z}) is on a piece ${widthAt(pt.x, pt.z)} m wide`);
    }
  }
});

// ---- gaps along the rail ----

test("forest gaps: no gap between walkable pieces along the rail is longer than 2 m", () => {
  const { segs, total } = railSegments(RAIL);
  const STEP = 0.02;
  const walk = [];
  for (let t = 0; t <= total + 1e-9; t += STEP) {
    const p = railAt(segs, t);
    walk.push({ t, ok: topAt(p.x, p.z) > -Infinity });
  }
  const first = walk.findIndex((s) => s.ok);
  const last = walk.length - 1 - [...walk].reverse().findIndex((s) => s.ok);
  assert.ok(first >= 0, "rail has walkable ground");
  let worst = 0, worstAt = 0, runStart = -1;
  for (let i = first; i <= last; i++) {
    if (!walk[i].ok) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      const len = (i - runStart) * STEP;
      if (len > worst) { worst = len; worstAt = walk[runStart].t; }
      runStart = -1;
    }
  }
  assert.ok(worst <= 2.0 + STEP, `largest gap ${worst.toFixed(2)} m at rail arc length ${worstAt.toFixed(2)} m`);
  console.log(`# forest largest rail gap: ${worst.toFixed(2)} m at t=${worstAt.toFixed(2)} m`);
});

// ---- respawn points ----

test("forest respawn: spawn and every checkpoint stand on a walkable piece at their stated height", () => {
  const pts = [{ name: "spawn", ...forest.spawn }, ...forest.checkpoints.map((c, i) => ({ name: `checkpoint ${i + 1}`, ...c }))];
  for (const p of pts) {
    const top = topAt(p.x, p.z);
    assert.ok(top > -Infinity, `${p.name} (${p.x}, ${p.z}) is on no piece`);
    assert.ok(Math.abs(top - p.y) <= 0.05, `${p.name} top ${top} vs y ${p.y}`);
  }
});

test("forest respawn: checkpoints are in order along the rail", () => {
  const { segs } = railSegments(RAIL);
  const tOf = (c) => {
    // Nearest rail arc length to the checkpoint.
    let best = { d: Infinity, t: 0 }, acc = 0;
    for (const s of segs) {
      const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2];
      const u = Math.max(0, Math.min(1, ((c.x - s.a[0]) * dx + (c.z - s.a[2]) * dz) / (s.len * s.len)));
      const px = s.a[0] + dx * u, pz = s.a[2] + dz * u;
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < best.d) best = { d, t: acc + u * s.len };
      acc += s.len;
    }
    return best;
  };
  const ts = forest.checkpoints.map(tOf);
  for (let i = 1; i < ts.length; i++) {
    assert.ok(ts[i].t > ts[i - 1].t, `checkpoint ${i + 1} (rail t=${ts[i].t.toFixed(1)}) comes after checkpoint ${i} (t=${ts[i - 1].t.toFixed(1)})`);
  }
});

test("forest respawn: each checkpoint is within its trigger radius of the rail route (a rail walk can light it)", () => {
  // main.js lights a checkpoint when the player is within c.radius (default 3 m, pieces.js) in xz.
  // A player who follows the rail must pass within that radius of every checkpoint.
  const { segs } = railSegments(RAIL);
  const off = forest.checkpoints.map((c, i) => {
    let best = Infinity;
    for (const s of segs) {
      const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2];
      const u = Math.max(0, Math.min(1, ((c.x - s.a[0]) * dx + (c.z - s.a[2]) * dz) / (s.len * s.len)));
      best = Math.min(best, Math.hypot(c.x - (s.a[0] + dx * u), c.z - (s.a[2] + dz * u)));
    }
    return { i: i + 1, d: best, r: c.radius ?? 3 };
  });
  for (const o of off) {
    assert.ok(o.d < o.r, `checkpoint ${o.i} is ${o.d.toFixed(2)} m from the rail route, trigger radius ${o.r} m`);
  }
});

test("forest respawn: standing still at each respawn point for 2 s keeps the player grounded and above the kill plane", () => {
  const world = createWorld({ player: cfg.player, pieces: forest.pieces });
  const starts = [forest.spawn, ...forest.checkpoints];
  for (const [i, s] of starts.entries()) {
    const ctrl = createController(cfg);
    // main.js respawn(): feet 0.05 above the checkpoint, then gravity settles them.
    const pos = { x: s.x, y: s.y + 0.05, z: s.z };
    let minY = Infinity, grounded = false;
    for (let f = 0; f < 2 / FIXED; f++) {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, sprint: false }, FIXED, g);
      grounded = world.move(pos, out.vx, out.vy, out.vz, FIXED).grounded;
      minY = Math.min(minY, pos.y);
    }
    assert.ok(grounded, `start ${i} is grounded after 2 s`);
    assert.ok(minY > forest.killY, `start ${i} min y ${minY.toFixed(3)} is above killY ${forest.killY}`);
    assert.ok(Math.abs(pos.y - s.y) < 0.02, `start ${i} settles at y ${pos.y.toFixed(3)} (expected ${s.y})`);
  }
});
