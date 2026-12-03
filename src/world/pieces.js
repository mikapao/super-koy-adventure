import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { THEMES } from "./themes.js";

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
  // Soft back/rim light from behind-above the game camera's view, so Mikoy's back is not dark. Low intensity keeps overall brightness.
  const rim = new DirectionalLight("rim", new Vector3(0.2, -0.5, 1).normalize(), scene);
  rim.diffuse = Color3.FromHexString("#ffffff");
  rim.specular = Color3.Black();
  rim.intensity = 0.3;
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

// Checkpoint: a small stone pillar in the theme's checkpoint colour until the player passes it, then its lit colour.
// Visual only (no collision, not pickable). Returns { x, y, z, radius, lit, setLit(on), meshes }.
export function buildCheckpoint(scene, c, theme = THEMES.forest) {
  const unlit = flatMaterial(scene, theme.checkpoint);
  const lit = flatMaterial(scene, theme.checkpointLit);
  const pillar = CreateBox("cp-pillar", { width: 0.5, height: 1.6, depth: 0.5 }, scene);
  pillar.position.set(c.x, c.y + 0.8, c.z);
  const cap = CreateBox("cp-cap", { width: 0.75, height: 0.2, depth: 0.75 }, scene);
  cap.parent = pillar;
  cap.position.y = 0.9;
  // A small stone slab under the pillar, so it still stands on something when it sits just off the path.
  const base = CreateBox("cp-base", { width: 1.3, height: 1, depth: 1.3 }, scene);
  base.position.set(c.x, c.y - 0.5, c.z);
  base.material = flatMaterial(scene, theme.groundSide);
  const cp = { x: c.x, y: c.y, z: c.z, radius: c.radius ?? 3, lit: false, meshes: [pillar, cap, base] };
  // Moves the pillar `dist` metres from the checkpoint point along the unit direction (nx, nz), so it stands
  // beside the path instead of on it. The checkpoint point (x, z) used for the trigger does not move.
  cp.placeBeside = (nx, nz, dist = 2) => {
    pillar.position.x = c.x + nx * dist;
    pillar.position.z = c.z + nz * dist;
    base.position.x = pillar.position.x;
    base.position.z = pillar.position.z;
  };
  cp.setLit = (on) => {
    cp.lit = !!on;
    pillar.material = cap.material = on ? lit : unlit;
  };
  pillar.isPickable = cap.isPickable = base.isPickable = false;
  cp.setLit(false);
  return cp;
}

// Goal portal: a glowing ring (with a faint inner disc) standing on the goal point, facing along
// `goal.yaw` (radians around y; 0 = ring plane faces +z). Visual only; the touch check is in main.js.
export function buildGoal(scene, goal, theme = THEMES.forest) {
  const glow = new StandardMaterial("goal-glow", scene);
  glow.diffuseColor = Color3.Black();
  glow.emissiveColor = Color3.FromHexString(theme.portal);
  glow.specularColor = Color3.Black();
  const veil = new StandardMaterial("goal-veil", scene);
  veil.diffuseColor = Color3.Black();
  veil.emissiveColor = Color3.FromHexString(theme.portal);
  veil.specularColor = Color3.Black();
  veil.alpha = 0.3;
  veil.backFaceCulling = false;
  const root = new TransformNode("goal", scene);
  root.position.set(goal.x, goal.y + 1.3, goal.z);
  root.rotation.y = goal.yaw || 0;
  const ring = CreateTorus("goal-ring", { diameter: 2.4, thickness: 0.28, tessellation: 28 }, scene);
  ring.parent = root;
  ring.rotation.x = Math.PI / 2;
  ring.material = glow;
  const disc = CreateDisc("goal-disc", { radius: 1.1, tessellation: 28 }, scene);
  disc.parent = root;
  disc.material = veil;
  ring.isPickable = disc.isPickable = false;
  return { root, meshes: [ring, disc], materials: [glow, veil] };
}
