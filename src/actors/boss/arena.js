// T70: the boss arena visuals: the sharp wooden fence, two pooled rocks, two red landing discs, and the bear's fight
// reactions (hit flash, dizzy wobble, happy bounce). Draws the state of src/logic/boss.js; makes no rules of its own.
// T73: the bear's motion (bearPose.js: guard, two-hand overhead throw, sitting dizzy in the open phase), turning to face
// Mikoy in the fence phase, the rock held between its paws in the windup, and 3 gold dizzy stars over its head.
// Everything is made once at stage build (before the shader warm-up): one wood material, one rock material, one
// material per red disc, never cloned; the lit ones get the light plugin at creation (seeThrough).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOverlay (the soft hit tint)
import { BOSS, bossBar, rockPos, zonePulse } from "../../logic/boss.js";
import { seeThrough } from "../../world/pieces.js";
import { createVineMaterial, createVines } from "./vines.js";
import { bearPose, emptyPose, blendPose, sitAmount, turnToward, yawTo, PARENT, HAND_R, LAUNCH_TIME } from "./bearPose.js";

const STAKE_H = 1.6;
const STAKE_GAP = 0.62; // spacing along the fence (m)
const FLASH = 0.14; // seconds of the white hit flash
const POOL = BOSS.maxRocks;

/**
 * Where the arena sits. Pure (no Babylon), so tests can use it.
 * @param {{x:number,y?:number,z:number}} cp the arena checkpoint (s = spec.checkpointS metres into the arena)
 * @param {{x:number,z:number}} tangent path direction there (any length)
 * @param {{checkpointS:number,triggerS:number,fenceS:number,bearS:number,rockS:number,rockR:number,width:number}} spec
 * @returns {{groundY:number,fwd:{x:number,z:number},right:{x:number,z:number},width:number,at:(s:number,lat?:number)=>{x:number,z:number},
 *   trigger:{x:number,z:number,dx:number,dz:number},boss:object}}
 */
export function arenaLayout(cp, tangent, spec) {
  const len = Math.hypot(tangent.x, tangent.z) || 1;
  const fwd = { x: tangent.x / len, z: tangent.z / len };
  const right = { x: fwd.z, z: -fwd.x }; // same as path.js rightOf: yaw 0 (+z) -> +x
  const o = { x: cp.x - fwd.x * spec.checkpointS, z: cp.z - fwd.z * spec.checkpointS };
  const at = (s, lat = 0) => ({ x: o.x + fwd.x * s + right.x * lat, z: o.z + fwd.z * s + right.z * lat });
  const groundY = cp.y || 0;
  const fence = at(spec.fenceS), bear = at(spec.bearS), rock = at(spec.rockS);
  return {
    groundY, fwd, right, width: spec.width, at,
    trigger: { ...at(spec.triggerS), dx: fwd.x, dz: fwd.z },
    boss: {
      bear, fence, groundY,
      arena: { x: rock.x, z: rock.z, r: spec.rockR },
      line: { x: fence.x, z: fence.z, dx: fwd.x, dz: fwd.z },
    },
  };
}

// ---- T73: the bear's rig and pose (also used by the ?model=bear&bearpose= dev viewer in main.js) ----

/**
 * Re-parents the bear's parts into a small skeleton (bearPose.js PARENT: head, arms, tail on the body, jaw on the head)
 * and adds anchor nodes at the paws and over the head. Safe to call twice; does nothing for test fakes without parts.
 * @returns {{handL:object, handR:object, crown:object}|null}
 */
export function rigBear(bear) {
  if (!bear.parts || !bear.parts.body) return null;
  if (bear.rig) return bear.rig;
  const P = bear.parts, scene = P.body.getScene();
  const rest = {};
  for (const n of Object.keys(PARENT)) rest[n] = P[n].position.clone(); // joint positions in the root's frame
  for (const [n, par] of Object.entries(PARENT)) {
    if (!par) continue;
    P[n].parent = P[par];
    P[n].position.copyFrom(rest[n].subtract(rest[par]));
  }
  const anchor = (name, parent, x, y, z) => { const a = new TransformNode(name, scene); a.parent = parent; a.position.set(x, y, z); return a; };
  bear.rig = {
    handR: anchor("bear-hand-r", P.armR, HAND_R[0], HAND_R[1], HAND_R[2]),
    handL: anchor("bear-hand-l", P.armL, -HAND_R[0], HAND_R[1], HAND_R[2]),
    crown: anchor("bear-crown", P.head, 0, 1.0, 0.05), // just over the head top (and ears)
  };
  return bear.rig;
}

