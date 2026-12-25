// T151: the 14 Dessert Town residents in the hub (the T150 models, residents.js) on their routes / standing spots (public/stages/candy.json
// hub.residents, normalised by hubPlan.js hubResidentDefs; the walking logic is logic/npcPatrol.js, pure, shared with the village).
// The same shape as the village's villagers (village/villagers.js), so main.js's Talk button, dialog, collision and ?stats debug work on both:
//   createHubResidents(scene, defs) -> { list, update(dt, { player, talkIndex, pr }), startTalk(i), nearest(pos, range), headPoint(i),
//     solid(y) (the circles she collides with on that floor), tris, draws, stats(), dispose() }
// list[i] = { id, type, copy, script, x, y, z, yaw, speed, state, mood, stand, route, patrol, ... } (x, z, yaw live).
// Render rules (T48 / T49): every copy of a type is ONE skinned mesh (residents.js buildResidentGroup: 5 types = 5 draw calls) on the ONE
// shared matResident (never cloned); the baker's baking table is one small static mesh on the same material; the 14 blob shadows are ONE
// mesh on matResidentBlob (black, see-through alpha, the light plugin at creation: the only new material, made once per scene). Everything
// is built in startStage BEFORE warmShaders (no compile in play). No shadow casters (the blob replaces a real shadow). A resident whose
// body is outside the camera's view is frozen (no bone update; its patrol still walks), and a type with no copy in view is not drawn.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Frustum } from "@babylonjs/core/Maths/math.frustum";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { seeThrough } from "../pieces.js";
import { buildResidentGroup, createResidentMaterial } from "./residents.js";
import { RESIDENT_TYPES } from "./residentGeo.js";
import { PLAIN_UV } from "./residentTex.js";
import { residentPose } from "../../logic/residentPose.js";
import { createPatrol, stepPatrol, blendPose, nearestWithin, NPC } from "../../logic/npcPatrol.js";

export const RESIDENT_RADIUS = { baker: 0.32, guard: 0.36, messenger: 0.3, elder: 0.34, child: 0.26 }; // her collision circle round each type
export const HUB_RESIDENT = { blobSeg: 16, blobY: 0.03, blobAlpha: 0.3, floorDy: 1.2, viewR: 1.4, talkBlend: 4, sadHead: 0.3, nod: 1 };

// matResidentBlob: the residents' contact shadow (one per scene, never cloned)
const blobCache = new Map();
export function residentBlobMaterial(scene) {
  if (blobCache.has(scene.uid)) return blobCache.get(scene.uid);
  const m = new StandardMaterial("matResidentBlob", scene);
  m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.Black(); m.specularColor = Color3.Black();
  m.alpha = HUB_RESIDENT.blobAlpha;
  m.backFaceCulling = false;
  seeThrough(m); // the light plugin at creation (T48 rule)
  blobCache.set(scene.uid, m);
  if (scene.onDisposeObservable) scene.onDisposeObservable.addOnce(() => blobCache.delete(scene.uid));
  return m;
}

