// T166 (owner 2026-12-30: Magic Puppupping stays a villain, he escapes and flies away): the escape scene's pure timeline
// (src/logic/puppuppingEscape.js) on the real castle stage (public/stages/candy-castle.json), with the castle's spire top (castlePlan.js
// castleSpireTop) and the replay point (castleReplaySpot / nearCastleReplay).
// Checks: the lengths (4-6 s each part), the order and times of the moments, his path in the theatre (wrapped -> free -> laugh -> float ->
// zoom up to the ceiling, gone after the poof), the camera (eased from the fight camera, inside the hall, under the ceiling, from the audience
// side, him on the 844 x 390 screen until he is gone), outside (he pops out over the spire's tip, clear of the castle, flies away getting
// small, on screen all the way, the twinkle where he vanishes, within the camera's far plane), the skip rule (not before 1 s), robustness.
// Run: node --test tests/puppupping-escape.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ESCAPE, escapeInsideAt, escapeOutsideAt, escapeEvents, escapeLength, canSkipEscape, escapeVanishPoint } from "../src/logic/puppuppingEscape.js";
import { PUPP } from "../src/logic/puppuppingBoss.js";
import { PUPP_CAMERA } from "../src/logic/camera.js";
import { castleSpireTop, castleReplaySpot, nearCastleReplay } from "../src/world/dessert/castlePlan.js";
import { castleGeometry } from "../src/world/dessert/castleGeo.js";

const json = JSON.parse(readFileSync(new URL("../public/stages/candy-castle.json", import.meta.url), "utf8")), L = json.castle, A = json.arena;
const ASPECT = 844 / 390, DT = 1 / 60;
const ctxFor = (koy, from = null) => ({ her: { x: A.home.x, z: A.home.z, heading: Math.PI }, koy, groundY: A.groundY, ceiling: L.hall.h, bounds: PUPP_CAMERA.bounds, from });
const top = castleSpireTop(L);

// screen position (-1..1 both ways) of q for a camera at c looking at l (vertical fov in degrees), or null behind it
function project(c, l, q, fovDeg) {
  let fx = l.x - c.x, fy = l.y - c.y, fz = l.z - c.z; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const dx = q.x - c.x, dy = q.y - c.y, dz = q.z - c.z, depth = dx * fx + dy * fy + dz * fz;
  if (depth <= 0.1) return null;
  const t = Math.tan((fovDeg * Math.PI) / 360);
  return { x: (dx * rx + dz * rz) / depth / (t * ASPECT), y: (dx * ux + dy * uy + dz * uz) / depth / t, depth };
}
const onScreen = (c, l, q, fov, m = 1) => { const p = project(c, l, q, fov); return !!p && Math.abs(p.x) <= m && Math.abs(p.y) <= m; };

test("lengths: the theatre part and the outside part each 4-6 s; a tap may skip only after 1 s", () => {
  const n = escapeLength();
  assert.ok(n.inside >= 4 && n.inside <= 6, `inside ${n.inside}`);
  assert.ok(n.outside >= 4 && n.outside <= 6, `outside ${n.outside}`);
  assert.ok(n.fade > 0.2 && n.fade < 1);
  assert.ok(Math.abs(n.total - (n.inside + n.outside + 2 * n.fade)) < 1e-9);
  assert.equal(ESCAPE.skipAfter, 1);
  for (const t of [0, 0.2, 0.5, 0.99]) assert.equal(canSkipEscape(t), false, `no skip at ${t}`);
  for (const t of [1, 1.5, 9]) assert.equal(canSkipEscape(t), true);
  assert.equal(canSkipEscape(NaN), false);
});

