// T144: the Syrup Spiral Slide meets the cake with no gap (src/world/dessert/hubPlan.js SLIDE_JOIN: the canopy deck and the bank against the
// drum; hubGeo.js slideJoins draws them). Before, the chute ran 0.15 - 0.83 m off the drum wall (a 12-gon round a round chute) and its top
// began 0.83 m past the Tier 2 rim: a slot to see the sky / the floor through and to fall into at the canopy.
//   - the top: from the Tier 2 rim out to the chute (round the canopy, between its posts) every point is drawn at the Tier 2 top and walkable;
//   - along the chute: between the drum and the chute's inner edge the bank is drawn (its top SLIDE_JOIN.bankTop over the chute) and solid,
//     closed from above and from below; the chute itself, the ride and the T134d down-only rule are unchanged;
//   - a fall from the rim anywhere along the slide lands on something (never through, never stuck inside); the bank is no way up.
// Run: node --test tests/dessert-hub-slide.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleHub, polar, atSlideTop, polyEdgeDist, tierEdgeR, SLIDE_JOIN } from "../src/world/dessert/hubPlan.js";
import { slidePath, slideSlip } from "../src/logic/hubRides.js";
import { createWorld } from "../src/world/collision.js";
import { createController, step } from "../src/logic/controller.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const cfg = read("../src/config.json");
const stage = assembleHub(read("../public/stages/candy.json"));
const hub = stage.hub, S = hub.slide, T2 = hub.tiers[2];
const DT = 1 / 60, PR = cfg.player.radius;
const newWorld = () => createWorld({ player: cfg.player, pieces: stage.pieces, movers: [hub.lift.mover] });
const rIn = S.r - S.w / 2;
const bearingOf = (x, z) => (Math.atan2(z, x) * 180) / Math.PI;

// the drawn triangles near the slide (static + glaze: the deck, the bank, the chute, the drum, the frosting), for vertical rays
let tris = null;
async function slideTris() {
  if (tris) return tris;
  await loadMikoyEnv();
  const { hubGeometry } = await import("../src/world/dessert/hubGeo.js");
  const g = hubGeometry(hub);
  tris = [];
  for (const geo of [g.static, g.glaze, g.sponge]) {
    for (let t = 0; t < geo.indices.length; t += 3) {
      const V = [0, 1, 2].map((k) => { const i = geo.indices[t + k]; return [geo.positions[i * 3], geo.positions[i * 3 + 1], geo.positions[i * 3 + 2]]; });
      const r = Math.max(...V.map((v) => Math.hypot(v[0], v[2]))), rmin = Math.min(...V.map((v) => Math.hypot(v[0], v[2])));
      if (r < 17 || rmin > 23) continue;
      const i0 = geo.indices[t];
      tris.push({ V, ny: geo.normals[i0 * 3 + 1] });
    }
  }
  tris.geo = g;
  return tris;
}
// every crossing of the vertical line (x, z): [{ y, ny }]
function crossings(T, x, z) {
  const out = [];
  for (const { V, ny } of T) {
    const [a, b, c] = V, d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) continue;
    out.push({ y: a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, ny });
  }
  return out.sort((p, q) => q.y - p.y);
}

test("T144 slide top: from the Tier 2 rim out to the chute (round the canopy, between its posts) every point is drawn at the top and walkable", async () => {
  const T = await slideTris(), w = newWorld(), D = S.deck;
  assert.ok(D.b0 <= S.b0 - 3 && D.b1 >= S.b0 + 1.9, `deck ${D.b0}..${D.b1}`);
  let n = 0;
  for (let b = D.b0 + 0.1; b <= D.b1 - 0.05; b += 0.25) {
    const rw = tierEdgeR(T2, b);
    for (let r = rw - 0.3; r <= rIn - 0.03; r += 0.05) {
      const p = polar(r, b);
      if (S.canopyPosts.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 0.02)) continue;
      const top = crossings(T, p.x, p.z).find((c) => c.y < T2.top + 0.5);
      assert.ok(top && top.ny > 0.9 && Math.abs(top.y - T2.top) <= 0.03, `bearing ${b.toFixed(2)} r ${r.toFixed(2)}: drawn top ${top ? top.y.toFixed(3) : "none"}`);
      const g = w.groundHeight(p.x, p.z, T2.top + 0.02);
      assert.ok(Math.abs(g - T2.top) <= 0.03, `bearing ${b.toFixed(2)} r ${r.toFixed(2)}: she stands at ${g}`);
      n++;
    }
  }
  assert.ok(n > 300, `${n} samples`);
  // the old slot: 0.83 m wide at the canopy's bearing (the drum's face middle); now the deck reaches from under the rim to the chute
  assert.ok(rIn - tierEdgeR(T2, S.b0) > 0.8);
  // the canopy posts stand on the deck (their foot just into it), inside it, solid
  for (const q of S.canopyPosts) {
    const r = Math.hypot(q.x, q.z), b = bearingOf(q.x, q.z);
    assert.ok(r - q.r > tierEdgeR(T2, b) && r + q.r < rIn && b > D.b0 && b < D.b1, `post at r ${r.toFixed(2)} bearing ${b.toFixed(2)}`);
    assert.ok(stage.pieces.some((p) => p.tag === "canopy-post" && Math.hypot(p.x - q.x, p.z - q.z) < 1e-9 && Math.abs(p.y - p.h / 2 - T2.top) < 1e-9));
  }
  // the button still shows on the deck in front of the canopy; the ride's way in is clear of the posts (the T133 slide test checks all colliders)
  const front = polar((tierEdgeR(T2, S.b0) + rIn) / 2, S.b0);
  assert.ok(atSlideTop(hub, { x: front.x, y: T2.top, z: front.z }));
  for (let t = 0; t <= 0.6; t += DT) { const p = slidePath(S, t); for (const q of S.canopyPosts) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > q.r + 0.3); }
});

