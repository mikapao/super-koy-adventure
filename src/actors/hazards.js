import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { buildRaftTexture } from "../world/textures/raft.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { flatMaterial, shadowCaster } from "../world/pieces.js";
import { platformAt, createRoller, stepRoller, hitRoller, rollerTouches, ROLL } from "../logic/movers.js";

// Visuals for the moving set pieces (T28). The motion rules live in logic/movers.js and collision.js; this
// file only draws them.
//
// createMovingPlatforms(scene, defs, theme) -> { update(t), dispose() }
//   A mossy log raft (T38): rounded corners, bevelled top edge, painted log texture, all inside def.w x def.d. Call update(gameTime) each frame (same time as world.update()).
// createRollers(scene, defs, theme, sparkles) -> { list, update(dt, feet), touching(feet, player), damage(r), dispose() }
//   One log per rolling lane. list = logic logs (shot targets: { x, y, z, alive, radius }).

function glowMaterial(scene, name, hex, glow) {
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(glow);
  m.specularColor = Color3.Black();
  return m;
}

// A mossy log raft (T38): a rounded rectangle slab with a softly bevelled top edge and a painted log texture.
// Everything stays inside the collision footprint (|x| <= w/2, |z| <= d/2 in the platform's own turned frame), so
// at any yaw the visible edge is never beyond where Mikoy can stand. The top is flat at y = 0 (the walking
// surface); the rounded corners and the bevel only ever take away from the footprint.
const RAFT_RADIUS = 0.5, RAFT_BEVEL = 0.1, CORNER_SEGS = 5;

function roundedRect(a, b, r) { // outline points, counter-clockwise from +x side, closed (first point repeated)
  const pts = [];
  const corners = [[a - r, b - r, 0], [-(a - r), b - r, Math.PI / 2], [-(a - r), -(b - r), Math.PI], [a - r, -(b - r), Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) {
    for (let s = 0; s <= CORNER_SEGS; s++) {
      const t = a0 + (s / CORNER_SEGS) * (Math.PI / 2);
      pts.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]);
    }
  }
  pts.push(pts[0]);
  return pts;
}

// Vertex data for the raft: rings of the outline at (inset, y); planar uvs on the top and bevel, perimeter uvs on the sides.
function raftData(w, d, h) {
  const a = w / 2, b = d / 2, r = Math.min(RAFT_RADIUS, a * 0.5, b * 0.5);
  const T = 2; // metres per texture tile (RAFT_LEN)
  const positions = [0, 0, 0], uvs = [0, 0], indices = [];
  const rings = []; // first vertex index of each ring
  const addRing = (inset, y, planar) => {
    const pts = roundedRect(a - inset, b - inset, Math.max(r - inset, 0.02));
    rings.push(positions.length / 3);
    let run = 0;
    pts.forEach((p, k) => {
      if (k) run += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]);
      positions.push(p[0], y, p[1]);
      uvs.push(planar ? p[0] / T : run / T, planar ? p[1] / T : y / T);
    });
    return pts.length;
  };
  const n = addRing(RAFT_BEVEL, 0, true);
  addRing(0, -RAFT_BEVEL, true);       // bevel bottom (planar uvs)
  addRing(0, -RAFT_BEVEL, false);      // side top (perimeter uvs)
  addRing(0, -h + 0.08, false);
  addRing(RAFT_BEVEL * 0.6, -h, false);
  // top fan
  for (let k = 0; k < n - 1; k++) indices.push(0, rings[0] + k + 1, rings[0] + k);
  // bands: ring0 -> ring1 (bevel), ring2 -> ring3 -> ring4 (sides)
  const band = (r0, r1) => {
    for (let k = 0; k < n - 1; k++) {
      const p = rings[r0] + k, q = rings[r1] + k;
      indices.push(p, p + 1, q, p + 1, q + 1, q);
    }
  };
  band(0, 1); band(2, 3); band(3, 4);
  return { positions, uvs, indices };
}

function raftMaterial(scene, tint) {
  const img = buildRaftTexture();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const m = new StandardMaterial("raft-mat", scene);
  m.diffuseTexture = tex;
  m.diffuseColor = tint ? Color3.FromHexString(tint) : Color3.White();
  m.emissiveColor = new Color3(0.45, 0.45, 0.45);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false; // robust to winding; the shape is closed anyway
  return m;
}

function raftMesh(scene, name, w, d, h, material) {
  const g = raftData(w, d, h);
  const normals = [];
  VertexData.ComputeNormals(g.positions, g.indices, normals);
  if (normals[1] < 0) { // top faces down: wrong winding, flip it
    for (let k = 0; k < g.indices.length; k += 3) { const t = g.indices[k + 1]; g.indices[k + 1] = g.indices[k + 2]; g.indices[k + 2] = t; }
    VertexData.ComputeNormals(g.positions, g.indices, normals);
  }
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.indices = g.indices; vd.uvs = g.uvs; vd.normals = normals;
  vd.applyToMesh(mesh);
  mesh.material = material;
  mesh.metadata = { track: true }; // the blob shadow lands on it
  return mesh;
}

