// T127: the Ice Wolf trial's fight visuals on the summit lake. Draws the state of src/logic/wolfBoss.js (T125); makes no rules of its own.
// The lake itself (ice, snow bank ring, rocks, pines, the moon) is stage decor (decorSnowPlan.js / decorSnow.js); the plateau and the bank
// colliders come from setpieces/wolfLake.js. Everything here is built once at stage build (before the shader warm-up) and starts hidden:
//   * 6 ice pillars (faceted crystal columns): standing, breaking (12 shards fly, then gone), growing back (a rise from the ice);
//   * the charge lane: a strip on the ice with chevrons pointing the charge direction, pale icy blue -> bright white with the warn level;
//   * the moonstone (a rock with a glowing crystal) on the edge that sends the beam;
//   * 7 crystal mirrors (round 3 uses 3, round 4 uses 4): a stone base, a crystal, a gold arrow on the base pointing its step's heading; a quick
//     smooth turn when its step changes; frosted = white and dull (the soft overlay);
//   * the moonbeam: 12 glowing segments along the T125 beam polyline, a pulsing spark where it meets the wolf (or the frosted mirror that blocks it);
//   * the frost breath: a red warning disc pulsing with the warn level and a white breath cone from the mouth to the zone;
//   * the wolf (T124 model) placed at the fight's position and heading (turning smoothly), posed by wolfPose.js, with its extras (wolf.js:
//     forehead crystal with cracks, ice armour melting with the melt progress) and 3 gold dizzy stars (arena.js createDizzyStars);
//   * hit flashes (the soft white overlay) on the wolf, the crystal and the mirrors.
// Render rules (T48 / T49): every material is made once here (never cloned) with the light plugin at creation (seeThrough); all meshes exist
// before warmShaders, so nothing compiles in play. Visibility switches and vertex rewrites never change a shader.
//
// createWolfArena(scene, layout, { wolf, sparkles }) -> { root, wolf, extras, update(dt, fight, feet), show(), setVisible(on), finish(),
//   colliders(fight), colliderKey(fight), crownPoint(out), mouthPoint(out), barAnchor(), flash(kind), counts(), dispose() }
//   layout = setpieces/wolfLake.js wolfArenaLayout(...); fight = a T125 fight object (createWolfBoss(layout.def)); feet = Mikha's feet.
//   Shot targets: the fight's own (fight.targets / bodyTarget / crystalTarget / mirror.target), identity kept; nothing here makes targets.
// createWolfDemoBot(fight) -> { step(dt, feet) -> { feet, face, shots } }: a simple scripted player for the ?wolfdemo preview (pure).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOverlay (the soft hit / frost tint)
import { WOLF, stepHeading, traceBeamPath } from "../../logic/wolfBoss.js";
import { seeThrough } from "../../world/pieces.js";
import { createDizzyStars } from "./arena.js";
import { createWolfExtras } from "./wolf.js";
import { createWolfPoser, groundOffset, wolfPoint, CROWN, turnToward } from "./wolfPose.js";
import { WOLF_SCALE } from "./wolfModel.js";

// T129: the wolf is 0.7x its T124 size; points on the wolf (local to its bones, metres at the T124 size) are scaled with it
const WS = WOLF_SCALE;
const wl = (v) => v.map((x) => x * WS);
const WOLF_PT = { mouth: wl([0, -0.3, 1.6]), bar: wl([0, 1.9, 0]), stars: wl([0, 1.15, 0.2]), armour: wl([0, 0.6, 0]) };
const WOLF_CHEST = 3.0 * WS; // m over the ice where the moonbeam meets the wolf
const WOLF_TOP = 3.0 * WS, WOLF_SIT_TOP = 4.5 * WS; // sparkle heights over the wolf (pop-in, the friendly sit)

export const ARENA_VIEW = {
  pillarH: 4.2, beamY: 1.35, beamD: 0.17, laneLift: 0.035, chevron: 2.2, flash: 0.14, mirrorTurn: 9, regrow: 0.7, popIn: 0.4,
  shardLife: 1.1, crystalRegrow: [0.7, 1.4], showDist: 160,
};
const SUN = (() => { const l = Math.hypot(-0.3, 0.8, -0.5); return [-0.3 / l, 0.8 / l, -0.5 / l]; })();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

// ---- flat-shaded vertex-coloured geometry (local space, metres; outward faces) ----
function newGeo() { return { positions: [], normals: [], colors: [], indices: [] }; }
// a triangle whose normal points away from `inside`; colour shaded by the facing (baked sun), like the crystal puzzles
function face(g, a, b, c, rgb, inside, shade = true) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-10) return;
  n = n.map((v) => v / l);
  const m = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]];
  if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { n = n.map((v) => -v); const t = b; b = c; c = t; }
  const k = shade ? 0.66 + 0.34 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) : 1;
  const base = g.positions.length / 3;
  for (const p of [a, c, b]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(rgb[0] * k, rgb[1] * k, rgb[2] * k, 1); } // Babylon winding
  g.indices.push(base, base + 1, base + 2);
}
// a faceted column: rings of points [ [y, r, twist], ... ] with `sides` sides, closed by a point on top (and a bottom face)
function column(g, rings, sides, rgbAt, centre = [0, 0, 0], tip = null, seed = 0) {
  const R = rings.map(([y, r, tw], k) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 + (tw || 0), j = 1 + 0.08 * Math.sin(i * 2.7 + k * 1.3 + seed);
    return [centre[0] + Math.cos(a) * r * j, centre[1] + y, centre[2] + Math.sin(a) * r * j];
  }));
  const mid = [centre[0], centre[1] + rings[Math.floor(rings.length / 2)][0], centre[2]];
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, col = rgbAt(k, i);
    face(g, R[k][i], R[k][j], R[k + 1][j], col, mid); face(g, R[k][i], R[k + 1][j], R[k + 1][i], col, mid);
  }
  const top = tip || [centre[0], centre[1] + rings[rings.length - 1][0] + 0.4, centre[2]];
  for (let i = 0; i < sides; i++) face(g, R[R.length - 1][i], R[R.length - 1][(i + 1) % sides], top, rgbAt(R.length, i), mid);
  const bot = [centre[0], centre[1] + rings[0][0], centre[2]];
  for (let i = 0; i < sides; i++) face(g, R[0][(i + 1) % sides], R[0][i], bot, rgbAt(0, i), [mid[0], mid[1] + 5, mid[2]]);
}
function meshFrom(scene, name, g, mat, parent, updatable = false) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(m, updatable);
  m.material = mat;
  m.isPickable = false;
  m.parent = parent;
  return m;
}
const ICE = [[0.56, 0.86, 1.0], [0.66, 0.92, 1.0], [0.48, 0.78, 0.98], [0.8, 0.96, 1.0]];
const STONE = [[0.56, 0.6, 0.72], [0.5, 0.54, 0.66], [0.62, 0.66, 0.78]];

