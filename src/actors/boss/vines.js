// T74: thorny vines along the boss fence. Two wavy strands (about 0.5 m and 1.1 m high) weave in front of and behind the
// stakes. One segment mesh per gap between two neighbouring stakes and per strand: tube + thorns + leaves merged, with
// vertex colours, so ONE material does the whole set (made once, with the light plugin, before the shader warm-up; never
// cloned). Deterministic (same hash as the stakes). Roughly 80 triangles per segment.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { seeThrough } from "../../world/pieces.js";

const HEIGHTS = [0.5, 1.1]; // strand heights (m)
const TUBE_R = 0.075, SIDES = 5, STEPS = 6; // tube radius, sides, rings per gap
const AWAY = 0.27; // how far in front of / behind the stake centre the vine passes (stake radius is 0.17)
const GREEN = [[0.08, 0.26, 0.1], [0.11, 0.32, 0.11]];
const THORN = [0.42, 0.14, 0.1], BONE = [0.96, 0.92, 0.78];
const THORN_LEN = 0.17, THORN_R = 0.026, LEAF_LEN = 0.22, LEAF_W = 0.075;

const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Makes the one vine material (vertex colours + the light plugin). */
export function createVineMaterial(scene) {
  const m = new StandardMaterial("arena-vine", scene);
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.4, 0.4, 0.4);
  m.specularColor = Color3.Black();
  m.backFaceCulling = false; // flat leaves are seen from both sides
  seeThrough(m);
  return m;
}

/**
 * @param {object} scene
 * @param {object} fenceNode parent (fence-local: x along the fence, z forward)
 * @param {{x:number,z:number}[]} posts stake positions in fence-local coordinates (in order)
 * @param {object} material from createVineMaterial
 * @returns {{mesh:object, a:number, b:number}[]} segments; a / b are the stake indices at its two ends
 */
export function createVines(scene, fenceNode, posts, material) {
  const segs = [];
  for (let i = 0; i + 1 < posts.length; i++) {
    for (let w = 0; w < HEIGHTS.length; w++) {
      const mesh = buildSegment(scene, posts, i, w);
      mesh.material = material;
      mesh.parent = fenceNode;
      mesh.isPickable = false;
      mesh.overlayColor = new Color3(1, 1, 1);
      mesh.overlayAlpha = 0.6;
      mesh.setEnabled(false);
      segs.push({ mesh, a: i, b: i + 1 });
    }
  }
  return segs;
}

