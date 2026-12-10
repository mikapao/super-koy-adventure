// T113: Babylon side of the crystal light puzzles (rules: logic/crystals.js; defs: setpieces/crystal.js). TWO meshes for the whole stage:
//   crystal-glow : vertex-coloured faceted crystals on their pedestals, the ice bridge's glowing rails / edge strips, the door's frame. One
//                  material "matCrystal" (white emissive, so the vertex colours show as they are and can burn above 1; light plugin at
//                  creation; the village emissive material is amber-tinted, so its colours would be wrong for blue / pink / green).
//   crystal-ice  : the bridge decks and the door slab on the shared ice lane material (pieces.js iceMaterial, textured).
// Both are built once before warmShaders (disabled far from every puzzle; switching a mesh on / off never changes its shader).
// Moving parts are vertices rewritten from a "group" transform (a crystal bobbing and pulsing, a bridge segment growing along its length,
// the door sinking), like the village's wood trees. Normals are fixed at build time (groups never rotate).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { seeThrough, iceMaterial } from "./pieces.js";
import { CRYSTAL, CRYSTAL_COLORS, crystalLevel, segmentScale, doorOpen } from "../logic/crystals.js";

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SUN = (() => { const l = Math.hypot(-0.3, 0.8, -0.5); return [-0.3 / l, 0.8 / l, -0.5 / l]; })();
export const VIEW = { show: 70, bob: 0.07, bobSpeed: 1.7, pulse: 0.14 }; // meshes on within `show` m of a puzzle

// A growing buffer of local-space vertices: (ds along the group's heading, dl to its right, dy up) relative to the group's anchor.
function newBuf(uv) { return { lo: [], nor: [], col: [], uvs: [], idx: [], uv, groups: [] }; }
function newGroup(buf, o) {
  const g = { v0: buf.lo.length / 3, v1: 0, ox: o.x, oy: o.y, oz: o.z, fx: Math.sin(o.yaw || 0), fz: Math.cos(o.yaw || 0), rx: Math.cos(o.yaw || 0), rz: -Math.sin(o.yaw || 0), ks: 1, kl: 1, ky: 1, off: 0, mul: 1, add: 0, key: "" };
  buf.groups.push(g);
  return g;
}
const world = (g, ds, dl, dy) => [g.fx * ds + g.rx * dl, dy, g.fz * ds + g.rz * dl];
function tri(buf, g, a, b, c, rgb, shade, uvs) {
  const A = world(g, ...a), B = world(g, ...b), C = world(g, ...c);
  const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
  let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
  const k = buf.lo.length / 3;
  for (const p of [a, b, c]) { buf.lo.push(...p); buf.nor.push(...n); buf.col.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 1); }
  if (buf.uv) for (let i = 0; i < 3; i++) buf.uvs.push(...(uvs ? uvs[i] : [0.5, 0.5]));
  buf.idx.push(k, k + 1, k + 2);
}
const faceShade = (buf, g, a, b, c, bias = 0) => {
  const A = world(g, ...a), B = world(g, ...b), C = world(g, ...c);
  const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
  return 0.64 + 0.36 * Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / l) + bias;
};
// A box in the group's local frame; faces wound counter-clockwise seen from outside. uvTop: ice texture u across (dl), v along (ds).
function box(buf, g, s0, s1, l0, l1, y0, y1, rgb, { shade = true, vScale = 0.2 } = {}) {
  const P = (s, l, y) => [s, l, y];
  const faces = [
    [P(s0, l0, y1), P(s1, l0, y1), P(s1, l1, y1), P(s0, l1, y1)], // top (+y)
    [P(s0, l1, y0), P(s1, l1, y0), P(s1, l0, y0), P(s0, l0, y0)], // bottom
    [P(s1, l0, y0), P(s1, l1, y0), P(s1, l1, y1), P(s1, l0, y1)], // front (+s)
    [P(s0, l1, y0), P(s0, l0, y0), P(s0, l0, y1), P(s0, l1, y1)], // back (-s)
    [P(s0, l1, y0), P(s0, l1, y1), P(s1, l1, y1), P(s1, l1, y0)], // right (+l)
    [P(s0, l0, y0), P(s1, l0, y0), P(s1, l0, y1), P(s0, l0, y1)], // left (-l)
  ];
  faces.forEach((f, fi) => {
    const uv = f.map((p) => [(p[1] - l0) / Math.max(1e-6, l1 - l0), p[0] * vScale]);
    const uv2 = fi === 0 ? uv : f.map((p, i) => [0.5 + 0.02 * (i % 2), p[0] * vScale + p[2] * 0.1]);
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const sh = shade ? faceShade(buf, g, f[i], f[j], f[k]) : 1;
      tri(buf, g, f[i], f[j], f[k], rgb, sh, [uv2[i], uv2[j], uv2[k]]);
    }
  });
}
// A faceted crystal: a hexagonal prism with a pointed top and a short pointed foot (24 triangles), standing at the group's anchor.
function crystalShape(buf, g, rgb, seed) {
  const R = 0.36, yB = 0.1, yA = 0.42, yT = 0.98, yTop = 1.52, n = 6;
  const ring = (y, k) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.3, r = R * (1 + 0.1 * Math.sin(i * 2.3 + seed)) * k; return [Math.cos(a) * r, Math.sin(a) * r, y]; }); // [dl, ds, dy]
  const A = ring(yA, 1), Bq = ring(yT, 0.92);
  const P = (p) => [p[1], p[0], p[2]]; // (ds, dl, dy)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a0 = P(A[i]), a1 = P(A[j]), b0 = P(Bq[i]), b1 = P(Bq[j]);
    const foot = [0, 0, yB], top = [0, 0, yTop];
    const tris = [[foot, a1, a0], [a0, a1, b1], [a0, b1, b0], [b0, b1, top]];
    tris.forEach(([p, q, r2], ti) => tri(buf, g, p, q, r2, rgb, faceShade(buf, g, p, q, r2, ((i + ti) % 2) * 0.07)));
  }
}