// ---- the baker's baking table (pure geometry: flat boxes and a bowl, vertex colours on the atlas's plain white) ----
const TABLE_COL = { top: [0.86, 0.64, 0.4], leg: [0.72, 0.5, 0.3], board: [0.93, 0.78, 0.55], bowl: [0.8, 0.58, 0.36], batter: [0.96, 0.9, 0.78], tray: [0.62, 0.42, 0.26], cookie: [0.78, 0.5, 0.26] };
/** The baking table at { x, z, yaw, w, d, h } (feet on y; local x along the long side): { positions, normals, colors, uvs, indices, tris }. */
export function tableGeometry(t, y = 0) {
  const P = [], N = [], C = [], U = [], I = [];
  const c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0);
  const W = (lx, ly, lz) => [t.x + lx * c + lz * s, y + ly, t.z - lx * s + lz * c];
  const Wn = (nx, ny, nz) => [nx * c + nz * s, ny, -nx * s + nz * c];
  const face = (pts, n, col) => { // a flat convex fan facing n: stored counter-clockwise round n (right hand), drawn a, c, b like residentGeo.js
    const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]], e2 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]];
    const cx = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cx[0] * n[0] + cx[1] * n[1] + cx[2] * n[2] < 0) pts = [...pts].reverse();
    const b = P.length / 3, nn = Wn(...n);
    for (const q of pts) { P.push(...W(...q)); N.push(...nn); C.push(...col, 1); U.push(PLAIN_UV[0], PLAIN_UV[1]); }
    for (let k = 1; k < pts.length - 1; k++) I.push(b, b + k + 1, b + k);
  };
  const box = (cx, cy, cz, w, h, d, col, top = col) => {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy, y1 = cy + h, z0 = cz - d / 2, z1 = cz + d / 2;
    face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], top);
    face([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0], col);
    face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], col);
    face([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1], col);
    face([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], col);
    face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], col);
  };
  const th = 0.08, legH = t.h - th, inset = 0.1;
  box(0, legH, 0, t.w, th, t.d, TABLE_COL.leg, TABLE_COL.top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * (t.w / 2 - inset), 0, sz * (t.d / 2 - inset), 0.1, legH, 0.1, TABLE_COL.leg);
  box(0.32, t.h, 0.02, 0.46, 0.025, 0.32, TABLE_COL.board); // the rolling board
  box(0.32, t.h + 0.025, 0.02, 0.2, 0.02, 0.16, TABLE_COL.cookie); // a rolled-out cookie on it
  box(-0.05, t.h, -0.18, 0.3, 0.02, 0.22, TABLE_COL.tray); // a baking tray
  { // a mixing bowl (8 sides, open, with batter inside)
    const n = 8, bx = -0.45, bz = 0.05, r0 = 0.12, r1 = 0.2, h = 0.13, y0 = t.h;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
      const p = (r, a, yy) => [bx + Math.cos(a) * r, yy, bz + Math.sin(a) * r];
      const sl = (r1 - r0) / h, nl = Math.hypot(1, sl);
      face([p(r0, a1, y0), p(r0, a0, y0), p(r1, a0, y0 + h), p(r1, a1, y0 + h)], [Math.cos(am) / nl, -sl / nl, Math.sin(am) / nl], TABLE_COL.bowl);
    }
    const batter = [];
    for (let k = n - 1; k >= 0; k--) { const a = (k / n) * Math.PI * 2; batter.push([bx + Math.cos(a) * (r1 - 0.025), y0 + h - 0.03, bz + Math.sin(a) * (r1 - 0.025)]); }
    face(batter.reverse(), [0, 1, 0], TABLE_COL.batter);
  }
  return { positions: new Float32Array(P), normals: new Float32Array(N), colors: new Float32Array(C), uvs: new Float32Array(U), indices: new Uint32Array(I), tris: I.length / 3 };
}
/** The table's collision circles ({ x, z, r }) along its long side. */
export function tableCircles(t) {
  const c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0), r = t.d / 2 + 0.05, n = Math.max(2, Math.ceil(t.w / (2 * r)));
  const out = [];
  for (let k = 0; k < n; k++) { const lx = -t.w / 2 + r * 0.9 + ((t.w - 1.8 * r) * k) / (n - 1); out.push({ x: t.x + lx * c, z: t.z - lx * s, r }); }
  return out;
}