/** The geometry of one ice pillar (local, standing on y = 0). */
export function pillarGeometry(seed = 0, h = ARENA_VIEW.pillarH, r = 1.2) {
  const g = newGeo();
  const tone = (k, i) => ICE[(i + k + seed) % ICE.length];
  column(g, [[-0.3, r * 1.05, 0], [h * 0.45, r * 0.96, 0.15], [h * 0.82, r * 0.84, 0.05]], 6, tone, [0, 0, 0], [r * 0.2, h + 0.2, -r * 0.1], seed);
  // two smaller spikes leaning out of the sides
  column(g, [[0.4, r * 0.42, 0.3], [1.6, r * 0.34, 0.5]], 5, (k, i) => ICE[(i + 2) % ICE.length], [r * 0.95, 0, r * 0.35], [r * 1.5, 2.6, r * 0.55], seed + 3);
  column(g, [[0.2, r * 0.36, 0.2], [1.0, r * 0.28, 0.4]], 5, (k, i) => ICE[(i + 1) % ICE.length], [-r * 0.85, 0, -r * 0.5], [-r * 1.35, 1.8, -r * 0.75], seed + 5);
  return g;
}
/** A crystal mirror: { base (stone), crystal (ice), arrow (gold glow) } geometries, local, facing +z (its step's heading). */
export function mirrorGeometry() {
  const base = newGeo(), crystal = newGeo(), arrow = newGeo();
  column(base, [[-0.2, 0.8, 0.2], [0.3, 0.78, 0.25], [0.5, 0.66, 0.2]], 8, (k, i) => STONE[(i + k) % STONE.length], [0, 0, 0], [0, 0.56, 0]);
  // the crystal: a flat hexagonal slab, its broad polished face looking forward (+z), pointed top
  const C = [0, 1.35, 0], W = 0.5, T = 0.2;
  const ring = (y, s) => [[-W * s, y, -T * s], [W * s, y, -T * s], [W * 1.15 * s, y, 0.05 * s], [W * s, y, T * s], [-W * s, y, T * s], [-W * 1.15 * s, y, 0.05 * s]];
  const rings = [ring(0.48, 0.7), ring(0.75, 1), ring(1.9, 0.92)];
  const tipP = [0, 2.35, 0];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6, front = i === 2 ? 1 : 0, col = front || i === 3 ? [0.86, 0.98, 1.0] : ICE[(i + k) % ICE.length];
    face(crystal, rings[k][i], rings[k][j], rings[k + 1][j], col, C); face(crystal, rings[k][i], rings[k + 1][j], rings[k + 1][i], col, C);
  }
  for (let i = 0; i < 6; i++) face(crystal, rings[2][i], rings[2][(i + 1) % 6], tipP, ICE[i % ICE.length], C);
  for (let i = 0; i < 6; i++) face(crystal, rings[0][(i + 1) % 6], rings[0][i], [0, 0.4, 0], ICE[2], C);
  // the arrow on the base top: a flat gold arrow pointing forward, with a raised spine so it reads from the side
  const y = 0.53, G = [1.0, 0.82, 0.3], Gd = [0.9, 0.62, 0.18], in0 = [0, y - 1, 0.4];
  const P = (x, z, dy = 0) => [x, y + dy, z];
  face(arrow, P(0, 1.05, 0.06), P(-0.34, 0.6), P(0.34, 0.6), G, in0, false); // the head
  face(arrow, P(-0.12, 0.62), P(0.12, 0.62), P(0.12, 0.25), G, in0, false); face(arrow, P(-0.12, 0.62), P(0.12, 0.25), P(-0.12, 0.25), G, in0, false); // the shaft
  face(arrow, P(0, 1.05, 0.06), P(0, 0.25, 0.1), P(-0.12, 0.62), Gd, [0.3, y - 1, 0.6], false); face(arrow, P(0, 1.05, 0.06), P(0.12, 0.62), P(0, 0.25, 0.1), Gd, [-0.3, y - 1, 0.6], false);
  return { base, crystal, arrow };
}
/** The moonstone: a rounded rock with a glowing crystal cluster on top (local). */
export function moonstoneGeometry() {
  const rock = newGeo(), crystal = newGeo();
  column(rock, [[-0.3, 1.0, 0], [0.4, 1.05, 0.3], [0.9, 0.7, 0.1]], 7, (k, i) => STONE[(i + k) % STONE.length], [0, 0, 0], [0.1, 1.15, 0]);
  const MOON = [[1.0, 0.97, 0.8], [0.95, 0.92, 0.72], [1.0, 1.0, 0.9]];
  column(crystal, [[0.85, 0.3, 0], [1.6, 0.24, 0.3]], 6, (k, i) => MOON[(i + k) % 3], [0, 0, 0], [0, 2.3, 0.05]);
  column(crystal, [[0.85, 0.16, 0.2], [1.3, 0.12, 0.4]], 5, (k, i) => MOON[(i + 1) % 3], [0.3, 0, 0.15], [0.5, 1.75, 0.25], 2);
  column(crystal, [[0.85, 0.15, 0.1], [1.2, 0.11, 0.3]], 5, (k, i) => MOON[(i + 2) % 3], [-0.28, 0, -0.1], [-0.45, 1.6, -0.2], 4);
  return { rock, crystal };
}
// the charge lane: a strip of length L (local +z), width W, chevrons every ARENA_VIEW.chevron m; `fill` vertices and chevron vertices marked
export function laneGeometry(L, W, maxL = L) {
  const g = newGeo(), chev = [], y = 0, hw = W / 2, round2 = Math.min(0.6, hw);
  const quad = (a, b, c, d, isChev) => { const base = g.positions.length / 3; for (const p of [a, b, c, d]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(0, 1, 0); g.colors.push(1, 1, 1, 1); chev.push(isChev); } g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3); }; // up-facing in Babylon (like the decor faces)
  quad([-hw, y, 0], [hw, y, 0], [hw, y, L], [-hw, y, L], false);
  quad([-hw + round2, y, L], [hw - round2, y, L], [hw * 0.25, y, L + round2], [-hw * 0.25, y, L + round2], false); // a rounded nose
  const n = Math.max(0, Math.floor((maxL - 1) / ARENA_VIEW.chevron));
  for (let i = 0; i < n; i++) {
    const s = 1.2 + i * ARENA_VIEW.chevron, on = s + 0.9 < L, z0 = on ? s : L, k = on ? 1 : 0, dy = 0.006;
    const P = (x, dz) => [x * k, y + dy, z0 + dz * k];
    quad(P(-hw * 0.7, 0), P(-hw * 0.7 + 0.32, 0), P(0.16, 0.85), P(0, 0.95), true); // left arm (toward the tip)
    quad(P(0, 0.95), P(-0.16, 0.85), P(hw * 0.7 - 0.32, 0), P(hw * 0.7, 0), true); // right arm
  }
  return { ...g, chev, chevrons: n };
}
const LANE_DIM = [0.55, 0.78, 1.0], LANE_BRIGHT = [0.8, 0.93, 1.0], CHEV_DIM = [0.86, 0.95, 1.0], CHEV_BRIGHT = [1.0, 1.0, 1.0];
/** The lane's fill / chevron colour at a warn level (0..1). */
export function laneColor(level, chev, out = [0, 0, 0]) {
  const a = chev ? CHEV_DIM : LANE_DIM, b = chev ? CHEV_BRIGHT : LANE_BRIGHT, k = smooth(level);
  for (let i = 0; i < 3; i++) out[i] = (a[i] + (b[i] - a[i]) * k) * (chev ? 0.75 + 0.25 * level : 0.68 + 0.32 * level);
  return out;
}