function buildSegment(scene, posts, i, w) {
  const id = i * 2 + w;
  const A = posts[i], B = posts[i + 1];
  // which side of the stake the vine passes: alternates along the fence, opposite for the two strands
  const sideA = ((i + w) % 2 ? 1 : -1), sideB = -sideA;
  const yA = HEIGHTS[w] + (hash(i, 10 + w) - 0.5) * 0.14, yB = HEIGHTS[w] + (hash(i + 1, 10 + w) - 0.5) * 0.14;
  const zA = A.z + sideA * AWAY, zB = B.z + sideB * AWAY;
  const sag = 0.03 + hash(id, 20) * 0.06, ph = hash(id, 21) * 6.28;
  const at = (u, o) => { // centre line at u (0..1)
    const s = u * u * (3 - 2 * u);
    o.x = A.x + (B.x - A.x) * u;
    o.y = yA + (yB - yA) * s - sag * Math.sin(Math.PI * u) + 0.025 * Math.sin(ph + u * 9);
    o.z = zA + (zB - zA) * s;
    return o;
  };
  const P = [], I = [], C = [];
  const green = (k) => { const g = GREEN[(id + k) & 1]; const v = 0.9 + 0.2 * hash(id, 30 + k); return [g[0] * v, g[1] * v, g[2] * v]; };
  const pts = [], tans = [];
  for (let k = 0; k <= STEPS; k++) {
    const u = k / STEPS, p = at(u, { x: 0, y: 0, z: 0 }), q = at(Math.min(1, u + 0.02), { x: 0, y: 0, z: 0 }), r = at(Math.max(0, u - 0.02), { x: 0, y: 0, z: 0 });
    let tx = q.x - r.x, ty = q.y - r.y, tz = q.z - r.z; const l = Math.hypot(tx, ty, tz) || 1;
    pts.push(p); tans.push([tx / l, ty / l, tz / l]);
  }
  // frame for a tangent: two unit vectors perpendicular to it
  const frame = (t) => {
    let ux = 0, uy = 1, uz = 0; // up
    let sx = uy * t[2] - uz * t[1], sy = uz * t[0] - ux * t[2], sz = ux * t[1] - uy * t[0]; // up x t
    const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    const vx = t[1] * sz - t[2] * sy, vy = t[2] * sx - t[0] * sz, vz = t[0] * sy - t[1] * sx; // t x s
    return [[sx, sy, sz], [vx, vy, vz]];
  };
  // tube
  for (let k = 0; k <= STEPS; k++) {
    const [s, v] = frame(tans[k]), p = pts[k], c = green(k);
    const rad = TUBE_R * (0.9 + 0.2 * Math.sin(k * 1.7 + id));
    for (let j = 0; j < SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2, ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
      P.push(p.x + s[0] * ca + v[0] * sa, p.y + s[1] * ca + v[1] * sa, p.z + s[2] * ca + v[2] * sa);
      const t = Math.sin(a) > 0.5 ? 1.45 : 1; // a lighter top edge
      C.push(c[0] * t, c[1] * t, c[2] * t, 1);
    }
  }
  for (let k = 0; k < STEPS; k++) {
    for (let j = 0; j < SIDES; j++) {
      const a = k * SIDES + j, b = k * SIDES + (j + 1) % SIDES, c = a + SIDES, d = b + SIDES;
      I.push(a, c, b, b, c, d);
    }
  }
  const dirAt = (u, ang, tiltFwd) => { // an outward direction (perpendicular to the vine, leaning a bit along it)
    const k = Math.min(STEPS, Math.round(u * STEPS));
    const [s, v] = frame(tans[k]), t = tans[k];
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let dx = s[0] * ca + v[0] * sa + t[0] * tiltFwd, dy = s[1] * ca + v[1] * sa + t[1] * tiltFwd, dz = s[2] * ca + v[2] * sa + t[2] * tiltFwd;
    const l = Math.hypot(dx, dy, dz) || 1;
    return [dx / l, dy / l, dz / l, s, v];
  };
  // thorns: a 4-sided cone every 0.2 - 0.3 m (about 2 - 3 per gap)
  const len = Math.hypot(B.x - A.x, B.z - A.z) || 0.6;
  const nT = Math.max(2, Math.round(len / 0.2));
  for (let k = 0; k < nT; k++) {
    const u = (k + 0.25 + hash(id, 40 + k) * 0.5) / nT;
    const p = at(u, { x: 0, y: 0, z: 0 });
    const [dx, dy, dz, s, v] = dirAt(u, [Math.PI / 2, hash(id, 51 + k) < 0.5 ? 0 : Math.PI, -Math.PI / 2][(k + i + w) % 3] + (hash(id, 50 + k) - 0.5) * 0.7, (hash(id, 60 + k) - 0.5) * 0.8);
    const col = hash(id, 70 + k) < 0.15 ? THORN : BONE;
    const base = P.length / 3;
    // base ring (inside the tube a little) and the tip
    const bx = p.x + dx * TUBE_R * 0.5, by = p.y + dy * TUBE_R * 0.5, bz = p.z + dz * TUBE_R * 0.5;
    // a perpendicular pair to the thorn direction
    const ax = Math.abs(dy) < 0.9 ? 0 : 1, ay = Math.abs(dy) < 0.9 ? 1 : 0;
    let ex = ay * dz, ey = -ax * dz, ez = ax * dy - ay * dx; // axis x d
    const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
    const fx = dy * ez - dz * ey, fy = dz * ex - dx * ez, fz = dx * ey - dy * ex;
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2, ca = Math.cos(a) * THORN_R, sa = Math.sin(a) * THORN_R;
      P.push(bx + ex * ca + fx * sa, by + ey * ca + fy * sa, bz + ez * ca + fz * sa);
      C.push(col[0], col[1], col[2], 1);
    }
    P.push(bx + dx * THORN_LEN, by + dy * THORN_LEN, bz + dz * THORN_LEN);
    C.push(col[0], col[1], col[2], 1);
    for (let j = 0; j < 4; j++) I.push(base + j, base + 4, base + (j + 1) % 4);
  }
  // leaves: a flat diamond (2 triangles), one or two per gap
  const nL = hash(id, 80) < 0.3 ? 1 : 2;
  for (let k = 0; k < nL; k++) {
    const u = (k + 0.2 + hash(id, 81 + k) * 0.6) / nL;
    const p = at(u, { x: 0, y: 0, z: 0 });
    const [dx, dy, dz, s] = dirAt(u, hash(id, 90 + k) * 6.28, 0.3 + hash(id, 95 + k) * 0.5);
    const base = P.length / 3, c = green(k + 1);
    const mx = p.x + dx * LEAF_LEN * 0.45, my = p.y + dy * LEAF_LEN * 0.45, mz = p.z + dz * LEAF_LEN * 0.45;
    // side vector: perpendicular to the leaf direction, using the tube frame's other axis
    let wx = dy * s[2] - dz * s[1], wy = dz * s[0] - dx * s[2], wz = dx * s[1] - dy * s[0];
    const wl = Math.hypot(wx, wy, wz) || 1; wx = wx / wl * LEAF_W; wy = wy / wl * LEAF_W; wz = wz / wl * LEAF_W;
    P.push(p.x, p.y, p.z, mx + wx, my + wy, mz + wz, p.x + dx * LEAF_LEN, p.y + dy * LEAF_LEN, p.z + dz * LEAF_LEN, mx - wx, my - wy, mz - wz);
    for (let q = 0; q < 4; q++) C.push(c[0] * 1.15, c[1] * 1.15, c[2] * 1.15, 1);
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const nor = [];
  VertexData.ComputeNormals(P, I, nor);
  const vd = new VertexData();
  vd.positions = P; vd.indices = I; vd.normals = nor; vd.colors = C;
  const m = new Mesh("vine", scene);
  vd.applyToMesh(m);
  return m;
}