// defs = the stage's crystal puzzles (run.puzzles[i].def). Returns { meshes, tris, update(run, t, feet), dispose() }.
export function buildCrystalView(scene, run) {
  const gem = newBuf(false), ice = newBuf(true), PUZ = [];
  run.puzzles.forEach((p, pi) => {
    const def = p.def, rec = { crystalGroups: [], segGroups: [], iceSegGroups: [], doorFrame: null, doorWall: null, doorDia: null, iceDoor: null };
    p.crystals.forEach((c, i) => {
      const g = newGroup(gem, { x: c.x, y: c.y, z: c.z, yaw: 0 });
      crystalShape(gem, g, hexRgb(CRYSTAL_COLORS[c.color]), i + pi * 3);
      g.end = gem.lo.length / 3; rec.crystalGroups.push(g);
    });
    if (def.kind === "bridge") {
      const B = def.bridge, per = B.length / B.segs.length, hw = B.width / 2, fx = Math.sin(B.yaw), fz = Math.cos(B.yaw);
      B.segs.forEach((seg, i) => {
        const at = { x: B.x + fx * seg.s0, y: B.y, z: B.z + fz * seg.s0, yaw: B.yaw };
        const last = i === B.segs.length - 1;
        const gi = newGroup(ice, at);
        box(ice, gi, -(i === 0 ? 0.4 : 0), per + (last ? 0.4 : 0.02), -hw, hw, -B.deck, 0, [1, 1, 1], { shade: false, vScale: 0.2 });
        rec.iceSegGroups.push(gi);
        const gg = newGroup(gem, at), pale = [0.66, 0.92, 1.0], edge = [0.5, 0.85, 1.0];
        for (const side of [-1, 1]) {
          const l0 = side < 0 ? -hw : hw - B.railT, l1 = side < 0 ? -hw + B.railT : hw;
          box(gem, gg, 0, per + 0.02, l0, l1, B.railH - 0.3, B.railH, pale); // the rail bar
          box(gem, gg, 0, 0.34, l0 - 0.03, l1 + 0.03, 0, B.railH + 0.1, pale); // a post at the segment's start
          const e0 = side < 0 ? -hw + B.railT : hw - B.railT - 0.34, e1 = e0 + 0.34;
          box(gem, gg, 0.05, per - 0.05, e0, e1, 0, 0.035, edge, { shade: false }); // the glowing edge strip on the deck
        }
        if (last) for (const side of [-1, 1]) box(gem, gg, per - 0.3, per + 0.02, side < 0 ? -hw - 0.03 : hw - B.railT - 0.03, side < 0 ? -hw + B.railT + 0.03 : hw + 0.03, 0, B.railH + 0.1, pale);
        rec.segGroups.push(gg);
      });
    } else {
      const D = def.door, at = { x: D.x, y: D.y, z: D.z, yaw: D.yaw };
      const gi = newGroup(ice, at);
      box(ice, gi, -D.t / 2, D.t / 2, -D.w / 2, D.w / 2, 0, D.h, [1, 1, 1], { shade: false, vScale: 0.25 });
      rec.iceDoor = gi;
      const gg = newGroup(gem, at), pale = [0.66, 0.92, 1.0];
      // T114: the frame fills the gap to the cave walls: wide posts out to the wall, a lintel, and a dim blue ice wall above up to the roof
      for (const side of [-1, 1]) box(gem, gg, -D.t / 2 - 0.3, D.t / 2 + 0.3, side < 0 ? -D.w / 2 - 1.6 : D.w / 2 - 0.55, side < 0 ? -D.w / 2 + 0.55 : D.w / 2 + 1.6, 0, D.h + 0.35, pale); // the frame's posts
      box(gem, gg, -D.t / 2 - 0.3, D.t / 2 + 0.3, -D.w / 2, D.w / 2, D.h, D.h + 0.35, pale); // the lintel
      rec.doorFrame = gg;
      const gwall = newGroup(gem, at);
      box(gem, gwall, -D.t / 2 - 0.2, D.t / 2 + 0.2, -D.w / 2 - 1.6, D.w / 2 + 1.6, D.h + 0.35, D.h + 5.4, [0.3, 0.46, 1.0], { shade: false }); // the wall over the door
      rec.doorWall = gwall;
      const gd = newGroup(gem, at); // the diamonds sink with the slab
      for (let k = 0; k < 4; k++) { // four little diamonds across the door in the crystals' colours (the door's own hint)
        const dl = (k - 1.5) * 2.2, rgb = hexRgb(CRYSTAL_COLORS[k]), h = 0.5;
        const p = (s, l, y) => [s, l, y], top = p(D.t / 2 + 0.08, dl, 2.5 + h), bot = p(D.t / 2 + 0.08, dl, 2.5 - h), lf = p(D.t / 2 + 0.08, dl - 0.32, 2.5), rt = p(D.t / 2 + 0.08, dl + 0.32, 2.5), fw = p(D.t / 2 + 0.3, dl, 2.5);
        for (const [a, b, c] of [[top, lf, fw], [top, fw, rt], [bot, fw, lf], [bot, rt, fw]]) for (const [x, y, z] of [[a, b, c], [a, c, b]]) tri(gem, gd, x, y, z, rgb, faceShade(gem, gd, x, y, z)); // both sides: the winding of these little facets is not worth checking
        const bk = p(-D.t / 2 - 0.08, dl, 2.5), tb = p(-D.t / 2 - 0.08, dl, 2.5 + h), bb = p(-D.t / 2 - 0.08, dl, 2.5 - h), lb = p(-D.t / 2 - 0.08, dl - 0.32, 2.5), rb = p(-D.t / 2 - 0.08, dl + 0.32, 2.5), bw = p(-D.t / 2 - 0.3, dl, 2.5);
        for (const [a, b, c] of [[tb, bw, lb], [tb, rb, bw], [bb, lb, bw], [bb, bw, rb]]) for (const [x, y, z] of [[a, b, c], [a, c, b]]) tri(gem, gd, x, y, z, rgb, faceShade(gem, gd, x, y, z));
        void bk;
      }
      rec.doorDia = gd;
    }
    PUZ.push(rec);
  });
  for (const b of [gem, ice]) for (let i = 0; i < b.groups.length; i++) b.groups[i].v1 = i + 1 < b.groups.length ? b.groups[i + 1].v0 : b.lo.length / 3;

  const mat = new StandardMaterial("matCrystal", scene);
  mat.diffuseColor = new Color3(0.3, 0.3, 0.32);
  mat.emissiveColor = new Color3(1, 1, 1); // the vertex colours show as they are (and may burn above 1)
  mat.specularColor = new Color3(0.9, 0.95, 1);
  mat.specularPower = 48;
  seeThrough(mat);
  const mk = (name, buf, material) => {
    const mesh = new Mesh(name, scene), vd = new VertexData();
    buf.pos = new Float32Array(buf.lo.length); buf.colors = new Float32Array(buf.col);
    vd.positions = buf.pos; vd.normals = buf.nor; vd.indices = buf.idx;
    if (!buf.uv) vd.colors = buf.colors; else vd.uvs = buf.uvs;
    vd.applyToMesh(mesh, true);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    mesh.alwaysSelectAsActiveMesh = true; // the vertices move, the culling box would not
    mesh.doNotSyncBoundingInfo = true;
    mesh.setEnabled(false);
    return mesh;
  };
  const gemMesh = mk("crystal-glow", gem, mat), iceMesh = mk("crystal-ice", ice, iceMaterial(scene));
  const tris = (gem.idx.length + ice.idx.length) / 3;

  // writes a group's vertices from its transform (ks / kl / ky scale the local axes, off lifts it)
  function place(buf, g) {
    const lo = buf.lo, pos = buf.pos;
    for (let v = g.v0; v < g.v1; v++) {
      const ds = lo[v * 3] * g.ks, dl = lo[v * 3 + 1] * g.kl, dy = lo[v * 3 + 2] * g.ky;
      pos[v * 3] = g.ox + g.fx * ds + g.rx * dl; pos[v * 3 + 1] = g.oy + dy + g.off; pos[v * 3 + 2] = g.oz + g.fz * ds + g.rz * dl;
    }
  }
  function paint(buf, g) {
    const c = buf.col, o = buf.colors;
    for (let v = g.v0; v < g.v1; v++) for (let k = 0; k < 3; k++) o[v * 4 + k] = c[v * 4 + k] * g.mul + g.add;
  }
  const sig = (g) => `${g.ks}|${g.kl}|${g.ky}|${g.off}|${g.mul}|${g.add}`;
  let first = true;

  return {
    meshes: [gemMesh, iceMesh], tris,
    // Enabled once so warmShaders sees both shaders (the first update() switches them off again when no puzzle is near).
    enableForWarm() { gemMesh.setEnabled(true); iceMesh.setEnabled(true); first = true; },
    update(run2, t, feet) {
      let near = false;
      for (const p of run2.puzzles) if (Math.hypot(p.def.x - feet.x, p.def.z - feet.z) < VIEW.show) near = true;
      gemMesh.setEnabled(near); iceMesh.setEnabled(near);
      if (!near && !first) return;
      let dirtyG = false, dirtyI = false;
      const set = (buf, g, vals) => { Object.assign(g, vals); const s = sig(g); if (s !== g.key) { g.key = s; place(buf, g); paint(buf, g); return true; } return false; };
      run2.puzzles.forEach((p, pi) => {
        const rec = PUZ[pi];
        p.crystals.forEach((c, i) => {
          const L = crystalLevel(p, i, t), g = rec.crystalGroups[i];
          const k = 1 + VIEW.pulse * L, bob = 0.08 + VIEW.bob * Math.sin(t * VIEW.bobSpeed + i * 1.7 + pi);
          if (set(gem, g, { ks: k, kl: k, ky: k, off: bob, mul: 0.42 + 0.68 * L, add: 0.32 * L * L })) dirtyG = true;
        });
        if (p.def.kind === "bridge") {
          p.def.bridge.segs.forEach((seg, i) => {
            const k = segmentScale(p, i);
            const sh = Math.sin(t * 2.2 + i * 0.8) * 0.12;
            if (set(ice, rec.iceSegGroups[i], { ks: Math.max(k, 1e-4), kl: k > 0 ? 1 : 0, ky: k > 0 ? 1 : 0, mul: 1, add: 0 })) dirtyI = true;
            if (set(gem, rec.segGroups[i], { ks: Math.max(k, 1e-4), kl: k > 0 ? 1 : 0, ky: k > 0 ? 1 : 0, mul: 0.95 + sh, add: 0.08 })) dirtyG = true;
          });
        } else {
          const o = doorOpen(p), D = p.def.door, sink = -(D.h + 0.25) * o;
          if (set(ice, rec.iceDoor, { off: sink, mul: 1 })) dirtyI = true;
          const glow = p.solved ? 1.05 : 0.95 + 0.12 * Math.sin(t * 1.6);
          if (set(gem, rec.doorFrame, { mul: glow, add: 0.05 })) dirtyG = true;
          if (set(gem, rec.doorWall, { mul: 0.85 + 0.1 * Math.sin(t * 1.1), add: 0.02 })) dirtyG = true;
          const lv = [0, 1, 2, 3].map((i) => crystalLevel(p, i, t));
          if (set(gem, rec.doorDia, { off: sink, mul: 0.4 + 0.6 * Math.max(...lv), add: 0.1 })) dirtyG = true;
        }
      });
      if (first) { dirtyG = dirtyI = true; first = false; }
      const push = (mesh, buf, colored) => { mesh.updateVerticesData("position", buf.pos); if (colored) mesh.updateVerticesData("color", buf.colors); };
      if (dirtyG) push(gemMesh, gem, true);
      if (dirtyI) push(iceMesh, ice, false);
    },
    dispose() { gemMesh.dispose(); iceMesh.dispose(); mat.dispose(); },
  };
}