export function createHubResidents(scene, defs) {
  const { mat } = createResidentMaterial(scene);
  const list = [], groups = {}, meshes = [];
  let tableTris = 0, table = null;
  const tableDefs = [];
  for (const type of RESIDENT_TYPES) {
    const own = (defs || []).filter((d) => d.type === type && d.route && d.route.points && d.route.points.length >= 1);
    if (!own.length) continue;
    const group = buildResidentGroup(scene, type, own.length, { name: `residents-${type}`, variants: own.map((d) => d.variant || 0) });
    groups[type] = { group, copies: [], shown: true };
    meshes.push(group.mesh);
    own.forEach((d, k) => {
      const patrol = createPatrol(d.route);
      const v = { id: d.id, type, copy: k + 1, script: d.script, x: patrol.x, y: d.y, z: patrol.z, yaw: patrol.yaw, speed: 0, state: "idle", isKeyStoryNpc: false,
        mood: d.mood, stand: d.stand, tier: d.tier, route: d.route, patrol, group, slot: k, height: group.height, radius: RESIDENT_RADIUS[type] || NPC.radius,
        r: RESIDENT_RADIUS[type] || NPC.radius, time: (k * 2.3 + list.length * 0.7) % 10, talkT: 99, talkW: 0, visible: true };
      list.push(v); groups[type].copies.push(v);
      if (d.table) tableDefs.push({ ...d.table, y: d.y });
    });
  }
  if (tableDefs.length) {
    const P = [], N = [], C = [], U = [], I = [];
    for (const t of tableDefs) {
      const g = tableGeometry(t, t.y), b = P.length / 3;
      P.push(...g.positions); N.push(...g.normals); C.push(...g.colors); U.push(...g.uvs); for (const i of g.indices) I.push(i + b);
      tableTris += g.tris;
    }
    table = new Mesh("resident-tables", scene);
    const vd = new VertexData();
    vd.positions = P; vd.normals = N; vd.colors = C; vd.uvs = U; vd.indices = I;
    vd.applyToMesh(table);
    table.material = mat;
    table.isPickable = false;
    table.freezeWorldMatrix();
  }
  const tableSolid = tableDefs.flatMap((t) => tableCircles(t).map((c) => ({ ...c, y: t.y, top: t.y + t.h })));

  const poseOf = (v, dt) => {
    const w = Math.min(1, v.speed / 0.4); // idle -> walk by speed (no snap when it stops or starts)
    let pose = residentPose(v.type, "idle", v.time);
    if (w > 0) pose = blendPose(pose, residentPose(v.type, "walk", v.patrol.phase), w);
    v.talkW = v.state === "talk" ? Math.min(1, v.talkW + dt * HUB_RESIDENT.talkBlend) : Math.max(0, v.talkW - dt * HUB_RESIDENT.talkBlend);
    if (v.talkW > 0) pose = blendPose(pose, residentPose(v.type, "talk", v.talkT), v.talkW);
    if (v.mood === "sad") pose.head[0] += HUB_RESIDENT.sadHead * (1 - 0.6 * v.talkW); // the sad child looks down (up a little while she talks)
    return pose;
  };
  const place = (v, pose) => v.group.setPose(v.slot, pose, v.x, v.z, v.yaw, v.y);
  list.forEach((v) => place(v, poseOf(v, 0)));

  // one mesh for all the blob shadows (vertex 0 of each disc is its centre)
  const SEG = HUB_RESIDENT.blobSeg, per = SEG + 1;
  const blobPos = new Float32Array(Math.max(1, list.length) * per * 3);
  let blobs = null;
  if (list.length) {
    const normals = new Float32Array(list.length * per * 3), uvs = new Float32Array(list.length * per * 2), indices = [];
    list.forEach((v, k) => {
      const b = k * per;
      for (let i = 0; i < per; i++) { normals[(b + i) * 3 + 1] = 1; uvs[(b + i) * 2] = 0.5; uvs[(b + i) * 2 + 1] = 0.5; }
      for (let i = 0; i < SEG; i++) indices.push(b, b + 1 + ((i + 1) % SEG), b + 1 + i);
    });
    blobs = new Mesh("resident-blobs", scene);
    const vd = new VertexData();
    vd.positions = blobPos; vd.normals = normals; vd.uvs = uvs; vd.indices = indices;
    vd.applyToMesh(blobs, true);
    blobs.material = residentBlobMaterial(scene);
    blobs.isPickable = false;
    blobs.alwaysSelectAsActiveMesh = true;
  }
  const moveBlobs = () => {
    if (!blobs) return;
    list.forEach((v, k) => {
      const b = k * per * 3, y = v.y + HUB_RESIDENT.blobY, r = v.radius * 1.15;
      blobPos[b] = v.x; blobPos[b + 1] = y; blobPos[b + 2] = v.z;
      for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2, o = b + (1 + i) * 3; blobPos[o] = v.x + Math.cos(a) * r; blobPos[o + 1] = y; blobPos[o + 2] = v.z + Math.sin(a) * r; }
    });
    blobs.updateVerticesData(VertexBuffer.PositionKind, blobPos);
  };
  moveBlobs();

  // the camera's view (last frame's view-projection: the margin covers a frame of camera motion)
  const planes = Array.from({ length: 6 }, () => new Plane(0, 0, 0, 0));
  let havePlanes = false;
  const inView = (v) => {
    if (!havePlanes) return true;
    const cy = v.y + v.height * 0.5, R = HUB_RESIDENT.viewR;
    for (const p of planes) if (p.normal.x * v.x + p.normal.y * cy + p.normal.z * v.z + p.d <= -R) return false;
    return true;
  };
  const solidOut = [];
  const head = new Vector3();
  let shownCount = list.length;
  return {
    list,
    tris: Object.values(groups).reduce((n, g) => n + g.group.tris, 0) + (blobs ? list.length * SEG : 0) + tableTris,
    draws: meshes.length + (blobs ? 1 : 0) + (table ? 1 : 0),
    // ctx: { player: { x, y, z } (her feet), talkIndex: the resident in a dialog (-1 none), pr: her radius }
    update(dt, ctx = {}) {
      const vp = scene.getTransformMatrix && scene.getTransformMatrix();
      if (vp && scene.activeCamera) { Frustum.GetPlanesToRef(vp, planes); havePlanes = true; }
      const pl = ctx.player || null;
      shownCount = 0;
      for (const g of Object.values(groups)) g.any = false;
      list.forEach((v, i) => {
        const talking = ctx.talkIndex === i;
        const near = pl && Math.abs((pl.y || 0) - v.y) < 2 ? pl : null; // she is on this floor (a resident never yields to her on another tier)
        const n = Math.max(1, Math.ceil(dt / (1 / 30))), sub = dt / n; // a slow frame is walked in <= 1/30 s steps
        for (let k = 0; k < n; k++) stepPatrol(v.patrol, v.route, sub, { player: near, talk: talking && !!near, pr: ctx.pr });
        v.x = v.patrol.x; v.z = v.patrol.z; v.yaw = v.patrol.yaw; v.speed = v.patrol.speed; v.state = v.patrol.state;
        v.time += dt;
        v.talkT = talking ? v.talkT + dt : 99;
        v.visible = inView(v);
        if (v.visible) { shownCount++; groups[v.type].any = true; place(v, poseOf(v, dt)); }
        else v.talkW = talking ? 1 : 0;
      });
      for (const g of Object.values(groups)) if (g.shown !== g.any) { g.shown = g.any; g.group.mesh.isVisible = g.any; }
      moveBlobs();
    },
    startTalk(i) { if (list[i]) list[i].talkT = 0; },
    // the resident she can talk to: on her floor, within range
    nearest(pos, range = NPC.talkDist) {
      let best = null;
      list.forEach((v, i) => { if (Math.abs((pos.y || 0) - v.y) > HUB_RESIDENT.floorDy) return; const d = Math.hypot(v.x - pos.x, v.z - pos.z); if (d <= range && (!best || d < best.dist)) best = { index: i, dist: d }; });
      return best;
    },
    nearestAny: (pos, range) => nearestWithin(pos, list, range),
    // a point above the resident's head (for the Talk hint)
    headPoint(i) { const v = list[i]; return head.set(v.x, v.y + v.height + 0.45, v.z); },
    // her collision circles at feet height y (logic/npcPatrol.js pushOut, each with its own r): the residents on that floor and the baker's
    // table (no top to stand on: she is moved off it up to 0.3 m over it) (a reused array)
    solid(y) {
      solidOut.length = 0;
      for (const v of list) if (y > v.y - 0.5 && y < v.y + v.height) solidOut.push(v);
      for (const c of tableSolid) if (y > c.y - 0.5 && y < c.top + 0.3) solidOut.push(c);
      return solidOut;
    },
    stats: () => ({ shown: shownCount, total: list.length, types: Object.fromEntries(Object.entries(groups).map(([t, g]) => [t, { copies: g.copies.length, drawn: g.shown, bones: g.group.boneCount }])), tableTris }),
    dispose() {
      for (const g of Object.values(groups)) { g.group.mesh.dispose(); g.group.skeleton.dispose(); }
      if (blobs) blobs.dispose();
      if (table) table.dispose();
      list.length = 0; meshes.length = 0; solidOut.length = 0;
    },
  };
}