test("the moments in order: inside shake, giggle, rise, giggle, zoom, poof, end; outside pop, giggle, away, twinkle, end (each once)", () => {
  const ctx = ctxFor({ x: 0.5, z: -3 });
  const collect = (part, end, c) => { const ev = []; for (let t = 0; t < end + 0.5; t += DT) ev.push(...escapeEvents(part, t, t + DT, c)); return ev; };
  const inside = collect("inside", ESCAPE.inside.end, ctx), outside = collect("outside", ESCAPE.outside.end, { top });
  assert.deepEqual(inside.map((e) => e.type), ["shake", "giggle", "rise", "giggle", "zoom", "poof", "end"]);
  assert.deepEqual(outside.map((e) => e.type), ["pop", "giggle", "away", "twinkle", "end"]);
  assert.ok(ESCAPE.inside.shake < 1.0 + 1e-9 && ESCAPE.inside.laugh <= 1.2, "the strings come off and he laughs within about a second");
  const shake = inside.find((e) => e.type === "shake"), poof = inside.find((e) => e.type === "poof");
  assert.ok(Math.hypot(shake.x - A.home.x, shake.z - A.home.z) < 1e-9 && Math.abs(shake.y - A.groundY) < 1e-9, "the strings burst off where he stands");
  assert.ok(Math.abs(poof.y - (L.hall.h - ESCAPE.inside.ceilingGap)) < 1e-9, "the poof under the ceiling");
  const pop = outside.find((e) => e.type === "pop"), tw = outside.find((e) => e.type === "twinkle"), v = escapeVanishPoint(top);
  assert.ok(pop.y > top.y && Math.hypot(pop.x - top.x, pop.z - top.z) < 1e-9, "he pops out over the spire's tip");
  assert.ok(Math.hypot(tw.x - v.x, tw.z - v.z) < 1e-9, "the twinkle where he vanishes");
  for (const e of inside.concat(outside)) for (const k of ["x", "y", "z"]) assert.ok(Number.isFinite(e[k]));
});

test("in the theatre: wrapped -> shakes the strings off -> laughs facing Koy -> floats up -> zooms up to the ceiling, twirling -> gone", () => {
  const koy = { x: 1.5, z: -2.5 }, ctx = ctxFor(koy), I = ESCAPE.inside;
  const at = (t) => escapeInsideAt(t, ctx).her;
  assert.deepEqual([at(0).pose, at(0).tangle, at(0).show, at(0).y], ["tangled", 1, true, A.groundY]);
  assert.equal(at(I.shake + I.shakeTime + 0.01).tangle, 0, "the strings are off");
  assert.ok(at(I.shake + 0.1).tangle > 0 && at(I.shake + 0.1).tangle < 1, "they fly off over a short time");
  assert.equal(at(1.2).pose, "idle"); assert.equal(at(1.2).anim, "laugh");
  const want = Math.atan2(koy.x - A.home.x, koy.z - A.home.z), h = at(1.8).heading;
  assert.ok(Math.abs(Math.atan2(Math.sin(h - want), Math.cos(h - want))) < 1e-6, "he faces Koy while he laughs");
  assert.equal(at(I.laugh + PUPP.laughTime + 0.02).anim, "", "a gap before the second laugh (the poser starts it again)");
  assert.equal(at(I.rise + 0.1).pose, "float"); assert.equal(at(I.laugh2 + 0.3).anim, "laugh");
  let prevY = -Infinity, turned = 0, prevH = at(I.zoom).heading;
  for (let t = 0; t < I.zoomEnd; t += DT) {
    const s = at(t);
    assert.ok(s.y >= prevY - 1e-9, `he never sinks (t ${t.toFixed(2)})`); prevY = s.y;
    assert.ok(s.y <= L.hall.h - I.ceilingGap + 1e-9, "never through the ceiling while shown");
    if (t > I.zoom) { turned += Math.abs(Math.atan2(Math.sin(s.heading - prevH), Math.cos(s.heading - prevH))); prevH = s.heading; }
    assert.equal(s.trail, t >= I.zoom, "the sparkle trail only while he zooms");
  }
  assert.ok(Math.abs(at(I.riseEnd).y - (A.groundY + I.riseY)) < 1e-9, "floats riseY m off the stage");
  assert.ok(at(I.zoomEnd - 0.02).y > L.hall.h - 1.5, "nearly at the ceiling at the end of the zoom");
  assert.ok(turned > Math.PI * 2, `he twirls as he zooms (${turned.toFixed(2)} rad)`);
  assert.equal(at(I.zoomEnd + 0.01).show, false, "gone after the poof");
  assert.ok(escapeInsideAt(I.end, ctx).done && !escapeInsideAt(I.end - 0.01, ctx).done);
});

