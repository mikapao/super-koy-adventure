// T70: the boss arena visuals: the sharp wooden fence, two pooled rocks, two red landing discs, and the bear's fight
// reactions (hit flash, dizzy wobble, happy bounce). Draws the state of src/logic/boss.js; makes no rules of its own.
// Everything is made once at stage build (before the shader warm-up): one wood material, one rock material, one
// material per red disc, never cloned; the lit ones get the light plugin at creation (seeThrough).
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOverlay (the soft hit tint)
import { BOSS, bossBar, rockPos, zonePulse } from "../../logic/boss.js";
import { seeThrough } from "../../world/pieces.js";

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
    slots.push({ id: 0, rock, disc, dm, spin: i * 1.7 });
  }

  // ---- Bear: placed at the end, facing Mikoy (its model faces +z, so turn it to face against the arena direction) ----
  bear.root.parent = root;
  bear.root.position.set(layout.boss.bear.x, g, layout.boss.bear.z);
  bear.root.rotation.y = Math.atan2(-layout.fwd.x, -layout.fwd.z);
  for (const m of bear.meshes) { m.overlayColor = new Color3(1, 1, 1); m.overlayAlpha = 0.55; }
  const showBear = (on) => { if (bear.root.setEnabled) bear.root.setEnabled(on); }; // (test fakes have no setEnabled)
  showBear(false); // T71: hidden (but built and warmed) until the fight starts

  let t = 0, prevPhase = "idle", prevFenceHp = BOSS.fenceHp, prevBearHp = BOSS.bearHp;
  let fenceFlash = 0, bearFlash = 0, happyTimer = 0;
  let shown = false, popT = 1; // T71: bear and fence appear when the fight starts (popT: 0..1 scale-up)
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
      if (bar.label === "fence") return { x: layout.boss.fence.x, y: g + STAKE_H + 0.3, z: layout.boss.fence.z };
      return { x: layout.boss.bear.x, y: g + 4.3, z: layout.boss.bear.z };
    },
    /** Draw the state of the fight. Call once per rendered frame while playing. */
    update(b, dt) {
      t += dt;
      if (!shown) return; // T71: nothing to draw before the fight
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

      // Rocks and zones
      const used = new Set();
      for (const rock of b.rocks) {
        let s = slots.find((q) => q.id === rock.id);
        if (!s) { s = slots.find((q) => q.id === 0 || !b.rocks.some((r) => r.id === q.id)); if (!s) continue; s.id = rock.id; }
        used.add(s);
        rockPos(rock, g, tmp);
        s.rock.position.set(tmp.x, tmp.y, tmp.z);
        s.spin += dt * (rock.state === "flying" ? 7 : 2);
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
      for (const s of slots) if (!used.has(s)) { s.id = 0; s.rock.setEnabled(false); s.disc.setEnabled(false); }

      // Bear
      let rz = 0, rx = 0, y = 0;
      if (phase === "open") { rz = 0.08 * Math.sin(t * 4.2); rx = 0.05 * Math.sin(t * 3.1 + 1); } // dizzy: "now hit the bear"
      else if (phase === "defeated") {
        happyTimer += dt;
        y = Math.abs(Math.sin(happyTimer * 6)) * 0.5; // a happy bounce (about 1.2 s, main.js then ends the stage)
        if (Math.floor(happyTimer * 3) !== Math.floor((happyTimer - dt) * 3)) {
          sparkles.burst(layout.boss.bear.x, g + 3.4, layout.boss.bear.z, 6);
        }
      }
      const pop = 0.3 + 0.7 * (1 - (1 - popT) * (1 - popT));
      if (bear.root.scaling) bear.root.scaling.set(pop, pop, pop);
      bear.root.rotation.z = rz;
      bear.root.rotation.x = rx;
      bear.root.position.y = g + y;
      for (const m of bear.meshes) m.renderOverlay = bearFlash > 0;
    },
    dispose() {
      for (const s of stakes) s.mesh.dispose();
      stakeSrc.dispose();
      for (const s of slots) { s.rock.dispose(); s.disc.dispose(); }
      for (const m of mats) m.dispose();
      bear.root.parent = null; // the bear is disposed by its owner
      root.dispose();
    },
  };
}
