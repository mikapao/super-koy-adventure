// T116: Babylon side of the rolling snowballs (rules: logic/snowballs.js; defs: setpieces/climb.js ledgeRun `snowball`).
// One faceted low-poly ball (80 triangles, vertex-coloured: snow white with blue shadow facets and a few grey stones, so it reads against the
// snow ledge) per crossing, all on the SHARED snow material matVillageSnow (made once by the village / snow decor with the light plugin; never
// cloned, no new material and no new shader variant). Each mesh sits at its ball's position and turns as it rolls; it is off while its ball is
// quiet or burst, and off when Mikha is far from it. Built once before warmShaders (enableForWarm shows one so the shader is seen).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { SNOW, snowballWarnLevel } from "../logic/snowballs.js";
import { seeThrough } from "../world/pieces.js";

export const VIEW = { show: 90, wobble: 0.09, wobbleSpeed: 46, laneLift: 0.04, laneRound: 0.55 };

// T120: the red warning lane across the ledge under a ball's path: a flat rounded strip (wall side to drop side, as long as the ball is wide) with
// three chevrons pointing the way the ball rolls. Local frame: x = to the right of the ledge heading, z = along it, y = up; the floor rises by
// `slope` per metre along z. Two vertex colours (fill, chevrons) that laneColors() fills in from the warning level. Returns { positions, normals,
// colors (4 per vertex, white), indices, fillCount (vertices of the fill), tris }.
export function laneGeometry(def, radius = SNOW.radius) {
  const hw = Math.max(0.5, def.hw - 0.1), hl = radius, rr = Math.min(VIEW.laneRound, hw, hl), dir = -def.wall, slope = def.slope || 0;
  const positions = [], indices = [], isChev = [];
  const vert = (x, z, chev) => { positions.push(x, z * slope + VIEW.laneLift, z); isChev.push(chev); return positions.length / 3 - 1; };
  const tri = (a, b, c) => { // faces up (the same winding rule as the other flat shapes: emit p0, p2, p1 when the cross product points up)
    const P = (i) => [positions[i * 3], positions[i * 3 + 2]];
    const [ax, az] = P(a), [bx, bz] = P(b), [cx, cz] = P(c);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az); // y of (b-a) x (c-a) with y = z-plane mapping
    if (ny > 0) indices.push(a, c, b); else indices.push(a, b, c);
  };
  // the fill: a rounded rectangle, a fan from the centre
  const ring = [];
  for (const [cx, cz, a0] of [[hw - rr, hl - rr, 0], [-(hw - rr), hl - rr, 90], [-(hw - rr), -(hl - rr), 180], [hw - rr, -(hl - rr), 270]]) {
    for (let k = 0; k <= 3; k++) { const a = ((a0 + k * 30) * Math.PI) / 180; ring.push([cx + rr * Math.cos(a), cz + rr * Math.sin(a)]); }
  }
  const c0 = vert(0, 0, 0), rv = ring.map(([x, z]) => vert(x, z, 0));
  for (let i = 0; i < rv.length; i++) tri(c0, rv[i], rv[(i + 1) % rv.length]);
  const fillCount = positions.length / 3;
  // three chevrons (V shapes pointing along dir) a little above the fill
  const w = hl * 0.62, th = 0.42, h = 0.38, pitch = Math.min(1.35, (2 * hw - 1.0) / 2);
  for (const u0 of [-pitch, 0, pitch]) {
    const o = (x, z) => vert(dir * x, z, 1);
    const pts = [o(u0 + h, 0), o(u0 - h, w), o(u0 - h - th, w), o(u0 + h - th, 0), o(u0 - h - th, -w), o(u0 - h, -w)];
    for (let k = 1; k <= 4; k++) tri(pts[0], pts[k], pts[k + 1]);
  }
  for (let i = fillCount; i < positions.length / 3; i++) positions[i * 3 + 1] += 0.012; // the chevrons float a hair above the fill
  const normals = new Array(positions.length).fill(0); for (let i = 0; i < positions.length / 3; i++) normals[i * 3 + 1] = 1;
  return { positions, normals, indices, isChev, fillCount, tris: indices.length / 3 };
}
const FAINT = { fill: [0.95, 0.82, 0.83], chev: [0.9, 0.68, 0.7] }, STRONG = { fill: [0.8, 0.14, 0.14], chev: [1, 0.45, 0.36] };
export function laneColor(level, chev, out = []) {
  const a = chev ? FAINT.chev : FAINT.fill, b = chev ? STRONG.chev : STRONG.fill, k = Math.min(1, Math.max(0, (level - 0.2) / 0.8)); // level 0.2 = faint
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
  return out;
}

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SNOW_LIGHT = hexRgb("#FFFFFF"), SNOW_MID = hexRgb("#F1F7FF"), SNOW_SHADE = hexRgb("#D2E3FA"), STONE = hexRgb("#A8A6B8"); // owner 2026-12-11: brighter palette (was #E6EEF9 / #C3D3EA / #9DB2D4 / #6C6A76)

