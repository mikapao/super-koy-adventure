// T162: Magic Puppupping's Magic Show, the fight visuals in the castle theatre. Draws the state of src/logic/puppuppingBoss.js (T159); makes no
// rules of its own (the pure half: puppuppingShow.js). Pattern: wolfArena.js (T127). Everything is built once at stage build (before the shader
// warm-up) and the fight pieces start hidden (show() when the fight starts):
//   * 4 Puppupping figures (T158 model, createPuppupping: 2 materials shared, never cloned), each posed by its own T160 poser fed the same
//     state, so the copies move in step; figure 0 is her (b.her), 1-3 the Act 1 copies; popped copies burst into confetti, the copies vanish
//     when the real one is found; Act 2 she floats (her y), Act 3 she pulls at home, still wrapped in the strings at the defeat;
//   * T164 (owner 2026-12-27, replaces the shadow tell): every shown figure stands in the same soft dark round blob; the "mirror" rounds draw
//     the copies as mirror images of her (a negative x scale on the copy's root: the wand in the other hand, the bangs lock on the other side;
//     Babylon flips the face culling for a negative world determinant, so no face turns inside out, and no shader changes); in the "follow"
//     round she bows (puppuppingShow.js revealBow, added on top of the T160 pose) under a sparkle burst while the copies stand idle; the 3
//     puppets get a blob each too;
//   * red warning zones (b.zones): a pulsing red disc with a bright rim and an inner disc growing with the warning;
//   * T164 section 6: the posing figures' star bolt = the moon-ball mesh (glow material, its bright white colours) growing at the shooter's
//     wand while it winds up, then flying its arc with the trail to the red zone; a gold burst where it lands (no new mesh or material);
//     T167: the same bolt from his wand in Act 3 (he keeps pulling the strings; a wand flick as it leaves);
//   * the moon ball (lavender glow, a little trail; it leaves from her wand, flies back brighter when shot); the sour ball (green, bumpy,
//     wobbly; a "bonk" spark when shot, a splat when it lands);
//   * 3 big candy puppets (the T149 dessert walkers gummy / cupcake / candycorn scaled to PUPP.puppetHeight) with a marionette bob, the stomp
//     (lift, slam); 2 glowing strings each from the puppet's top to her paws, dimming and fraying with each shot, whipping back when cut;
//     freed puppets walk to their seats and sit cheering; + the audience: every other seat filled with a small sitting candy puppet
//     (3 instanced low-poly looks);
//   * tangled: glowing loops wrap her when all 3 are free; dizzy stars (arena.js createDizzyStars), soft white hit flashes, confetti bursts;
//   * the cauldron steam (castle.js's matCastleMist sprites): sour green / purple puffs; pink and calm once clean (at the defeat, or setClean).
// Render rules (T48 / T49): every material is made once here (never cloned) with the light plugin at creation (seeThrough); all meshes exist
// before warmShaders; visibility switches and vertex rewrites never change a shader.
//
// createPuppArena(scene, def, { sparkles, castle, seats }) -> { root, figures, update(dt, fight, feet), show(), setVisible(on), finish(),
//   setClean(on), flash(kind), barAnchor(out), headPoint(out), wandPoint(out), escape(view), escapeFx(event), info(), counts(), dispose() }
//   T163: with the rules' b.hand set (setPuppHand: the balls leave from the drawn wand) the balls are drawn where the rules have them.
//   T166 (owner 2026-12-30: he stays a villain, no friend; replaces T163's friendly Puppupping on the stage): escape(view) draws the escape
//   scene instead of the fight (logic/puppuppingEscape.js views: only him, shaking off the strings, rising, zooming up, then outside over the
//   spire and away; his sparkle trail; the last twinkle = one more small mesh on the glow material); escapeFx(event) = the bursts of its
//   moments (shake, zoom, poof, pop, twinkle); escape(null) leaves it. finish() hides every fight piece (the stage is empty afterwards).
//   def = the stage file's arena entry (T159 def); castle = castle.js look (steam material + anchor, setClean), seats = the audience places
//   (stage file "seats": { x, y (seat top), z }); fight = a T159 fight object; feet = Koy's feet. Shot targets: the fight's own (b.targets).
// createPuppDemoBot(fight) (puppuppingShow.js, re-exported): the ?puppdemo scripted player.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import "@babylonjs/core/Meshes/instancedMesh"; // side effect: mesh.createInstance() (the audience)
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOverlay (the soft hit flash)
import { PUPP } from "../../logic/puppuppingBoss.js";
import { seeThrough, naturalMaterial } from "../../world/pieces.js";
import { MIST_TEX } from "../../world/dessert/mistTex.js";
import { GATE_SMOKE } from "../../world/dessert/riverMist.js";
import { buildKind } from "../enemies/models.js";
import { createDizzyStars } from "./arena.js";
import { createPuppupping } from "./puppupping.js";
import { createPuppuppingPoser, pupPoint, handPoint, wandPoint as poseWand } from "./puppuppingPose.js";
import { SHOW_VIEW, PUPPET_KINDS, starView, figureViews, shadowViews, zoneViews, stringViews, puppetShown, puppetMotion, floorY, stringPath, crowdGeometry, createPuppDemoBot } from "./puppuppingShow.js";

// T164: her bow on top of a T160 pose (w 0..1): leaning forward from the hips, a nod, the free paw sweeping in front, the wand arm out
function addBow(pose, w) {
  const B = SHOW_VIEW.bow, bn = pose.bones;
  bn.torso_pivot.x += B.torso * w; bn.head_pivot.x += B.head * w;
  bn.arm_L_pivot.y += B.armL * w; bn.arm_R_pivot.z += B.armR * w;
}

export { createPuppDemoBot };
export const ARENA_LOOK = {
  flash: 0.14, popIn: 0.35, ballR: 0.42, sourR: 0.45, stringR: 0.035, loopR: 0.04, stringSeg: 10, trail: 12, confetti: 80,
  steam: 10, gold: [1.0, 0.86, 0.5], lilac: [0.86, 0.72, 1.0],
  loops: [[0.3, 0.6, 0.18], [0.48, 0.66, -0.22], [0.68, 0.76, 0.12]], // tangled: [height over her feet, radius, tilt]
  head: [0, 1.45, 0], bar: [0, 1.85, 0],                              // local to head_pivot: the dizzy stars, the progress bar
  crowdGloom: [0.74, 0.7, 0.86],                                      // T165: the audience's vertex colours (the house lights dimmed)
};
const CONFETTI = [[1, 0.55, 0.75], [1, 0.88, 0.35], [0.5, 0.95, 0.8], [0.75, 0.6, 1], [1, 1, 1], [0.55, 0.8, 1]];
const SOUR_BITS = [[0.55, 0.9, 0.25], [0.75, 1, 0.35], [0.4, 0.7, 0.2]];
const LAV_BITS = [[0.86, 0.72, 1], [1, 0.92, 1], [0.7, 0.55, 0.95]];
const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const inAct = (b) => b.phase === "act1" || b.phase === "act2" || b.phase === "act3";

