import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";

const matCache = new Map();
export function flatMaterial(scene, hex) {
  const key = scene.uid + hex;
  if (matCache.has(key)) return matCache.get(key);
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial("m" + hex, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.45); // soft, flat look
  m.specularColor = Color3.Black();
  matCache.set(key, m);
  return m;
}

export function buildLight(scene, world) {
  const l = new DirectionalLight("sun", new Vector3(...world.lightDirection).normalize(), scene);
  l.diffuse = Color3.FromHexString(world.lightColor);
  l.specular = Color3.Black();
  l.intensity = 0.9;
  return l;
}

// Builds one stage piece ({ type: "box" | "ramp", ... }) as a grey-box mesh.
// Rays (camera, shadow) pick only meshes with metadata.track.
export function buildPiece(scene, piece, theme, index = 0) {
  const name = `piece${index}`;
  let mesh;
  if (piece.type === "ramp") {
    const { from, to } = piece;
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan(dy / dx); // slope angle; the box is symmetric so the sign of dx is fine
    mesh = CreateBox(name, { width: len, height: piece.h, depth: piece.w }, scene);
    mesh.rotation.z = angle;
    const nx = -Math.sin(angle), ny = Math.cos(angle); // surface normal (up side)
    mesh.position.set(
      (from.x + to.x) / 2 - nx * piece.h / 2,
      (from.y + to.y) / 2 - ny * piece.h / 2,
      (from.z + to.z) / 2
    );
  } else {
    mesh = CreateBox(name, { width: piece.w, height: piece.h, depth: piece.d }, scene);
    mesh.position.set(piece.x, piece.y, piece.z);
  }
  mesh.material = flatMaterial(scene, piece.color || (piece.wall ? theme.wall : theme.ground));
  mesh.metadata = { track: true, wall: !!piece.wall };
  mesh.computeWorldMatrix(true); // so rays work before the first render
  return mesh;
}

// Goal flag (visual only; the touch check is in main.js)
export function buildGoal(scene, goal) {
  const pole = CreateBox("goal-pole", { width: 0.12, height: 2.4, depth: 0.12 }, scene);
  pole.position.set(goal.x, goal.y + 1.2, goal.z);
  pole.material = flatMaterial(scene, "#ffffff");
  const flag = CreateBox("goal-flag", { width: 0.9, height: 0.6, depth: 0.05 }, scene);
  flag.position.set(goal.x + 0.5, goal.y + 2.0, goal.z);
  flag.material = flatMaterial(scene, "#ff7aa8");
}
