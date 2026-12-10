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
import { buildNpc } from "./npcs.js";
import { npcPose, NPC_TYPES } from "./npcGeo.js";
import { createPatrol, stepPatrol, blendPose, nearestWithin, NPC } from "../../logic/npcPatrol.js";

const SEG = 20; // sides of a blob disc (as Mikoy's)
const BLOB_Y = 0.012; // just above the snow (Mikoy's blob sits 0.03 above the hit point)
const NOD_SECONDS = 1;

// routes: { elder_man: { speed, closed, points: [{ x, z, pause? }], isKeyStoryNpc? }, ... } (the keys are NPC types).
// Returns { list, update(dt, { player, talkIndex, pr }), startTalk(i), nearest(pos, range), headPoint(i), tris, draws, dispose() }.
// list[i] = { id, type, x, z, yaw, speed, state, isKeyStoryNpc, route, patrol } (x, z, yaw live: collision and the Talk button read them).
export function createVillagers(scene, routes, { shadowMat = null } = {}) {
  const mats = { opaque: scene.getMaterialByName("matVillageOpaque"), emissive: scene.getMaterialByName("matVillageEmissive") };
  if (!mats.opaque || !mats.emissive) throw new Error("createVillagers: the village materials are missing (build the village first)");
  const list = [], parts = [];
  for (const type of NPC_TYPES) {
    const def = routes && routes[type];
    if (!def || !Array.isArray(def.points) || def.points.length < 2) continue;
    const route = { id: type, speed: def.speed, closed: true, points: def.points };
    const npc = buildNpc(scene, mats, type, { name: `villager-${type}`, shadowMat: null });
    const patrol = createPatrol(route);
    const v = { id: type, type, x: patrol.x, z: patrol.z, yaw: patrol.yaw, speed: 0, state: "idle", isKeyStoryNpc: !!def.isKeyStoryNpc, route, patrol, npc, time: Math.random() * 10, nodT: NOD_SECONDS, radius: 0.3 * Math.sqrt(npc.height / 1.3) };
    npc.root.position.set(v.x, 0, v.z);
    npc.root.rotation.y = v.yaw;
    list.push(v);
    parts.push(...npc.meshes);
  }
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
    tris: list.reduce((n, v) => n + v.npc.tris, 0) + (blobs ? list.length * SEG : 0),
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
        v.npc.setPose(pose);
        v.npc.root.position.set(v.x, 0, v.z);
        v.npc.root.rotation.y = v.yaw;
      });
      moveBlobs();
    },
    startTalk(i) { if (list[i]) list[i].nodT = 0; },
    nearest: (pos, range = NPC.talkDist) => nearestWithin(pos, list, range),
    // a point above the villager's head (for the Talk hint)
    headPoint(i) { const v = list[i]; return head.set(v.x, v.npc.height + 0.45, v.z); },
    dispose() {
      list.forEach((v) => { v.npc.meshes.forEach((m) => m.dispose()); v.npc.skeleton.dispose(); v.npc.root.dispose(); });
      if (blobs) blobs.dispose();
      list.length = 0; parts.length = 0;
    },
  };
}