export function createWolfArena(scene, layout, opts = {}) {
  const { wolf, sparkles } = opts;
  const g0 = layout.groundY, def = layout.def;
  const root = new TransformNode("wolf-arena", scene);
  const mats = [], meshes = [];
  const mk = (name, f) => { const m = new StandardMaterial(name, scene); f(m); seeThrough(m); mats.push(m); return m; }; // light plugin at creation, never cloned
  const iceMat = mk("wolf-arena-ice", (m) => { m.diffuseColor = new Color3(0.3, 0.32, 0.36); m.emissiveColor = new Color3(0.78, 0.8, 0.84); m.specularColor = new Color3(0.9, 0.95, 1); m.specularPower = 48; });
  const stoneMat = mk("wolf-arena-stone", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.36, 0.37, 0.42); m.specularColor = Color3.Black(); });
  const glowMat = mk("wolf-arena-glow", (m) => { m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.zOffset = -2; });
  const beamMat = mk("wolf-arena-beam", (m) => { m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = new Color3(1.0, 0.95, 0.72); m.disableLighting = true; });
  const zoneMat = mk("wolf-arena-zone", (m) => { m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = new Color3(1, 0.12, 0.12); m.disableLighting = true; m.backFaceCulling = false; m.alpha = 0.4; m.zOffset = -3; });
  const puffMat = mk("wolf-arena-breath", (m) => { m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = new Color3(0.9, 0.97, 1); m.disableLighting = true; m.backFaceCulling = false; m.alpha = 0.5; });
  const overlay = (m, a = 0.55) => { m.overlayColor = new Color3(1, 1, 1); m.overlayAlpha = a; meshes.push(m); return m; };

  // ---- pillars ----
  const pillars = def.pillars.map((p, i) => {
    const node = new TransformNode("wolf-pillar", scene); node.parent = root; node.position.set(p.x, g0, p.z); node.rotation.y = i * 1.3;
    const mesh = overlay(meshFrom(scene, "wolf-pillar-" + i, pillarGeometry(i), iceMat, node));
    mesh.setEnabled(false);
    return { node, mesh, alive: false, grow: 0, flash: 0 };
  });
  // ---- flying shards: ONE mesh, 24 small shards, vertices rewritten while any flies ----
  const SH = 24, shardBase = newGeo();
  for (let i = 0; i < SH; i++) column(shardBase, [[-0.15, 0.16, i], [0.1, 0.14, i + 1]], 3, (k, j) => ICE[(i + j) % ICE.length], [0, 0, 0], [0.03, 0.42, 0], i);
  const perShard = shardBase.positions.length / 3 / SH;
  const shardMesh = meshFrom(scene, "wolf-shards", shardBase, iceMat, root, true);
  shardMesh.setEnabled(false); shardMesh.alwaysSelectAsActiveMesh = true; meshes.push(shardMesh);
  const shardRest = new Float32Array(shardBase.positions), shardBuf = new Float32Array(shardRest.length);
  const shards = Array.from({ length: SH }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, spin: 0 }));
  let shardNext = 0;
  const burstShards = (x, y, z, n, spread, up, size = 1) => {
    for (let k = 0; k < n; k++) {
      const s = shards[shardNext]; shardNext = (shardNext + 1) % SH;
      const a = Math.random() * Math.PI * 2, v = spread * (0.5 + Math.random() * 0.8);
      Object.assign(s, { t: 0, x: x + Math.cos(a) * 0.4, y: y + Math.random() * up * 0.3, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: up * (0.6 + Math.random() * 0.6), vz: Math.sin(a) * v, s: size * (0.7 + Math.random() * 0.8), spin: Math.random() * 6 });
    }
  };
  const updateShards = (dt) => {
    let any = false;
    for (let i = 0; i < SH; i++) {
      const s = shards[i], v0 = i * perShard;
      s.t += dt;
      const live = s.t < ARENA_VIEW.shardLife;
      if (live) { any = true; s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < g0 + 0.1) { s.y = g0 + 0.1; s.vy *= -0.3; s.vx *= 0.6; s.vz *= 0.6; } }
      const k = live ? s.s * (1 - smooth((s.t - ARENA_VIEW.shardLife * 0.6) / (ARENA_VIEW.shardLife * 0.4))) : 0, c = Math.cos(s.spin + s.t * 7), sn = Math.sin(s.spin + s.t * 7);
      for (let v = v0; v < v0 + perShard; v++) {
        const x = shardRest[v * 3] * k, y = shardRest[v * 3 + 1] * k, z = shardRest[v * 3 + 2] * k;
        shardBuf[v * 3] = s.x + x * c - y * sn; shardBuf[v * 3 + 1] = s.y + x * sn + y * c; shardBuf[v * 3 + 2] = s.z + z;
      }
    }
    if (any || shardMesh.isEnabled()) shardMesh.updateVerticesData("position", shardBuf);
    if (shardMesh.isEnabled() !== any) shardMesh.setEnabled(any);
  };

  // ---- the charge lane ----
  const maxL = 2 * layout.lake.r;
  const laneG = laneGeometry(maxL, WOLF.laneWidth, maxL);
  const laneNode = new TransformNode("wolf-lane", scene); laneNode.parent = root;
  const laneMesh = meshFrom(scene, "wolf-lane", laneG, glowMat, laneNode, true);
  laneMesh.setEnabled(false); meshes.push(laneMesh);
  const laneCols = new Float32Array(laneG.colors.length);
  let laneLen = -1, laneLevel = -1;
  const setLane = (L) => { const g = laneGeometry(L, WOLF.laneWidth, maxL); laneMesh.updateVerticesData("position", new Float32Array(g.positions)); laneLen = L; };
  const paintLane = (level) => {
    const c = [0, 0, 0];
    for (let v = 0; v < laneG.chev.length; v++) { laneColor(level, laneG.chev[v], c); laneCols[v * 4] = c[0]; laneCols[v * 4 + 1] = c[1]; laneCols[v * 4 + 2] = c[2]; laneCols[v * 4 + 3] = 1; }
    laneMesh.updateVerticesData("color", laneCols); laneLevel = level;
  };
  paintLane(0.4);

  // ---- the moonstone ----
  const ms = moonstoneGeometry();
  const moonNode = new TransformNode("wolf-moonstone", scene); moonNode.parent = root; moonNode.position.set(def.moon.x, g0, def.moon.z); moonNode.rotation.y = def.moon.dir;
  const moonRock = meshFrom(scene, "wolf-moonstone-rock", ms.rock, stoneMat, moonNode), moonCrystal = meshFrom(scene, "wolf-moonstone-crystal", ms.crystal, glowMat, moonNode);
  meshes.push(moonRock, moonCrystal);

  // ---- mirrors (both sets) ----
  const mg = mirrorGeometry();
  const mirrorViews = [];
  [0, 1].forEach((set) => (set === 0 ? def.mirrors1 : def.mirrors2).forEach((m, i) => {
    const node = new TransformNode("wolf-mirror", scene); node.parent = root; node.position.set(m.x, g0, m.z);
    const turn = new TransformNode("wolf-mirror-turn", scene); turn.parent = node;
    const base = meshFrom(scene, `wolf-mirror-base-${set}-${i}`, mg.base, stoneMat, node);
    const crystal = overlay(meshFrom(scene, `wolf-mirror-crystal-${set}-${i}`, mg.crystal, iceMat, turn), 0.75);
    const arrow = overlay(meshFrom(scene, `wolf-mirror-arrow-${set}-${i}`, mg.arrow, glowMat, turn), 0.75);
    meshes.push(base);
    node.setEnabled(false);
    mirrorViews.push({ set, i, node, turn, base, crystal, arrow, yaw: stepHeading(m.step || 0), grow: 0, shown: false, step: m.step || 0, frosted: false, flash: 0 });
  }));

  // ---- the moonbeam ----
  const beamSegs = Array.from({ length: WOLF.maxBeamSegments }, (_, i) => {
    const b = CreateCylinder("wolf-beam-" + i, { height: 1, diameter: ARENA_VIEW.beamD, tessellation: 6 }, scene);
    b.material = beamMat; b.parent = root; b.isPickable = false; b.setEnabled(false);
    meshes.push(b);
    return b;
  });
  const spark = CreateIcoSphere("wolf-beam-spark", { radius: 0.45, subdivisions: 1, flat: true }, scene);
  spark.material = beamMat; spark.parent = root; spark.isPickable = false; spark.setEnabled(false); meshes.push(spark);

  // ---- the frost breath ----
  const zone = CreateDisc("wolf-breath-zone", { radius: 1, tessellation: 32 }, scene);
  zone.rotation.x = Math.PI / 2; zone.material = zoneMat; zone.parent = root; zone.isPickable = false; zone.setEnabled(false); meshes.push(zone);
  const coneNode = new TransformNode("wolf-breath-cone", scene); coneNode.parent = root;
  const cone = CreateCylinder("wolf-breath-cone", { height: 1, diameterTop: 2.6, diameterBottom: 0.5, tessellation: 12, cap: Mesh.NO_CAP }, scene);
  cone.material = puffMat; cone.parent = coneNode; cone.position.y = 0.5; cone.rotation.x = 0; cone.isPickable = false; cone.setEnabled(false); meshes.push(cone);

  // ---- the wolf ----
  const extras = wolf ? createWolfExtras(scene, wolf) : null;
  if (wolf) {
    wolf.root.parent = root;
    for (const m of wolf.meshes.concat(extras.meshes)) { m.overlayColor = new Color3(1, 1, 1); m.overlayAlpha = 0.55; }
  }
  const stars = wolf ? createDizzyStars(scene, sparkles) : null;
  if (stars) for (const m of stars.meshes) m.parent = root;
  const poser = createWolfPoser();
  const tmpV = new Vector3();
  let yaw = 0, yawInit = false, time = 0, pose = null, bodyFlash = 0, crystalFlash = 0, crystalGrow = 1, crystalGone = 0, pop = 1;
  let shown = false, finished = false, lastX = null, lastZ = null;
  let friend = null; // T128: after the end scenes the wolf sits friendly at the lake side ({ x, z, heading }); everything else is gone
  const prev = { pillars: def.pillars.map(() => false), cracks: 0, hits: 0, phase: "idle", round: 1, melt: 0, frost: [], state: "idle" };
  const P3 = { x: 0, y: 0, z: 0 };
  // a pose point (wolfPoint: the root frame with the tilt) in world space: wolfPoint already contains the tilt, the root node adds the yaw and
  // the position of the tilt-free frame (placeWolf keeps `base` = the untilted root origin)
  const base = { x: 0, y: 0, z: 0 };
  const poseWorld = (bone, local, out) => {
    const v = wolfPoint(pose, bone, local), s = Math.sin(yaw), c = Math.cos(yaw);
    out.x = base.x + v[0] * c + v[2] * s; out.y = base.y + v[1]; out.z = base.z - v[0] * s + v[2] * c;
    return out;
  };
  const placeWolf = (x, z) => {
    const gOff = groundOffset(pose), t = pose.tilt, pz = pose.pz;
    base.x = x; base.y = g0 + gOff; base.z = z;
    const dy = pz * Math.sin(t), dz = pz - pz * Math.cos(t); // the tilt turns round (0, 0, pz), not the root's origin (see wolfPose tiltPoint)
    wolf.root.position.set(x + dz * Math.sin(yaw), base.y + dy, z + dz * Math.cos(yaw));
    wolf.root.rotation.set(t, yaw, 0);
    for (const n of Object.keys(pose.bones)) { const b = wolf.bones[n], r = pose.bones[n]; if (!b) continue; tmpV.set(r.x, r.y, r.z); b.rotation = tmpV; }
  };
  const showWolf = (on) => { if (wolf && wolf.root.isEnabled() !== on) wolf.root.setEnabled(on); };
  showWolf(false);
  root.setEnabled(false);

  // T128: the friendly sit after the fight: only the wolf, sitting at friend.x / z, the defeated pose (head tilted, tail wag), sparkles now and then
  function updateFriend(dt, feet) {
    let look = 0;
    if (feet) look = wrap(Math.atan2(feet.x - friend.x, feet.z - friend.z) - yaw);
    pose = poser.step(dt, "defeated", look, time);
    placeWolf(friend.x, friend.z);
    wolf.root.scaling.set(1, 1, 1);
    extras.setCrystal(1); extras.setCracks(0); extras.setArmour(null);
    for (const m of wolf.meshes) m.renderOverlay = false;
    extras.armour.renderOverlay = false; extras.crystal.renderOverlay = false;
    if (sparkles && Math.floor(time * 0.8) !== Math.floor((time - dt) * 0.8)) sparkles.burst(friend.x, g0 + WOLF_SIT_TOP, friend.z, 4);
  }

  function update(dt, b, feet) {
    time += dt;
    if (friend && wolf) { updateFriend(dt, feet); return; }
    if (!shown || finished) return;
    pop = Math.min(1, pop + dt / ARENA_VIEW.popIn);
    const phase = b.phase, w = b.wolf;
    // --- pillars: break / grow back ---
    b.pillars.forEach((p, i) => {
      const v = pillars[i];
      if (p.alive && !prev.pillars[i]) { v.grow = 0; if (sparkles) sparkles.burst(p.x, g0 + 0.4, p.z, 6); }
      if (!p.alive && prev.pillars[i] && (phase === "matador" || phase === "pause" || phase === "mirrors")) { // broken (or melted away for the mirror rounds)
        const crash = phase === "matador";
        burstShards(p.x, g0 + (crash ? 1.5 : 0.6), p.z, crash ? 12 : 6, crash ? 4.5 : 1.8, crash ? 7 : 3);
        if (sparkles) sparkles.burst(p.x, g0 + 2, p.z, crash ? 14 : 5);
      }
      prev.pillars[i] = p.alive;
      if (p.alive) v.grow = Math.min(1, v.grow + dt / ARENA_VIEW.regrow);
      const on = p.alive && v.grow > 0.01;
      if (v.mesh.isEnabled() !== on) v.mesh.setEnabled(on);
      if (on) { const k = smooth(v.grow); v.node.scaling.set(0.6 + 0.4 * k, k, 0.6 + 0.4 * k); }
    });
    // --- the lane ---
    const L = b.lane;
    if (L.active && phase === "matador") {
      if (Math.abs(L.len - laneLen) > 0.02) setLane(L.len);
      laneNode.position.set(L.sx, g0 + ARENA_VIEW.laneLift, L.sz);
      laneNode.rotation.y = Math.atan2(L.ux, L.uz);
      const lv = Math.min(1, L.warn * (0.92 + 0.08 * Math.sin(time * (8 + 14 * L.warn))));
      if (Math.abs(lv - laneLevel) > 0.01) paintLane(lv);
      if (!laneMesh.isEnabled()) laneMesh.setEnabled(true);
    } else if (laneMesh.isEnabled()) laneMesh.setEnabled(false);
    // --- mirrors ---
    for (const v of mirrorViews) {
      const m = b.mirrorSets[v.set][v.i], want = phase === "mirrors" && b.mirrors === b.mirrorSets[v.set];
      if (want && !v.shown) { v.shown = true; v.grow = 0; v.node.setEnabled(true); v.yaw = stepHeading(m.step); if (sparkles) sparkles.burst(m.x, g0 + 1.2, m.z, 6); }
      if (!want && v.shown) { v.shown = false; }
      v.grow = Math.min(1, Math.max(0, v.grow + (v.shown ? dt : -dt) / ARENA_VIEW.popIn));
      if (!v.shown && v.grow <= 0) { if (v.node.isEnabled()) v.node.setEnabled(false); continue; }
      const k = smooth(v.grow);
      v.node.scaling.set(k, k, k);
      if (m.step !== v.step) { v.step = m.step; v.flash = ARENA_VIEW.flash; if (sparkles) sparkles.burst(m.x, g0 + 1.6, m.z, 4); }
      if (m.frosted !== v.frosted) { if (sparkles) sparkles.burst(m.x, g0 + 1.4, m.z, m.frosted ? 8 : 5); if (!m.frosted) v.flash = ARENA_VIEW.flash; v.frosted = m.frosted; }
      const goal = stepHeading(m.step), d = wrap(goal - v.yaw), mx = ARENA_VIEW.mirrorTurn * dt;
      v.yaw = wrap(v.yaw + Math.max(-mx, Math.min(mx, d * Math.min(1, dt * 16)))); // a quick smooth turn
      v.turn.rotation.y = v.yaw;
      v.flash = Math.max(0, v.flash - dt);
      const frost = m.frosted, fl = v.flash > 0;
      for (const mm of [v.crystal, v.arrow]) {
        mm.renderOverlay = frost || fl;
        if (frost && !fl) { mm.overlayColor.set(0.94, 0.97, 1); mm.overlayAlpha = 0.78; } else { mm.overlayColor.set(1, 1, 1); mm.overlayAlpha = 0.55; }
      }
    }
    // --- the wolf: position, heading, pose ---
    if (wolf) {
      const fighting = phase === "matador" || phase === "mirrors" || phase === "pause" || phase === "defeated";
      let st = phase === "idle" ? "idle" : phase === "defeated" ? "defeated" : phase === "pause" ? (w.t < 1.2 ? "recover" : "idle") : w.state;
      if (phase === "mirrors" && st === "armoured" && b.melt <= 0) st = "armoured";
      if (!yawInit) { yaw = w.heading; yawInit = true; }
      if (lastX !== null && Math.hypot(w.x - lastX, w.z - lastZ) > 3) { if (sparkles) { sparkles.burst(lastX, g0 + WOLF_TOP, lastZ, 12); sparkles.burst(w.x, g0 + WOLF_TOP, w.z, 16); } pop = 0; yaw = w.heading; } // a new spot (the mirror rounds): it pops over
      lastX = w.x; lastZ = w.z;
      const fast = st === "charge" || st === "slide" || st === "crash";
      yaw = fast ? w.heading : turnToward(yaw, w.heading, dt, 3.5);
      let look = 0;
      if (feet && (st === "watch" || st === "armoured" || st === "crouch" || st === "breathWindup")) look = wrap(Math.atan2(feet.x - w.x, feet.z - w.z) - yaw);
      pose = poser.step(dt, st, look, time);
      placeWolf(w.x, w.z);
      const s = 0.3 + 0.7 * (1 - (1 - pop) * (1 - pop));
      wolf.root.scaling.set(s, s, s);
      // hits and cracks
      if (b.crystalHits > prev.hits || b.cracks > prev.cracks) crystalFlash = ARENA_VIEW.flash;
      if (b.cracks > prev.cracks) { // the crystal shatters (it grows back for the next crash)
        poseWorld("Head", CROWN.at, P3);
        burstShards(P3.x, P3.y, P3.z, 8, 3, 4, 0.6);
        if (sparkles) sparkles.burst(P3.x, P3.y, P3.z, 16);
        crystalGone = 0; crystalGrow = 0;
      }
      if (phase === "matador" && prev.phase !== "matador" && b.round === 1) crystalGrow = 1;
      prev.hits = b.crystalHits; prev.cracks = b.cracks;
      if (crystalGrow < 1) { crystalGone += dt; const [d0, d1] = ARENA_VIEW.crystalRegrow; crystalGrow = smooth((crystalGone - d0) / (d1 - d0)); if (crystalGone > d1) crystalGrow = 1; }
      extras.setCrystal(crystalGrow);
      extras.setCracks(phase === "matador" ? b.crystalHits : 0);
      // the armour: on in the mirror rounds, melting with the beam time; a burst of shards when it is gone
      const armour = phase === "mirrors" ? b.melt / WOLF.meltTime : null;
      if (prev.phase === "mirrors" && phase !== "mirrors") { poseWorld("Spine2", WOLF_PT.armour, P3); burstShards(P3.x, P3.y, P3.z, 14, 4, 5, 0.9); if (sparkles) sparkles.burst(P3.x, P3.y, P3.z, 18); }
      extras.setArmour(armour);
      bodyFlash = Math.max(0, bodyFlash - dt); crystalFlash = Math.max(0, crystalFlash - dt);
      for (const m of wolf.meshes) m.renderOverlay = bodyFlash > 0;
      extras.armour.renderOverlay = bodyFlash > 0;
      extras.crystal.renderOverlay = crystalFlash > 0;
      // dizzy stars over the head
      poseWorld("Head", WOLF_PT.stars, P3);
      stars.update(dt, st === "dizzy" || (st === "crash" && w.t > 0.4), P3);
      // the happy end: sparkles now and then
      if (phase === "defeated" && Math.floor(time * 2) !== Math.floor((time - dt) * 2) && sparkles) sparkles.burst(w.x, g0 + WOLF_SIT_TOP, w.z, 5);
      void fighting;
    }
    // --- the beam ---
    const beam = phase === "mirrors" ? b.beam : null, pts = beam ? beam.points : [];
    for (let i = 0; i < beamSegs.length; i++) {
      const sg = beamSegs[i], a = pts[i], c = pts[i + 1];
      const on = !!(a && c);
      if (sg.isEnabled() !== on) sg.setEnabled(on);
      if (!on) continue;
      const last = i === pts.length - 2 && beam.hitsWolf;
      const ya = g0 + ARENA_VIEW.beamY, yc = last ? g0 + WOLF_CHEST : g0 + ARENA_VIEW.beamY;
      const dx = c.x - a.x, dz = c.z - a.z, dy = yc - ya, len = Math.hypot(dx, dy, dz) || 0.01;
      sg.position.set((a.x + c.x) / 2, (ya + yc) / 2, (a.z + c.z) / 2);
      sg.rotation.set(Math.acos(Math.max(-1, Math.min(1, dy / len))), Math.atan2(dx, dz), 0);
      const sh = 1 + 0.18 * Math.sin(time * 13 + i * 1.7);
      sg.scaling.set(sh, len, sh);
    }
    const end = pts.length >= 2 ? pts[pts.length - 1] : null, sparkOn = !!end && (beam.hitsWolf || !!beam.blockedBy);
    if (spark.isEnabled() !== sparkOn) spark.setEnabled(sparkOn);
    if (sparkOn) {
      const k = beam.hitsWolf ? 1 + 0.35 * Math.sin(time * 18) : 0.55 + 0.1 * Math.sin(time * 9);
      spark.position.set(end.x, g0 + (beam.hitsWolf ? WOLF_CHEST : ARENA_VIEW.beamY), end.z);
      spark.scaling.setAll(k);
      spark.rotation.y = time * 3;
      if (beam.hitsWolf && sparkles && Math.floor(time * 5) !== Math.floor((time - dt) * 5)) sparkles.burst(end.x, g0 + WOLF_CHEST, end.z, 3);
    }
    // --- the frost breath ---
    const br = b.breath, zoneOn = br.active && phase === "mirrors";
    if (zone.isEnabled() !== zoneOn) zone.setEnabled(zoneOn);
    if (zoneOn) {
      const wave = 0.5 + 0.5 * Math.sin(time * (6 + 16 * br.warn));
      zoneMat.alpha = 0.22 + 0.22 * br.warn + 0.16 * br.warn * wave;
      const sc = br.r * (1 + 0.05 * wave * (0.5 + br.warn));
      zone.position.set(br.x, g0 + 0.05, br.z);
      zone.scaling.set(sc, sc, sc);
    }
    const breathing = zoneOn && w.state === "breath" && wolf;
    if (cone.isEnabled() !== breathing) cone.setEnabled(breathing);
    if (breathing) { // from the mouth to the zone
      poseWorld("Head", WOLF_PT.mouth, P3);
      const dx = br.x - P3.x, dy = g0 + 0.3 - P3.y, dz = br.z - P3.z, len = Math.hypot(dx, dy, dz) || 0.01, k = smooth(w.t / 0.2) * (1 - smooth((w.t - WOLF.breathTime + 0.2) / 0.2));
      coneNode.position.set(P3.x, P3.y, P3.z);
      coneNode.rotation.set(Math.acos(Math.max(-1, Math.min(1, dy / len))), Math.atan2(dx, dz), 0);
      coneNode.scaling.set(0.4 + 0.8 * k, len * Math.max(0.05, k), 0.4 + 0.8 * k);
      puffMat.alpha = 0.25 + 0.3 * k;
      if (sparkles && Math.floor(time * 12) !== Math.floor((time - dt) * 12)) sparkles.burst(br.x + (Math.random() - 0.5) * 2, g0 + 0.4, br.z + (Math.random() - 0.5) * 2, 2);
    }
    if (prev.state !== w.state && w.state === "breath" && sparkles) sparkles.burst(br.x, g0 + 0.5, br.z, 14);
    prev.state = w.state;
    updateShards(dt);
    prev.phase = phase; prev.round = b.round;
  }

  return {
    root, wolf, extras, pillars, mirrorViews,
    update,
    /** The fight starts: the wolf, the moonstone and the pillars appear with sparkles (a short pop-in). Stays shown afterwards. */
    show() {
      if (shown) return;
      shown = true; finished = false; pop = 0;
      root.setEnabled(true); showWolf(true);
      if (sparkles) { sparkles.burst(def.wolfHome.x, g0 + WOLF_TOP, def.wolfHome.z, 16); sparkles.burst(def.moon.x, g0 + 1.5, def.moon.z, 8); }
    },
    /** Hide / show everything (a caller may hide the arena while Mikha is far away). */
    setVisible(on) { root.setEnabled(!!on && shown && (!finished || !!friend)); },
    /** The end scenes are done: everything of the fight is gone for good (the wolf too: the outro owns the friendly wolf).
     *  T128: opts.friend = { x, z, heading }: the wolf stays, sitting friendly there (the defeated pose); only the fight pieces go. */
    finish(opts = {}) {
      finished = true;
      if (!(opts.friend && wolf)) { root.setEnabled(false); return; }
      friend = { x: opts.friend.x, z: opts.friend.z, heading: opts.friend.heading || 0 };
      for (const v of pillars) v.mesh.setEnabled(false);
      for (const v of mirrorViews) { v.shown = false; v.grow = 0; v.node.setEnabled(false); }
      for (const m of [laneMesh, spark, zone, cone, shardMesh]) m.setEnabled(false);
      for (const sg of beamSegs) sg.setEnabled(false);
      moonNode.setEnabled(false);
      stars.update(0, false, P3);
      yaw = friend.heading; pop = 1;
      shown = true; root.setEnabled(true); showWolf(true);
      if (pose) placeWolf(friend.x, friend.z);
    },
    /** Solid pieces for the collision world (stage pieces format): the standing pillars, the shown mirrors, the moonstone. */
    colliders(b) {
      const out = [];
      if (finished) return out; // T128: after the fight (the caller adds the friendly wolf's own collider)
      b.pillars.forEach((p) => { if (p.alive) out.push({ type: "disc", x: p.x, y: g0 + 2.2, z: p.z, r: p.r, h: 4.4, barrier: true, wolfPillar: true }); });
      if (b.phase === "mirrors") for (const m of b.mirrors) out.push({ type: "disc", x: m.x, y: g0 + 1.1, z: m.z, r: 0.7, h: 2.2, barrier: true, wolfMirror: true });
      if (shown) out.push({ type: "disc", x: def.moon.x, y: g0 + 1.0, z: def.moon.z, r: 0.95, h: 2.0, barrier: true, wolfMoonstone: true });
      return out;
    },
    /** Changes whenever colliders() would (rebuild the collision world then, like the crystal puzzles' applyCrystalWorld). */
    colliderKey(b) { return b.pillars.map((p) => (p.alive ? 1 : 0)).join("") + "|" + (b.phase === "mirrors" ? b.round : 0) + "|" + (shown ? 1 : 0); },
    /** World point of the forehead crystal now (for the shot aim / the crystal target, T128). */
    crownPoint(out = { x: 0, y: 0, z: 0 }) { return pose ? poseWorld("Head", CROWN.at, out) : out; },
    /** World point of the mouth now (the breath cone starts here). */
    mouthPoint(out = { x: 0, y: 0, z: 0 }) { return pose ? poseWorld("Head", WOLF_PT.mouth, out) : out; },
    /** Where a progress bar could hang (over the wolf's head). */
    barAnchor(out = { x: 0, y: 0, z: 0 }) { return pose ? poseWorld("Head", WOLF_PT.bar, out) : out; },
    /** A white flash: "body" (a shot bounced off the armour / fur), "crystal" (a star hit on the forehead crystal). */
    flash(kind = "body") { if (kind === "crystal") crystalFlash = ARENA_VIEW.flash; else bodyFlash = ARENA_VIEW.flash; },
    counts() {
      const on = scene.meshes.filter((m) => m.isEnabled() && m.isVisible && (m.isDescendantOf(root) || m === root)), tris = on.reduce((n, m) => n + (m.getTotalIndices ? m.getTotalIndices() / 3 : 0), 0);
      return { meshes: on.length, tris: Math.round(tris), materials: mats.length };
    },
    dispose() {
      for (const m of meshes) m.dispose();
      if (extras) extras.dispose();
      if (stars) stars.dispose();
      for (const m of mats) m.dispose();
      if (wolf) wolf.root.parent = null; // the wolf is disposed by its owner
      root.dispose();
    },
  };
}

