import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";

// Lock marker: one small ring that turns slowly above the enemy the next shot would hit. Hidden when there
// is none. Steady glow, no flashing or pulsing.

export function createLockMarker(scene, color = "#ffe27a") {
  const mat = new StandardMaterial("lock-mat", scene);
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.FromHexString(color);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  const ring = CreateTorus("lock-marker", { diameter: 0.7, thickness: 0.08, tessellation: 24 }, scene);
  ring.material = mat;
  ring.isPickable = false;
  ring.setEnabled(false);
  return {
    // target = logic enemy (x, y, z) or null. Call once per frame.
    update(target, dt) {
      if (!target || !target.alive) { ring.setEnabled(false); return; }
      ring.setEnabled(true);
      ring.position.set(target.x, target.y + (target.height ?? 1.3) + 0.3, target.z);
      ring.rotation.x = 0.35; // slightly tilted so it reads as a ring from the follow camera
      ring.rotation.y += 2.2 * dt;
    },
    hide() { ring.setEnabled(false); },
    dispose() { ring.dispose(); mat.dispose(); },
  };
}