export function createMovingPlatforms(scene, defs, theme) {
  const items = defs.map((def, i) => {
    const root = new TransformNode(`mover-${i}`, scene);
    root.rotation.y = def.yaw || 0; // turned platforms (T32a): drawn like their rotated collision box
    const mat = raftMaterial(scene, def.color);
    const raft = raftMesh(scene, `mover-${i}-raft`, def.w, def.d, def.h || 0.4, mat);
    raft.parent = root;
    return { def, root, mat, meshes: [raft] };
  });

  function update(t) {
    for (const it of items) {
      const p = platformAt(it.def, t);
      it.root.position.set(p.x, p.y, p.z);
    }
  }
  update(0);

  return {
    update,
    dispose() {
      for (const it of items) { it.meshes.forEach((m) => m.dispose()); it.root.dispose(); it.mat.dispose(); }
    },
  };
}

export function createRollers(scene, defs, theme, sparkles) {
  const glow = Color3.FromHexString(theme.hazard).scale(0.45);
  const bright = Color3.FromHexString(theme.hazard).scale(0.9);
  const items = defs.map((def, i) => {
    const r = createRoller(def);
    // root: on the lane at the log's position, local +z pointing the way it rolls; spin: turns about the log axis.
    const root = new TransformNode(`roller-${i}`, scene);
    root.rotation.y = Math.atan2(def.to.x - def.from.x, def.to.z - def.from.z);
    const spin = new TransformNode(`roller-${i}-spin`, scene);
    spin.parent = root;
    spin.position.y = def.radius;
    const mat = glowMaterial(scene, `roller-${i}-bark`, theme.hazard, 0.45);
    const log = CreateCylinder(`roller-${i}-log`, { diameter: def.radius * 2, height: def.length, tessellation: 14 }, scene);
    log.parent = spin;
    log.rotation.z = Math.PI / 2; // axis across the lane (local x)
    log.material = mat;
    const meshes = [log];
    // Light cut faces at both ends, and a stripe along the bark so the rolling shows.
    for (const sgn of [-1, 1]) {
      const face = CreateCylinder(`roller-${i}-face`, { diameter: def.radius * 1.7, height: 0.04, tessellation: 14 }, scene);
      face.parent = spin;
      face.rotation.z = Math.PI / 2;
      face.position.x = sgn * (def.length / 2 + 0.01);
      face.material = flatMaterial(scene, theme.platform);
      meshes.push(face);
    }
    const stripe = CreateBox(`roller-${i}-stripe`, { width: def.length - 0.2, height: 0.08, depth: 0.16 }, scene);
    stripe.parent = spin;
    stripe.position.y = def.radius - 0.02;
    stripe.material = flatMaterial(scene, theme.platform);
    meshes.push(stripe);
    meshes.forEach((m) => { m.isPickable = false; shadowCaster(m); }); // T44: rolling logs cast a near shadow
    root.setEnabled(false);
    return { def, r, root, spin, mat, meshes, popT: 0 };
  });

  function draw(it) {
    const { def, r, root, spin, mat } = it;
    if (r.phase === "rest") { root.setEnabled(false); return; }
    root.setEnabled(true);
    root.position.set(r.x, r.y, r.z);
    spin.position.x = 0;
    spin.position.y = def.radius;
    root.scaling.setAll(1);
    mat.emissiveColor = glow;
    if (r.phase === "warn") {
      // Shake side to side, rock back and forth and glow brighter in pulses: "here it comes".
      spin.position.x = Math.sin(r.t * 38) * 0.06;
      spin.position.y = def.radius + Math.abs(Math.sin(r.t * 9)) * 0.08;
      spin.rotation.x = Math.sin(r.t * 14) * 0.25;
      mat.emissiveColor = Color3.Lerp(glow, bright, 0.5 + 0.5 * Math.sin(r.t * 12));
    } else if (r.phase === "roll") {
      spin.rotation.x = r.s / def.radius; // rolling toward local +z: the top moves forward
    } else if (r.phase === "pop") {
      root.scaling.setAll(Math.max(0.01, 1 - r.t / ROLL.pop));
    }
  }

  return {
    list: items.map((it) => it.r),
    update(dt, feet) {
      for (const it of items) {
        const before = it.r.phase;
        stepRoller(it.r, it.def, dt, feet);
        if (before === "roll" && it.r.phase === "pop") sparkles.burst(it.r.x, it.r.y + it.def.radius, it.r.z, 6);
        draw(it);
      }
    },
    // True when a rolling log touches the player (feet = { x, y, z }, player = config.player).
    touching(feet, player) {
      for (const it of items) if (rollerTouches(it.r, it.def, feet, player)) return true;
      return false;
    },
    // A magic shot hit log r: it pops. Returns "defeated" | "ignored".
    damage(r) {
      const res = hitRoller(r);
      if (res === "defeated") sparkles.burst(r.x, r.y + 0.4, r.z, 10);
      return res;
    },
    dispose() {
      for (const it of items) {
        it.meshes.forEach((m) => m.dispose());
        it.spin.dispose(); it.root.dispose(); it.mat.dispose();
      }
    },
  };
}
