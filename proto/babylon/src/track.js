import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";

const matCache = new Map();
export function flatMaterial(scene, hex) {
  if (matCache.has(hex)) return matCache.get(hex);
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial("m" + hex, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.45); // soft, flat look
  m.specularColor = Color3.Black();
  matCache.set(hex, m);
  return m;
}

export function buildLight(scene, world) {
  const l = new DirectionalLight("sun", new Vector3(...world.lightDirection).normalize(), scene);
  l.diffuse = Color3.FromHexString(world.lightColor);
  l.specular = Color3.Black();
  l.intensity = 0.9;
  return l;
}

export function buildTrack(scene, spec) {
  for (const piece of spec.track) {
    for (const part of piece.parts) {
      let mesh;
      if (part.type === "ramp") {
        const [fx, fy, fz] = part.from, [tx, ty, tz] = part.to;
        const dx = tx - fx, dy = ty - fy;
        const len = Math.hypot(dx, dy);
        const angle = Math.atan(dy / dx); // slope angle; the box is symmetric so the sign of dx is fine
        mesh = CreateBox(part.id, { width: len, height: part.thickness, depth: part.width }, scene);
        mesh.rotation.z = angle;
        const nx = -Math.sin(angle), ny = Math.cos(angle); // surface normal (up side)
        mesh.position.set(
          (fx + tx) / 2 - nx * part.thickness / 2,
          (fy + ty) / 2 - ny * part.thickness / 2,
          (fz + tz) / 2
        );
      } else {
        mesh = CreateBox(part.id, { width: part.size[0], height: part.size[1], depth: part.size[2] }, scene);
        mesh.position.set(...part.center);
      }
      mesh.material = flatMaterial(scene, part.color);
      mesh.metadata = { track: true, wall: !!part.wall }; // rays (camera, shadow) pick only track meshes
      mesh.computeWorldMatrix(true); // so rays work before the first render
    }
  }

  // Goal flag (visual only; the touch check is in main.js)
  const g = spec.goal, [gx, gy, gz] = g.position;
  const pole = CreateBox("goal-pole", { width: 0.12, height: 2.4, depth: 0.12 }, scene);
  pole.position.set(gx, gy + 1.2, gz);
  pole.material = flatMaterial(scene, g.poleColor);
  const flag = CreateBox("goal-flag", { width: 0.9, height: 0.6, depth: 0.05 }, scene);
  flag.position.set(gx + 0.5, gy + 2.0, gz);
  flag.material = flatMaterial(scene, g.flagColor);
}
