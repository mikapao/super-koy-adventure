import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";

// Mikoy: an original chibi magical girl built from Babylon primitives, with code animation.
// createMikoy(scene, { pose }?) -> { root, setState(name), update(dt, speed01), meshes }
//   root     TransformNode at her feet, facing +Z. The caller positions it and sets rotation.y (yaw).
//   setState idle | run | sprint | jump | fall | shoot | hurt (unknown names are ignored).
//   update   dt in seconds; speed01 = horizontal speed / sprint speed (0..1), scales the run cycle.
//   pose     optional state name: freezes that pose (for screenshots, ?pose=<state>); setState is ignored.
// About 1.2 m tall (head ~45 %), 6 materials, smooth shading, about 2.95k triangles.

export const MIKOY_STATES = ["idle", "run", "sprint", "jump", "fall", "shoot", "hurt"];

const PALETTE = {
  skin: "#ffe1cf",
  hair: "#65412f",   // dark brown
  pink: "#ff9ec7",   // sleeves, skirt, bow, boots, blush, inner ears
  cream: "#fff5ea",  // blouse, under-ruffle, hairband, cuffs, eye highlights, wand
  dark: "#3a2846",   // eyes, mouth
  glow: "#ffe27a",   // star gem + wand star
};

const HEAD_Y = 0.88; // head centre (head is 0.54 m across = 45 % of 1.2 m)
const HEAD_R = 0.27;

function soft(scene, name, hex) {
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.5);
  m.specularColor = Color3.Black();
  return m;
}