/** Puts a bearPose() on the rigged bear. baseY: the root's height when standing. */
export function applyBearPose(bear, pose, baseY) {
  if (!bear.parts || !bear.parts.body) return;
  for (const n of Object.keys(PARENT)) { const r = bear.parts[n].rotation; r.x = pose[n].x; r.y = pose[n].y; r.z = pose[n].z; }
  bear.root.position.y = baseY - pose.rootDrop;
  bear.root.rotation.x = pose.rootTilt;
  bear.root.rotation.z = 0;
}

// World position of a node now (computes its parents first: their cached matrices may be a frame old).
function worldOf(node, out) {
  const chain = [];
  for (let n = node; n; n = n.parent) chain.unshift(n);
  for (const n of chain) n.computeWorldMatrix(true);
  const p = node.getAbsolutePosition();
  out.x = p.x; out.y = p.y; out.z = p.z;
  return out;
}

// A flat, slightly puffed 5-point star (like the shot stars in bolt.js) in the xy plane.
function starMesh(scene, name, mat) {
  const R = 1, r = 0.45, th = 0.25, pos = [], idx = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 === 0 ? R : r; pos.push(Math.cos(a) * rad, Math.sin(a) * rad, 0); }
  pos.push(0, 0, th, 0, 0, -th);
  for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; idx.push(10, i, j, 11, j, i); }
  const nor = [];
  VertexData.ComputeNormals(pos, idx, nor);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.normals = nor;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  return m;
}

/**
 * T73: 3 small gold stars circling over the bear's head while it sits dizzy. One emissive material made here, once
 * (create this before the shader warm-up; the stars start disabled).
 * @returns {{meshes:object[], material:object, update:(dt:number, on:boolean, crown:{x:number,y:number,z:number})=>void, dispose:()=>void}}
 */
export function createDizzyStars(scene, sparkles) {
  const mat = new StandardMaterial("bear-dizzy-star", scene); // emissive only (like the shot stars), never cloned
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.emissiveColor = Color3.FromHexString("#ffd21f");
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  const SIZE = 0.2, RADIUS = 0.5, LIFT = 0.4, TURN = 1.6; // outer radius, ring radius, height over the crown, s per turn
  const meshes = [0, 1, 2].map((i) => {
    const m = starMesh(scene, "bear-dizzy-star-" + i, mat);
    m.billboardMode = Mesh.BILLBOARDMODE_ALL;
    m.setEnabled(false);
    return m;
  });
  let t = 0, grow = 0, shown = false;
  return {
    meshes, material: mat,
    update(dt, on, c) {
      t += dt;
      if (on && !shown) { shown = true; grow = 0; }
      if (!on && shown) { // pop out with a tiny sparkle
        shown = false;
        for (const m of meshes) { if (sparkles) sparkles.burst(m.position.x, m.position.y, m.position.z, 3); m.setEnabled(false); }
      }
      if (!shown) return;
      grow = Math.min(1, grow + dt / 0.25);
      for (let i = 0; i < 3; i++) {
        const m = meshes[i], a = (t / TURN) * Math.PI * 2 + (i * Math.PI * 2) / 3;
        m.position.set(c.x + Math.cos(a) * RADIUS, c.y + LIFT + 0.06 * Math.sin(t * 5 + i * 2), c.z + Math.sin(a) * RADIUS);
        m.scaling.setAll(SIZE * grow * (1 + 0.12 * Math.sin(t * 7 + i)));
        m.rotation.z = 0.4 * Math.sin(t * 3 + i);
        if (!m.isEnabled()) m.setEnabled(true);
      }
    },
    dispose() { for (const m of meshes) m.dispose(); mat.dispose(); },
  };
}

