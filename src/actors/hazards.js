import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { WOOD_U, WOOD_V, WOOD_NEUTRAL_UV } from "../world/textures/wood.js";
import { geo, rgb, mix, frustum, capDisc } from "../world/decor/models.js";
import { EDGING_COLORS } from "../world/decor/edging.js";
import { flatMaterial, shadowCaster, seeThrough, woodTexture } from "../world/pieces.js";
import { platformAt, platformProgress, createRoller, stepRoller, hitRoller, rollerTouches, ROLL } from "../logic/movers.js";

// Visuals for the moving set pieces (T28). The motion rules live in logic/movers.js and collision.js; this
// file only draws them.
//
// createMovingPlatforms(scene, defs, theme) -> { update(t), dispose() }
//   A log raft (T38, T53): rounded corners, bevelled top edge, the shared wood texture (grain along the raft's length), all inside def.w x def.d. Call update(gameTime) each frame (same time as world.update()).
//   T136b: a def with look "candyLog" is drawn as a striped candy log rolling as it drifts (logic/movers.js drift); a def with a live soggy
//   state (def.sog, logic/soggy.js) shakes and darkens with it (its sinking is in platformAt).
// createRollers(scene, defs, theme, sparkles) -> { list, update(dt, feet), touching(feet, player), damage(r), dispose() }
//   One log per rolling lane (T53: the shared wood texture, grain along the log, end caps with growth rings). list = logic logs (shot targets: { x, y, z, alive, radius }).

