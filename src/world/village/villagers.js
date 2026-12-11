// T96: the walking villagers of the snow village: the five T95 models (npcs.js buildNpc) placed on their closed patrol routes
// (public/stages/village.json "npcRoutes"; the walking logic is src/logic/npcPatrol.js, pure).
// Render rules (T48 / T49): the villagers use the shared village materials (matVillageOpaque / matVillageEmissive, looked up by name,
// never cloned, no new material); they are made in startStage BEFORE warmShaders, so the skinned shader variant is compiled before
// play. No shadow casters: each villager has a blob contact shadow, and all five blobs are ONE small mesh (one draw call) on Mikoy's
// blob material (`shadowMat`), whose vertices are moved every frame. Disposed with the stage.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { buildNpcGroup } from "./npcs.js";
import { npcPose, NPC_TYPES } from "./npcGeo.js";
import { createPatrol, stepPatrol, blendPose, nearestWithin, NPC } from "../../logic/npcPatrol.js";

const SEG = 20; // sides of a blob disc (as Mikoy's)
const BLOB_Y = 0.1; // T126: above the trodden paths (0.03-0.07 m over the snow; at 0.012 the disc was hidden under them). Mikoy's blob sits 0.03 above the hit point
const NOD_SECONDS = 1;

// routes: { elder_man: { speed, closed, points: [{ x, z, pause? }], isKeyStoryNpc? }, adult_man_2: {...}, ... }: the key is an NPC type
// (copy 1) or "<type>_<n>" (copy n, n >= 2, T97). Copy n wears colour variant n - 1 and talks from public/story/village-<type>[-<n>].txt.
// T97: all copies of a type are ONE skinned mesh with one skeleton (npcs.js buildNpcGroup): 12 villagers cost 5 draw calls (+1 lantern core).
// Returns { list, update(dt, { player, talkIndex, pr }), startTalk(i), nearest(pos, range), headPoint(i), tris, draws, dispose() }.
// list[i] = { id, type, copy, script, x, z, yaw, speed, state, isKeyStoryNpc, route, patrol } (x, z, yaw live: collision and the Talk button read them).
export function parseRouteKey(key) {
  const m = /^(.+?)(?:_(\d+))?$/.exec(key), type = m && m[1], n = m && m[2] ? Number(m[2]) : 1;
  return NPC_TYPES.includes(type) && n >= 1 ? { type, n } : null;
}
export function createVillagers(scene, routes, { shadowMat = null } = {}) {
  const mats = { opaque: scene.getMaterialByName("matVillageOpaque"), emissive: scene.getMaterialByName("matVillageEmissive") };
  if (!mats.opaque || !mats.emissive) throw new Error("createVillagers: the village materials are missing (build the village first)");
  const list = [], parts = [], groups = [];
  for (const type of NPC_TYPES) {
    const copies = Object.keys(routes || {}).map((key) => ({ key, ...(parseRouteKey(key) || {}) })).filter((c) => c.type === type && routes[c.key] && Array.isArray(routes[c.key].points) && routes[c.key].points.length >= 2).sort((a, b) => a.n - b.n);
    if (!copies.length) continue;
    const group = buildNpcGroup(scene, mats, type, copies.length, { name: `villagers-${type}` });
    groups.push(group);
    parts.push(...group.meshes);
    copies.forEach((c, k) => {
      const def = routes[c.key];
      const route = { id: c.key, speed: def.speed, closed: true, points: def.points };
      const patrol = createPatrol(route);
      list.push({ id: c.key, type, copy: c.n, script: c.n === 1 ? `village-${type}` : `village-${type}-${c.n}`, x: patrol.x, z: patrol.z, yaw: patrol.yaw, speed: 0, state: "idle", isKeyStoryNpc: !!def.isKeyStoryNpc, route, patrol, group, slot: k, height: group.height, time: Math.random() * 10, nodT: NOD_SECONDS, radius: 0.3 * Math.sqrt(group.height / 1.3) });
    });
  }
  const place = (v, pose) => v.group.setPose(v.slot, pose, v.x, v.z, v.yaw);
  list.forEach((v) => place(v, npcPose(v.type, "idle", 0)));
  // one mesh for all the blob shadows (vertex 0 of each disc is its centre)
  let blobs = null, blobPos = null;
  if (shadowMat && list.length) {
    const per = SEG + 1, positions = new Float32Array(list.length * per * 3), normals = new Float32Array(list.length * per * 3), uvs = new Float32Array(list.length * per * 2), indices = [];
    list.forEach((v, k) => {
      const b = k * per;
      for (let i = 0; i < per; i++) { normals[(b + i) * 3 + 1] = 1; uvs[(b + i) * 2] = 0.5; uvs[(b + i) * 2 + 1] = 0.5; }
      for (let i = 0; i < SEG; i++) indices.push(b, b + 1 + ((i + 1) % SEG), b + 1 + i); // seen from above (the material draws both faces anyway)
    });
    blobs = new Mesh("villager-blobs", scene);
    const vd = new VertexData();
    vd.positions = positions; vd.normals = normals; vd.uvs = uvs; vd.indices = indices;
    vd.applyToMesh(blobs, true);
    blobs.material = shadowMat;
    blobs.isPickable = false;
    blobs.alwaysSelectAsActiveMesh = true;
    blobPos = positions;
  }
  const moveBlobs = () => {
    if (!blobs) return;
    const P = blobPos, per = SEG + 1;
    list.forEach((v, k) => {
      const b = k * per * 3;
      P[b] = v.x; P[b + 1] = BLOB_Y; P[b + 2] = v.z;
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, o = b + (1 + i) * 3;
        P[o] = v.x + Math.cos(a) * v.radius; P[o + 1] = BLOB_Y; P[o + 2] = v.z + Math.sin(a) * v.radius;
      }
    });
    blobs.updateVerticesData(VertexBuffer.PositionKind, P);
  };
  moveBlobs();

  let clock = 0;
  const head = new Vector3();
  return {
    list,
    tris: groups.reduce((n, g) => n + g.tris, 0) + (blobs ? list.length * SEG : 0),
    draws: parts.length + (blobs ? 1 : 0),
    // ctx: { player: { x, z }, talkIndex: the villager in a dialog (-1 none), pr: Mikoy's radius }
    update(dt, ctx = {}) {
      clock += dt;
      list.forEach((v, i) => {
        const talking = ctx.talkIndex === i;
        const n = Math.max(1, Math.ceil(dt / (1 / 30))), sub = dt / n; // a slow frame is walked in <= 1/30 s steps: the yield / arrival checks keep their margins
        for (let k = 0; k < n; k++) stepPatrol(v.patrol, v.route, sub, { player: ctx.player, talk: talking, pr: ctx.pr });
        v.x = v.patrol.x; v.z = v.patrol.z; v.yaw = v.patrol.yaw; v.speed = v.patrol.speed; v.state = v.patrol.state;
        v.time += dt;
        if (talking) v.nodT += dt; // the greeting nod runs once, in the first second of the dialog
        const w = Math.min(1, v.speed / 0.5); // idle -> walk blend by speed (no snap when it stops or starts)
        const idle = npcPose(v.type, "idle", v.time), walk = npcPose(v.type, "walk", v.patrol.phase);
        const pose = blendPose(idle, walk, w);
        if (v.nodT < NOD_SECONDS) { const e = v.nodT; pose.head[0] += npcPose(v.type, "nod", e).head[0] - npcPose(v.type, "idle", e).head[0]; }
        place(v, pose);
      });
      moveBlobs();
    },
    startTalk(i) { if (list[i]) list[i].nodT = 0; },
    nearest: (pos, range = NPC.talkDist) => nearestWithin(pos, list, range),
    // a point above the villager's head (for the Talk hint)
    headPoint(i) { const v = list[i]; return head.set(v.x, v.height + 0.45, v.z); },
    dispose() {
      groups.forEach((g) => { g.meshes.forEach((m) => m.dispose()); g.skeleton.dispose(); });
      groups.length = 0;
      if (blobs) blobs.dispose();
      list.length = 0; parts.length = 0;
    },
  };
}