// an updatable mesh from flat arrays (unlit pieces: normals all up)
function dynMesh(scene, name, nVerts, indices, colors, mat, parent) {
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = new Float32Array(nVerts * 3); vd.normals = new Float32Array(nVerts * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  vd.colors = colors; vd.indices = indices;
  vd.applyToMesh(m, true);
  m.material = mat; m.isPickable = false; m.parent = parent; m.alwaysSelectAsActiveMesh = true;
  return m;
}
// a 3-sided tube along points (open ends), written into P from vertex v0; returns the next vertex
function fillTube(P, v0, pts, r, closed = false) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = c.x - a.x, ty = c.y - a.y, tz = c.z - a.z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let ux = ty * 0 - tz * 1, uy = tz * 0 - tx * 0, uz = tx * 1 - ty * 0; // t x (0, 1, 0)
    if (Math.hypot(ux, uy, uz) < 0.2) { ux = 0; uy = tz; uz = -ty; } // (near vertical: t x (1, 0, 0))
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
    for (let s = 0; s < 3; s++) {
      const an = (s / 3) * Math.PI * 2, cc = Math.cos(an) * r, ss = Math.sin(an) * r, v = (v0 + i * 3 + s) * 3;
      P[v] = pts[i].x + ux * cc + wx * ss; P[v + 1] = pts[i].y + uy * cc + wy * ss; P[v + 2] = pts[i].z + uz * cc + wz * ss;
    }
  }
  return v0 + n * 3;
}
function tubeIndices(out, v0, n, closed = false) {
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) for (let s = 0; s < 3; s++) {
    const a = v0 + i * 3 + s, b = v0 + i * 3 + ((s + 1) % 3), c = v0 + ((i + 1) % n) * 3 + s, d = v0 + ((i + 1) % n) * 3 + ((s + 1) % 3);
    out.push(a, c, b, b, c, d);
  }
}
// a flat disc fan (n segments) of rings [[r, alpha], ...] from the middle out; written at (x, y, z) scaled by R
const DISC_N = 28;
function discRings(rings) { return rings.length * DISC_N + 1; }
function discIndices(out, v0, nRings) {
  for (let k = 0; k < DISC_N; k++) out.push(v0, v0 + 1 + ((k + 1) % DISC_N), v0 + 1 + k);
  for (let r = 1; r < nRings; r++) for (let k = 0; k < DISC_N; k++) {
    const a = v0 + 1 + (r - 1) * DISC_N + k, b = v0 + 1 + (r - 1) * DISC_N + ((k + 1) % DISC_N), c = v0 + 1 + r * DISC_N + k, d = v0 + 1 + r * DISC_N + ((k + 1) % DISC_N);
    out.push(a, b, d, a, d, c);
  }
}
function fillDisc(P, v0, x, y, z, radii) {
  P[v0 * 3] = x; P[v0 * 3 + 1] = y; P[v0 * 3 + 2] = z;
  radii.forEach((R, r) => { for (let k = 0; k < DISC_N; k++) { const a = (k / DISC_N) * Math.PI * 2, v = (v0 + 1 + r * DISC_N + k) * 3; P[v] = x + Math.cos(a) * R; P[v + 1] = y; P[v + 2] = z + Math.sin(a) * R; } });
}
function colourDisc(C, v0, rgb, alphas) { // alphas[0] = the middle, then one per ring
  const set = (v, a) => { C[v * 4] = rgb[0]; C[v * 4 + 1] = rgb[1]; C[v * 4 + 2] = rgb[2]; C[v * 4 + 3] = a; };
  set(v0, alphas[0]);
  for (let r = 0; r + 1 < alphas.length; r++) for (let k = 0; k < DISC_N; k++) set(v0 + 1 + r * DISC_N + k, alphas[r + 1]);
}
// a vertex-coloured ico ball (flat facets); bump(x, y, z) -> radius factor, tone(face) -> rgb
function colouredBall(scene, name, r, sub, bump, tone, mat, parent) {
  const m = CreateIcoSphere(name, { radius: r, subdivisions: sub, flat: true, updatable: false }, scene);
  const P = m.getVerticesData(VertexBuffer.PositionKind), n = P.length / 3, C = new Float32Array(n * 4);
  if (bump) { for (let i = 0; i < n; i++) { const k = bump(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); P[i * 3] *= k; P[i * 3 + 1] *= k; P[i * 3 + 2] *= k; } }
  const N = new Float32Array(n * 3);
  VertexData.ComputeNormals(P, m.getIndices(), N);
  for (let f = 0; f < n / 3; f++) { const c = tone(f, N[f * 9 + 1]); for (let j = 0; j < 3; j++) { const v = f * 3 + j; C[v * 4] = c[0]; C[v * 4 + 1] = c[1]; C[v * 4 + 2] = c[2]; C[v * 4 + 3] = 1; } }
  m.setVerticesData(VertexBuffer.PositionKind, P, false);
  m.setVerticesData(VertexBuffer.NormalKind, N, false);
  m.setVerticesData(VertexBuffer.ColorKind, C, true);
  m.material = mat; m.isPickable = false; m.parent = parent;
  return m;
}
const hash = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

