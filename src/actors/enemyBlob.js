import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { THEMES } from "../world/themes.js";
import { createEnemy, updateEnemy, damageEnemy, ENEMY } from "../logic/enemy.js";

// Visuals for the placeholder blob enemies. The rules live in logic/enemy.js; this file only draws them.
// createEnemies(scene, defs, sparkles, canStand?, theme?) -> { list, update(dt, playerPos), damage(e, n), dispose() }
//   list      = the logic enemies (alive or poofing), each with x, y, z, alive ... (use with pickTarget)
//   theme     = resolved stage theme (body colour = theme.enemy); defaults to forest
//   canStand  = optional (x, z, y) => boolean; a move onto ground that fails it is undone (no walking off edges)

function soft(scene, name, hex) {
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.5);
  m.specularColor = Color3.Black();
  return m;
}

export function createEnemies(scene, defs, sparkles, canStand, theme = THEMES.forest) {
  const eyeWhite = soft(scene, "blob-eye", "#ffffff");
  const bodyGlow = Color3.FromHexString(theme.enemy).scale(0.5);
  const eyeDark = soft(scene, "blob-pupil", "#2a2438");
  const items = defs.map((def, i) => {
    const e = createEnemy({ ...def, id: def.id ?? i });
    const root = new TransformNode("blob", scene);
    const mat = soft(scene, "blob-body", theme.enemy);
    const body = CreateSphere("blob-body", { diameter: ENEMY.radius * 2, segments: 10 }, scene);
    body.parent = root;
    body.scaling.set(1, 0.85, 1);
    body.position.y = 0.55;
    body.material = mat;
    const meshes = [body];
    for (const sx of [-0.2, 0.2]) {
      const eye = CreateSphere("blob-eye", { diameter: 0.26, segments: 6 }, scene);
      eye.parent = root;
      eye.position.set(sx, 0.72, ENEMY.radius * 0.8);
      eye.material = eyeWhite;
      const pupil = CreateSphere("blob-pupil", { diameter: 0.13, segments: 5 }, scene);
      pupil.parent = root;
      pupil.position.set(sx, 0.72, ENEMY.radius * 0.8 + 0.1);
      pupil.material = eyeDark;
      meshes.push(eye, pupil);
    }
    meshes.forEach((m) => { m.isPickable = false; });
    return { e, root, body, mat, meshes, poofed: false };
  });

  function draw(it) {
    const { e, root, body, mat } = it;
    root.position.set(e.x, e.y, e.z);
    root.rotation.y = e.yaw;
    body.rotation.z = e.state === "wobble" ? Math.sin(e.t * 32) * 0.22 : 0;
    root.position.y = e.y + (e.state === "hop" ? Math.sin((Math.PI * e.t) / ENEMY.hopTime) * 0.35 : 0);
    const s = e.state === "poof" ? Math.max(0, 1 - e.poofT / ENEMY.poofTime) : 1;
    root.scaling.setAll(s);
    mat.emissiveColor = e.hitFlash > 0 ? Color3.White() : bodyGlow;
  }
  items.forEach(draw);

  function remove(it) {
    it.meshes.forEach((m) => m.dispose());
    it.root.dispose();
    it.mat.dispose();
  }

  return {
    list: items.map((it) => it.e),
    update(dt, playerPos) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const { e } = it;
        const px = e.x, pz = e.z;
        updateEnemy(e, dt, playerPos);
        if (canStand && e.alive && (e.x !== px || e.z !== pz) && !canStand(e.x, e.z, e.y)) { e.x = px; e.z = pz; }
        if (e.state === "poof" && !it.poofed) { it.poofed = true; sparkles.burst(e.x, e.y + 0.6, e.z, 12); }
        if (e.removed) {
          remove(it);
          items.splice(i, 1);
          const k = this.list.indexOf(e);
          if (k >= 0) this.list.splice(k, 1);
          continue;
        }
        draw(it);
      }
    },
    damage(e, n = 1) { return damageEnemy(e, n); },
    dispose() {
      items.forEach(remove);
      items.length = 0;
      this.list.length = 0;
      eyeWhite.dispose();
      eyeDark.dispose();
    },
  };
}
