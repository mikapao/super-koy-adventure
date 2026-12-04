// T38 checks for the mossy-log raft:
//   - buildRaftTexture gives a 128 x 128 RGBA image with finite colours that tiles both ways (no visible seam
//     beyond normal pixel-to-pixel change);
//   - createMovingPlatforms (NullEngine, no GPU) builds a raft whose every vertex, in world space, lies inside the
//     rotated w x d footprint at yaw 0, 0.5 and 1.2, and whose top sits at the platform surface height.
// Run: node --test tests/raft.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadMikoyEnv } from "./babylon-node.mjs";
import { buildRaftTexture, RAFT_W } from "../src/world/textures/raft.js";
import { platformAt } from "../src/logic/movers.js";

const EPS = 1e-4;

test("t38 raft texture: 128 px RGBA, finite colours", () => {
  const img = buildRaftTexture();
  assert.equal(img.w, 128);
  assert.equal(img.h, 128);
  assert.equal(RAFT_W, 128);
  assert.equal(img.data.length, 128 * 128 * 4);
  let bad = 0, distinct = new Set();
  for (let i = 0; i < img.data.length; i += 4) {
    for (let c = 0; c < 4; c++) if (!Number.isFinite(img.data[i + c]) || img.data[i + c] < 0 || img.data[i + c] > 255) bad++;
    if (img.data[i + 3] !== 255) bad++;
    distinct.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  }
  assert.equal(bad, 0, "every channel is a finite byte and alpha is 255");
  assert.ok(distinct.size > 20, `painted, not flat (${distinct.size} distinct colours)`);
});

test("t38 raft texture: tileable in u and v (seams no worse than neighbouring pixels)", () => {
  const { w, h, data } = buildRaftTexture();
  const px = (x, y, c) => data[(y * w + x) * 4 + c];
  const diff = (a, b) => { let s = 0; for (let c = 0; c < 3; c++) s += Math.abs(a(c) - b(c)); return s; };
  // Average change between neighbouring columns / rows inside the image.
  let inner = 0, innerN = 0, seamU = 0, seamV = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w - 1; x++) { inner += diff(c => px(x, y, c), c => px(x + 1, y, c)); innerN++; }
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) { inner += diff(c => px(x, y, c), c => px(x, y + 1, c)); innerN++; }
  for (let y = 0; y < h; y++) seamU += diff(c => px(w - 1, y, c), c => px(0, y, c));
  for (let x = 0; x < w; x++) seamV += diff(c => px(x, h - 1, c), c => px(x, 0, c));
  const avgInner = inner / innerN;
  const avgU = seamU / h, avgV = seamV / w;
  assert.ok(avgU <= 3 * avgInner + 1, `u seam ${avgU.toFixed(1)} vs inner ${avgInner.toFixed(1)}`);
  assert.ok(avgV <= 3 * avgInner + 1, `v seam ${avgV.toFixed(1)} vs inner ${avgInner.toFixed(1)}`);
});

test("t38 raft mesh: every vertex is inside the rotated footprint and the top is at the surface", async () => {
  const env = await loadMikoyEnv();
  const { Vector3, VertexBuffer } = env;
  const { Matrix } = await import("@babylonjs/core/Maths/math.vector.js");
  const { createMovingPlatforms } = await import("../src/actors/hazards.js");
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);

  const W = 3, D = 2, H = 0.4;
  for (const yaw of [0, 0.5, 1.2]) {
    const defs = [{
      from: { x: 1, y: 0.5, z: -2 }, to: { x: 4, y: 2.5, z: 3 }, w: W, h: H, d: D,
      period: 6, pause: 0.8, phase: 0, yaw,
    }];
    const plat = createMovingPlatforms(scene, defs, { platform: "#888888", hazard: "#ff6600" });
    // Check at several points in the cycle, so the raft is tested as it moves and turns.
    for (const t of [0, 1.7, 3.1, 5.2]) {
      plat.update(t);
      const def = defs[0];
      const p = platformAt(def, t);
      const mesh = scene.getMeshByName("mover-0-raft");
      assert.ok(mesh, "raft mesh exists");
      mesh.computeWorldMatrix(true);
      const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
      const m = mesh.getWorldMatrix();
      // Footprint axes in world space, from Babylon's own yaw convention (local +x and +z after RotationY).
      const rot = Matrix.RotationY(yaw);
      const ax = Vector3.TransformCoordinates(new Vector3(1, 0, 0), rot);
      const az = Vector3.TransformCoordinates(new Vector3(0, 0, 1), rot);
      let minTop = Infinity, maxTop = -Infinity, worst = -Infinity, outside = 0, n = 0;
      for (let i = 0; i < pos.length; i += 3) {
        const v = Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), m);
        n++;
        const dx = v.x - p.x, dz = v.z - p.z;
        const ox = Math.abs(dx * ax.x + dz * ax.z) - W / 2;
        const oz = Math.abs(dx * az.x + dz * az.z) - D / 2;
        worst = Math.max(worst, ox, oz);
        if (ox > EPS || oz > EPS) outside++;
        if (pos[i + 1] === 0) { minTop = Math.min(minTop, v.y); maxTop = Math.max(maxTop, v.y); }
        assert.ok(v.y <= p.y + EPS && v.y >= p.y - H - EPS, `vertex y ${v.y} within the raft height`);
      }
      assert.equal(outside, 0, `yaw ${yaw} t ${t}: ${outside} of ${n} vertices outside the footprint (worst excess ${worst})`);
      assert.ok(Math.abs(minTop - p.y) < EPS && Math.abs(maxTop - p.y) < EPS,
        `yaw ${yaw} t ${t}: top at y ${minTop}..${maxTop}, expected ${p.y}`);
    }
    plat.dispose();
  }
});