test("the theatre camera: starts exactly at the fight camera, eases to him from the audience side, inside the hall and under the ceiling; he is on screen until the poof", () => {
  const from = { position: { x: -2, y: 4.6, z: -10 }, lookAt: { x: 0, y: 1.4, z: 1 }, fov: 52 }, I = ESCAPE.inside, B = PUPP_CAMERA.bounds;
  for (const koy of [{ x: 0, z: -4.5 }, { x: 5.5, z: 1 }, { x: -6, z: 4 }, { x: 0.3, z: 7 }, { x: A.home.x, z: A.home.z + 0.2 }]) { // in front, to the sides, behind him, on him
    const ctx = ctxFor(koy, from);
    const c0 = escapeInsideAt(0, ctx).camera;
    assert.deepEqual([c0.position, c0.lookAt, c0.fov], [from.position, from.lookAt, from.fov], "t 0 = the fight camera (no jump)");
    let seen = 0, n = 0, prev = c0;
    for (let t = DT; t <= I.end + 1e-9; t += DT) {
      const v = escapeInsideAt(t, ctx), C = v.camera;
      assert.ok(C.position.x >= B.x0 - 1e-9 && C.position.x <= B.x1 + 1e-9 && C.position.z >= B.z0 - 1e-9 && C.position.z <= B.z1 + 1e-9, `inside the hall (${JSON.stringify(C.position)})`);
      assert.ok(C.position.y < L.hall.h - 1 && C.position.y > A.groundY + 1, `under the ceiling, over the stage (${C.position.y})`);
      assert.ok(Math.hypot(C.position.x - prev.position.x, C.position.y - prev.position.y, C.position.z - prev.position.z) < 0.5, "smooth (no cut)");
      prev = C;
      if (t >= I.camEase && v.her.show) {
        n++;
        const H = v.her;
        if (onScreen(C.position, C.lookAt, { x: H.x, y: H.y + 0.1, z: H.z }, C.fov) && onScreen(C.position, C.lookAt, { x: H.x, y: H.y + PUPP.bodyHeight, z: H.z }, C.fov)) seen++;
      }
    }
    assert.ok(n > 100 && seen / n >= 0.97, `he (feet and head) is on screen ${seen} / ${n} (Koy at ${JSON.stringify(koy)})`);
    for (let t = 0; t <= I.end; t += 0.1) { const C = escapeInsideAt(t, ctx).camera.position; assert.ok(Math.hypot(C.x - koy.x, C.y - (A.groundY + 0.6), C.z - koy.z) > 1.8, `Koy never against the lens (Koy at ${JSON.stringify(koy)}, t ${t.toFixed(1)})`); }
    const C1 = escapeInsideAt(I.camEase + 0.5, ctx).camera;
    assert.ok(C1.position.z < A.home.z - 2, `from the audience side (camera z ${C1.position.z.toFixed(2)})`);
    assert.ok(escapeInsideAt(I.zoomEnd - 0.05, ctx).camera.lookAt.y > escapeInsideAt(I.rise, ctx).camera.lookAt.y + 5, "the view looks up after him");
  }
});

