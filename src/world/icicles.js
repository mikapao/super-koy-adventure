// T114: Babylon side of the falling icicles (rules: logic/icicles.js; layout: layoutIcicles; the cave shell and its decor: decorSnowPlan.js).
// ONE mesh for the whole stage, "icicle-hazards", with one material "matIcicle" (white emissive, so the vertex colours show as they are; light
// plugin at creation; same recipe as matCrystal / matCaveGlow): for every icicle a faceted two-tier icicle that hangs from the roof, an icy ring on
// the floor (shown while it warns) and a fill disc inside the ring that grows to the full ring at the moment of impact. Vertices are rewritten per
// group (shake, drop, ring pulse), like world/crystals.js. Built once before warmShaders; the mesh is off when no icicle is within SHOW metres.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough } from "./pieces.js";
import { ICICLE, hasRing, ringPulse, shakeOffset, dropOffset } from "../logic/icicles.js";

export const VIEW = { show: 70, ringW: 0.28, floorLift: 0.07 };
const SIDES = 6, SEG = 28;

function newBuf() { return { lo: [], nor: [], col: [], idx: [], groups: [] }; }
function tri(buf, p0, p1, p2, col, toward) {
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(...n);
  if (len < 1e-12) return;
  const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
  if (n[0] * (toward[0] - c[0]) + n[1] * (toward[1] - c[1]) + n[2] * (toward[2] - c[2]) < 0) { const t = p1; p1 = p2; p2 = t; n = n.map((q) => -q); }
  const k = buf.lo.length / 3;
  for (const p of [p0, p2, p1]) { buf.lo.push(p[0], p[1], p[2]); buf.nor.push(n[0] / len, n[1] / len, n[2] / len); buf.col.push(...col, 1); }
  buf.idx.push(k, k + 1, k + 2);
}
function newGroup(buf, ax, ay, az) {
  const g = { v0: buf.lo.length / 3, v1: 0, ax, ay, az, sx: 1, sy: 1, dx: 0, dy: 0, mul: 1, add: 0, key: "" };
  buf.groups.push(g);
  return g;
}

// A hanging icicle in local coordinates: the anchor is the top centre, it points down (-y).
function icicleShape(buf, len, r, seed) {
  const rings = [[0, r], [-len * 0.4, r * 0.74], [-len * 0.8, r * 0.34]], tip = [0, -len, 0];
  const pt = (ri, i) => { const a = (i / SIDES) * Math.PI * 2 + seed, k = 1 + 0.12 * Math.sin(i * 2.7 + seed * 3 + ri); return [Math.cos(a) * rings[ri][1] * k, rings[ri][0], Math.sin(a) * rings[ri][1] * k]; };
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES, sh = 0.82 + 0.18 * ((i + seed * 7) % 3 === 0 ? 1 : (i % 2 ? 0.6 : 0.2)), c = [0.74 * sh, 0.9 * sh, 1.0 * sh];
    const out = (p) => [p[0] * 6, p[1], p[2] * 6];
    for (const [a, b, d] of [[pt(0, i), pt(0, j), pt(1, j)], [pt(0, i), pt(1, j), pt(1, i)], [pt(1, i), pt(1, j), pt(2, j)], [pt(1, i), pt(2, j), pt(2, i)], [pt(2, i), pt(2, j), tip]]) {
      tri(buf, a, b, d, c, out([(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3]));
    }
  }
}
// A flat annulus (r0..r1) or disc (r0 = 0) on the floor, facing up.
function discShape(buf, r0, r1, col) {
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, 0, Math.sin(a) * r], up = [0, 10, 0];
    if (r0 <= 0) tri(buf, [0, 0, 0], p(r1, a0), p(r1, a1), col, up);
    else { tri(buf, p(r0, a0), p(r1, a0), p(r1, a1), col, up); tri(buf, p(r0, a0), p(r1, a1), p(r0, a1), col, up); }
  }
}

