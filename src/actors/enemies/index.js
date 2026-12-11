import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOverlay (the soft hit tint)
import { THEMES } from "../../world/themes.js";
import { createEnemy, updateEnemy, damageEnemy, ENEMY } from "../../logic/enemy.js";
import { buildKind } from "./models.js";
import { shadowCaster } from "../../world/pieces.js";

// Visuals for the forest walkers (T29). The rules live in logic/enemy.js; this file only draws them.
// createEnemies(scene, defs, sparkles, canStand?, theme?) -> { list, update(dt, playerPos), damage(e, n), dispose() }
//   defs      = stage enemy defs; def.kind = "mushroom" (default) | "sprout" | "stump" | "puff" | "frost" (T119, snow)
//   list      = the logic enemies (alive or poofing), each with x, y, z, alive, kind, radius, height (use with pickTarget)
//   theme     = resolved stage theme (hit tint and poof bits use its colours); defaults to forest
//   canStand  = optional (x, z, y) => boolean; a move onto ground that fails it is undone (no walking off edges)

// Per look: touch/shot radius (m), height (m, for contact), pace (x the logic move; the stump is slower),
// step rate (rad/s), hop height (m), wobble (rad), flash = theme role of the hit tint, poof = colours of the poof bits.
export const LOOK = {
  mushroom: { radius: 0.6, height: 1.3, pace: 1, step: 10, hop: 0.35, wobble: 0.22, feetX: 0.17, feetZ: 0.04, flash: "enemyAccent", poof: ["#e5484d", "#fff3dc"] },
  sprout: { radius: 0.42, height: 0.85, pace: 1, step: 13, hop: 0.4, wobble: 0.26, feetX: 0.14, feetZ: 0.05, flash: "enemy", poof: ["#6fd27e", "#b7b1c8"] },
  stump: { radius: 0.8, height: 1.3, pace: 0.6, step: 6, hop: 0.2, wobble: 0.14, feetX: 0.26, feetZ: 0.48, flash: "gem", poof: ["#57b86a", "#efd09c"] },
  // T119 snow looks: the puff hops like the sprout (its pompom sways), the frost block is slow and sturdy like the stump
  puff: { radius: 0.52, height: 1.0, pace: 1, step: 13, hop: 0.45, wobble: 0.26, feetX: 0.15, feetZ: 0.1, leafY: 1.14, flash: "enemy", poof: ["#ffffff", "#bfe3ff"] },
  frost: { radius: 0.68, height: 1.05, pace: 0.6, step: 6, hop: 0.16, wobble: 0.12, feetX: 0.24, feetZ: 0.14, flash: "enemy", poof: ["#bdf3ff", "#ffffff"] },
};

const toMesh = (scene, name, g, mat) => {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.p;
  vd.normals = g.n;
  vd.colors = g.c;
  vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.setEnabled(false);
  return m;
};

// Small poof bits (flat diamonds) in the look's colours, on top of the shared sparkles (theme gem colour).
function createPoofBits(scene, size = 24) {
  const mats = new Map();
  const matFor = (hex) => {
    if (!mats.has(hex)) {
      const m = new StandardMaterial("enemy-bit-" + hex, scene);
      m.diffuseColor = Color3.Black();
      m.emissiveColor = Color3.FromHexString(hex);
      m.specularColor = Color3.Black();
      m.backFaceCulling = false;
      mats.set(hex, m);
    }
    return mats.get(hex);
  };
  const g = { p: [0, 0.07, 0, 0.06, 0, 0, 0, -0.07, 0, -0.06, 0, 0], i: [0, 1, 2, 0, 2, 3] };
  const items = [];
  for (let k = 0; k < size; k++) {
    const mesh = new Mesh("enemy-bit", scene);
    const vd = new VertexData();
    vd.positions = g.p;
    vd.indices = g.i;
    vd.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
    vd.applyToMesh(mesh);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    items.push({ mesh, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, spin: 0 });
  }
  let next = 0;
  return {
    burst(x, y, z, colours, count = 8) {
      for (let k = 0; k < count; k++) {
        const s = items[next]; next = (next + 1) % items.length;
        const a = (Math.PI * 2 * k) / count + Math.random() * 0.5, sp = 0.8 + Math.random() * 1.0;
        s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = 1.2 + Math.random() * 1.2;
        s.spin = (Math.random() - 0.5) * 8;
        s.life = s.maxLife = 0.6 + Math.random() * 0.3;
        s.mesh.material = matFor(colours[k % colours.length]);
        s.mesh.position.set(x, y, z);
        s.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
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
        s.mesh.rotation.y += s.spin * dt;
        s.mesh.scaling.setAll(Math.min(1, (2 * s.life) / s.maxLife));
      }
    },
    dispose() { items.forEach((s) => s.mesh.dispose()); mats.forEach((m) => m.dispose()); },
  };
}