test("outside: he pops out over the spire's tip (clear of the castle), laughs facing the camera, flies away getting small, on screen all the way; the twinkle where he vanishes", () => {
  const O = ESCAPE.outside, g = castleGeometry(L);
  let maxY = -Infinity;
  for (let i = 1; i < g.out.positions.length; i += 3) maxY = Math.max(maxY, g.out.positions[i]);
  assert.ok(Math.abs(top.y - maxY) < 0.25, `the spire's tip is the castle's top (${top.y} vs the geometry's ${maxY.toFixed(2)})`);
  const at = (t) => escapeOutsideAt(t, { top });
  let near = Infinity; // the camera stays well clear of the castle (no tower roof against the lens)
  for (let t = 0; t <= O.end; t += 0.5) { const C = at(t).camera.position; for (let i = 0; i < g.out.positions.length; i += 3) near = Math.min(near, Math.hypot(g.out.positions[i] - C.x, g.out.positions[i + 1] - C.y, g.out.positions[i + 2] - C.z)); }
  assert.ok(near > 10, `the outside camera ${near.toFixed(1)} m from the nearest castle vertex`);
  assert.equal(at(O.pop - 0.01).her.show, false);
  const p = at(O.pop + 0.01).her;
  assert.ok(p.show && p.y > maxY + 0.5, "he appears over everything");
  assert.ok(p.scale < at(O.pop + O.popTime + 0.01).her.scale, "a pop-in");
  const hv = at(1.2), toCam = Math.atan2(hv.camera.position.x - hv.her.x, hv.camera.position.z - hv.her.z);
  assert.ok(Math.abs(Math.atan2(Math.sin(hv.her.heading - toCam), Math.cos(hv.her.heading - toCam))) < 1e-6 && hv.her.anim === "laugh", "laughs facing the camera");
  let sizeStart = 0, sizeEnd = 0, seen = 0, n = 0, prev = null;
  for (let t = O.pop + 0.05; t < O.twinkle; t += DT) {
    const v = at(t), C = v.camera, H = v.her, pr = project(C.position, C.lookAt, { x: H.x, y: H.y + 1, z: H.z }, C.fov);
    n++; if (pr && Math.abs(pr.x) <= 0.92 && Math.abs(pr.y) <= 0.92) seen++;
    const size = (H.scale * PUPP.bodyHeight) / (pr ? pr.depth : 1e9);
    if (!sizeStart && t >= O.pop + O.popTime) sizeStart = size; // (after the pop-in)
    sizeEnd = size;
    if (prev && t > O.away + 0.05) assert.ok(Math.hypot(H.x - prev.x, H.y - prev.y, H.z - prev.z) > 0, "flying");
    prev = H;
  }
  assert.equal(seen, n, `he is on screen all the way (${seen} / ${n})`);
  assert.ok(sizeEnd < sizeStart * 0.3, `he gets small (${(sizeEnd / sizeStart).toFixed(3)} of his size at the pop)`);
  const v = escapeVanishPoint(top), C = at(O.twinkle).camera;
  assert.ok(Math.hypot(v.x - C.position.x, v.y - C.position.y, v.z - C.position.z) < 190, "the vanish point inside the camera's far plane (200 m)");
  assert.ok(onScreen(C.position, C.lookAt, v, C.fov, 0.9), "the twinkle on screen");
  let kMax = 0;
  for (let t = 0; t <= O.end; t += DT) { const T = at(t).twinkle; if (t < O.twinkle) assert.equal(T.on, false); kMax = Math.max(kMax, T.k); }
  assert.ok(kMax > 0.95, `the twinkle flashes (${kMax})`);
  assert.equal(at(O.twinkle + 0.01).her.show, false, "he is gone at the twinkle");
  assert.equal(at(O.end).twinkle.on, false);
  assert.ok(at(O.end).done && !at(O.end - 0.01).done);
});

test("robust: bad times and a missing Koy give finite views; the same input gives the same view", () => {
  for (const t of [NaN, -1, undefined, 1e9]) {
    for (const v of [escapeInsideAt(t, ctxFor(null)), escapeOutsideAt(t, { top })]) {
      for (const q of [v.her, v.camera.position, v.camera.lookAt]) for (const k of ["x", "y", "z"]) assert.ok(Number.isFinite(q[k]), `${t}: ${k}`);
    }
  }
  assert.deepEqual(escapeInsideAt(2.7, ctxFor({ x: 1, z: -3 })), escapeInsideAt(2.7, ctxFor({ x: 1, z: -3 })));
});

test("the replay point: the stage's middle, on its floor; near it = within its range on the stage floor", () => {
  const s = castleReplaySpot(L);
  assert.deepEqual([s.x, s.z, s.y], [A.stage.x, A.stage.z, A.groundY]);
  assert.ok(s.r >= 1.2 && s.r <= 2.5);
  assert.equal(nearCastleReplay(L, { x: 0.5, y: A.groundY, z: -0.6 }), true);
  assert.equal(nearCastleReplay(L, { x: 0, y: A.groundY, z: -4.5 }), false, "the spot Koy is put after the outro is not in range");
  assert.equal(nearCastleReplay(L, { x: 0, y: A.groundY + 2, z: 0 }), false, "not in the air");
  assert.equal(nearCastleReplay(L, null), false);
});
