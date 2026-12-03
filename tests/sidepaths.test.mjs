// T28 gemSidePath checks (src/world/setpieces/sidepaths.js). Pure geometry, no Babylon, no DOM.
// Sweeps the params and checks: the detour is 10-25 m, 2-4 gems lie on the side path (beyond the main path),
// the rail stays on the main path, and a walk route through the openings (in, along the side path past the gems,
// out) stands on walkable floor the whole way. Floor height is read with collision.js groundHeight, the same
// lookup the player uses. Local frame: forward = (sin yaw, cos yaw), right = (cos yaw, -sin yaw).
// Run: node --test tests/sidepaths.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gemSidePath, detourLength, DETOUR_MIN, DETOUR_MAX } from "../src/world/setpieces/sidepaths.js";
import { createWorld } from "../src/world/collision.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));

const CURSORS = [
  { x: 0, y: 0, z: 0, yaw: 0 },
  { x: 5, y: 2, z: -3, yaw: Math.PI / 2 },
  { x: -4, y: -0.5, z: 6, yaw: Math.PI },
];

// Local (s forward, lat right) of a world point, for a cursor.
function local(c, p) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  const ox = p.x - c.x, oz = p.z - c.z;
  return { s: ox * fx + oz * fz, lat: ox * rx + oz * rz };
}
// World point at local (s, lat) for a cursor (height = cursor y).
function world(c, s, lat) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  return { x: c.x + fx * s + rx * lat, y: c.y, z: c.z + fz * s + rz * lat };
}

// Sweep of params. Widths are the clamped values the set piece uses (2-30 m main path).
const LENGTHS = [0, 4, 10, 16, 20, 25, 40];
const SIDE_W = [2, 3, 6];
const HEDGE = [0.6, 1.5, 3];
const OPEN = [2, 3, 5];
const GEMS = [0, 1, 3, 4, 9];
const SIDES = ["left", "right"];
const WIDTHS = [2, 6, 20];

function sweep(fn) {
  let n = 0;
  for (const length of LENGTHS) for (const sideWidth of SIDE_W) for (const hedge of HEDGE)
    for (const opening of OPEN) for (const gems of GEMS) for (const side of SIDES) for (const width of WIDTHS) {
      n++;
      fn({ length, sideWidth, hedge, opening, gems, side, width }, n);
    }
  return n;
}

test("side path: detour is always 10-25 m and has 2-4 gems, for every param in the sweep", () => {
  const n = sweep((params) => {
    const out = gemSidePath(params, { x: 0, y: 0, z: 0, yaw: 0 });
    assert.ok(out.detour >= DETOUR_MIN && out.detour <= DETOUR_MAX, `detour ${out.detour} for ${JSON.stringify(params)}`);
    assert.ok(out.gems.length >= 2 && out.gems.length <= 4, `gems ${out.gems.length} for ${JSON.stringify(params)}`);
  });
  console.log(`# side path: detour and gem count checked for ${n} param sets`);
  assert.equal(DETOUR_MIN, 10);
  assert.equal(DETOUR_MAX, 25);
});

test("side path: the detour value matches detourLength for the main straight (no clamping hides a bad value)", () => {
  for (const sideWidth of SIDE_W) for (const hedge of HEDGE) for (const opening of OPEN) {
    const out = gemSidePath({ length: 16, sideWidth, hedge, opening, gems: 3 }, { x: 0, y: 0, z: 0, yaw: 0 });
    const L = out.rail[1].z;
    const sw = Math.min(6, Math.max(2, sideWidth)), sep = Math.min(3, Math.max(0.6, hedge));
    assert.equal(out.detour, detourLength(L, sep, sw), `detour for sideWidth ${sideWidth}, hedge ${hedge}`);
  }
});