test("T144 bank: from the drum to the chute along its whole length the bank is drawn (its top over the chute) and solid; no slot to see through from above or below", async () => {
  const T = await slideTris(), w = newWorld(), B = S.bank;
  assert.equal(B.b0, S.deck.b1); assert.equal(B.b1, S.b1 + S.runout); assert.equal(B.top, SLIDE_JOIN.bankTop);
  let n = 0;
  for (let b = B.b0 + 0.05; b < B.b1 - 0.05; b += 0.37) {
    const rw = tierEdgeR(T2, b), y = S.yAt(b);
    for (let r = rw + 0.02; r <= rIn - 0.02; r += 0.07) {
      const p = polar(r, b), cr = crossings(T, p.x, p.z).filter((c) => c.y < y + 1.5);
      // from above: the first face is the bank's top, SLIDE_JOIN.bankTop over the chute
      assert.ok(cr.length && cr[0].ny > 0.9 && Math.abs(cr[0].y - (y + B.top)) < 0.02, `bearing ${b.toFixed(2)} r ${r.toFixed(2)}: from above ${cr.length ? cr[0].y.toFixed(3) : "nothing"} (bank top ${(y + B.top).toFixed(3)})`);
      // from below: the bank's underside (looking down) before anything above it
      const under = cr.filter((c) => c.y < cr[0].y - 1e-6);
      assert.ok(under.length && under[0].ny < -0.9 && Math.abs(under[0].y - (y - 0.15)) < 0.02, `bearing ${b.toFixed(2)} r ${r.toFixed(2)}: from below ${under.length ? under[0].y.toFixed(3) : "open"}`);
      // and in collision: she stands on it (the walk-on top, or a bank box under it) and never more than 4.5 cm over it (the uphill box's top
      // holds her her radius past its end; hubPlan.js SLIDE_JOIN), but within her radius of the Tier 2 rim, which holds her as every edge does
      const g = w.groundHeight(p.x, p.z, y + B.top + 0.05);
      assert.ok(g >= y + B.top - 0.2 && (g <= y + B.top + 0.045 || (g === T2.top && r - rw < PR + 0.01)), `bearing ${b.toFixed(2)} r ${r.toFixed(2)}: ground ${g} under the bank top ${(y + B.top).toFixed(3)}`);
      n++;
    }
  }
  assert.ok(n > 500, `${n} samples`);
  // the bank's chute-side face: from the chute's underside up to the bank top at the chute's inner edge (the inner lip of the chute)
  const sideFaces = T.filter(({ V, ny }) => Math.abs(ny) < 1e-6 && V.every((v) => Math.abs(Math.hypot(v[0], v[2]) - rIn) < 1e-6));
  assert.ok(sideFaces.length >= 2 * 50, `${sideFaces.length} chute-side faces`);
  // and the chute's own surface (the T134d walk-on chute) is unchanged: the bank boxes keep her in the chute like the old rail
  for (let b = B.b0 + 1; b < S.trough.to; b += 2) {
    const p = polar(S.r - 0.4, b), y = S.yAt(b);
    assert.ok(Math.abs(w.groundHeight(p.x, p.z, y + 0.1) - y) < 0.12, `chute at bearing ${b}`);
    assert.ok(slideSlip(S, { x: p.x, y: y + 0.02, z: p.z }, 4), "still slippery");
  }
  const boxes = stage.pieces.filter((p) => p.tag === "slide-bank");
  for (const q of boxes) { const b = bearingOf(q.x, q.z), y = S.yAt(Math.min(B.b1, b + 0.5)); assert.ok(q.y + q.h / 2 - y > 0.15 + 0.05, `a bank box at bearing ${b.toFixed(1)} is a step (${(q.y + q.h / 2 - y).toFixed(2)} m over the chute)`); }
});