// Returns { meshes, tris, enableForWarm(), update(run, t, feet), dispose() }.
export function buildIcicleView(scene, run) {
  const buf = newBuf(), recs = [];
  run.icicles.forEach((ic, i) => {
    const rec = {};
    rec.ice = newGroup(buf, ic.x, ic.ceilY, ic.z); icicleShape(buf, ic.len, 0.5, i * 0.37); rec.ice.v1 = buf.lo.length / 3;
    rec.fill = newGroup(buf, ic.x, ic.y + VIEW.floorLift, ic.z); discShape(buf, 0, ICICLE.radius - VIEW.ringW * 0.5, [0.3, 0.62, 0.95]); rec.fill.v1 = buf.lo.length / 3;
    rec.ring = newGroup(buf, ic.x, ic.y + VIEW.floorLift + 0.015, ic.z); discShape(buf, ICICLE.radius - VIEW.ringW, ICICLE.radius, [0.62, 0.9, 1.0]); rec.ring.v1 = buf.lo.length / 3;
    recs.push(rec);
  });
  const mat = new StandardMaterial("matIcicle", scene);
  mat.diffuseColor = new Color3(0.3, 0.3, 0.32);
  mat.emissiveColor = new Color3(1, 1, 1);
  mat.specularColor = new Color3(0.9, 0.95, 1);
  mat.specularPower = 48;
  seeThrough(mat);
  const mesh = new Mesh("icicle-hazards", scene), vd = new VertexData();
  buf.pos = new Float32Array(buf.lo.length); buf.colors = new Float32Array(buf.col);
  vd.positions = buf.pos; vd.normals = buf.nor; vd.indices = buf.idx; vd.colors = buf.colors;
  vd.applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.checkCollisions = false;
  mesh.alwaysSelectAsActiveMesh = true; // vertices move
  mesh.doNotSyncBoundingInfo = true;
  mesh.setEnabled(false);
  const tris = buf.idx.length / 3;
  let first = true;
  const sig = (g) => `${g.sx}|${g.sy}|${g.dx}|${g.dy}|${g.mul}|${g.add}`;
  function place(g) {
    const lo = buf.lo, pos = buf.pos;
    for (let v = g.v0; v < g.v1; v++) { pos[v * 3] = g.ax + g.dx + lo[v * 3] * g.sx; pos[v * 3 + 1] = g.ay + g.dy + lo[v * 3 + 1] * g.sy; pos[v * 3 + 2] = g.az + lo[v * 3 + 2] * g.sx; }
    for (let v = g.v0; v < g.v1; v++) for (let k = 0; k < 3; k++) buf.colors[v * 4 + k] = buf.col[v * 4 + k] * g.mul + g.add;
  }
  const set = (g, vals) => { Object.assign(g, vals); const s = sig(g); if (s !== g.key) { g.key = s; place(g); return true; } return false; };

  return {
    meshes: [mesh], tris,
    enableForWarm() { mesh.setEnabled(true); first = true; }, // enabled once so warmShaders sees the shader; the first update() decides
    update(run2, t, feet) {
      let near = false;
      for (const ic of run2.icicles) if (ic.state !== "gone" && Math.hypot(ic.x - feet.x, ic.z - feet.z) < VIEW.show) { near = true; break; }
      mesh.setEnabled(near);
      if (!near && !first) return;
      let dirty = false;
      run2.icicles.forEach((ic, i) => {
        const rec = recs[i], gone = ic.state === "gone";
        if (set(rec.ice, gone ? { sx: 1e-4, sy: 1e-4, dx: 0, dy: 0, mul: 1, add: 0 } : { sx: 1, sy: 1, dx: shakeOffset(ic), dy: -dropOffset(ic), mul: ic.state === "warn" ? 1 : 0.92, add: ic.state === "warn" ? 0.1 + 0.1 * Math.sin(t * 26) : 0 })) dirty = true;
        const on = hasRing(ic), pulse = ringPulse(ic), beat = Math.sin(t * (7 + 12 * pulse)) * 0.5 + 0.5;
        if (set(rec.ring, on ? { sx: 1 + 0.05 * beat, sy: 1, dx: 0, dy: 0, mul: 0.5 + 0.4 * beat, add: 0.02 + 0.1 * pulse } : { sx: 1e-4, sy: 1e-4, dx: 0, dy: 0, mul: 1, add: 0 })) dirty = true;
        if (set(rec.fill, on ? { sx: Math.max(0.02, pulse), sy: 1, dx: 0, dy: 0, mul: 0.5 + 0.3 * pulse, add: 0 } : { sx: 1e-4, sy: 1e-4, dx: 0, dy: 0, mul: 1, add: 0 })) dirty = true;
      });
      if (first) { dirty = true; first = false; for (const r of recs) for (const g of [r.ice, r.ring, r.fill]) { g.key = ""; set(g, {}); } }
      if (dirty) { mesh.updateVerticesData("position", buf.pos); mesh.updateVerticesData("color", buf.colors); }
    },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}
