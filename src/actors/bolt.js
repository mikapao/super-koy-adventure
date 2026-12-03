import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { steerBolt } from "../logic/shot.js";

// Pooled visuals for the magic shot: bolts (glowing sphere + short trail) and sparkles (tiny glowing
// spheres used for bolt impacts and enemy poofs). All meshes are built once and reused, so shooting
// never allocates new meshes after warm-up.

const BOLT_SPEED = 18, BOLT_RANGE = 14, BOLT_RADIUS = 0.3;
const HOMING_MAX_RANGE = 30, HOMING_MAX_TIME = 3; // a homing bolt chases a living target, but not forever
const TRAIL = 3;

function glowMaterial(scene, name, hex) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.Black();
  m.emissiveColor = Color3.FromHexString(hex);
  m.specularColor = Color3.Black();
  return m;
}

export function createSparklePool(scene, size = 40, color = "#fff1a8") {
  const mat = glowMaterial(scene, "sparkle-mat", color);
  const items = [];
  for (let i = 0; i < size; i++) {
    const mesh = CreateSphere("sparkle", { diameter: 0.14, segments: 4 }, scene);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    items.push({ mesh, life: 0, maxLife: 0.5, vx: 0, vy: 0, vz: 0 });
  }
  let next = 0;
  return {
    burst(x, y, z, count = 8) {
      for (let i = 0; i < count; i++) {
        const s = items[next]; next = (next + 1) % items.length; // oldest one is recycled when the pool is busy
        const a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 1.5, sp = 0.8 + Math.random() * 1.6;
        s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = up;
        s.life = s.maxLife = 0.4 + Math.random() * 0.3;
        s.mesh.position.set(x, y, z);
        s.mesh.scaling.setAll(1);
        s.mesh.setEnabled(true);
      }
    },
    update(dt) {
      for (const s of items) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) { s.mesh.setEnabled(false); continue; }
        s.vy -= 3 * dt;
        s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
        s.mesh.scaling.setAll(s.life / s.maxLife);
      }
    },
    clear() { for (const s of items) { s.life = 0; s.mesh.setEnabled(false); } },
    setColor(hex) { mat.emissiveColor = Color3.FromHexString(hex); }, // stage theme gem colour
    dispose() { items.forEach((s) => s.mesh.dispose()); mat.dispose(); },
  };
}

export function createBoltPool(scene, sparkles, size = 8) {
  const core = glowMaterial(scene, "bolt-core", "#ffe27a");
  const tail = glowMaterial(scene, "bolt-tail", "#ffb4e6");
  const bolts = [];
  for (let i = 0; i < size; i++) {
    const head = CreateSphere("bolt", { diameter: BOLT_RADIUS * 2, segments: 6 }, scene);
    head.material = core;
    head.isPickable = false;
    head.setEnabled(false);
    const trail = [];
    for (let k = 0; k < TRAIL; k++) {
      const t = CreateSphere("bolt-trail", { diameter: BOLT_RADIUS * 1.5 * (1 - k * 0.25), segments: 4 }, scene);
      t.material = tail;
      t.isPickable = false;
      t.setEnabled(false);
      trail.push(t);
    }
    bolts.push({ head, trail, active: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, travelled: 0, target: null, age: 0 });
  }

  function stop(b) {
    b.active = false;
    b.head.setEnabled(false);
    b.trail.forEach((t) => t.setEnabled(false));
  }

  function place(b) {
    b.head.position.set(b.x, b.y, b.z);
    b.trail.forEach((t, k) => {
      const back = 0.28 * (k + 1);
      t.position.set(b.x - b.dx * back, b.y - b.dy * back, b.z - b.dz * back);
    });
  }

  return {
    // origin = { x, y, z } start point; aim = { x, y, z } point to fly at, or null for straight along (fx, fz).
    // target = the logic enemy to home in on (optional): the bolt then steers at it every step.
    fire(origin, fx, fz, aim, target = null) {
      let dx = fx, dy = 0, dz = fz;
      if (aim) { dx = aim.x - origin.x; dy = aim.y - origin.y; dz = aim.z - origin.z; }
      const len = Math.hypot(dx, dy, dz) || 1;
      const b = bolts.find((q) => !q.active) || bolts[0]; // pool full: recycle the first (never allocates)
      b.active = true;
      b.x = origin.x; b.y = origin.y; b.z = origin.z;
      b.dx = dx / len; b.dy = dy / len; b.dz = dz / len;
      b.travelled = 0;
      b.target = target; b.age = 0;
      b.head.setEnabled(true);
      b.trail.forEach((t) => t.setEnabled(true));
      place(b);
    },
    // enemies: logic enemies. onHit(enemy) is called when a bolt hits an alive one.
    update(dt, enemies, onHit) {
      for (const b of bolts) {
        if (!b.active) continue;
        let left = BOLT_SPEED * dt;
        b.age += dt;
        while (left > 0 && b.active) {
          const d = Math.min(left, 0.2); // small sub-steps so a slow frame cannot skip over an enemy
          left -= d;
          if (b.target) {
            // Target gone (defeated) or the bolt has flown too long: fade out instead of flying on.
            if (!b.target.alive || b.age > HOMING_MAX_TIME) { sparkles.burst(b.x, b.y, b.z, 3); stop(b); break; }
            steerBolt(b, { x: b.target.x, y: b.target.y + 0.6, z: b.target.z }, d / BOLT_SPEED);
          }
          b.x += b.dx * d; b.y += b.dy * d; b.z += b.dz * d;
          b.travelled += d;
          for (const e of enemies) {
            if (!e.alive) continue;
            const r = BOLT_RADIUS + (e.radius || 0.6);
            if (Math.hypot(b.x - e.x, b.z - e.z) < r && b.y > e.y - 0.1 && b.y < e.y + 1.5) {
              sparkles.burst(b.x, b.y, b.z, 5);
              stop(b);
              onHit(e);
              break;
            }
          }
          if (b.active && b.travelled >= (b.target ? HOMING_MAX_RANGE : BOLT_RANGE)) { sparkles.burst(b.x, b.y, b.z, 3); stop(b); }
        }
        if (b.active) place(b);
      }
    },
    clear() { bolts.forEach(stop); },
    dispose() {
      bolts.forEach((b) => { b.head.dispose(); b.trail.forEach((t) => t.dispose()); });
      core.dispose(); tail.dispose();
    },
  };
}
