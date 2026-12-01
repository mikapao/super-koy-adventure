import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import spec from "../../spec.json";
import { createController, step } from "./logic/controller.js";
import { cameraTarget } from "./logic/rail.js";
import { buildTrack, buildLight, flatMaterial } from "./track.js";
import { readInput } from "./input.js";
import { createWorld } from "./collision.js";
import { createStats } from "./stats.js";

const stats = createStats(0); // 0 = page-open time on the performance clock
const canvas = document.getElementById("game");
const engine = new Engine(canvas, true, { alpha: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 0); // CSS sky gradient shows through

buildLight(scene, spec.world);
buildTrack(scene, spec);

// ---- Player ----
const P = spec.player;
const half = P.height / 2;
const player = CreateCapsule("player", { height: P.height, radius: P.radius }, scene);
player.material = flatMaterial(scene, P.color);
player.isPickable = false;
const nose = CreateBox("nose", { width: 0.18, height: 0.18, depth: 0.25 }, scene);
nose.parent = player;
nose.position.set(0, 0.25, P.radius);
nose.material = flatMaterial(scene, "#ffffff");
nose.isPickable = false;

// Blob shadow
const shadow = CreateDisc("shadow", { radius: spec.world.shadowRadius, tessellation: 20 }, scene);
const shadowMat = new StandardMaterial("shadowMat", scene);
shadowMat.diffuseColor = Color3.Black();
shadowMat.emissiveColor = Color3.Black();
shadowMat.specularColor = Color3.Black();
shadowMat.alpha = spec.world.shadowAlpha;
shadowMat.backFaceCulling = false;
shadow.material = shadowMat;
shadow.rotation.x = Math.PI / 2;
shadow.isPickable = false;

// Only track pieces are hit by rays (camera, shadow). Movement uses collision.js.
const solid = (m) => !!(m.metadata && m.metadata.track);
const world = createWorld(spec);
const pos = { x: 0, y: 0, z: 0 }; // feet position; the capsule mesh is half a body higher

// ---- Camera ----
const cam = new UniversalCamera("cam", new Vector3(0, 5, -7), scene);
cam.fov = (spec.camera.fov * Math.PI) / 180;
cam.minZ = 0.1;
cam.maxZ = 200;
let camLook = new Vector3();
let snapCamera = true;

// ---- State ----
const ctrl = createController(spec);
let yaw = 0;
let checkpoint = 0;
let finished = false;
const goalEl = document.getElementById("goal");

function respawn(index) {
  const [x, y, z] = spec.checkpoints[index].position;
  pos.x = x; pos.y = y + 0.05; pos.z = z;
  player.position.set(x, pos.y + half, z);
  ctrl.vx = ctrl.vy = ctrl.vz = 0;
  ctrl.jumping = false;
  snapCamera = true;
}
function restart() {
  checkpoint = 0;
  finished = false;
  goalEl.style.display = "none";
  yaw = 0;
  player.rotation.y = 0;
  respawn(0);
}
document.getElementById("restart").addEventListener("click", restart);
respawn(0);

function updateShadow() {
  const hit = scene.pickWithRay(new Ray(player.position, Vector3.Down(), 30), solid);
  if (!hit.hit) { shadow.setEnabled(false); return; }
  shadow.setEnabled(true);
  const h = Math.max(0, player.position.y - half - hit.pickedPoint.y);
  shadow.position.set(player.position.x, hit.pickedPoint.y + 0.03, player.position.z);
  const s = Math.max(0.4, 1 - h * 0.15);
  shadow.scaling.set(s, s, s);
}

function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function updateCamera(dt) {
  const pp = player.position;
  const t = cameraTarget(spec.rail.points, { x: pp.x, y: pp.y - half, z: pp.z }, spec.camera);
  let desired = new Vector3(t.position.x, t.position.y, t.position.z);
  const look = new Vector3(t.lookAt.x, t.lookAt.y, t.lookAt.z);

  // Wall collision: ray from the player's head to the wanted camera spot.
  const head = new Vector3(pp.x, pp.y + 0.4, pp.z);
  const to = desired.subtract(head);
  const dist = to.length();
  if (dist > 1e-4) {
    const dir = to.scale(1 / dist);
    const hit = scene.pickWithRay(new Ray(head, dir, dist), solid);
    if (hit.hit) {
      const d = Math.max(spec.camera.minDistance, hit.distance - spec.camera.wallMargin);
      desired = head.add(dir.scale(Math.min(d, dist)));
    }
  }

  if (snapCamera) {
    cam.position.copyFrom(desired);
    camLook.copyFrom(look);
    snapCamera = false;
  } else {
    const k = 1 - Math.exp(-spec.camera.smoothing * dt);
    cam.position = Vector3.Lerp(cam.position, desired, k);
    camLook = Vector3.Lerp(camLook, look, k);
  }
  cam.setTarget(camLook);
}

// Physics runs at a fixed step so jump height does not depend on frame rate.
const FIXED_DT = 1 / 120;
const MAX_STEPS = 24; // at most 0.2 s of catch-up per frame
let accumulator = 0;
let pendingJump = false;

function physicsStep(inp, dt) {
  if (!finished) {
    // Camera-relative movement: stick up = away from camera.
    let fx = camLook.x - cam.position.x, fz = camLook.z - cam.position.z;
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    const mx = fx * inp.y + fz * inp.x;
    const mz = fz * inp.y - fx * inp.x;

    const grounded = world.groundedAt(pos);
    const out = step(ctrl, { moveX: mx, moveY: mz, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: inp.sprint }, dt, grounded);
    world.move(pos, out.vx, out.vy, out.vz, dt);
    player.position.set(pos.x, pos.y + half, pos.z);

    // Face the movement direction at turnSpeedDeg per second.
    if (Math.hypot(mx, mz) > 0.1) {
      const target = Math.atan2(mx, mz);
      const maxTurn = (P.turnSpeedDeg * Math.PI / 180) * dt;
      const d = angleDiff(yaw, target);
      yaw += Math.abs(d) <= maxTurn ? d : Math.sign(d) * maxTurn;
      player.rotation.y = yaw;
    }

    // Fall -> last checkpoint
    if (player.position.y < spec.world.killY) respawn(checkpoint);

    // Checkpoints
    const feetY = player.position.y - half;
    spec.checkpoints.forEach((c, i) => {
      const [cx, cy, cz] = c.position;
      if (Math.hypot(player.position.x - cx, player.position.z - cz) < c.radius && Math.abs(feetY - cy) < 2) checkpoint = i;
    });

    // Goal
    const [gx, gy, gz] = spec.goal.position;
    if (Math.hypot(player.position.x - gx, player.position.z - gz) < spec.goal.radius && Math.abs(feetY - gy) < spec.goal.height) {
      finished = true;
      goalEl.style.display = "flex";
    }
  }
}

scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.25);
  if (dt <= 0) return;
  const inp = readInput();

  // A press survives frames that run no sub-step (refresh rate above 120 Hz).
  if (inp.jumpPressed) pendingJump = true;
  inp.jumpPressed = pendingJump;

  accumulator += dt;
  let steps = 0;
  while (accumulator >= FIXED_DT && steps < MAX_STEPS) {
    physicsStep(inp, FIXED_DT);
    // A jump press fires once, on the first sub-step only.
    pendingJump = false;
    inp.jumpPressed = false;
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === MAX_STEPS) accumulator = 0;

  updateShadow();
  updateCamera(Math.min(dt, 0.05));
});

engine.runRenderLoop(() => {
  scene.render();
  stats.frame();
});
window.addEventListener("resize", () => engine.resize());