// ---- the ?wolfdemo preview bot (pure) ----
/** Brute force: the mirror steps of the active set that put the beam on the wolf, fewest shots from now. null when none. */
export function bestMirrorPlan(b) {
  const set = b.mirrors, n = set.length;
  if (!n) return null;
  const ms = set.map((m) => ({ x: m.x, z: m.z, r: m.r, step: m.step, frosted: false }));
  let best = null, cost = Infinity;
  for (let c = 0; c < WOLF.mirrorSteps ** n; c++) {
    let k = c, shots = 0;
    for (let i = 0; i < n; i++) { ms[i].step = k % WOLF.mirrorSteps; k = Math.floor(k / WOLF.mirrorSteps); shots += (ms[i].step - set[i].step + WOLF.mirrorSteps) % WOLF.mirrorSteps; }
    if (shots >= cost) continue;
    if (traceBeamPath(b.def.moon, ms, b.wolf, b.def.arena).hitsWolf) { cost = shots; best = ms.map((m) => m.step); }
  }
  return best;
}

/**
 * A scripted player for the ?wolfdemo preview: walks to stand in front of a pillar, steps aside when the lane locks, shoots the crystal while
 * the wolf is dizzy, turns the mirrors one shot at a time (frosted ones first) and steps out of the breath zone. Rules stay in wolfBoss.js.
 * @returns {{step:(dt:number, feet:{x:number,y:number,z:number})=>{feet:{x:number,y:number,z:number}, face:{x:number,z:number}|null, shots:object[]}}}
 */