// A unit icosahedron, each face split in four (80 triangles), vertices pushed out to the sphere with a slight lump per vertex. Returns flat-shaded buffers.
export function snowballGeometry(radius = SNOW.radius) {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((c) => c / l); });
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = (a, b) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], l = Math.hypot(...m); return m.map((c) => c / l); };
  const tris = [];
  for (const [i, j, k] of F) {
    const a = V[i], b = V[j], c = V[k], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    tris.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  const lump = (p) => 1 + 0.045 * Math.sin(p[0] * 7.1 + p[1] * 3.3) * Math.cos(p[2] * 5.7 - p[1] * 2.1); // a lumpy snowball, not a marble
  const positions = [], normals = [], colors = [], indices = [];
  tris.forEach((tr, n) => {
    const P = tr.map((p) => p.map((c) => c * radius * lump(p)));
    const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
    let nv = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const cen = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3, (P[0][2] + P[1][2] + P[2][2]) / 3];
    let order = [0, 1, 2];
    if (nv[0] * cen[0] + nv[1] * cen[1] + nv[2] * cen[2] < 0) { order = [0, 2, 1]; nv = nv.map((c) => -c); } // faces point outward
    const l = Math.hypot(...nv) || 1;
    const h = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; // a fixed pseudo-random value per facet
    const base = h < 0.07 ? STONE : h < 0.4 ? SNOW_SHADE : h < 0.7 ? SNOW_MID : SNOW_LIGHT;
    const up = 0.96 + 0.04 * (nv[1] / l); // a little lighter on top
    const k = positions.length / 3;
    for (const o of order) { positions.push(...P[o]); normals.push(nv[0] / l, nv[1] / l, nv[2] / l); colors.push(base[0] * up, base[1] * up, base[2] * up, 1); }
    indices.push(k, k + 1, k + 2);
  });
  return { positions, normals, colors, indices, tris: indices.length / 3 };
}

