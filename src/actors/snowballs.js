// T116: Babylon side of the rolling snowballs (rules: logic/snowballs.js; defs: setpieces/climb.js ledgeRun `snowball`).
// One faceted low-poly ball (80 triangles, vertex-coloured: snow white with blue shadow facets and a few grey stones, so it reads against the
// snow ledge) per crossing, all on the SHARED snow material matVillageSnow (made once by the village / snow decor with the light plugin; never
// cloned, no new material and no new shader variant). Each mesh sits at its ball's position and turns as it rolls; it is off while its ball is
// quiet or burst, and off when Mikha is far from it. Built once before warmShaders (enableForWarm shows one so the shader is seen).
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { SNOW } from "../logic/snowballs.js";

export const VIEW = { show: 90, wobble: 0.09, wobbleSpeed: 46 };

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
  return {
    meshes, tris: g.tris * meshes.length,
    enableForWarm() { if (meshes[0]) { meshes[0].position.set(0, -500, 0); meshes[0].setEnabled(true); } }, // one ball seen by warmShaders (below the world), then update() decides
    update(run2, t, feet, hidden = false) {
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
    dispose() { meshes.forEach((m) => m.dispose()); },
  };
}