export function createPuppArena(scene, def, opts = {}) {
  const { sparkles = null, castle = null, seats = [] } = opts;
  const g0 = def.groundY, A = ARENA_LOOK;
  const root = new TransformNode("pupp-arena", scene);
  const mats = [], meshes = [];
  const mk = (name, f) => { const m = new StandardMaterial(name, scene); m.specularColor = Color3.Black(); f(m); seeThrough(m); mats.push(m); return m; }; // the light plugin at creation, never cloned
  const glowMat = mk("pupp-show-glow", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; });
  const candyMat = mk("pupp-show-candy", (m) => { m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(0.5, 0.5, 0.5); });
  naturalMaterial(candyMat);
  const zoneMat = mk("pupp-show-zone", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.zOffset = -3; m.alpha = 0.99; });
  const shadowMat = mk("pupp-show-shadow", (m) => { m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.White(); m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.zOffset = -2; m.alpha = 0.99; });

  // ---- the 4 figures (2 shared materials: matPuppupping + matPuppuppingOrb) ----
  const figures = [0, 1, 2, 3].map((i) => {
    const f = createPuppupping(scene, { parent: root, name: "pupp-figure-" + i });
    for (const m of f.meshes) { m.overlayColor = new Color3(1, 1, 1); m.overlayAlpha = 0.55; m.renderOverlay = false; }
    f.root.setEnabled(false);
    return { model: f, poser: createPuppuppingPoser(), pose: null, shown: false, pop: 1 };
  });
  const views = [], shadowList = [];

  // ---- the floor blobs (her + 3 puppets + T164: the 3 copies) and the red zones: one updatable mesh each ----
  const SH_RINGS = [0.55, 0.82, 1], shN = discRings(SH_RINGS), shIdx = [], SH_N = 7; // [her, puppet 0..2, copy 1..3]
  for (let s = 0; s < SH_N; s++) discIndices(shIdx, s * shN, SH_RINGS.length);
  const shCols = new Float32Array(SH_N * shN * 4);
  const shadowMesh = dynMesh(scene, "pupp-shadows", SH_N * shN, shIdx, shCols, shadowMat, root);
  shadowMesh.hasVertexAlpha = true; meshes.push(shadowMesh);
  const shPos = new Float32Array(SH_N * shN * 3);
  const shFigure = (i) => (i === 0 ? 0 : i >= 4 ? i - 3 : -1); // blob i -> its figure (or -1: a puppet's)
  const ZN_RINGS = 4, znN = (2 * DISC_N + 1) + (ZN_RINGS * DISC_N + 1), znIdx = []; // per zone: the inner fill disc (2 rings) + the outer disc with its rim (4 rings)
  for (let z = 0; z < 2; z++) { discIndices(znIdx, z * znN, 2); discIndices(znIdx, z * znN + (2 * DISC_N + 1), ZN_RINGS); }
  const znCols = new Float32Array(2 * znN * 4);
  const zoneMesh = dynMesh(scene, "pupp-zones", 2 * znN, znIdx, znCols, zoneMat, root);
  zoneMesh.hasVertexAlpha = true; zoneMesh.setEnabled(false); meshes.push(zoneMesh);
  const znPos = new Float32Array(2 * znN * 3);

  // ---- the moon ball, its trail; the sour ball ----
  const ball = colouredBall(scene, "pupp-moon-ball", A.ballR, 2, null, (f, ny) => { const k = 0.86 + 0.14 * ny + 0.05 * hash(f); return [A.lilac[0] * k, A.lilac[1] * k, Math.min(1, A.lilac[2] * k + 0.02)]; }, glowMat, root);
  const ballCols = ball.getVerticesData(VertexBuffer.ColorKind), ballBright = new Float32Array(ballCols.length);
  for (let i = 0; i < ballCols.length; i += 4) { ballBright[i] = 1; ballBright[i + 1] = 0.94 + 0.06 * ballCols[i + 1]; ballBright[i + 2] = 1; ballBright[i + 3] = 1; }
  ball.setEnabled(false); meshes.push(ball);
  let ballLook = "lilac";
  const sour = colouredBall(scene, "pupp-sour-ball", A.sourR, 2, (x, y, z) => 1 + 0.12 * Math.sin(x * 19 + y * 7) * Math.cos(z * 17 - y * 5),
    (f) => { const h = hash(f, 3); return h < 0.18 ? [0.28, 0.52, 0.12] : h < 0.6 ? [0.55, 0.88, 0.22] : [0.66, 0.95, 0.3]; }, candyMat, root);
  sour.setEnabled(false); meshes.push(sour);

  // ---- bits: confetti and the ball's trail (octahedra, one mesh each, rewritten while alive) ----
  const makeBits = (name, N, palette) => {
    const idx = [], cols = new Float32Array(N * 6 * 4);
    const F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
    for (let i = 0; i < N; i++) { for (const f of F) idx.push(i * 6 + f[0], i * 6 + f[1], i * 6 + f[2]); const c = palette[i % palette.length]; for (let v = 0; v < 6; v++) cols.set([c[0], c[1], c[2], 1], (i * 6 + v) * 4); }
    const mesh = dynMesh(scene, name, N * 6, idx, cols, glowMat, root);
    mesh.setEnabled(false); meshes.push(mesh);
    return { mesh, N, cols, pos: new Float32Array(N * 6 * 3), list: Array.from({ length: N }, () => ({ t: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.08, a: 0, b: 0, sa: 0, sb: 0, flat: 0.35 })), next: 0, dirtyCols: false };
  };
  const confetti = makeBits("pupp-confetti", A.confetti, CONFETTI);
  const trail = makeBits("pupp-ball-trail", A.trail, LAV_BITS);
  const recolour = (bits, i, c) => { for (let v = 0; v < 6; v++) bits.cols.set([c[0], c[1], c[2], 1], (i * 6 + v) * 4); bits.dirtyCols = true; };
  const burst = (x, y, z, n, { spread = 2.2, up = 3.2, palette = null, size = 0.09, life = 1.6 } = {}) => {
    const B = confetti;
    for (let k = 0; k < n; k++) {
      const s = B.list[B.next], i = B.next; B.next = (B.next + 1) % B.N;
      const a = Math.random() * Math.PI * 2, v = spread * (0.35 + Math.random() * 0.8);
      Object.assign(s, { t: 0, life: life * (0.75 + Math.random() * 0.5), x, y, z, vx: Math.cos(a) * v, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * v, s: size * (0.7 + Math.random() * 0.7), a: Math.random() * 6, b: Math.random() * 6, sa: 3 + Math.random() * 6, sb: 2 + Math.random() * 5, flat: 0.3 });
      recolour(B, i, (palette || CONFETTI)[Math.floor(Math.random() * (palette || CONFETTI).length)]);
    }
  };
  const writeBit = (P, i, s, k) => {
    const ca = Math.cos(s.a), sa = Math.sin(s.a), cb = Math.cos(s.b), sb = Math.sin(s.b), r = s.s * k, h = r * s.flat;
    const L = [[r, 0, 0], [-r, 0, 0], [0, 0, r], [0, 0, -r], [0, h, 0], [0, -h, 0]];
    for (let v = 0; v < 6; v++) {
      let [x, y, z] = L[v];
      [y, z] = [y * cb - z * sb, y * sb + z * cb]; [x, z] = [x * ca + z * sa, -x * sa + z * ca];
      const o = (i * 6 + v) * 3; P[o] = s.x + x; P[o + 1] = s.y + y; P[o + 2] = s.z + z;
    }
  };
  const updateConfetti = (dt) => {
    const B = confetti;
    let any = false;
    for (let i = 0; i < B.N; i++) {
      const s = B.list[i];
      s.t += dt;
      const live = s.t < s.life;
      if (live) {
        any = true;
        s.vy -= 6 * dt; const drag = Math.exp(-2.2 * dt); s.vx *= drag; s.vz *= drag; if (s.vy < -1.6) s.vy = -1.6; // confetti flutters down
        s.x += s.vx * dt + Math.sin(s.t * 6 + i) * 0.4 * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += s.sa * dt; s.b += s.sb * dt;
        const fl = floorY(def, s.x, s.z) + 0.03; if (s.y < fl) { s.y = fl; s.vy = 0; s.vx *= 0.5; s.vz *= 0.5; s.sa *= 0.8; s.sb *= 0.8; }
      }
      writeBit(B.pos, i, s, live ? 1 - smooth((s.t - s.life * 0.75) / (s.life * 0.25)) : 0);
    }
    if (any || B.mesh.isEnabled()) B.mesh.updateVerticesData(VertexBuffer.PositionKind, B.pos);
    if (B.dirtyCols && any) { B.mesh.updateVerticesData(VertexBuffer.ColorKind, B.cols); B.dirtyCols = false; }
    if (B.mesh.isEnabled() !== any) B.mesh.setEnabled(any);
  };
  const trailPts = Array.from({ length: A.trail }, () => ({ x: 0, y: 0, z: 0, age: 9 }));
  let trailNext = 0, trailClock = 0;
  const updateTrail = (dt, on, x, y, z, size = 1) => { // (T166: size = the escape's bigger trail outside)
    trailClock += dt;
    if (on && trailClock > 0.035) { trailClock = 0; Object.assign(trailPts[trailNext], { x, y, z, age: 0, size }); trailNext = (trailNext + 1) % A.trail; }
    let any = false;
    trailPts.forEach((p, i) => {
      p.age += dt;
      const k = Math.max(0, 1 - p.age / 0.42);
      if (k > 0) any = true;
      writeBit(trail.pos, i, { x: p.x, y: p.y, z: p.z, s: 0.2 * k * (p.size || 1), a: p.age * 9 + i, b: i * 0.7, flat: 1 }, k > 0 ? 1 : 0);
    });
    if (any || trail.mesh.isEnabled()) trail.mesh.updateVerticesData(VertexBuffer.PositionKind, trail.pos);
    if (trail.mesh.isEnabled() !== any) trail.mesh.setEnabled(any);
  };

  // ---- the 3 big puppets ----
  const puppets = PUPPET_KINDS.map((kind, p) => {
    const body = buildKind(kind).body;
    let top = 0;
    for (let i = 1; i < body.p.length; i += 3) top = Math.max(top, body.p[i]);
    const node = new TransformNode("pupp-puppet-" + kind, scene); node.parent = root;
    const scaleNode = new TransformNode("pupp-puppet-scale-" + kind, scene); scaleNode.parent = node;
    const m = new Mesh("pupp-puppet-" + kind + "-mesh", scene), vd = new VertexData();
    vd.positions = body.p; vd.normals = body.n; vd.colors = body.c; vd.indices = Array.from({ length: body.p.length / 3 }, (_, i) => i);
    vd.applyToMesh(m); m.material = candyMat; m.isPickable = false; m.parent = scaleNode;
    const k = PUPP.puppetHeight / top;
    m.scaling.setAll(k);
    meshes.push(m);
    node.setEnabled(false);
    return { kind, node, scaleNode, mesh: m, k, top: PUPP.puppetHeight, shown: false, pop: 1, tris: body.p.length / 9 };
  });

  // ---- the strings (6 tubes, one mesh) and the tangle loops (one mesh) ----
  const NS = A.stringSeg + 1, strVerts = 6 * NS * 3, strIdx = [];
  for (let s = 0; s < 6; s++) tubeIndices(strIdx, s * NS * 3, NS);
  const strCols = new Float32Array(strVerts * 4), strPos = new Float32Array(strVerts * 3);
  const stringMesh = dynMesh(scene, "pupp-strings", strVerts, strIdx, strCols, glowMat, root);
  stringMesh.setEnabled(false); meshes.push(stringMesh);
  const strState = Array.from({ length: 6 }, () => ({ left: PUPP.stringShots, snap: -1, flash: 0, from: { x: 0, y: 0, z: 0 } }));
  const pathTmp = [];
  const LOOP_N = 16, loopVerts = A.loops.length * LOOP_N * 3, loopIdx = [];
  A.loops.forEach((_, i) => tubeIndices(loopIdx, i * LOOP_N * 3, LOOP_N, true));
  const loopCols = new Float32Array(loopVerts * 4);
  for (let v = 0; v < loopVerts; v++) loopCols.set([A.gold[0], A.gold[1], A.gold[2], 1], v * 4);
  const loopMesh = dynMesh(scene, "pupp-tangle", loopVerts, loopIdx, loopCols, glowMat, root);
  loopMesh.setEnabled(false); meshes.push(loopMesh);
  const loopPos = new Float32Array(loopVerts * 3), loopPts = Array.from({ length: LOOP_N }, () => ({ x: 0, y: 0, z: 0 }));
  let wrapT = -1;

  // ---- the audience (always shown with the theatre: not under root) ----
  const crowdNode = new TransformNode("pupp-audience", scene);
  const crowdSrc = PUPPET_KINDS.map((kind) => {
    const gq = crowdGeometry(kind), m = new Mesh("pupp-audience-" + kind, scene), vd = new VertexData(), dim = A.crowdGloom;
    const cols = gq.colors.map((v, k) => (k % 4 === 3 ? v : v * dim[k % 4])); // (T165: the house lights dimmed over the audience)
    vd.positions = gq.positions; vd.normals = gq.normals; vd.colors = cols; vd.indices = gq.indices;
    vd.applyToMesh(m); m.material = candyMat; m.isPickable = false; m.parent = crowdNode; m.setEnabled(false);
    meshes.push(m);
    return { m, tris: gq.tris };
  });
  const S = def.stage;
  const crowd = seats.map((p, i) => {
    const look = Math.floor(hash(i, 7) * 3), inst = crowdSrc[look].m.createInstance("pupp-fan-" + i), sc = 0.92 + 0.2 * hash(i, 2);
    inst.parent = crowdNode; inst.isPickable = false;
    inst.position.set(p.x, p.y, p.z); inst.rotation.y = Math.atan2(S.x - p.x, S.z - p.z); inst.scaling.setAll(sc);
    return { inst, x: p.x, y: p.y, z: p.z, ph: hash(i, 5) * 6.28, look };
  });
  let cheer = 0.15;

  // ---- the cauldron steam (castle.js's smoke material; always on, outside root) ----
  let steam = null, clean = !!(castle && castle.clean && castle.clean()), cleanK = clean ? 1 : 0;
  if (castle && castle.mistMaterial && castle.cauldronTop) {
    const N = A.steam, idx = [], uvs = new Float32Array(N * 8), T = MIST_TEX.sprite;
    for (let k = 0; k < N; k++) {
      idx.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3);
      const sp = k % T.n, u0 = sp / T.n + T.pad, u1 = (sp + 1) / T.n - T.pad;
      uvs.set([u0, T.v0, u1, T.v0, u1, T.v1, u0, T.v1], k * 8);
    }
    const m = new Mesh("pupp-cauldron-steam", scene), vd = new VertexData();
    vd.positions = new Float32Array(N * 12); vd.normals = new Float32Array(N * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)); vd.colors = new Float32Array(N * 16); vd.uvs = uvs; vd.indices = idx;
    vd.applyToMesh(m, true);
    m.material = castle.mistMaterial; m.hasVertexAlpha = true; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    meshes.push(m);
    steam = { mesh: m, N, top: castle.cauldronTop, pos: new Float32Array(N * 12), cols: new Float32Array(N * 16), clock: 0 };
  }
  const camR = [1, 0, 0], camU = [0, 1, 0];
  function updateSteam(dt) {
    if (!steam) return;
    steam.clock += dt;
    cleanK = Math.max(0, Math.min(1, cleanK + (clean ? dt / 2 : -dt / 2)));
    const cam = scene.activeCamera;
    if (cam) { const w = cam.getWorldMatrix(), r = w.getRow(0), u = w.getRow(1); if (r && u) { camR[0] = r.x; camR[1] = r.y; camR[2] = r.z; camU[0] = u.x; camU[1] = u.y; camU[2] = u.z; } }
    const T = steam.top, ck = smooth(cleanK), life = 3.0 + 1.6 * ck, rise = 3.4 - 1.0 * ck, a0 = 0.62 - 0.27 * ck;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < steam.N; k++) {
      const age = ((steam.clock / life + k / steam.N) % 1 + 1) % 1, sw = k * 2.4, env = smooth(age / 0.2) * smooth((1 - age) / 0.45);
      const x = T.x + 0.35 * Math.sin(sw + age * 5) * (1 - 0.6 * ck), y = T.y + 0.1 + age * rise, z = T.z + 0.35 * Math.cos(sw * 1.3 + age * 4) * (1 - 0.6 * ck);
      const r = (0.4 + 1.0 * age) * (1 - 0.15 * ck), polluted = k % GATE_SMOKE.lilacEvery === 1 ? GATE_SMOKE.lilac : GATE_SMOKE.green, pink = k % 2 ? [1, 0.66, 0.84] : [1, 0.84, 0.92];
      const c = [0, 1, 2].map((j) => polluted[j] + (pink[j] - polluted[j]) * ck);
      for (let j = 0; j < 4; j++) {
        const ax = corners[j][0] * r, ay = corners[j][1] * r * 0.85, v = 4 * k + j;
        steam.pos[v * 3] = x + camR[0] * ax + camU[0] * ay; steam.pos[v * 3 + 1] = y + camR[1] * ax + camU[1] * ay; steam.pos[v * 3 + 2] = z + camR[2] * ax + camU[2] * ay;
        steam.cols[v * 4] = c[0]; steam.cols[v * 4 + 1] = c[1]; steam.cols[v * 4 + 2] = c[2]; steam.cols[v * 4 + 3] = a0 * env;
      }
    }
    steam.mesh.updateVerticesData(VertexBuffer.PositionKind, steam.pos);
    steam.mesh.updateVerticesData(VertexBuffer.ColorKind, steam.cols);
  }

  // ---- dizzy stars ----
  const stars = createDizzyStars(scene, sparkles);
  for (const m of stars.meshes) m.parent = root;

  // ---- T166: the escape's last twinkle (a flat 4-point star, two layers, always facing the camera; the glow material, like the confetti) ----
  const twinkle = (() => {
    const P = [0, 0, 0], C = [1, 1, 1, 1], I = [];
    const layer = (R, r, rot, tip) => {
      const c0 = P.length / 3 - 1;
      for (let i = 0; i < 8; i++) { const a = rot + (i * Math.PI) / 4, q = i % 2 ? r : R; P.push(Math.sin(a) * q, Math.cos(a) * q, 0); C.push(...(i % 2 ? [1, 0.97, 0.86, 1] : tip)); }
      for (let i = 0; i < 8; i++) I.push(0, c0 + 1 + i, c0 + 1 + ((i + 1) % 8));
    };
    layer(1, 0.16, 0, [1, 0.88, 0.45, 1]);
    layer(0.55, 0.12, Math.PI / 4, [1, 0.75, 0.9, 1]);
    const m = new Mesh("pupp-escape-twinkle", scene), vd = new VertexData();
    vd.positions = P; vd.colors = C; vd.indices = I; vd.normals = P.map((_, i) => (i % 3 === 2 ? -1 : 0));
    vd.applyToMesh(m);
    m.material = glowMat; m.isPickable = false; m.parent = root; m.billboardMode = TransformNode.BILLBOARDMODE_ALL; m.alwaysSelectAsActiveMesh = true;
    m.setEnabled(false); meshes.push(m);
    return m;
  })();

  // ---- state ----
  let shown = false, finished = false, time = 0, bodyFlash = 0, sourBonk = 0, cheerKick = 0, bowPeak = false;
  let esc = null; // T166: the escape scene's view (logic/puppuppingEscape.js), set every frame by main.js while it plays
  const prev = { figShown: [false, false, false, false], herX: null, herZ: null, ball: { active: false, dir: "in", x: 0, y: 0, z: 0 }, sour: { active: false, landed: false, x: 0, y: 0, z: 0 },
    pstate: ["", "", ""], step: "", phase: "idle", hits: 0, revealT: 0 };
  const P3 = { x: 0, y: 0, z: 0 }, W3 = { x: 0, y: 0, z: 0 };
  const toWorld = (v, out, fv = views[0]) => { // a point in a figure's root frame (default figure 0) -> world (T164: a mirrored copy flips x)
    const c = Math.cos(fv.heading), s = Math.sin(fv.heading), lx = fv.mirror ? -v[0] : v[0];
    out.x = fv.x + lx * c + v[2] * s; out.y = fv.y + v[1]; out.z = fv.z - lx * s + v[2] * c;
    return out;
  };
  const figWand = (i, out) => (figures[i].pose && views[i] ? toWorld(poseWand(figures[i].pose, "orb"), out, views[i]) : wandWorld(out)); // T164: a shooter's wand orb
  const starV = { on: false }, SW = { x: 0, y: 0, z: 0 };
  let starPrev = { phase: "", x: 0, y: 0, z: 0 };
  const herPose = () => figures[0].pose;
  const headWorld = (local, out) => (herPose() ? toWorld(pupPoint(herPose(), "head_pivot", local), out) : Object.assign(out, { x: def.home.x, y: g0 + 2.4, z: def.home.z }));
  const wandWorld = (out) => (herPose() ? toWorld(poseWand(herPose(), "orb"), out) : Object.assign(out, { x: def.home.x, y: g0 + PUPP.handY, z: def.home.z }));
  const handWorld = (side, out) => (herPose() ? toWorld(handPoint(herPose(), side), out) : Object.assign(out, { x: def.home.x, y: g0 + 1, z: def.home.z }));
  const sparkle = (x, y, z, n) => { if (sparkles) sparkles.burst(x, y, z, n); };

  root.setEnabled(false);

  function update(dt, b, feet) {
    time += dt;
    updateSteam(dt);
    // the audience: a gentle sway, a cheer when a puppet sits down or the show is over
    cheerKick = Math.max(0, cheerKick - dt);
    cheer += ((b.phase === "defeated" ? 0.8 : 0.15) + (cheerKick > 0 ? 0.7 : 0) - cheer) * Math.min(1, dt * 3);
    for (const c of crowd) {
      const w = Math.abs(Math.sin(time * (3 + 2.5 * cheer) + c.ph));
      c.inst.position.y = c.y + 0.12 * cheer * w; c.inst.rotation.z = (0.05 + 0.08 * cheer) * Math.sin(time * 1.7 + c.ph);
    }
    if (esc && shown && !finished) { drawEscape(dt, b); updateConfetti(dt); return; } // T166: the escape scene (he alone)
    if (!shown || finished) { updateConfetti(dt); return; }
    const phase = b.phase, her = b.her;
    // --- the figures ---
    figureViews(b, views);
    for (let i = 0; i < 4; i++) {
      const F = figures[i], v = views[i];
      F.pose = F.poser.step(dt, v.pose, v.anim, time); // every poser gets the same state (the copies move in step), but her bow (T164)
      if (v.bow > 0) addBow(F.pose, v.bow); // (on the poser's own output: its next step overwrites it, a state change crossfades from it)
      if (v.show && !F.shown) { F.pop = 0; sparkle(v.x, v.y + 1.2, v.z, 4); }
      if (!v.show && F.shown && i > 0) { // a copy goes: popped (confetti) or vanished (the real one was found)
        const f = b.figures[i];
        if (f.popped) { burst(v.x, g0 + 1.3, v.z, 26, { spread: 2.6, up: 3.6 }); sparkle(v.x, g0 + 1.4, v.z, 10); }
        else { burst(v.x, g0 + 1.1, v.z, 8, { spread: 1.2, up: 2 }); sparkle(v.x, g0 + 1.2, v.z, 8); }
      }
      F.shown = v.show;
      if (F.model.root.isEnabled() !== v.show) F.model.root.setEnabled(v.show);
      if (!v.show) continue;
      F.pop = Math.min(1, F.pop + dt / A.popIn);
      const s = 0.3 + 0.7 * (1 - (1 - F.pop) * (1 - F.pop));
      F.model.root.position.set(v.x, v.y, v.z); F.model.root.rotation.y = v.heading; F.model.root.scaling.set(v.mirror ? -s : s, s, s); // T164: a mirrored copy
      F.model.applyPose(F.pose);
    }
    // T164: her bow in a follow round: a sparkle burst over her as it starts, a twinkle at its lowest
    if (phase === "act1" && b.step === "reveal") {
      const GOLD = [A.gold, [1, 1, 1], [1, 0.8, 0.95]];
      if (prev.step !== "reveal" || b.t < prev.revealT) { bowPeak = false; sparkle(her.x, her.y + 2.6, her.z, 22); burst(her.x, her.y + 2.7, her.z, 30, { palette: GOLD, spread: 1.1, up: 3.2, size: 0.1, life: 2.2 }); }
      if (!bowPeak && views[0].bow > 0.9) { bowPeak = true; sparkle(her.x, her.y + 2.2, her.z, 16); burst(her.x, her.y + 2.4, her.z, 20, { palette: GOLD, spread: 1.4, up: 2.6, size: 0.1, life: 1.8 }); }
      if (sparkles && Math.floor(time * 7) !== Math.floor((time - dt) * 7)) sparkle(her.x, her.y + 2.5, her.z, 2); // a twinkle over her all through the bow
      prev.revealT = b.t;
    }
    if (prev.herX !== null && Math.hypot(her.x - prev.herX, her.z - prev.herZ) > 1.5) { // a new spot between acts / rounds: she pops over
      sparkle(prev.herX, g0 + 1.4, prev.herZ, 10); sparkle(her.x, her.y + 1.4, her.z, 12); figures[0].pop = 0;
    }
    prev.herX = her.x; prev.herZ = her.z;
    // hits: the soft white flash on her
    if (b.dizzyHits > prev.hits) bodyFlash = A.flash;
    prev.hits = b.dizzyHits;
    bodyFlash = Math.max(0, bodyFlash - dt);
    for (const m of figures[0].model.meshes) m.renderOverlay = bodyFlash > 0;
    // dizzy stars, the tangle
    headWorld(A.head, P3);
    stars.update(dt, inAct(b) && b.step === "dizzy", P3);
    const tangled = (phase === "act3" && (b.step === "tangled" || b.step === "dizzy")) || phase === "defeated"; // (T166: still wrapped at the end)
    if (tangled && wrapT < 0) { wrapT = 0; sparkle(her.x, her.y + 1, her.z, 14); }
    if (!tangled && wrapT >= 0) { wrapT = -1; sparkle(her.x, her.y + 0.7, her.z, 12); burst(her.x, her.y + 0.6, her.z, 10, { palette: [A.gold, [1, 1, 1]] }); }
    if (loopMesh.isEnabled() !== tangled) loopMesh.setEnabled(tangled);
    if (tangled) {
      wrapT += dt;
      const k = smooth(wrapT / SHOW_VIEW.wrapTime);
      let v0 = 0;
      A.loops.forEach(([y, r, tilt], li) => {
        const R = r * (1 + 3.5 * (1 - k)), Y = y + 1.4 * (1 - k), spin = (1 - k) * 7 + li, wob = 0.03 * Math.sin(time * 9 + li);
        for (let j = 0; j < LOOP_N; j++) {
          const a = (j / LOOP_N) * Math.PI * 2 + spin, lx = Math.cos(a) * (R + wob), lz = Math.sin(a) * (R + wob), ly = Y + Math.sin(a) * tilt * R * 0.6;
          toWorld([lx, ly, lz], loopPts[j]);
        }
        v0 = fillTube(loopPos, v0, loopPts, A.loopR, true);
      });
      loopMesh.updateVerticesData(VertexBuffer.PositionKind, loopPos);
    }
    // --- the floor blobs: her (the tell) and the puppets ---
    const sv = shadowViews(b, shadowList);
    sv.forEach((s, i) => {
      const fi = shFigure(i), on = s.on && (fi >= 0 ? views[fi].show : puppets[i - 1].shown), y = floorY(def, s.x, s.z) + 0.02;
      const r = on ? s.r * (fi >= 0 ? figures[fi].pop * 0.6 + 0.4 : 1) : 0; // (T164: a figure's blob grows with its pop-in)
      fillDisc(shPos, i * shN, s.x, y, s.z, SH_RINGS.map((q) => q * r));
      colourDisc(shCols, i * shN, [0.1, 0.05, 0.14], [s.a, s.a, s.a * 0.72, 0]);
    });
    shadowMesh.updateVerticesData(VertexBuffer.PositionKind, shPos);
    shadowMesh.updateVerticesData(VertexBuffer.ColorKind, shCols);
    // --- the red zones ---
    const zv = zoneViews(b, time).slice(0, 2);
    if (zoneMesh.isEnabled() !== zv.length > 0) zoneMesh.setEnabled(zv.length > 0);
    if (zv.length) {
      for (let z = 0; z < 2; z++) {
        const q = zv[z], o = z * znN, y = q ? floorY(def, q.x, q.z) + 0.03 : 0, R = q ? q.r : 0, F2 = q ? q.fill : 0, a = q ? q.alpha : 0;
        fillDisc(znPos, o, q ? q.x : 0, y + 0.004, q ? q.z : 0, [F2 * 0.85, F2]);
        colourDisc(znCols, o, [1, 0.16, 0.18], [0.42 * a, 0.42 * a, 0.3 * a]);
        fillDisc(znPos, o + 2 * DISC_N + 1, q ? q.x : 0, y, q ? q.z : 0, [R * 0.86, R * 0.9, R * 0.97, R]);
        colourDisc(znCols, o + 2 * DISC_N + 1, [1, 0.14, 0.16], [0.2 * a, 0.22 * a, 0.85 * a, 0.95 * a, 0.5 * a]);
      }
      zoneMesh.updateVerticesData(VertexBuffer.PositionKind, znPos);
      zoneMesh.updateVerticesData(VertexBuffer.ColorKind, znCols);
    }
    // --- the moon ball ---
    const B = b.ball, ballOn = phase === "act2" && B.active;
    wandWorld(W3);
    if (ballOn) {
      const hx = her.x, hy = her.y + PUPP.handY, hz = her.z, w = b.hand ? 0 : B.dir === "in" ? 1 - B.s : B.s; // it leaves from (and comes back to) her wand (T163: the rules already throw from b.hand = the wand: no blend)
      const x = B.x + (W3.x - hx) * w, y = B.y + (W3.y - hy) * w, z = B.z + (W3.z - hz) * w;
      if (!prev.ball.active) sparkle(W3.x, W3.y, W3.z, 8);
      if (prev.ball.active && prev.ball.dir === "in" && B.dir === "out") { sparkle(x, y, z, 16); burst(x, y, z, 8, { palette: LAV_BITS, spread: 1.6, up: 1.5 }); } // shot: a bright spark
      if (prev.ball.active && prev.ball.dir === "out" && B.dir === "in") sparkle(W3.x, W3.y, W3.z, 12); // she bats it back
      const look = B.dir === "out" ? "bright" : "lilac";
      if (look !== ballLook) { ball.updateVerticesData(VertexBuffer.ColorKind, look === "bright" ? ballBright : ballCols); ballLook = look; }
      const pulse = (B.dir === "out" ? 1.3 : 1) * (1 + 0.08 * Math.sin(time * 14));
      ball.position.set(x, y, z); ball.scaling.setAll(pulse); ball.rotation.y = time * 4; ball.rotation.x = time * 2.3;
      if (sparkles && Math.floor(time * 10) !== Math.floor((time - dt) * 10)) sparkle(x, y, z, 1);
      Object.assign(prev.ball, { x, y, z });
    } else if (prev.ball.active) { // gone: it hit her (back out) or landed / reached Koy
      const q = prev.ball;
      if (q.dir === "out") { sparkle(q.x, q.y, q.z, 22); burst(q.x, q.y, q.z, 16, { palette: LAV_BITS, spread: 2.2, up: 2.4 }); bodyFlash = A.flash * 1.5; }
      else { sparkle(q.x, q.y, q.z, 10); burst(q.x, q.y, q.z, 6, { palette: LAV_BITS, spread: 1.4, up: 1.6 }); }
    }
    // T164 section 6: the posing figures' star bolt (the same mesh; never at the same time as a moon ball: Act 1, and T167 his Act 3 bolt)
    starView(b, starV);
    if (starV.on) {
      figWand(starV.i, SW);
      let x = SW.x, y = SW.y, z = SW.z, sc;
      if (starV.phase === "windup") { // the wand glows: a small bright star growing on the orb, twinkling
        const k = smooth(starV.k); sc = 0.2 + 0.55 * k + 0.1 * k * Math.sin(time * 22);
        if (starPrev.phase !== "windup") sparkle(x, y, z, 6);
        if (sparkles && Math.floor(time * 8) !== Math.floor((time - dt) * 8)) sparkle(x, y, z, 1);
      } else { // the bolt: on the rules' arc, starting at the drawn wand
        const w = 1 - starV.k, S0 = b.star;
        x = starV.x + (SW.x - S0.fx) * w; y = starV.y + (SW.y - S0.fy) * w; z = starV.z + (SW.z - S0.fz) * w;
        sc = 0.8 * (1 + 0.1 * Math.sin(time * 16));
        if (starPrev.phase === "windup") sparkle(x, y, z, 8);
      }
      if (ballLook !== "bright") { ball.updateVerticesData(VertexBuffer.ColorKind, ballBright); ballLook = "bright"; }
      ball.position.set(x, y, z); ball.scaling.setAll(sc); ball.rotation.y = time * 6; ball.rotation.x = time * 3.1;
      starPrev = { phase: starV.phase, x, y, z };
    } else if (starPrev.phase) {
      const S0 = b.star;
      if (starPrev.phase === "fly" && S0.phase === "linger") { const fy = floorY(def, S0.zone.x, S0.zone.z) + 0.25; sparkle(S0.zone.x, fy, S0.zone.z, 14); burst(S0.zone.x, fy, S0.zone.z, 14, { palette: [A.gold, [1, 1, 1], [1, 0.8, 0.95]], spread: 2.0, up: 2.0, size: 0.07 }); }
      else sparkle(starPrev.x, starPrev.y, starPrev.z, 8); // (stopped: a pick)
      starPrev = { phase: "", x: 0, y: 0, z: 0 };
    }
    const ballVis = ballOn || starV.on;
    if (ball.isEnabled() !== ballVis) ball.setEnabled(ballVis);
    prev.ball.active = ballOn; prev.ball.dir = B.dir;
    updateTrail(dt, ballOn || (starV.on && starV.phase === "fly"), ball.position.x, ball.position.y, ball.position.z);
    // --- the sour ball ---
    const So = b.sour, sourOn = phase === "act2" && So.active;
    sourBonk = Math.max(0, sourBonk - dt);
    if (sourOn) {
      const k = So.landed ? 1 : Math.min(1, So.t / PUPP.sourFlight), w = So.landed || b.hand ? 0 : 1 - k;
      const x = So.x + (W3.x - her.x) * w, y = So.y + (W3.y - her.y - PUPP.handY) * w, z = So.z + (W3.z - her.z) * w;
      if (!prev.sour.active) sparkle(W3.x, W3.y, W3.z, 6);
      if (So.landed && !prev.sour.landed) { sparkle(x, y, z, 10); burst(x, y, z, 10, { palette: SOUR_BITS, spread: 2, up: 1.6 }); }
      const wob = Math.sin(time * 15), bonk = sourBonk > 0 ? Math.sin((sourBonk / 0.25) * Math.PI) * 0.35 : 0;
      if (So.landed) { sour.position.set(x, floorY(def, x, z) + A.sourR * 0.35, z); sour.scaling.set(1.45, 0.42, 1.45); }
      else { sour.position.set(x, y, z); sour.scaling.set(1 + 0.14 * wob + bonk, 1 - 0.14 * wob - bonk, 1 + 0.1 * Math.cos(time * 13) + bonk); sour.rotation.y = time * 2.5; sour.rotation.z = 0.3 * Math.sin(time * 5); }
      Object.assign(prev.sour, { x: sour.position.x, y: sour.position.y, z: sour.position.z });
    } else if (prev.sour.active) burst(prev.sour.x, prev.sour.y + 0.1, prev.sour.z, 10, { palette: SOUR_BITS, spread: 1.4, up: 1.4 });
    if (sour.isEnabled() !== sourOn) sour.setEnabled(sourOn);
    prev.sour.active = sourOn; prev.sour.landed = sourOn && So.landed;
    drawPuppets(dt, b);
    // --- the strings: from each puppet's top (as drawn) to her paws ---
    const strings = stringViews(b), stringsOn = phase === "act3";
    let anyString = false;
    strings.forEach((sv2, i) => {
      const st = strState[i], pu = b.puppets[sv2.p], V = puppets[sv2.p], lg = b.puppets[sv2.p].strings[sv2.k];
      if (!stringsOn) { st.left = PUPP.stringShots; st.snap = -1; }
      // the puppet end: the logic's string point lifted with the drawn body (its bob / stomp lift)
      const A0 = { x: lg.x, y: V.node.position.y + PUPP.puppetHeight * V.scaleNode.scaling.y * 0.97, z: lg.z };
      handWorld(sv2.k === 0 ? "L" : "R", P3);
      const B0 = { x: P3.x, y: P3.y, z: P3.z };
      if (stringsOn && sv2.left < st.left) {
        if (sv2.left > 0) { st.flash = 0.2; sparkle(A0.x, A0.y + 0.8, A0.z, 4); }
        else { st.snap = 0; st.from = { ...A0 }; burst(A0.x, A0.y + 0.3, A0.z, 12, { palette: [A.gold, [1, 1, 1], [1, 0.7, 0.85]], spread: 1.8, up: 2.6 }); sparkle(A0.x, A0.y + 0.5, A0.z, 8); }
      }
      if (stringsOn) st.left = sv2.left;
      st.flash = Math.max(0, st.flash - dt);
      let pts = null, bright = sv2.bright, fray = sv2.fray;
      if (stringsOn && sv2.attached && V.shown) pts = stringPath(A0, B0, A.stringSeg, 0.3 + 0.2 * sv2.fray, fray, time, i, pathTmp);
      else if (stringsOn && st.snap >= 0 && st.snap < SHOW_VIEW.snapTime) { // a cut string whips up to her paw and is gone
        st.snap += dt;
        const k = smooth(st.snap / SHOW_VIEW.snapTime), F0 = { x: st.from.x + (B0.x - st.from.x) * k, y: st.from.y + (B0.y - st.from.y) * k, z: st.from.z + (B0.z - st.from.z) * k };
        pts = stringPath(F0, B0, A.stringSeg, -0.4 * (1 - k), 1, time * 2, i, pathTmp); bright = 0.9 * (1 - k) + 0.1; fray = 1;
      }
      let v0 = i * NS * 3;
      if (pts) { anyString = true; fillTube(strPos, v0, pts, A.stringR * (0.7 + 0.3 * (1 - fray * 0.5))); }
      else for (let v = v0; v < v0 + NS * 3; v++) { strPos[v * 3] = B0.x; strPos[v * 3 + 1] = B0.y; strPos[v * 3 + 2] = B0.z; }
      const fl = sv2.left === 1 ? 0.75 + 0.25 * Math.sin(time * 22 + i) : 1, wf = st.flash > 0 ? 1 : 0;
      for (let v = v0; v < v0 + NS * 3; v++) {
        const c = A.gold.map((q) => Math.min(1, (q * bright * fl) * (1 - wf) + wf));
        strCols[v * 4] = c[0]; strCols[v * 4 + 1] = c[1]; strCols[v * 4 + 2] = c[2]; strCols[v * 4 + 3] = 1;
      }
    });
    if (stringMesh.isEnabled() !== anyString) stringMesh.setEnabled(anyString);
    if (anyString) { stringMesh.updateVerticesData(VertexBuffer.PositionKind, strPos); stringMesh.updateVerticesData(VertexBuffer.ColorKind, strCols); }
    // --- the end of the show ---
    if (phase === "defeated" && prev.phase !== "defeated") {
      setClean(true);
      sparkle(her.x, her.y + 2.2, her.z, 24); burst(her.x, her.y + 2.4, her.z, 40, { spread: 3, up: 4 });
      cheerKick = 4;
    }
    if (phase === "defeated" && sparkles && Math.floor(time * 1.5) !== Math.floor((time - dt) * 1.5)) sparkle(her.x, her.y + 2.4, her.z, 4);
    updateConfetti(dt);
    prev.step = b.step; prev.phase = phase;
  }

  // --- the puppets (T166: also while the escape plays: freed ones walk on to their seats and cheer) ---
  function drawPuppets(dt, b) {
    b.puppets.forEach((pu, p) => {
      const V = puppets[p], on = puppetShown(b, pu);
      if (on && !V.shown) { V.pop = 0; sparkle(pu.x, g0 + 1.5, pu.z, 14); }
      V.shown = on;
      if (V.node.isEnabled() !== on) V.node.setEnabled(on);
      const ps = prev.pstate[p];
      if (on && ps === "stompWindup" && pu.state === "stompRecover") { const st = b.stomp; sparkle(pu.x, g0 + 0.3, pu.z, 10); if (st.p === p) { sparkle(st.x, g0 + 0.3, st.z, 12); burst(st.x, g0 + 0.2, st.z, 6, { spread: 2.4, up: 1.2 }); } }
      if (on && ps === "toSeat" && pu.state === "seated") { const fy = floorY(def, pu.x, pu.z); sparkle(pu.x, fy + 2.4, pu.z, 14); burst(pu.x, fy + 2.2, pu.z, 12); cheerKick = 2.5; }
      prev.pstate[p] = pu.state;
      if (!on) return;
      V.pop = Math.min(1, V.pop + dt / A.popIn);
      const mo = puppetMotion(pu, time, b), s = 0.3 + 0.7 * (1 - (1 - V.pop) * (1 - V.pop));
      V.node.position.set(pu.x, floorY(def, pu.x, pu.z) + mo.lift, pu.z); V.node.rotation.y = pu.heading;
      V.scaleNode.scaling.set(mo.sx * s, mo.sy * s, mo.sx * s); V.scaleNode.rotation.set(mo.tiltX, 0, mo.tiltZ);
    });
  }

  // T166: the escape scene (logic/puppuppingEscape.js view): only him, as the view says; the loose strings fly off him (tangle 1 -> 0); his
  // floor blob shrinks as he rises; the sparkle trail behind him; the last twinkle. The copies, zones, balls, strings and dizzy stars are off.
  const ESC_GOLD = [A.gold, [1, 1, 1], [1, 0.8, 0.95]];
  function drawEscape(dt, b) {
    const v = esc.her || esc, F = figures[0];
    for (let i = 1; i < 4; i++) if (figures[i].model.root.isEnabled()) figures[i].model.root.setEnabled(false);
    for (const m of [zoneMesh, ball, sour, stringMesh]) if (m.isEnabled()) m.setEnabled(false);
    stars.update(dt, false, P3);
    views[0] = Object.assign(views[0] || {}, { x: v.x, y: v.y, z: v.z, heading: v.heading, mirror: false });
    if (v.show) {
      F.pose = F.poser.step(dt, v.pose, v.anim || "", time);
      if (!F.model.root.isEnabled()) F.model.root.setEnabled(true);
      const sc = Number.isFinite(v.scale) ? v.scale : 1;
      F.model.root.position.set(v.x, v.y, v.z); F.model.root.rotation.y = v.heading; F.model.root.scaling.set(sc, sc, sc);
      F.model.applyPose(F.pose);
      for (const m of F.model.meshes) m.renderOverlay = false;
    } else if (F.model.root.isEnabled()) F.model.root.setEnabled(false);
    // the loose strings: wrapped round him at 1, flying off (wider and higher) toward 0
    const k = v.show ? v.tangle || 0 : 0, wrapped = k > 0.02;
    if (loopMesh.isEnabled() !== wrapped) loopMesh.setEnabled(wrapped);
    if (wrapped) {
      let v0 = 0;
      A.loops.forEach(([y, r, tilt], li) => {
        const R = r * (1 + 3.5 * (1 - k)), Y = y + 1.4 * (1 - k), spin = (1 - k) * 7 + li + time * 0.5, wob = 0.05 * Math.sin(time * 14 + li);
        for (let j = 0; j < LOOP_N; j++) {
          const a = (j / LOOP_N) * Math.PI * 2 + spin, lx = Math.cos(a) * (R + wob), lz = Math.sin(a) * (R + wob), ly = Y + Math.sin(a) * tilt * R * 0.6;
          toWorld([lx, ly, lz], loopPts[j]);
        }
        v0 = fillTube(loopPos, v0, loopPts, A.loopR, true);
      });
      loopMesh.updateVerticesData(VertexBuffer.PositionKind, loopPos);
    }
    // the floor blobs: his (shrinking as he rises, gone up high / outside), the puppets' as in the fight, no copies
    const up = Math.min(1, Math.max(0, (v.y - g0) / 3)), r0 = v.show && v.y < g0 + 8 ? SHOW_VIEW.shadowR * (1 - 0.55 * up) : 0, a0 = SHOW_VIEW.shadowA * (1 - 0.7 * up);
    fillDisc(shPos, 0, v.x, floorY(def, v.x, v.z) + 0.02, v.z, SH_RINGS.map((q) => q * r0));
    colourDisc(shCols, 0, [0.1, 0.05, 0.14], [a0, a0, a0 * 0.72, 0]);
    const sv = shadowViews(b, shadowList);
    for (let i = 1; i < SH_N; i++) {
      const s2 = sv[i], on = i <= 3 && s2.on && puppets[i - 1].shown;
      fillDisc(shPos, i * shN, on ? s2.x : 0, on ? floorY(def, s2.x, s2.z) + 0.02 : g0, on ? s2.z : 0, SH_RINGS.map((q) => (on ? q * s2.r : 0)));
      colourDisc(shCols, i * shN, [0.1, 0.05, 0.14], [s2.a, s2.a, s2.a * 0.72, 0]);
    }
    shadowMesh.updateVerticesData(VertexBuffer.PositionKind, shPos);
    shadowMesh.updateVerticesData(VertexBuffer.ColorKind, shCols);
    drawPuppets(dt, b);
    // the sparkle trail behind him (bigger bits outside), a twinkle over him now and then
    const sc = Number.isFinite(v.scale) ? v.scale : 1;
    updateTrail(dt, !!v.trail && v.show, v.x, v.y + 1.0 * sc, v.z, v.trailSize || 1);
    if (v.show && v.trail && sparkles && Math.floor(time * 12) !== Math.floor((time - dt) * 12)) sparkle(v.x, v.y + 1.0 * sc, v.z, 2);
    const T = esc.twinkle;
    const tw = !!T && T.on && T.k > 0.001;
    if (twinkle.isEnabled() !== tw) twinkle.setEnabled(tw);
    if (tw) { // its size grows with its distance to the camera (it reads as a little star however far he got)
      const cam = scene.activeCamera, d = cam ? Math.hypot(cam.position.x - T.x, cam.position.y - T.y, cam.position.z - T.z) : 30;
      twinkle.position.set(T.x, T.y, T.z); twinkle.scaling.setAll(Math.max(0.6, d * 0.07) * T.k); twinkle.rotation.z = time * 2.5;
    }
  }
  /** T166: the escape's moments (logic/puppuppingEscape.js escapeEvents): the bursts where he is then. */
  function escapeFx(e) {
    if (!e) return;
    const x = e.x, y = e.y, z = e.z, out = e.part === "outside";
    if (e.type === "shake") { burst(x, y + 1.0, z, 34, { palette: ESC_GOLD, spread: 2.6, up: 3.4, size: 0.1, life: 1.8 }); sparkle(x, y + 1.2, z, 16); sparkle(x, y + 0.5, z, 10); cheerKick = 3; }
    else if (e.type === "rise") sparkle(x, y + 0.3, z, 10);
    else if (e.type === "zoom") { sparkle(x, y + 0.8, z, 12); burst(x, y + 0.6, z, 12, { palette: LAV_BITS, spread: 1.6, up: 1.2 }); }
    else if (e.type === "poof") { burst(x, y - 0.4, z, 60, { spread: 4.2, up: 1.4, size: 0.2, life: 2.4 }); sparkle(x, y - 0.3, z, 24); }
    else if (e.type === "pop" && out) burst(x, y + 1.6, z, 46, { spread: 7, up: 6, size: 0.38, life: 2.0 });
    else if (e.type === "twinkle") burst(x, y, z, 30, { palette: ESC_GOLD, spread: 14, up: 8, size: 1.1, life: 1.6 });
  }

  function setClean(on) {
    clean = on === true;
    if (castle && castle.setClean) castle.setClean(clean);
  }

  return {
    root, figures: figures.map((f) => f.model), puppets, crowd, update, setClean,
    /** The fight starts: she appears with sparkles (a short pop-in). Stays shown afterwards. */
    show() {
      if (shown) return;
      shown = true; finished = false;
      root.setEnabled(true);
      sparkle(def.home.x, g0 + 2, def.home.z, 16);
    },
    /** Hide / show the fight pieces (the audience and the steam stay). */
    setVisible(on) { root.setEnabled(!!on && shown && !finished); },
    /** After the end scenes: every fight piece goes (T166: he flew away, the stage is empty; no friend). */
    finish() {
      finished = true; esc = null;
      root.setEnabled(false);
      stars.update(0, false, P3);
    },
    /** T166: the escape scene: view = a logic/puppuppingEscape.js view ({ her, twinkle }) drawn by update() instead of the fight; null = off. */
    escape(view) { esc = view && typeof view === "object" ? view : null; },
    escapeFx,
    /** "body" = a soft white flash on her; "sour" = the sour ball's bonk (a shot bounced off it). */
    flash(kind = "body") {
      if (kind === "sour") { sourBonk = 0.25; const s = sour.position; sparkle(s.x, s.y, s.z, 8); burst(s.x, s.y, s.z, 5, { palette: SOUR_BITS, spread: 1.6, up: 1.8 }); }
      else bodyFlash = A.flash;
    },
    /** Over her head: where the progress bar hangs (T163). */
    barAnchor(out = { x: 0, y: 0, z: 0 }) { return headWorld(A.bar, out); },
    headPoint(out = { x: 0, y: 0, z: 0 }) { return headWorld(A.head, out); },
    wandPoint(out = { x: 0, y: 0, z: 0 }) { return wandWorld(out); },
    info() {
      const sh = Array.from({ length: SH_N }, (_, i) => i).map((i) => ({ x: +shPos[i * shN * 3].toFixed(3), z: +shPos[i * shN * 3 + 2].toFixed(3), r: +(Math.hypot(shPos[(i * shN + 1 + 2 * DISC_N) * 3] - shPos[i * shN * 3], shPos[(i * shN + 1 + 2 * DISC_N) * 3 + 2] - shPos[i * shN * 3 + 2])).toFixed(3) }));
      return {
        shown, finished, clean, cleanK: +cleanK.toFixed(2), escape: !!esc, twinkle: twinkle.isEnabled(), // T166 (no friend any more)
        figures: figures.map((f, i) => ({ shown: f.model.root.isEnabled(), x: +f.model.root.position.x.toFixed(3), z: +f.model.root.position.z.toFixed(3), mirror: f.model.root.scaling.x < 0 })),
        star: starV.on ? starV.phase : "", starShooter: starV.on ? starV.i : -1, // T164 section 6
        shadows: sh, zones: zoneMesh.isEnabled(), ball: ball.isEnabled(), ballLook, sour: sour.isEnabled(), strings: stringMesh.isEnabled(),
        stringLeft: strState.map((s) => s.left), tangle: loopMesh.isEnabled(), stars: stars.meshes.some((m) => m.isEnabled()), confetti: confetti.list.filter((s) => s.t < s.life).length,
        puppets: puppets.map((V) => ({ shown: V.shown, y: +V.node.position.y.toFixed(3) })), audience: crowd.length, steam: !!steam,
        materials: mats.map((m) => m.name).concat(figures[0].model.meshes.map((m) => m.material.name), stars.material.name),
      };
    },
    counts() {
      const on = scene.meshes.filter((m) => m.isEnabled() && m.isVisible && (m.isDescendantOf(root) || m.isDescendantOf(crowdNode) || (steam && m === steam.mesh)));
      const tris = on.reduce((n, m) => n + (m.getTotalIndices ? m.getTotalIndices() / 3 : 0), 0);
      return { meshes: on.length, tris: Math.round(tris), materials: mats.length, audienceTris: crowd.reduce((n, c) => n + crowdSrc[c.look].tris, 0) };
    },
    dispose() {
      for (const c of crowd) c.inst.dispose();
      for (const m of meshes) if (!m.isDisposed()) m.dispose();
      for (const f of figures) { f.model.skeleton.dispose(); f.model.root.dispose(); } // (the Puppupping materials are cached per scene: kept)
      for (const V of puppets) V.node.dispose();
      stars.dispose();
      for (const m of mats) m.dispose();
      crowdNode.dispose();
      root.dispose();
    },
  };
}
