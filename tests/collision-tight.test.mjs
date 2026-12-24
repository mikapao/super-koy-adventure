// T137c: the opt-in `tight: true` footprint (src/world/collision.js). A tight platform / box / obox / disc holds her only while her CENTRE
// is within 0.12 m of its drawn edge; every piece without the option keeps the old rule (a catch of r = 0.35 m, a mover's top 0.6 m).
// Run: node --test tests/collision-tight.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createWorld } from "../src/world/collision.js";

const cfg = JSON.parse(readFileSync(new URL("../src/config.json", import.meta.url), "utf8"));
const P = cfg.player;
const GRACE = 0.12;
const mk = (tight) => ({
  player: P,
  pieces: [
    { type: "disc", x: 0, z: 0, y: -0.5, h: 1, r: 2, barrier: true, ...(tight ? { tight } : {}) },
    { type: "obox", x: 20, z: 0, y: -0.5, h: 1, w: 4, d: 4, yaw: 0, barrier: true, ...(tight ? { tight } : {}) },
    { type: "box", x: 40, z: 0, y: -0.5, h: 1, w: 4, d: 4, ...(tight ? { tight } : {}) },
  ],
  movers: [{ from: { x: 60, y: 0, z: 0 }, to: { x: 60, y: 0, z: 0 }, w: 4, h: 0.5, d: 4, period: 6, pause: 0.8, phase: 0, yaw: 0, ...(tight ? { tight } : {}) }],
});
// distance of the centre past the edge along +x for each shape (feet standing on the top, y 0)
const edges = { disc: 2, obox: 22, box: 42, mover: 62 };
const stands = (w, edge, d) => { const pos = { x: edge + d, y: 0, z: 0 }; w.update(0, null); return w.groundedAt(pos); };

test("tight: the centre must be over the drawn shape (+ 0.12 m): disc, obox, box and moving platform", () => {
  const w = createWorld(mk(true));
  for (const [k, e] of Object.entries(edges)) {
    assert.ok(stands(w, e, -0.5), `${k}: centre well inside`);
    assert.ok(stands(w, e, 0.0), `${k}: centre at the edge`);
    assert.ok(stands(w, e, GRACE - 0.01), `${k}: centre within the grace`);
    assert.ok(!stands(w, e, GRACE + 0.02), `${k}: centre past the grace falls`);
    assert.ok(!stands(w, e, P.radius + 0.1), `${k}: no invisible rim of body radius`);
  }
});

test("tight: walking off the edge drops her once the centre is past it (move), a standing half-over is held", () => {
  const w = createWorld(mk(true));
  w.update(0, null);
  const pos = { x: 1.9, y: 0, z: 0 };
  for (let i = 0; i < 30; i++) w.move(pos, 0.5, 0, 0, 1 / 60); // creeps +x to ~2.4
  assert.ok(pos.x > 2.0 + GRACE || pos.y === 0);
  const hang = { x: 2.05, y: 0, z: 0 }; // half her body over the edge
  assert.ok(w.move(hang, 0, -1, 0, 1 / 60).grounded, "centre 0.05 m past the edge: still held");
  const off = { x: 2.3, y: 0, z: 0 };
  assert.ok(!w.move(off, 0, -1, 0, 1 / 60).grounded && off.y < 0, "centre 0.3 m past the edge: drops");
});

test("without the option the old rule holds: a catch of the body radius (0.6 m for a platform's top)", () => {
  const w = createWorld(mk(false));
  const r = P.radius;
  assert.ok(stands(w, edges.disc, r - 0.02) && !stands(w, edges.disc, r + 0.02), "disc r");
  assert.ok(stands(w, edges.obox, r - 0.02) && !stands(w, edges.obox, r + 0.02), "obox r");
  assert.ok(stands(w, edges.box, r - 0.02) && !stands(w, edges.box, r + 0.02), "box r");
  assert.ok(stands(w, edges.mover, r + 0.25 - 0.02) && !stands(w, edges.mover, r + 0.25 + 0.02), "platform r + 0.25");
});

test("tight: false is the same as no option", () => {
  const a = createWorld(mk(false)), b = createWorld({ ...mk(false), pieces: mk(false).pieces.map((p) => ({ ...p, tight: false })) });
  for (let d = -1; d <= 1; d += 0.01) for (const e of Object.values(edges)) assert.equal(stands(a, e, d), stands(b, e, d));
});

test("a tight platform carries her while her centre is within the grace, not past it", () => {
  const spec = mk(true);
  spec.movers[0] = { from: { x: 60, y: 0, z: 0 }, to: { x: 64, y: 0, z: 0 }, w: 4, h: 0.5, d: 4, period: 4, pause: 0, phase: 0, yaw: 0, tight: true };
  const w = createWorld(spec);
  w.update(0, null);
  const pos = { x: 62.05, y: 0, z: 0 };
  const x0 = pos.x;
  w.update(0.5, pos);
  assert.ok(pos.x > x0 + 0.1, "carried");
  const out = { x: 64.5, y: 0, z: 0 };
  w.update(0.6, out);
  assert.equal(out.x, 64.5, "not carried");
});

test("no existing stage uses the option except Spokes 1-5 (every other stage behaves as before)", () => {
  const dir = new URL("../public/stages/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const st = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
    const n = [...(st.pieces || []), ...(st.movers || [])].filter((p) => p.tight).length;
    if (f === "candy-s1.json" || f === "candy-s2.json" || f === "candy-s3.json" || f === "candy-s4.json" || f === "candy-s5.json") continue;
    assert.equal(n, 0, `${f} must not use tight`);
  }
});