// Small deterministic "random" per stake so the fence looks the same every run.
const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * @param {object} scene Babylon scene
 * @param {ReturnType<typeof arenaLayout>} layout
 * @param {{bear:{root:object,meshes:object[]}, sparkles:{burst:Function}}} opts the bear from createBear, the sparkle pool
 */
export function createArena(scene, layout, opts) {
  const { bear, sparkles } = opts;
  const g = layout.groundY;
  const root = new TransformNode("arena", scene);
  const mats = [];
  const lit = (name, diffuse, emissive) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = diffuse;
    m.emissiveColor = emissive; // flat, soft game look (same idea as the bear)
    m.specularColor = Color3.Black();
    seeThrough(m); // the light plugin at creation (never cloned)
    mats.push(m);
    return m;
  };
  const woodMat = lit("arena-wood", new Color3(0.62, 0.42, 0.22), new Color3(0.3, 0.2, 0.11));
  const rockMat = lit("arena-rock", new Color3(0.5, 0.5, 0.55), new Color3(0.32, 0.32, 0.35));

  // ---- Fence: a row of pointed stakes (cylinder + cone, merged into one template, one mesh per stake) ----
  const body = CreateCylinder("stake-body", { height: 1.1, diameter: 0.34, tessellation: 6 }, scene);
  body.position.y = 0.55;
  const tip = CreateCylinder("stake-tip", { height: 0.5, diameterTop: 0, diameterBottom: 0.34, tessellation: 6 }, scene);
  tip.position.y = 1.35;
  const stakeSrc = Mesh.MergeMeshes([body, tip], true);
  stakeSrc.name = "stake-src";
  stakeSrc.material = woodMat;
  stakeSrc.isPickable = false;
  stakeSrc.setEnabled(false);

  const fenceNode = new TransformNode("arena-fence", scene);
  fenceNode.parent = root;
  fenceNode.position.set(layout.boss.fence.x, g, layout.boss.fence.z);
  fenceNode.rotation.y = Math.atan2(layout.fwd.x, layout.fwd.z); // local +z = forward (towards the bear), +x = right
  const span = Math.max(STAKE_GAP, layout.width - 0.4); // stake centres reach 0.2 m from each wall (no gap at the ends)
  const n = Math.max(2, Math.round(span / STAKE_GAP) + 1);
  const gap = span / (n - 1);
  const stakes = [];
  for (let i = 0; i < n; i++) {
    const node = new TransformNode("stake", scene);
    node.parent = fenceNode;
    node.position.x = -span / 2 + i * gap;
    node.position.z = (hash(i, 1) - 0.5) * 0.12;
    const mesh = stakeSrc.clone("stake");
    mesh.parent = node;
    mesh.isPickable = false;
    mesh.overlayColor = new Color3(1, 1, 1);
    mesh.overlayAlpha = 0.55;
    mesh.setEnabled(false);
    const h = 0.92 + hash(i, 2) * 0.16;
    stakes.push({
      node, mesh, h, g: 1, rx: 0, rz: 0, // g: how grown (0..1); rx / rz: current tilt
      breakAt: 0.12 + hash(i, 3) * 0.86, // fraction of the fence's damage at which this stake falls over
      sideTilt: (hash(i, 4) - 0.5) * 0.5, lastDark: false,
    });
  }

  const vineMat = createVineMaterial(scene); mats.push(vineMat);
  // T74: thorny vines between the stakes (one mesh per gap and strand, one material, made before the warm-up)
  const vines = createVines(scene, fenceNode, stakes.map((s) => ({ x: s.node.position.x, z: s.node.position.z })), vineMat);

  // ---- Rocks and red landing discs (pooled, one pair per rock in the air) ----
  const slots = [];
  for (let i = 0; i < POOL; i++) {
    const rock = CreateIcoSphere(`arena-rock-${i}`, { radius: 0.55, subdivisions: 1, flat: true }, scene);
    rock.scaling.set(1, 0.85, 0.95);
    rock.material = rockMat;
    rock.parent = root;
    rock.isPickable = false;
    rock.setEnabled(false);
    const dm = new StandardMaterial(`arena-zone-${i}`, scene); // its own material per disc (the pulse differs), never cloned
    dm.diffuseColor = Color3.Black();
    dm.specularColor = Color3.Black();
    dm.emissiveColor = new Color3(1, 0.1, 0.1);
    dm.disableLighting = true;
    dm.backFaceCulling = false;
    dm.alpha = 0.4;
    mats.push(dm);
    const disc = CreateDisc(`arena-zone-${i}`, { radius: BOSS.zoneRadius, tessellation: 28 }, scene);
    disc.rotation.x = Math.PI / 2;
    disc.material = dm;
    disc.parent = root;
    disc.isPickable = false;
    disc.setEnabled(false);
    slots.push({ id: 0, rock, disc, dm, spin: i * 1.7, wasWindup: false, ox: 0, oy: 0, oz: 0 }); // o*: T73 hand -> arc blend
  }

  // ---- Bear: placed at the end, facing Mikoy (its model faces +z, so turn it to face against the arena direction) ----
  bear.root.parent = root;
  bear.root.position.set(layout.boss.bear.x, g, layout.boss.bear.z);
  const restYaw = Math.atan2(-layout.fwd.x, -layout.fwd.z);
  bear.root.rotation.y = restYaw;
  const rig = rigBear(bear); // T73 (null for test fakes)
  const stars = rig ? createDizzyStars(scene, sparkles) : null;
  if (stars) for (const m of stars.meshes) m.parent = root;
  const pose = emptyPose(), want = emptyPose();
  let poseInit = false, yaw = restYaw;
  const held = { x: 0, y: 0, z: 0 }, hl = { x: 0, y: 0, z: 0 }, crown = { x: 0, y: 0, z: 0 };
  for (const m of bear.meshes) { m.overlayColor = new Color3(1, 1, 1); m.overlayAlpha = 0.55; }
  const showBear = (on) => { if (bear.root.setEnabled) bear.root.setEnabled(on); }; // (test fakes have no setEnabled)
  showBear(false); // T71: hidden (but built and warmed) until the fight starts

  let t = 0, prevPhase = "idle", prevFenceHp = BOSS.fenceHp, prevBearHp = BOSS.bearHp;
  let fenceFlash = 0, bearFlash = 0, happyTimer = 0;
  let shown = false, finished = false, popT = 1; // T71: bear and fence appear when the fight starts (popT: 0..1 scale-up)
  const tmp = { x: 0, y: 0, z: 0 };

  function burstFence() {
    for (let i = 0; i < stakes.length; i += 2) {
      const lx = stakes[i].node.position.x; // fence-local x, turned into the world by the layout
      sparkles.burst(layout.boss.fence.x + layout.right.x * lx, g + 0.9, layout.boss.fence.z + layout.right.z * lx, 4);
    }
  }

  return {
    root,
    /** Hide / show everything (the main loop hides the arena while Mikoy is far away). */
    setVisible(on) { root.setEnabled(on); },
    /** T75: after the defeat the story turns the bear into a baby bear: hide the big bear behind the black (stays hidden). */
    hideBear() { showBear(false); },
    /** T76: the fight is over and the end scenes are done: bear, fence, vines, rocks, red discs and dizzy stars are all gone for good. */
    finish() {
      finished = true;
      showBear(false);
      for (const s of stakes) s.mesh.setEnabled(false);
      for (const v of vines) v.mesh.setEnabled(false);
      for (const s of slots) { s.id = 0; s.rock.setEnabled(false); s.disc.setEnabled(false); }
      if (stars) for (const m of stars.meshes) m.setEnabled(false);
    },
    /** T71: the fight starts: bear and fence appear with sparkles and a short (0.3 s) scale-up. Stays shown afterwards. */
    show() {
      if (shown) return;
      shown = true; popT = 0;
      showBear(true);
      for (const s of stakes) s.g = 0.3;
      burstFence();
      sparkles.burst(layout.boss.bear.x, g + 2.2, layout.boss.bear.z, 16);
    },
    /** World point to hang the progress bar on (above the fence or above the bear), or null when there is no bar. */
    barAnchor(b) {
      const bar = bossBar(b);
      if (!bar) return null;
      if (bar.label === "fence") return { x: layout.boss.fence.x - layout.fwd.x * 0.8, y: g - 0.15, z: layout.boss.fence.z - layout.fwd.z * 0.8 }; // T73: at the foot of the fence, so the bear's throw stays visible
      return { x: layout.boss.bear.x, y: g + 4.3, z: layout.boss.bear.z };
    },
    /** Draw the state of the fight. Call once per rendered frame while playing. feet (T73): Mikoy's feet, the bear turns to them. */
    update(b, dt, feet) {
      t += dt;
      if (!shown || finished) return; // T71: nothing to draw before the fight (T76: nor after the end scenes)
      popT = Math.min(1, popT + dt / 0.3);
      const phase = b.phase;
      if (b.fenceHp < prevFenceHp) fenceFlash = FLASH;
      if (b.bearHp < prevBearHp) bearFlash = FLASH;
      if (prevPhase === "fence" && phase === "open") burstFence(); // the fence breaks
      if (phase === "defeated" && prevPhase !== "defeated") happyTimer = 0;
      prevPhase = phase; prevFenceHp = b.fenceHp; prevBearHp = b.bearHp;
      fenceFlash = Math.max(0, fenceFlash - dt);
      bearFlash = Math.max(0, bearFlash - dt);

      // Fence
      const dmg = phase === "fence" ? 1 - b.fenceHp / BOSS.fenceHp : 0;
      const k = 1 - Math.exp(-12 * dt);
      for (const s of stakes) {
        let target = 1, rx = 0, rz = 0, dark = false;
        if (phase === "open" || phase === "defeated") target = 0;
        else if (phase === "rebuild") { const u = Math.min(1, b.time / BOSS.rebuild); target = u * u * (3 - 2 * u); }
        if (dmg >= s.breakAt) { rx = 1.45; rz = s.sideTilt; dark = true; } // fallen over
        else if (dmg >= s.breakAt - 0.3) { rx = 0.12 + 0.25 * hash(s.node.position.x, 5); rz = s.sideTilt * 0.5; dark = true; } // cracked, leaning
        if (phase === "rebuild") s.g = target; else s.g += (target - s.g) * k;
        s.rx += (rx - s.rx) * k;
        s.rz += (rz - s.rz) * k;
        s.fallen = dmg >= s.breakAt;
        const on = s.g > 0.02;
        if (s.mesh.isEnabled() !== on) s.mesh.setEnabled(on);
        if (!on) continue;
        s.node.rotation.x = s.rx;
        s.node.rotation.z = s.rz;
        s.node.scaling.set(1, s.h * s.g, 1);
        if (fenceFlash > 0) { s.mesh.overlayColor.set(1, 1, 1); s.mesh.overlayAlpha = 0.6; s.mesh.renderOverlay = true; }
        else if (dark) { s.mesh.overlayColor.set(0.18, 0.1, 0.05); s.mesh.overlayAlpha = 0.45; s.mesh.renderOverlay = true; }
        else s.mesh.renderOverlay = false;
      }

      // T74: vines follow their two stakes (gone when either has fallen or burst, grow with them)
      for (const v of vines) {
        const a = stakes[v.a], b = stakes[v.b], gv = Math.min(a.g, b.g);
        const on = gv > 0.02 && !a.fallen && !b.fallen;
        if (v.mesh.isEnabled() !== on) v.mesh.setEnabled(on);
        if (!on) continue;
        v.mesh.scaling.y = gv;
        v.mesh.renderOverlay = fenceFlash > 0;
      }

      // Bear
      let y = 0;
      if (phase === "defeated") {
        happyTimer += dt;
        y = Math.abs(Math.sin(happyTimer * 6)) * 0.5; // a happy bounce (about 1.2 s, main.js then ends the stage)
        if (Math.floor(happyTimer * 3) !== Math.floor((happyTimer - dt) * 3)) {
          sparkles.burst(layout.boss.bear.x, g + 3.4, layout.boss.bear.z, 6);
        }
      }
      const pop = 0.3 + 0.7 * (1 - (1 - popT) * (1 - popT));
      if (bear.root.scaling) bear.root.scaling.set(pop, pop, pop);
      // T73: face Mikoy while throwing (fence phase / a rock in the windup); keep the yaw while open / rebuilding /
      // defeated; back to the rest facing in idle.
      let windT = null, launchT = null;
      for (const rock of b.rocks) {
        if (rock.state === "windup") windT = Math.max(windT ?? 0, Math.min(1, rock.t / BOSS.windup));
        else if (rock.t < LAUNCH_TIME) launchT = Math.min(launchT ?? 1, rock.t / LAUNCH_TIME);
      }
      const bx = layout.boss.bear.x, bz = layout.boss.bear.z;
      if ((phase === "fence" || windT !== null) && phase !== "open" && feet) yaw = turnToward(yaw, restYaw, yawTo(bx, bz, feet.x, feet.z), dt);
      else if (phase === "idle") yaw = turnToward(yaw, restYaw, null, dt);
      bear.root.rotation.y = yaw;
      if (rig) {
        bearPose({ phase, time: phase === "defeated" ? happyTimer : b.time, throwT: windT, launchT, t }, want);
        if (!poseInit) { poseInit = true; blendPose(pose, want, want, 0); }
        else blendPose(pose, pose, want, 1 - Math.exp(-30 * dt)); // a light filter: no snaps (e.g. reset to idle)
        applyBearPose(bear, pose, g + y);
        if (b.rocks.some((r) => r.state === "windup")) {
          worldOf(rig.handR, held); worldOf(rig.handL, hl);
          held.x = (held.x + hl.x) / 2; held.y = (held.y + hl.y) / 2 + 0.12; held.z = (held.z + hl.z) / 2;
        }
        worldOf(rig.crown, crown);
        stars.update(dt, phase === "open" && sitAmount(phase, b.time) > 0.6, crown);
      } else {
        bear.root.position.y = g + y;
      }
      for (const m of bear.meshes) m.renderOverlay = bearFlash > 0;
      // Rocks and zones
      const used = new Set();
      for (const rock of b.rocks) {
        let s = slots.find((q) => q.id === rock.id);
        if (!s) { s = slots.find((q) => q.id === 0 || !b.rocks.some((r) => r.id === q.id)); if (!s) continue; s.id = rock.id; }
        used.add(s);
        rockPos(rock, g, tmp);
        if (rock.state === "windup" && rig) { // T73: held between the paws
          s.rock.position.set(held.x, held.y, held.z);
          s.wasWindup = true;
        } else {
          if (s.wasWindup) { s.wasWindup = false; s.ox = s.rock.position.x - tmp.x; s.oy = s.rock.position.y - tmp.y; s.oz = s.rock.position.z - tmp.z; }
          const f = rock.state === "flying" ? Math.max(0, 1 - rock.t / 0.25) : 0; // the small jump at launch fades out
          s.rock.position.set(tmp.x + s.ox * f, tmp.y + s.oy * f, tmp.z + s.oz * f);
        }
        s.spin += dt * (rock.state === "flying" ? 7 : 0.8);
        s.rock.rotation.set(s.spin * 0.8, s.spin, s.spin * 0.6);
        s.rock.setEnabled(true);
        const p = zonePulse(rock);
        const wave = 0.5 + 0.5 * Math.sin(t * (6 + 16 * p)); // pulses faster as the rock gets nearer
        s.dm.alpha = 0.28 + 0.2 * p + 0.2 * p * wave;
        const sc = 1 + 0.05 * wave * (0.5 + p);
        s.disc.position.set(rock.to.x, g + 0.06, rock.to.z);
        s.disc.scaling.set(sc, sc, sc);
        s.disc.setEnabled(true);
      }
      for (const s of slots) if (!used.has(s)) { s.id = 0; s.wasWindup = false; s.ox = s.oy = s.oz = 0; s.rock.setEnabled(false); s.disc.setEnabled(false); }

    },
    dispose() {
      for (const s of stakes) s.mesh.dispose();
      for (const v of vines) v.mesh.dispose();
      stakeSrc.dispose();
      for (const s of slots) { s.rock.dispose(); s.disc.dispose(); }
      if (stars) stars.dispose();
      for (const m of mats) m.dispose();
      bear.root.parent = null; // the bear is disposed by its owner
      root.dispose();
    },
  };
}