// A puffy five-point star in the XY plane (faces +Z), radius 1. 20 triangles.
function createStar(name, scene) {
  const positions = [0, 0, 0.38, 0, 0, -0.38];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : 0.45;
    positions.push(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
  const indices = [];
  for (let i = 0; i < 10; i++) {
    const a = 2 + i, b = 2 + ((i + 1) % 10);
    indices.push(0, b, a, 1, a, b);
  }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  return mesh;
}

export function createMikoy(scene, opts = {}) {
  const mat = {};
  for (const k of Object.keys(PALETTE)) mat[k] = soft(scene, "mikoy-" + k, PALETTE[k]);
  // A bit more self-light than the stage pieces: the camera mostly sees her back, away from the sun.
  mat.skin.emissiveColor = Color3.FromHexString(PALETTE.skin).scale(0.6);
  mat.hair.emissiveColor = Color3.FromHexString(PALETTE.hair).scale(0.7);
  mat.hair.backFaceCulling = false; // the hair cap is an open shell
  mat.glow.diffuseColor = Color3.FromHexString(PALETTE.glow);
  mat.glow.emissiveColor = Color3.FromHexString(PALETTE.glow).scale(0.9);
  mat.glow.backFaceCulling = false;

  const meshes = [];
  const node = (name, parent, x = 0, y = 0, z = 0) => {
    const n = new TransformNode("mikoy-" + name, scene);
    n.parent = parent;
    n.position.set(x, y, z);
    return n;
  };
  const add = (m, parent, material, x = 0, y = 0, z = 0) => {
    m.parent = parent;
    m.position.set(x, y, z);
    m.material = material;
    m.isPickable = false;
    meshes.push(m);
    return m;
  };
  // Ellipsoid with radii (rx, ry, rz); a smooth icosphere (20 * detail^2 triangles).
  const blob = (name, parent, material, rx, ry, rz, x, y, z, detail = 2) => {
    const m = CreateIcoSphere("mikoy-" + name, { radius: 1, subdivisions: detail, flat: false }, scene);
    m.scaling.set(rx, ry, rz);
    return add(m, parent, material, x, y, z);
  };
  const cyl = (name, parent, material, top, bottom, h, x, y, z, tess = 10) =>
    add(CreateCylinder("mikoy-" + name, { diameterTop: top, diameterBottom: bottom, height: h, tessellation: tess }, scene), parent, material, x, y, z);

  // ---- Skeleton ----
  const root = new TransformNode("mikoy", scene);
  const body = node("body", root);              // bob, lean, squash (pivot at the feet)
  const head = node("head", body, 0, 0.63, 0);  // pivot at the neck
  const hairSway = node("hairSway", head, 0, HEAD_Y - 0.63 + 0.02, -0.05);
  const legL = node("legL", body, -0.07, 0.32, 0);
  const legR = node("legR", body, 0.07, 0.32, 0);
  const armL = node("armL", body, -0.15, 0.59, 0);
  const armR = node("armR", body, 0.15, 0.59, 0); // her right hand (+X when facing +Z) holds the wand

  // ---- Torso and costume ----
  cyl("blouse", body, mat.cream, 0.2, 0.26, 0.2, 0, 0.53, 0, 12);
  cyl("neck", body, mat.skin, 0.07, 0.08, 0.06, 0, 0.635, 0, 8);
  cyl("skirt", body, mat.pink, 0.24, 0.52, 0.15, 0, 0.39, 0, 14);
  cyl("ruffle", body, mat.cream, 0.26, 0.58, 0.12, 0, 0.34, 0, 14);
  // Chest bow with a star gem
  for (const s of [-1, 1]) {
    const loop = blob("bow", body, mat.pink, 0.045, 0.032, 0.02, s * 0.047, 0.585, 0.115, 1);
    loop.rotation.z = s * -0.35;
    const tail = blob("bowTail", body, mat.pink, 0.016, 0.04, 0.012, s * 0.022, 0.545, 0.12, 1);
    tail.rotation.z = s * 0.35;
  }
  const gem = add(createStar("mikoy-gem", scene), body, mat.glow, 0, 0.585, 0.13);
  gem.scaling.setAll(0.032);

  // ---- Legs and boots ----
  for (const leg of [legL, legR]) {
    cyl("leg", leg, mat.skin, 0.07, 0.065, 0.16, 0, -0.08, 0, 8);
    cyl("boot", leg, mat.pink, 0.1, 0.095, 0.11, 0, -0.215, 0, 10);
    cyl("cuff", leg, mat.cream, 0.115, 0.115, 0.03, 0, -0.16, 0, 10);
    blob("toe", leg, mat.pink, 0.055, 0.045, 0.08, 0, -0.272, 0.025, 2);
  }

  // ---- Arms: puffy sleeve, arm, hand ----
  const hands = [];
  for (const arm of [armL, armR]) {
    blob("sleeve", arm, mat.pink, 0.075, 0.07, 0.075, 0, -0.02, 0, 2);
    cyl("arm", arm, mat.skin, 0.05, 0.055, 0.14, 0, -0.11, 0, 8);
    hands.push(blob("hand", arm, mat.skin, 0.04, 0.042, 0.04, 0, -0.19, 0, 1));
  }
  // Wand in the right hand: a cream stick with a glowing star. wand.rotation.x aims it (animated).
  const wand = node("wand", armR, 0, -0.19, 0.01);
  cyl("wandStick", wand, mat.cream, 0.018, 0.018, 0.2, 0, 0.08, 0, 6);
  const wandStar = add(createStar("mikoy-wandStar", scene), wand, mat.glow, 0, 0.2, 0);
  wandStar.rotation.x = -Math.PI / 2; // star faces along the stick's side, so it reads from the camera
  wandStar.scaling.setAll(0.055);

  // ---- Head ----
  blob("head", head, mat.skin, HEAD_R, HEAD_R * 0.94, HEAD_R * 0.96, 0, HEAD_Y - 0.63, 0, 4);
  const hy = HEAD_Y - 0.63; // head centre in head-node space
  // Surface z of the head ellipsoid at (x, y offset from centre), for placing face parts.
  const faceZ = (x, y) => HEAD_R * 0.96 * Math.sqrt(Math.max(0, 1 - (x / HEAD_R) ** 2 - (y / (HEAD_R * 0.94)) ** 2));
  const eyes = [];
  for (const s of [-1, 1]) {
    const ex = s * 0.092, ey = -0.025;
    const eye = blob("eye", head, mat.dark, 0.042, 0.058, 0.02, ex, hy + ey, faceZ(ex, ey) - 0.006, 2);
    eye.rotation.y = s * 0.36;
    eyes.push(eye);
    blob("eyeHi", eye, mat.cream, 0.38, 0.3, 0.6, 0.3, 0.38, 0.75, 1); // child of the eye (unit = eye radius)
    const bx = s * 0.155, by = -0.085;
    const blush = blob("blush", head, mat.pink, 0.035, 0.018, 0.01, bx, hy + by, faceZ(bx, by) - 0.002, 1);
    blush.rotation.y = s * 0.6;
  }
  blob("mouth", head, mat.dark, 0.018, 0.008, 0.008, 0, hy - 0.1, faceZ(0, -0.1) - 0.002, 1);

  // ---- Hair ----
  // Cap: the top of a sphere, tilted back so it frames the face and reaches the nape.
  const cap = CreateSphere("mikoy-hairCap", { diameter: 0.6, segments: 7, slice: 0.6 }, scene);
  add(cap, head, mat.hair, 0, hy + 0.01, -0.01);
  cap.rotation.x = -0.7;
  // Bangs
  [[-0.135, 0.085, 0.2, 0.35], [-0.05, 0.1, 0.235, 0.12], [0.04, 0.1, 0.235, -0.1], [0.13, 0.085, 0.2, -0.35]].forEach(([x, y, z, rz]) => {
    const b = blob("bang", head, mat.hair, 0.07, 0.055, 0.035, x, hy + y, z, 2);
    b.rotation.z = rz;
    b.rotation.y = x * 2.2;
  });
  // Long back hair and side locks hang from hairSway so they can swing.
  const sy = hy + 0.02; // hairSway's y in head space
  const back = CreateSphere("mikoy-hairBack", { diameter: 2, segments: 6 }, scene); // symmetric, unlike a coarse icosphere
  back.scaling.set(0.25, 0.27, 0.17);
  add(back, hairSway, mat.hair, 0, hy - 0.1 - sy, -0.07);
  blob("hairLong", hairSway, mat.hair, 0.23, 0.22, 0.12, 0, hy - 0.33 - sy, -0.1, 2);
  for (const s of [-1, 1]) {
    const lock = blob("lock", hairSway, mat.hair, 0.055, 0.16, 0.055, s * 0.235, hy - 0.14 - sy, 0.1, 2);
    lock.rotation.z = s * 0.12;
  }
  // Hairband over the top of the head, with two short rabbit ears
  const BAND_R = 0.305, BAND_TILT = -0.35;
  const bandPoint = (a) => {
    const x = BAND_R * Math.sin(a), y = BAND_R * Math.cos(a);
    return new Vector3(x, hy + y * Math.cos(BAND_TILT), -y * Math.sin(-BAND_TILT));
  };
  const path = [];
  for (let i = 0; i <= 10; i++) path.push(bandPoint(-1.3 + (2.6 * i) / 10));
  add(CreateTube("mikoy-band", { path, radius: 0.02, tessellation: 6 }, scene), head, mat.cream);
  for (const s of [-1, 1]) {
    const p = bandPoint(s * 0.42);
    const ear = node("ear", head, p.x, p.y, p.z);
    ear.rotation.set(BAND_TILT, 0, -s * 0.28);
    blob("earOuter", ear, mat.cream, 0.045, 0.085, 0.028, 0, 0.07, 0, 2);
    blob("earInner", ear, mat.pink, 0.025, 0.06, 0.012, 0, 0.07, 0.02, 1);
  }

  // ---- Animation ----
  const REST = {
    bodyY: 0, lean: 0, sqY: 1, sqXZ: 1, headX: 0, headZ: 0, hairX: 0.05, hairZ: 0,
    legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: -0.18, armRz: 0.18, wand: 1.9, glow: 0, eyeY: 1,
  };
  const J = { ...REST };     // current joint values (blended)
  const T = { ...REST };     // target pose this frame
  const frozen = MIKOY_STATES.includes(opts.pose) ? opts.pose : null;
  let state = frozen || "idle";
  let stateT = 0;   // time in the current state
  let t = 0;        // running clock
  let cycle = 0;    // run cycle phase
  let spring = 0, springV = 0; // squash (-) / stretch (+) impulse

  function setState(name) {
    if (frozen || name === state || !MIKOY_STATES.includes(name)) return;
    const wasAir = state === "jump" || state === "fall";
    if (name === "jump") { spring = -0.16; springV = 7; }
    else if (wasAir && name !== "fall") { spring = -0.14; springV = 0; } // landing squash
    state = name;
    stateT = 0;
  }

  function locomotion(speed01) {
    const amp = (0.3 + 0.6 * speed01) * Math.min(1, speed01 * 6);
    const s = Math.sin(cycle);
    T.legL = amp * s;
    T.legR = -amp * s;
    T.armLx = -amp * 0.9 * s;
    T.armRx = amp * 0.9 * s;
    T.bodyY = 0.035 * Math.abs(Math.cos(cycle)) * Math.min(1, speed01 * 3);
    T.lean = (0.1 + 0.15 * speed01) * Math.min(1, speed01 * 5);
    T.hairX = 0.05 + (0.15 + 0.2 * speed01) * Math.min(1, speed01 * 4) + 0.04 * Math.sin(cycle * 2);
    T.headX = -T.lean * 0.4;
  }

  function pose(speed01) {
    Object.assign(T, REST);
    const breathe = Math.sin(t * 2.2);
    switch (state) {
      case "idle":
        T.bodyY = 0.006 * breathe;
        T.sqY = 1 + 0.012 * breathe;
        T.sqXZ = 1 - 0.006 * breathe;
        T.headZ = 0.04 * Math.sin(t * 1.1);
        T.hairZ = 0.03 * Math.sin(t * 1.3);
        T.hairX = 0.05 + 0.03 * Math.sin(t * 1.7);
        T.armLx = 0.05 * breathe;
        T.armRx = -0.05 * breathe;
        break;
      case "run":
      case "sprint":
        locomotion(speed01);
        if (state === "sprint") { T.lean += 0.08; T.armLz = -0.3; T.armRz = 0.3; }
        break;
      case "jump":
        T.legL = -0.6; T.legR = 0.25;
        T.armLx = -2.3; T.armRx = -2.3; T.armLz = -0.45; T.armRz = 0.45;
        T.headX = -0.1;
        T.hairX = -0.15;
        T.wand = Math.PI;
        break;
      case "fall": {
        const f = Math.sin(t * 8);
        T.legL = -0.3; T.legR = 0.2;
        T.armLx = -1.5 + 0.15 * f; T.armRx = -1.5 - 0.15 * f; T.armLz = -0.9; T.armRz = 0.9;
        T.hairX = -0.25 + 0.05 * f; // hair lifts while falling
        T.sqY = 1.04; T.sqXZ = 0.98;
        T.wand = Math.PI;
        break;
      }
      case "shoot":
        locomotion(speed01);
        T.armRx = -1.5; T.armRz = 0.05;
        T.armLx = 0.35; T.armLz = -0.3;
        T.lean += 0.06;
        T.wand = Math.PI; // wand points straight ahead, along the arm
        T.glow = 1;
        break;
      case "hurt": {
        const wob = Math.sin(stateT * 18) * Math.exp(-stateT * 6);
        T.lean = -0.3;
        T.headX = -0.2;
        T.headZ = 0.12 * wob;
        T.armLx = -0.8; T.armRx = -0.8; T.armLz = -0.9; T.armRz = 0.9;
        T.legL = -0.3;
        T.hairX = -0.1;
        T.eyeY = 0.25; // eyes squeezed shut
        break;
      }
    }
    // Gentle blink every few seconds (not while hurt)
    if (state !== "hurt" && t % 3.7 < 0.12) T.eyeY = 0.15;
  }

  function apply() {
    const sq = spring;
    body.position.y = J.bodyY;
    body.rotation.x = J.lean;
    body.scaling.set(J.sqXZ * (1 - sq * 0.5), J.sqY * (1 + sq), J.sqXZ * (1 - sq * 0.5));
    head.rotation.set(J.headX, 0, J.headZ);
    hairSway.rotation.set(J.hairX, 0, J.hairZ);
    legL.rotation.x = J.legL;
    legR.rotation.x = J.legR;
    armL.rotation.set(J.armLx, 0, J.armLz);
    armR.rotation.set(J.armRx, 0, J.armRz);
    wand.rotation.x = J.wand;
    const g = 1 + J.glow * (0.7 + 0.15 * Math.sin(t * 20));
    wandStar.scaling.setAll(0.055 * g);
    hands[1].scaling.setAll(0.04 * (1 + 0.25 * J.glow));
    mat.glow.emissiveColor.set(1, 0.886 * (0.9 + 0.1 * J.glow), 0.478 * (0.9 + 0.5 * J.glow));
    for (const e of eyes) e.scaling.y = 0.058 * J.eyeY;
  }

  function update(dt, speed01 = 0) {
    if (frozen) {
      // Fixed moment of the frozen pose: mid-stride for run/sprint, stretched for jump.
      t = 0.6; stateT = 0.05;
      const sp = { run: 0.57, sprint: 1, shoot: 0 }[frozen] ?? 0;
      cycle = Math.PI / 2;
      pose(sp);
      Object.assign(J, T);
      spring = frozen === "jump" ? 0.1 : 0;
      apply();
      return;
    }
    dt = Math.min(dt, 0.05);
    t += dt;
    stateT += dt;
    speed01 = Math.max(0, Math.min(1, speed01));
    cycle += dt * (7 + 6 * speed01) * (speed01 > 0.03 ? 1 : 0);
    pose(speed01);
    const k = 1 - Math.exp(-18 * dt);
    for (const key in J) J[key] += (T[key] - J[key]) * k;
    // Squash/stretch spring
    springV += (-180 * spring - 14 * springV) * dt;
    spring += springV * dt;
    apply();
  }

  update(0, 0);
  return { root, setState, update, meshes };
}