// A rolling log (T53): one faceted mesh along local y (the node turns it to lie across the lane), sides on the shared wood
// texture (grain along the log), both end caps as growth rings (neutral uv + ring vertex colours). The tint is in the
// vertex colours (divided by the texture mean, times LOG_GAIN because the lit sum stays below 1 so the warning glow can pulse).
const LOG_GAIN = 1.3, LOG_SIDES = 14;
function logGeometry(radius, length, tint, mean) {
  const g = geo(WOOD_NEUTRAL_UV, 0);
  frustum(g, { r0: radius, r1: radius, y0: -length / 2, y1: length / 2, sides: LOG_SIDES, c0: tint, wood: true });
  const rings = [rgb(EDGING_COLORS.logEnd), rgb(EDGING_COLORS.logRing)];
  for (let j = 0; j < LOG_SIDES; j++) {
    const a0 = (Math.PI * 2 * j) / LOG_SIDES, a1 = (Math.PI * 2 * (j + 1)) / LOG_SIDES;
    for (const sgn of [-1, 1]) {
      const y = sgn * length / 2, c = [0, y, 0];
      capDisc(g, c, [radius * Math.sin(a0), y, radius * Math.cos(a0)], [radius * Math.sin(a1), y, radius * Math.cos(a1)], rings, [0, sgn, 0]);
    }
  }
  for (let i = 0; i < g.c.length; i += 4) { g.c[i] *= LOG_GAIN / mean[0]; g.c[i + 1] *= LOG_GAIN / mean[1]; g.c[i + 2] *= LOG_GAIN / mean[2]; }
  return g;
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
  const positions = [0, 0, 0], uvs = [0, 0], indices = [];
  const rings = []; // first vertex index of each ring
  const addRing = (inset, y, planar) => {
    const pts = roundedRect(a - inset, b - inset, Math.max(r - inset, 0.02));
    rings.push(positions.length / 3);
    let run = 0;
    pts.forEach((p, k) => {
      if (k) run += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]);
      positions.push(p[0], y, p[1]);
      uvs.push(planar ? p[1] / WOOD_U : run / WOOD_U, planar ? p[0] / WOOD_V : y / WOOD_V); // T53: grain along the raft's length (z)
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
  const m = new StandardMaterial("raft-mat", scene);
  m.diffuseTexture = woodTexture(scene).tex; // the one shared wood texture (T53): never disposed with the raft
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

// T136b: a drifting candy log (def.look "candyLog"): a round log along the platform's local z (def.d long, def.radius), bright pink / cream
// stripes in vertex colours so it reads from far upstream, cream end caps. One mesh per log, all logs share one material.
const CANDY_SIDES = 12, CANDY_BANDS = 8;
export function candyLogData(R, L, stripeHex) {
  const a = Color3.FromHexString(stripeHex), b = Color3.FromHexString("#FFF6E8");
  const positions = [], colors = [], indices = [];
  const ring = (z, c) => { // CANDY_SIDES + 1 vertices (the seam repeated), around local z
    const start = positions.length / 3;
    for (let k = 0; k <= CANDY_SIDES; k++) { const t = (k / CANDY_SIDES) * Math.PI * 2; positions.push(Math.cos(t) * R, Math.sin(t) * R, z); colors.push(c.r, c.g, c.b, 1); }
    return start;
  };
  for (let j = 0; j < CANDY_BANDS; j++) { // each band its own two rings: hard stripe edges
    const z0 = -L / 2 + (j * L) / CANDY_BANDS, z1 = -L / 2 + ((j + 1) * L) / CANDY_BANDS, c = j % 2 ? b : a;
    const r0 = ring(z0, c), r1 = ring(z1, c);
    // T136c: wound so the face normal (b - a) x (c - a) points OUT of the log (the first version was inside out: the owner saw open curled sheets)
    for (let k = 0; k < CANDY_SIDES; k++) indices.push(r0 + k, r0 + k + 1, r1 + k, r0 + k + 1, r1 + k + 1, r1 + k);
  }
  // T136c: both end caps are solid candy swirls: a centre fan of alternating wedges, then an outer ring of wedges (offset by one colour, the inner ring
  // twisted a little) that meets the side ring vertex for vertex, so the log is a closed solid
  const step = (Math.PI * 2) / CANDY_SIDES;
  for (const sgn of [-1, 1]) {
    const z = (sgn * L) / 2, innerR = R * 0.5, twist = step * 0.45;
    const vert = (r, t, c) => { positions.push(Math.cos(t) * r, Math.sin(t) * r, z); colors.push(c.r, c.g, c.b, 1); return positions.length / 3 - 1; };
    const face = (i0, i1, i2) => { if (sgn > 0) indices.push(i0, i1, i2); else indices.push(i0, i2, i1); }; // counter-clockwise seen from +z for the +z cap
    for (let k = 0; k < CANDY_SIDES; k++) {
      const c = k % 2 ? b : a, o = (k + 1) % 2 ? b : a, t0 = k * step, t1 = (k + 1) * step;
      face(vert(0, 0, c), vert(innerR, t0 + twist, c), vert(innerR, t1 + twist, c)); // the centre wedge
      const i0 = vert(innerR, t0 + twist, o), i1 = vert(innerR, t1 + twist, o), o0 = vert(R, t0, o), o1 = vert(R, t1, o); // the outer wedge (a twisted quad)
      face(i0, o0, o1); face(i0, o1, i1);
    }
  }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  return { positions, colors, indices, normals };
}

// T136b: the soggy raft's wet colour (it darkens while it wobbles and sinks, and dries back as it comes up).
const SOGGY_HEX = "#A8743E";

export function createMovingPlatforms(scene, defs, theme) {
  let logMat = null; // T136b: one material for every candy log (made with the first one, the light plugin at creation)
  const items = defs.map((def, i) => {
    const root = new TransformNode(`mover-${i}`, scene);
    root.rotation.y = def.yaw || 0; // turned platforms (T32a): drawn like their rotated collision box
    if (def.look === "candyLog") {
      if (!logMat) {
        logMat = new StandardMaterial("candy-log-mat", scene);
        logMat.diffuseColor = Color3.White();
        logMat.emissiveColor = new Color3(0.42, 0.42, 0.42);
        logMat.specularColor = Color3.Black();
        seeThrough(logMat);
      }
      const spin = new TransformNode(`mover-${i}-spin`, scene);
      spin.parent = root;
      spin.position.y = -(def.logDrop || 0);
      const g = candyLogData(def.radius || 0.36, def.d, def.color || "#FF9EC7");
      const log = new Mesh(`mover-${i}-log`, scene);
      const vd = new VertexData();
      vd.positions = g.positions; vd.colors = g.colors; vd.indices = g.indices; vd.normals = g.normals;
      vd.applyToMesh(log);
      log.parent = spin;
      log.material = logMat;
      log.isPickable = false;
      return { def, root, spin, mat: null, meshes: [log], nodes: [spin] };
    }
    const mat = raftMaterial(scene, def.color);
    const raft = raftMesh(scene, `mover-${i}-raft`, def.w, def.d, def.h || 0.4, mat);
    raft.parent = root;
    const it = { def, root, mat, meshes: [raft], nodes: [] };
    if (def.soggy) { const c = mat.diffuseColor; it.dry = new Color3(c.r, c.g, c.b); it.wet = Color3.FromHexString(SOGGY_HEX); } // colours (not materials): the one raft material is lerped
    return it;
  });

  function update(t) {
    for (const it of items) {
      const p = platformAt(it.def, t);
      it.root.position.set(p.x, p.y, p.z);
      if (it.spin) { // T136b: the log rolls as it drifts (local x = the drift direction)
        const dist = platformProgress(it.def, t) * Math.hypot(it.def.to.x - it.def.from.x, it.def.to.z - it.def.from.z);
        it.spin.rotation.z = -dist / (it.def.radius || 0.36);
      }
      const sog = it.def.sog;
      if (sog && it.dry) { // T136b: the soggy raft shakes and darkens (logic/soggy.js)
        const sh = sog.shake || 0;
        it.root.position.x += Math.sin(t * 37) * sh;
        it.root.position.z += Math.cos(t * 29) * sh * 0.6;
        it.root.rotation.x = Math.sin(t * 23) * sh * 0.9;
        it.root.rotation.z = Math.cos(t * 19) * sh * 0.9;
        Color3.LerpToRef(it.dry, it.wet, sog.soak || 0, it.mat.diffuseColor);
      }
    }
  }
  update(0);

  return {
    update,
    dispose() {
      for (const it of items) { it.meshes.forEach((m) => m.dispose()); it.nodes.forEach((n) => n.dispose()); it.root.dispose(); if (it.mat) it.mat.dispose(); }
      if (logMat) { logMat.dispose(); logMat = null; }
    },
  };
}

export function createRollers(scene, defs, theme, sparkles) {
  const wood = woodTexture(scene);
  const glow = new Color3(0.3, 0.3, 0.3); // lit sum stays under 1, so the warning pulse shows (T53)
  const bright = new Color3(0.7, 0.7, 0.7);
  const logTint = mix(rgb("#9c6d4e"), rgb(theme.hazard), 0.5); // wood, leaning to the hazard colour so it still reads as danger
  const items = defs.map((def, i) => {
    const r = createRoller(def);
    // root: on the lane at the log's position, local +z pointing the way it rolls; spin: turns about the log axis.
    const root = new TransformNode(`roller-${i}`, scene);
    root.rotation.y = Math.atan2(def.to.x - def.from.x, def.to.z - def.from.z);
    const spin = new TransformNode(`roller-${i}-spin`, scene);
    spin.parent = root;
    spin.position.y = def.radius;
    const mat = new StandardMaterial(`roller-${i}-bark`, scene); // own material: the warning glow pulses per log
    mat.diffuseTexture = wood.tex;
    mat.diffuseColor = new Color3(0.45, 0.45, 0.45);
    mat.emissiveColor = glow;
    mat.specularColor = Color3.Black();
    seeThrough(mat);
    const log = new Mesh(`roller-${i}-log`, scene);
    const lg = logGeometry(def.radius, def.length, logTint, wood.mean);
    const vd = new VertexData();
    vd.positions = lg.p; vd.normals = lg.n; vd.colors = lg.c; vd.uvs = lg.uv;
    vd.indices = Array.from({ length: lg.p.length / 3 }, (_, k) => k);
    vd.applyToMesh(log);
    log.parent = spin;
    log.rotation.z = Math.PI / 2; // axis across the lane (local x)
    log.material = mat;
    const meshes = [log];
    // A stripe along the bark so the rolling shows.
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