export function createEnemies(scene, defs, sparkles, canStand, theme = THEMES.forest) {
  const mat = new StandardMaterial("enemy-mat", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.72, 0.72, 0.72); // colours come from the vertices; like Mikoy's cloth
  mat.specularColor = Color3.Black();
  const bits = createPoofBits(scene);

  // One template set per look actually used; every enemy clones it (shared geometry).
  const templates = {};
  const templateFor = (kind) => {
    if (!templates[kind]) {
      const k = buildKind(kind, theme);
      templates[kind] = {
        body: toMesh(scene, `enemy-${kind}-body`, k.body, mat),
        foot: toMesh(scene, `enemy-${kind}-foot`, k.feet, mat),
        leaf: k.leaf ? toMesh(scene, `enemy-${kind}-leaf`, k.leaf, mat) : null,
      };
    }
    return templates[kind];
  };

  const items = defs.map((def, i) => {
    const e = createEnemy({ ...def, id: def.id ?? i });
    const look = LOOK[e.kind];
    e.radius = look.radius;
    e.height = look.height;
    const t = templateFor(e.kind);
    const root = new TransformNode("enemy-" + e.kind, scene);
    const body = new TransformNode("enemy-body", scene);
    body.parent = root;
    const clone = (m, parent) => { const c = m.clone(m.name, parent); c.setEnabled(true); c.isPickable = false; shadowCaster(c); return c; }; // T44: casts a near shadow
    const meshes = [clone(t.body, body)];
    const feet = [-1, 1].map((side) => {
      const f = clone(t.foot, root);
      f.position.set(side * look.feetX, 0.07, look.feetZ);
      meshes.push(f);
      return f;
    });
    let leaf = null;
    if (t.leaf) {
      leaf = clone(t.leaf, body);
      leaf.position.y = look.leafY ?? 0.66;
      meshes.push(leaf);
    }
    for (const m of meshes) { m.overlayColor = Color3.FromHexString(theme[look.flash]); m.overlayAlpha = 0.55; }
    return { e, look, root, body, feet, leaf, meshes, poofed: false, phase: 0, lastX: e.x, lastZ: e.z, age: Math.random() * 6 };
  });

  function draw(it, dt) {
    const { e, look, root, body, feet, leaf } = it;
    const moved = Math.hypot(e.x - it.lastX, e.z - it.lastZ) > 1e-5;
    it.lastX = e.x; it.lastZ = e.z;
    it.age += dt;
    if (moved && e.alive) it.phase += dt * look.step;
    const step = moved && e.alive ? 1 : 0;
    root.position.set(e.x, e.y + (e.state === "hop" ? Math.sin((Math.PI * e.t) / ENEMY.hopTime) * look.hop : 0), e.z);
    root.rotation.y = e.yaw;
    // Walk: feet take turns, the body bobs. Idle: a slow breath. Wobble: the telegraph before a hop.
    const sw = Math.sin(it.phase);
    feet.forEach((f, k) => {
      const s = k ? sw : -sw;
      f.position.z = look.feetZ + s * 0.08 * step;
      f.position.y = 0.07 + Math.max(0, s) * 0.05 * step;
    });
    const breath = 1 + Math.sin(it.age * 2.2) * 0.02;
    body.position.y = Math.abs(sw) * 0.04 * step;
    body.scaling.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
    body.rotation.z = e.state === "wobble" ? Math.sin(e.t * 32) * look.wobble : 0;
    if (leaf) leaf.rotation.z = Math.sin(it.age * 3) * 0.12 + (e.state === "wobble" ? Math.sin(e.t * 32) * 0.2 : 0);
    // A hit gives a quick squash-and-pop on top of the tint flash, so each of the 4 shots is easy to see (T61).
    const pop = e.hitFlash > 0 ? 1 + 0.22 * Math.sin((Math.PI * e.hitFlash) / ENEMY.flashTime) : 1;
    const s = (e.state === "poof" ? Math.max(0, 1 - e.poofT / ENEMY.poofTime) : 1) * pop;
    root.scaling.setAll(s);
    const flash = e.hitFlash > 0;
    for (const m of it.meshes) m.renderOverlay = flash;
  }
  items.forEach((it) => draw(it, 0));

  function remove(it) {
    it.meshes.forEach((m) => m.dispose());
    it.body.dispose();
    it.root.dispose();
  }

  return {
    list: items.map((it) => it.e),
    update(dt, playerPos) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const { e, look } = it;
        const px = e.x, pz = e.z;
        updateEnemy(e, dt, playerPos);
        if (look.pace !== 1 && e.alive) { e.x = px + (e.x - px) * look.pace; e.z = pz + (e.z - pz) * look.pace; }
        if (canStand && e.alive && (e.x !== px || e.z !== pz) && !canStand(e.x, e.z, e.y)) { e.x = px; e.z = pz; }
        if (e.state === "poof" && !it.poofed) {
          it.poofed = true;
          const y = e.y + look.height * 0.5;
          sparkles.burst(e.x, y, e.z, 6);
          bits.burst(e.x, y, e.z, [...look.poof, theme[look.flash]], look.radius > 0.5 ? 10 : 7);
        }
        if (e.removed) {
          remove(it);
          items.splice(i, 1);
          const k = this.list.indexOf(e);
          if (k >= 0) this.list.splice(k, 1);
          continue;
        }
        draw(it, dt);
      }
      bits.update(dt);
    },
    damage(e, n = 1) { return damageEnemy(e, n); },
    dispose() {
      items.forEach(remove);
      items.length = 0;
      this.list.length = 0;
      for (const t of Object.values(templates)) { t.body.dispose(); t.foot.dispose(); if (t.leaf) t.leaf.dispose(); }
      bits.dispose();
      mat.dispose();
    },
  };
}