test("T144 a fall from the Tier 2 rim anywhere along the slide lands on the deck, the bank, the chute or Tier 1: never through, never stuck", () => {
  const w = newWorld();
  for (let b = S.b0 - 3; b <= 95; b += 4) {
    const ctrl = createController(cfg), out0 = polar(1, b), a = polar(tierEdgeR(T2, b) - 0.6, b);
    const pos = { x: a.x, y: T2.top + 0.02, z: a.z };
    let maxPen = 0;
    for (let i = 0; i < 60 * 6; i++) {
      const grounded = w.groundedAt(pos), push = grounded ? slideSlip(S, pos, cfg.player.walkSpeed) : null;
      const out = step(ctrl, { moveX: i < 60 ? out0.x : 0, moveY: i < 60 ? out0.z : 0, jumpPressed: false, jumpHeld: false, sprint: false }, DT, grounded, null, push);
      w.move(pos, out.vx, out.vy, out.vz, DT);
      assert.ok(pos.y > stage.killY, `bearing ${b}: fell through at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
      // never inside a bank box / the drum (her centre out of every solid's footprint at her feet height)
      for (const p of stage.pieces) {
        if (p.type !== "obox" || !(p.tag === "slide-bank" || p.tag === "tier2")) continue;
        if (!(pos.y + 0.05 > p.y - p.h / 2 && pos.y + 0.05 < p.y + p.h / 2)) continue;
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = pos.x - p.x, dz = pos.z - p.z, lx = Math.abs(dx * c - dz * s) - p.w / 2, lz = Math.abs(dx * s + dz * c) - p.d / 2;
        if (lx < 0 && lz < 0) maxPen = Math.max(maxPen, Math.min(-lx, -lz));
      }
    }
    assert.ok(maxPen < 0.05, `bearing ${b}: her centre ${maxPen.toFixed(2)} m inside a solid`);
    assert.ok(w.groundedAt(pos), `bearing ${b}: still falling at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
  }
});

test("T144 the bank is no way up: from the run-out, jumping onto the bank and pushing uphill along it never climbs past the drum corner above", () => {
  const w = newWorld();
  for (const jumpEvery of [97, 40]) {
    const ctrl = createController(cfg), e = polar(tierEdgeR(T2, S.b1 + 2) + 0.4, S.b1 + 2);
    const pos = { x: e.x, y: S.yAt(S.b1 + 2) + S.bank.top + 0.02, z: e.z };
    let maxY = -Infinity;
    for (let i = 0; i < 60 * 30; i++) {
      const b = bearingOf(pos.x, pos.z), tx = Math.sin((b * Math.PI) / 180), tz = -Math.cos((b * Math.PI) / 180), r = Math.hypot(pos.x, pos.z);
      const inward = r > tierEdgeR(T2, b) + 0.4 ? -0.35 : 0; // hug the drum (the bank's widest line)
      const grounded = w.groundedAt(pos), push = grounded ? slideSlip(S, pos, cfg.player.walkSpeed) : null, dir = polar(1, b);
      const mx = tx + dir.x * inward, mz = tz + dir.z * inward, ml = Math.hypot(mx, mz);
      const out = step(ctrl, { moveX: mx / ml, moveY: mz / ml, jumpPressed: i % jumpEvery === 0, jumpHeld: i % jumpEvery < 8, sprint: false }, DT, grounded, null, push);
      w.move(pos, out.vx, out.vy, out.vz, DT);
      if (grounded) maxY = Math.max(maxY, pos.y);
      assert.ok(pos.y > stage.killY);
    }
    // the corner above the run-out is at bearing 75 (chute y there): she never stands higher than the bank's top just past it
    const corner = 75, cap = S.yAt(corner - 6) + S.bank.top + 0.05;
    assert.ok(maxY < cap, `jumps every ${jumpEvery} frames: she stood at ${maxY.toFixed(2)} m (the bank past the corner is ${cap.toFixed(2)} m)`);
    assert.ok(maxY < T2.top - 6, "nowhere near Tier 2");
  }
});