// Returns { meshes, tris, enableForWarm(), update(run, t, feet, hidden), dispose() }. `mat` = the shared snow material (matVillageSnow).
export function buildSnowballView(scene, run, mat) {
  const g = snowballGeometry();
  const meshes = run.balls.map((b, i) => {
    const m = new Mesh(`snowball-${i}`, scene), vd = new VertexData();
    vd.positions = g.positions.slice(); vd.normals = g.normals.slice(); vd.colors = g.colors.slice(); vd.indices = g.indices.slice();
    vd.applyToMesh(m);
    m.material = mat;
    m.isPickable = false;
    m.checkCollisions = false;
    m.rotationQuaternion = Quaternion.Identity();
    m.setEnabled(false);
    return m;
  });
  // T120: the warning lanes. ONE emissive material for all of them (white emissive, so the vertex colours show as they are; light plugin at creation,
  // never cloned); the pulse is the vertex colour, rewritten when the level moved.
  const laneMat = new StandardMaterial("matSnowLane", scene);
  laneMat.diffuseColor = new Color3(0.3, 0.3, 0.3); laneMat.emissiveColor = new Color3(1, 1, 1); laneMat.specularColor = new Color3(0, 0, 0);
  laneMat.zOffset = -2;
  seeThrough(laneMat);
  let laneTris = 0;
  const lanes = run.balls.map((b, i) => {
    const lg = laneGeometry(b.def), m = new Mesh(`snowball-lane-${i}`, scene), vd = new VertexData(), cols = new Float32Array((lg.positions.length / 3) * 4);
    vd.positions = lg.positions; vd.normals = lg.normals; vd.indices = lg.indices; vd.colors = cols;
    vd.applyToMesh(m, true);
    m.material = laneMat; m.isPickable = false; m.checkCollisions = false;
    m.position.set(b.def.x, b.def.y, b.def.z); m.rotation.y = b.def.yaw;
    m.setEnabled(false);
    laneTris += lg.tris;
    return { mesh: m, lg, cols, level: -1 };
  });
  const paint = (L, level) => {
    const c = [0, 0, 0];
    for (let v = 0; v < L.cols.length / 4; v++) { laneColor(level, L.lg.isChev[v], c); L.cols[v * 4] = c[0]; L.cols[v * 4 + 1] = c[1]; L.cols[v * 4 + 2] = c[2]; L.cols[v * 4 + 3] = 1; }
    L.level = level; L.mesh.updateVerticesData("color", L.cols);
  };
  lanes.forEach((L) => paint(L, 0.2));
  return {
    meshes, lanes: lanes.map((L) => L.mesh), tris: g.tris * meshes.length, laneTris, laneLevels: () => lanes.map((L) => L.level),
    enableForWarm() { if (meshes[0]) { meshes[0].position.set(0, -500, 0); meshes[0].setEnabled(true); } if (lanes[0]) { lanes[0].mesh.position.set(0, -500, 0); lanes[0].mesh.setEnabled(true); } }, // one ball + one lane seen by warmShaders (below the world), then update() decides
    update(run2, t, feet, hidden = false) {
      run2.balls.forEach((b, i) => { // the lane
        const L = lanes[i], def = b.def, onL = !hidden && Math.hypot(def.x - feet.x, def.z - feet.z) < VIEW.show;
        L.mesh.setEnabled(onL);
        if (!onL) return;
        L.mesh.position.set(def.x, def.y, def.z);
        const lv = snowballWarnLevel(def, t, b.popKey === b.key && (b.phase === "warn" || b.phase === "roll"));
        if (Math.abs(lv - L.level) > 0.012) paint(L, lv);
      });
      run2.balls.forEach((b, i) => {
        const m = meshes[i], def = b.def;
        const on = !hidden && b.shown && Math.hypot(b.x - feet.x, b.z - feet.z) < VIEW.show;
        m.setEnabled(on);
        if (!on) return;
        const fx = Math.sin(def.yaw), fz = Math.cos(def.yaw), rx = fz, rz = -fx;
        let wx = 0, wz = 0, tilt = 0;
        if (b.phase === "warn") { // the rumble: it shakes sideways and rocks in place
          const a = b.wobble, w = Math.sin(t * VIEW.wobbleSpeed) * VIEW.wobble * (0.3 + 0.7 * a);
          wx = rx * w; wz = rz * w; tilt = 0.12 * a * Math.sin(t * 31);
        }
        m.position.set(b.x + wx, b.cy + Math.abs(tilt) * 0.2, b.z + wz);
        // rolls about the ledge's heading axis: towards the right when the ball travels to the right (def.wall = -1 travels right)
        const dir = b.phase === "warn" ? 0 : -def.wall;
        const q = Quaternion.RotationAxis(new Vector3(fx, 0, fz), dir * b.spin * -1 + tilt);
        m.rotationQuaternion.copyFrom(q);
      });
    },
    dispose() { meshes.forEach((m) => m.dispose()); lanes.forEach((L) => L.mesh.dispose()); laneMat.dispose(); },
  };
}