export function createWolfDemoBot(b, { speed = 4.5, shotEvery = 0.45, mirrorEvery = 0.8, dizzyWait = 1.2 } = {}) {
  const A = b.def.arena, g = b.def.groundY;
  let goal = null, side = null, shotT = 0, lastState = "", plan = null;
  const inside = (p, m = 2) => { const dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz), lim = A.r - m; return d <= lim ? p : { x: A.x + (dx / d) * lim, z: A.z + (dz / d) * lim }; };
  const pickSpot = () => { // in front of the live pillar farthest from the wolf (at least 5 m), on the wolf's side of it
    const w = b.wolf;
    let best = null, bd = -1;
    for (const p of b.pillars) { if (!p.alive) continue; const d = Math.hypot(p.x - w.x, p.z - w.z); if (d > 5 && d > bd) { bd = d; best = p; } }
    if (!best) return inside({ x: A.x, z: A.z });
    const ux = (best.x - w.x) / bd, uz = (best.z - w.z) / bd;
    return inside({ x: best.x - ux * (best.r + 2.6), z: best.z - uz * (best.r + 2.6) });
  };
  return {
    step(dt, feet) {
      const f = { x: feet.x, y: g, z: feet.z }, shots = [];
      let face = { x: b.wolf.x, z: b.wolf.z };
      const w = b.wolf, st = b.phase === "matador" || b.phase === "mirrors" ? w.state : b.phase;
      if (st !== lastState) { if (st === "watch") { goal = pickSpot(); side = null; } lastState = st; shotT = 0; }
      shotT += dt;
      if (b.phase === "matador") {
        if (st === "crouch" && b.lane.active) {
          if (b.lane.locked || w.t > WOLF.crouch - WOLF.crouchLock + 0.05) { // the last moment: step aside, across the lane
            if (!side) { const sgn = ((f.x - A.x) * b.lane.uz - (f.z - A.z) * b.lane.ux) > 0 ? -1 : 1; side = inside({ x: f.x + b.lane.uz * 3.6 * sgn, z: f.z - b.lane.ux * 3.6 * sgn }); }
            goal = side;
          } else goal = null; // stand still while it aims (moving re-aims)
        } else if (st === "dizzy" && w.t > dizzyWait && shotT >= shotEvery) { shots.push(b.crystalTarget); shotT = 0; }
        else if (st === "slide" || st === "recover") goal = null;
      } else if (b.phase === "mirrors") {
        const br = b.breath;
        if (br.active && Math.hypot(f.x - br.x, f.z - br.z) < br.r + 1.0) { // out of the red zone (it was put at her feet: step sideways, across the wolf's line)
          let dx = f.x - br.x, dz = f.z - br.z, d = Math.hypot(dx, dz);
          if (d < 0.3) { dx = -(br.z - w.z); dz = br.x - w.x; d = Math.hypot(dx, dz) || 1; }
          goal = inside({ x: br.x + (dx / d) * (br.r + 2.5), z: br.z + (dz / d) * (br.r + 2.5) });
        }
        else if (!goal || Math.hypot(goal.x - f.x, goal.z - f.z) < 0.1) goal = null;
        const frosted = b.mirrors.find((m) => m.frosted);
        if (shotT >= mirrorEvery) {
          if (frosted) { shots.push(frosted.target); face = { x: frosted.x, z: frosted.z }; shotT = 0; }
          else if (!b.beam.hitsWolf) {
            plan = bestMirrorPlan(b);
            const i = plan ? plan.findIndex((s, k) => s !== b.mirrors[k].step) : -1;
            if (i >= 0) { shots.push(b.mirrors[i].target); face = { x: b.mirrors[i].x, z: b.mirrors[i].z }; shotT = 0; }
          }
        }
      }
      if (goal) {
        const dx = goal.x - f.x, dz = goal.z - f.z, d = Math.hypot(dx, dz), m = Math.min(d, speed * (side ? 1.3 : 1) * dt);
        if (d > 1e-3) { f.x += (dx / d) * m; f.z += (dz / d) * m; }
      }
      return { feet: f, face, shots };
    },
  };
}