test("side path: gems are requested 0-9 but always 2-4 and sit on the side path, beyond the main path", () => {
  const out = gemSidePath({ length: 16, width: 6, sideWidth: 3, hedge: 1.5, gems: 4, side: "left" }, { x: 0, y: 0, z: 0, yaw: 0 });
  assert.equal(out.gems.length, 4);
  const h = 3;
  for (const g of out.gems) {
    assert.ok(Math.abs(g.x) > h, `gem at x=${g.x} is on the main path`);
    assert.ok(Math.abs(g.x) < h + 1.5 + 3 + 0.01, `gem at x=${g.x} is outside the side path`);
    assert.ok(g.x < 0, "left side: gems at negative x");
    assert.ok(g.z > 1 && g.z < out.rail[1].z - 1, `gem z=${g.z} along the side path`);
  }
  const right = gemSidePath({ length: 16, width: 6, gems: 3, side: "right" }, { x: 0, y: 0, z: 0, yaw: 0 });
  for (const g of right.gems) assert.ok(g.x > 3, "right side: gems at positive x");
  const few = gemSidePath({ gems: 0 }, { x: 0, y: 0, z: 0, yaw: 0 });
  assert.equal(few.gems.length, 2, "gems 0 clamps to 2");
  const many = gemSidePath({ gems: 9 }, { x: 0, y: 0, z: 0, yaw: 0 });
  assert.equal(many.gems.length, 4, "gems 9 clamps to 4");
});

test("side path: the rail stays on the main path (straight, centre line, never on the side path)", () => {
  sweep((params) => {
    const out = gemSidePath(params, { x: 0, y: 0, z: 0, yaw: 0 });
    assert.equal(out.rail.length, 2, "rail is the two ends of the main straight");
    assert.equal(out.rail[0].x, 0);
    assert.equal(out.rail[1].x, 0, "rail end on the centre line");
    assert.equal(out.rail[0].z, 0);
    assert.ok(out.rail[1].z >= 0 && out.rail[1].z <= 40, `rail length ${out.rail[1].z}`);
    assert.equal(out.exit.z, out.rail[1].z, "the exit is at the far end of the main straight");
  });
});

test("side path: the route in, along the side past the gems, and back out stands on floor at every step", () => {
  // Route per cursor: main path -> opening near the start -> side path centre (past the gems) -> opening near
  // the end -> main path. Every 0.1 m is checked with collision.js groundHeight (the player's own floor lookup).
  let checked = 0;
  for (const c of CURSORS) for (const length of [0, 4, 16, 25, 40]) for (const sideWidth of [2, 6]) for (const side of SIDES) for (const opening of [2, 5]) {
    const params = { length, sideWidth, opening, side, gems: 3, width: 6, hedge: 1.5 };
    const out = gemSidePath(params, c);
    const world2 = createWorld({ player: cfg.player, pieces: out.pieces });
    const top = c.y;
    const L = local(c, out.rail[1]).s; // main straight length (clamped by the set piece)
    const sideSign = side === "right" ? 1 : -1;
    const h = 3, sep = 1.5, sw = sideWidth;
    const op = opening;
    const sMid = 1 + op / 2, sEnd = L - 1 - op / 2;
    const latMid = sideSign * (h + sep + sw / 2);
    const way = [[0.5, 0], [sMid, 0], [sMid, latMid], [sEnd, latMid], [sEnd, 0], [L - 0.5, 0]];
    for (let i = 0; i + 1 < way.length; i++) {
      const [s0, l0] = way[i], [s1, l1] = way[i + 1];
      const steps = Math.max(1, Math.round(Math.hypot(s1 - s0, l1 - l0) / 0.1));
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const p = world(c, s0 + (s1 - s0) * f, l0 + (l1 - l0) * f);
        const g = world2.groundHeight(p.x, p.z, top);
        assert.ok(Math.abs(g - top) < 1e-6, `no floor at s=${(s0 + (s1 - s0) * f).toFixed(2)} lat=${(l0 + (l1 - l0) * f).toFixed(2)} (height ${g}) for ${JSON.stringify(params)} cursor yaw ${c.yaw}`);
        checked++;
      }
    }
  }
  console.log(`# side path: walk route checked at ${checked} floor samples`);
});

test("side path: the cursor in local frame reports the gems on the side path (checked with three cursors)", () => {
  for (const c of CURSORS) {
    const out = gemSidePath({ length: 16, width: 6, sideWidth: 3, hedge: 1.5, gems: 3, side: "left" }, c);
    for (const g of out.gems) {
      const q = local(c, g);
      assert.ok(Math.abs(q.lat) > 3, `gem lat ${q.lat} is on the side path (cursor yaw ${c.yaw})`);
      assert.ok(q.lat < 0, "left side");
      assert.ok(q.s > 1 && q.s < 15, `gem s ${q.s}`);
    }
    for (const p of out.rail) {
      const q = local(c, p);
      assert.ok(Math.abs(q.lat) < 1e-6, `rail point lat ${q.lat} on the centre line`);
    }
  }
});
