import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Meshes/instancedMesh"; // side effect: mesh.createInstance()
import { steerBolt } from "../logic/shot.js";

// Pooled visuals for the magic shot: bolts (T61: a small spinning yellow star with a trail of tiny twinkling stars)
// and sparkles (tiny glowing spheres used for gem pickups and enemy poofs). All meshes are built once and reused, so shooting
// never allocates new meshes after warm-up.

const BOLT_SPEED = 18, BOLT_RANGE = 14, BOLT_RADIUS = 0.3;
const HOMING_MAX_RANGE = 30, HOMING_MAX_TIME = 3; // a homing bolt chases a living target, but not forever
const STAR_R = 0.34, STAR_COUNT = 56; // bolt star outer radius (m); pooled trail / impact stars
const TRAIL_EVERY = 0.035, TRAIL_LIFE = 0.3;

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

// A low-poly 5-point star (a flat bipyramid: 12 vertices, 20 triangles) facing +z / -z.
function starSource(scene, name, mat) {
  const R = 1, r = 0.45, th = 0.28;
  const pos = [], idx = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 === 0 ? R : r;
    pos.push(Math.cos(a) * rad, Math.sin(a) * rad, 0);
  }
  pos.push(0, 0, th, 0, 0, -th); // 10 = front tip, 11 = back tip
  for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; idx.push(10, i, j, 11, j, i); }
  const nor = [];
  VertexData.ComputeNormals(pos, idx, nor);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.normals = nor;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.setEnabled(false);
  return m;
}


export function createBoltPool(scene, sparkles, size = 8) {
  // Materials made once here (never cloned); emissive only, so the stars stay bright (no light plugin: it would dither
  // them away near Mikoy). The pooled meshes exist before play, so the shader warm-up covers them.
  const core = glowMaterial(scene, "bolt-core", "#ffd21f");
  const spark = glowMaterial(scene, "bolt-spark", "#fff3a0");
  core.backFaceCulling = false; spark.backFaceCulling = false;
  const headSrc = starSource(scene, "bolt-star-src", core);
  const sparkSrc = starSource(scene, "bolt-spark-src", spark);
  const bolts = [];
  for (let i = 0; i < size; i++) {
    const head = headSrc.createInstance("bolt");
    head.isPickable = false;
    head.scaling.setAll(STAR_R);
    head.setEnabled(false);
    bolts.push({ head, active: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, travelled: 0, target: null, age: 0, emit: 0 });
  }
  // Trail / impact stars: a pool of small instances that twinkle and shrink away in about TRAIL_LIFE s.
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const mesh = sparkSrc.createInstance("bolt-twinkle");
    mesh.isPickable = false;
    mesh.setEnabled(false);
    stars.push({ mesh, life: 0, maxLife: TRAIL_LIFE, base: 0.1, ph: 0, vx: 0, vy: 0, vz: 0 });
  }
  let nextStar = 0;
  function emitStar(x, y, z, base, life, vx = 0, vy = 0, vz = 0) {
    const s = stars[nextStar]; nextStar = (nextStar + 1) % stars.length; // oldest is recycled when busy
    s.life = s.maxLife = life; s.base = base; s.ph = Math.random() * 6.28;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.mesh.position.set(x, y, z);
    s.mesh.rotation.set(0.35, Math.random() * 6.28, Math.random() * 6.28);
    s.mesh.scaling.setAll(base);
    s.mesh.setEnabled(true);
  }
  function starBurst(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 1.4;
      emitStar(x, y, z, 0.12 + Math.random() * 0.06, 0.4 + Math.random() * 0.25, Math.cos(a) * sp, 0.6 + Math.random() * 1.2, Math.sin(a) * sp);
    }
  }
  function updateStars(dt) {
    for (const s of stars) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { s.mesh.setEnabled(false); continue; }
      const k = s.life / s.maxLife;
      s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      s.vy -= 2 * dt;
      s.mesh.rotation.y += 5 * dt;
      s.mesh.scaling.setAll(s.base * k * (0.75 + 0.45 * Math.sin(s.life * 38 + s.ph))); // twinkle while it fades
    }
  }

  function stop(b) {
    b.active = false;
    b.head.setEnabled(false);
  }

  function place(b) {
    b.head.position.set(b.x, b.y, b.z);
    b.head.rotation.set(0.35, b.age * 7, 0);
    const pulse = 1 + 0.12 * Math.sin(b.age * 30);
    b.head.scaling.setAll(STAR_R * pulse);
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
      b.target = target; b.age = 0; b.emit = 0;
      b.head.setEnabled(true);
      place(b);
    },
    // enemies: logic enemies. onHit(enemy) is called when a bolt hits an alive one.
    update(dt, enemies, onHit) {
      for (const b of bolts) {
        if (!b.active) continue;
        let left = BOLT_SPEED * dt;
        b.age += dt;
        b.emit += dt;
        while (left > 0 && b.active) {
          const d = Math.min(left, 0.2); // small sub-steps so a slow frame cannot skip over an enemy
          left -= d;
          if (b.target) {
            // Target gone (defeated) or the bolt has flown too long: fade out instead of flying on.
            if (!b.target.alive || b.age > HOMING_MAX_TIME) { starBurst(b.x, b.y, b.z, 4); stop(b); break; }
            steerBolt(b, { x: b.target.x, y: b.target.y + 0.6, z: b.target.z }, d / BOLT_SPEED);
          }
          b.x += b.dx * d; b.y += b.dy * d; b.z += b.dz * d;
          b.travelled += d;
          for (const e of enemies) {
            if (!e.alive) continue;
            const r = BOLT_RADIUS + (e.radius || 0.6);
            if (Math.hypot(b.x - e.x, b.z - e.z) < r && b.y > e.y - 0.1 && b.y < e.y + 1.5) {
              starBurst(b.x, b.y, b.z, 7);
              stop(b);
              onHit(e);
              break;
            }
          }
          if (b.active && b.travelled >= (b.target ? HOMING_MAX_RANGE : BOLT_RANGE)) { starBurst(b.x, b.y, b.z, 4); stop(b); }
        }
        if (b.active) {
          place(b);
          while (b.emit >= TRAIL_EVERY) { // a sparkle left behind every few hundredths of a second
            b.emit -= TRAIL_EVERY;
            const j = () => (Math.random() - 0.5) * 0.22, back = 0.2 + b.emit * BOLT_SPEED; // slow frames: spread along the path
            emitStar(b.x - b.dx * back + j(), b.y - b.dy * back + j(), b.z - b.dz * back + j(), 0.1 + Math.random() * 0.06, TRAIL_LIFE, 0, 0.25, 0);
          }
        }
      }
      updateStars(dt);
    },
    clear() { bolts.forEach(stop); for (const s of stars) { s.life = 0; s.mesh.setEnabled(false); } },
    dispose() {
      bolts.forEach((b) => b.head.dispose());
      stars.forEach((s) => s.mesh.dispose());
      headSrc.dispose(); sparkSrc.dispose();
      core.dispose(); spark.dispose();
    },
  };
}
