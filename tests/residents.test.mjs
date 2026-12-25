// T150: the five Dessert Town residents (src/world/dessert/residentGeo.js pure geometry, residentTex.js the atlas, logic/residentPose.js the
// poses, residents.js the Babylon side): triangle budgets, grounding and heights, facing +Z with the character's right on +X (strap, scarf
// tail, satchel, props), rigid bones, closed parts, atlas uvs, colour variants, poses, one material + one texture.
// Run: node --test tests/residents.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { RESIDENT_TYPES, RESIDENT_HEIGHT, RESIDENT_NAMES, RESIDENT_LIMIT, RESIDENT_PROPS, RESIDENT_VARIANTS, PART_BUDGET, BASE_BONES,
  residentGeometry, residentBones, residentParents, residentVariantCount, auditCharacter } from "../src/world/dessert/residentGeo.js";
import { residentAtlas, ATLAS_REGIONS, ATLAS_SIZE } from "../src/world/dessert/residentTex.js";
import { residentPose, POSE_LIMIT } from "../src/logic/residentPose.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const geos = Object.fromEntries(RESIDENT_TYPES.map((t) => [t, residentGeometry(t)]));
const tri = (m, t) => [0, 1, 2].map((j) => { const i = m.indices[t * 3 + j]; return [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]; });
const partTris = (g, name) => { const k = g.partOrder.indexOf(name), out = []; for (let t = 0; t < g.mesh.indices.length / 3; t++) if (g.mesh.tp[t] === k) out.push(t); return out; };
const partVerts = (g, name) => partTris(g, name).flatMap((t) => tri(g.mesh, t));
const mean = (vs, k) => vs.reduce((s, v) => s + v[k], 0) / vs.length;

test("five residents with the prompt's heights and root names", () => {
  assert.deepEqual(RESIDENT_TYPES, ["baker", "guard", "messenger", "elder", "child"]);
  assert.deepEqual(RESIDENT_HEIGHT, { baker: 1.32, guard: 1.45, messenger: 1.28, elder: 1.5, child: 1.0 });
  for (const t of RESIDENT_TYPES) assert.equal(geos[t].name, `npc_${RESIDENT_NAMES[t]}_root`);
  assert.throws(() => residentGeometry("dragon"));
  assert.throws(() => residentGeometry("baker", { variant: 7 }));
});

test("triangle budget: <= 1,300 per resident including the props, every part counted, the part list is the prompt's", () => {
  for (const t of RESIDENT_TYPES) {
    const g = geos[t];
    assert.ok(g.tris <= RESIDENT_LIMIT, `${t}: ${g.tris} tris`);
    assert.ok(g.tris >= 1100, `${t}: ${g.tris} tris (target 1,120-1,250)`);
    assert.equal(g.tris, g.mesh.indices.length / 3, `${t}: props in the hands are in the mesh`);
    assert.equal(Object.values(g.parts).reduce((a, b) => a + b, 0), g.tris, `${t}: the parts add up`);
    assert.deepEqual(Object.keys(g.parts).sort(), Object.keys(PART_BUDGET[t]).sort(), `${t}: the prompt's parts`);
    assert.equal(g.propTris, g.propMeshes.reduce((n, m) => n + m.indices.length / 3, 0));
    for (const [item] of RESIDENT_PROPS[t]) assert.equal(g.parts["prop_" + item], g.propMeshes.find((m) => m.item === item).indices.length / 3, `${t} ${item}`);
    for (const [p, n] of Object.entries(g.parts)) assert.ok(n <= PART_BUDGET[t][p] * 1.6 + 40, `${t} ${p}: ${n} vs ${PART_BUDGET[t][p]}`);
    console.log(`${t}: ${g.tris} tris ${JSON.stringify(g.parts)}`);
  }
});

test("auditCharacter: grounded (|minY| <= 0.005), height to spec +-0.01 m (with and without the props), outward winding, finite", () => {
  for (const t of RESIDENT_TYPES) {
    for (const props of ["hand", "apart"]) {
      const g = props === "hand" ? geos[t] : residentGeometry(t, { props }), a = auditCharacter(g);
      assert.ok(a.ok, `${t} ${props}: ${a.issues.join("; ")}`);
      assert.ok(Math.abs(a.minY) <= 0.005 && Math.abs(a.height - RESIDENT_HEIGHT[t]) <= 0.01, `${t} ${props}: ${a.minY} ${a.height}`);
      assert.equal(a.badWinding, 0);
    }
    const b = geos[t].bodyBounds;
    assert.ok(Math.abs(b.max[1] - RESIDENT_HEIGHT[t]) < 1e-6 && Math.abs(b.min[1]) < 1e-6, `${t}: the body's top is the target height`);
    assert.ok(Math.abs((b.min[0] + b.max[0]) / 2) < 0.08, `${t}: centred on x = 0`);
  }
  const bad = { ...geos.baker, tris: 1400 };
  assert.ok(!auditCharacter(bad).ok, "the audit fails a resident over 1,300 tris");
});

test("buffers: one uv per vertex inside one atlas region per triangle, unit normals, colours 0..1, no NaN", () => {
  const rects = Object.values(ATLAS_REGIONS).map((r) => r.r);
  for (const t of RESIDENT_TYPES) for (const m of [geos[t].mesh, ...geos[t].propMeshes]) {
    const n = m.positions.length / 3;
    assert.equal(m.normals.length, n * 3); assert.equal(m.colors.length, n * 4); assert.equal(m.uvs.length, n * 2); assert.equal(m.bones.length, n);
    for (const v of m.positions) assert.ok(Number.isFinite(v));
    for (let i = 0; i < m.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]) - 1) < 1e-4);
    for (const c of m.colors) assert.ok(c >= 0 && c <= 1);
    for (let k = 0; k < m.indices.length; k += 3) {
      const uv = [0, 1, 2].map((j) => { const i = m.indices[k + j]; return [m.uvs[i * 2] * ATLAS_SIZE, m.uvs[i * 2 + 1] * ATLAS_SIZE]; });
      assert.ok(rects.some(([x, y, w, h]) => uv.every(([u, v]) => u >= x - 1e-6 && u <= x + w + 1e-6 && v >= y - 1e-6 && v <= y + h + 1e-6)), `${t}: a triangle's uvs leave its atlas region ${JSON.stringify(uv)}`);
    }
  }
});

test("rigid skinning: every vertex on exactly one of the prompt's pivot bones, a triangle never spans two bones, every bone used", () => {
  assert.deepEqual(BASE_BONES, ["root", "torso_pivot", "head_pivot", "arm_L_pivot", "arm_R_pivot", "leg_L_pivot", "leg_R_pivot"]);
  for (const t of RESIDENT_TYPES) {
    const g = geos[t], names = residentBones(t), used = new Set();
    assert.deepEqual(g.bones, names); assert.deepEqual(g.parents, residentParents(t));
    assert.equal(names.length, 7 + RESIDENT_PROPS[t].length);
    RESIDENT_PROPS[t].forEach(([item, arm], k) => { assert.equal(names[7 + k], `prop_${item}_root`); assert.equal(g.parents[7 + k], arm); });
    for (const b of g.mesh.bones) { assert.ok(Number.isInteger(b) && b >= 0 && b < names.length); used.add(b); }
    for (let i = 0; i < g.mesh.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => g.mesh.bones[g.mesh.indices[i + j]]); assert.ok(a === b && a === c, `${t}: a triangle spans bones`); }
    for (let b = 1; b < names.length; b++) assert.ok(used.has(b), `${t}: bone ${names[b]} has no vertices`);
    assert.equal(g.pivots.length, names.length);
    for (const p of g.pivots) for (const v of p) assert.ok(Number.isFinite(v));
  }
});

test("pivots: shoulders above the waist, the neck above the shoulders, left on -x / right on +x, hips under the torso", () => {
  for (const t of RESIDENT_TYPES) {
    const P = geos[t].pivots, H = RESIDENT_HEIGHT[t];
    assert.ok(P[2][1] > P[3][1] - 0.12 && P[3][1] > P[1][1], `${t}: neck / shoulders / waist`);
    assert.ok(P[3][0] < -0.05 && P[4][0] > 0.05 && P[5][0] < -0.03 && P[6][0] > 0.03, `${t}: L = -x, R = +x`);
    assert.ok(P[5][1] < P[2][1] && P[5][1] > 0.15 * H, t);
  }
});

test("faces +Z: the face (atlas face region) is on the front of the head and the nose / visor side", () => {
  for (const t of RESIDENT_TYPES) {
    const g = geos[t], [fx, fy, fw, fh] = ATLAS_REGIONS["face_" + t].r, m = g.mesh;
    let n = 0, zs = 0, nz = 0;
    for (let k = 0; k < m.indices.length; k += 3) {
      const i = m.indices[k], u = m.uvs[i * 2] * ATLAS_SIZE, v = m.uvs[i * 2 + 1] * ATLAS_SIZE;
      if (u >= fx && u <= fx + fw && v >= fy && v <= fy + fh) { n++; zs += m.positions[i * 3 + 2]; nz += m.normals[i * 3 + 2]; }
    }
    assert.ok(n >= 6, `${t}: ${n} face triangles`);
    assert.ok(zs / n > 0.05 && nz / n > 0.5, `${t}: the face looks to +z`);
  }
});

test("right = +X: diagonal straps run from the RIGHT shoulder (+x) to the LEFT hip (-x) front and back; the scarf tail hangs back-right, the satchel on the left hip", () => {
  const slope = (vs) => { const mx = mean(vs, 1), my = mean(vs, 0); let a = 0, b = 0; for (const v of vs) { a += (v[1] - mx) * (v[0] - my); b += (v[1] - mx) ** 2; } return a / b; }; // dx / dy
  for (const [t, part, yMin] of [["guard", "strap_belt", 0.5], ["messenger", "belt_strap", 0.45]]) {
    const vs = partVerts(geos[t], part).filter((v) => v[1] > yMin);
    const front = vs.filter((v) => v[2] > 0.02), back = vs.filter((v) => v[2] < -0.02);
    assert.ok(front.length > 10 && back.length > 10, t);
    assert.ok(slope(front) > 0.4 && slope(back) > 0.4, `${t}: x grows with height on the front (${slope(front).toFixed(2)}) and the back (${slope(back).toFixed(2)})`);
    const ys = vs.map((v) => v[1]).sort((a, b) => a - b), hiY = ys[Math.floor(ys.length * 0.85)], loY = ys[Math.floor(ys.length * 0.15)];
    const hi = vs.filter((v) => v[1] >= hiY), lo = vs.filter((v) => v[1] <= loY);
    assert.ok(mean(hi, 0) > 0.05 && mean(lo, 0) < -0.05, `${t}: the high end on +x, the low end on -x`);
  }
  const m = geos.messenger;
  const tail = partVerts(m, "scarf_capelet").filter((v) => v[1] < 0.58);
  assert.ok(tail.length > 8 && mean(tail, 0) > 0.05 && mean(tail, 2) < -0.12, `the scarf tail hangs at the back right (${mean(tail, 0).toFixed(2)}, ${mean(tail, 2).toFixed(2)})`);
  const sat = partVerts(m, "satchel");
  assert.ok(mean(sat, 0) < -0.12 && mean(sat, 1) < 0.5, "the satchel sits on the left hip (-x)");
});

test("props: in the hands on their prop bones (guard: halberd right, shield left), apart in their own frame, grounded staffs", () => {
  for (const t of RESIDENT_TYPES) {
    const g = geos[t];
    RESIDENT_PROPS[t].forEach(([item, arm], k) => {
      const b = 7 + k, xs = [];
      for (let i = 0; i < g.mesh.bones.length; i++) if (g.mesh.bones[i] === b) xs.push(g.mesh.positions[i * 3]);
      assert.equal(xs.length, g.propMeshes[k].positions.length / 3, `${t} ${item}: every prop vertex in the hand`);
      const mx = xs.reduce((a, c) => a + c, 0) / xs.length;
      assert.ok(arm === 4 ? mx > 0.05 : mx < -0.05, `${t} ${item}: on the ${arm === 4 ? "right" : "left"} (${mx.toFixed(2)})`);
      assert.equal(g.propMeshes[k].bone, b);
    });
    const apart = residentGeometry(t, { props: "apart" });
    assert.equal(apart.mesh.indices.length / 3, g.tris - g.propTris, `${t}: props = "apart" leaves them out of the body`);
    assert.equal(apart.tris, g.tris);
  }
  for (const [t, b] of [["guard", 7], ["elder", 7]]) { let lo = 1e9; const m = geos[t].mesh; for (let i = 0; i < m.bones.length; i++) if (m.bones[i] === b) lo = Math.min(lo, m.positions[i * 3 + 1]); assert.ok(lo >= -0.005 && lo < 0.03, `${t}: the pole stands on the ground (${lo})`); }
});

test("closed parts: every part not listed as an open shell is watertight (each edge shared by two triangles)", () => {
  const key = (p) => p.map((v) => Math.round(v * 1e5)).join(",");
  const check = (m, tris, label) => {
    const edges = new Map();
    for (const t of tris) { const P = tri(m, t).map(key); for (let j = 0; j < 3; j++) { const a = P[j], b = P[(j + 1) % 3], k = a < b ? a + "|" + b : b + "|" + a; edges.set(k, (edges.get(k) || 0) + 1); } }
    let open = 0; for (const n of edges.values()) if (n % 2) open++;
    assert.equal(open, 0, `${label}: ${open} open edges`);
  };
  for (const t of RESIDENT_TYPES) {
    const g = residentGeometry(t, { props: "apart" });
    assert.ok(g.open.length <= 4, `${t}: open shells ${g.open}`);
    for (const p of g.partOrder) if (!p.startsWith("prop_") && !g.open.includes(p)) check(g.mesh, partTris(g, p), `${t} ${p}`);
    for (const m of g.propMeshes) check(m, Array.from({ length: m.indices.length / 3 }, (_, i) => i), `${t} prop ${m.item}`);
    console.log(`${t}: open shells by design: ${g.open.join(", ")}`);
  }
});

test("colour variants: 5 guards, 4 children, 2 messengers; only the colours change", () => {
  assert.ok(residentVariantCount("guard") >= 5 && residentVariantCount("child") >= 4 && residentVariantCount("messenger") >= 2);
  for (const t of RESIDENT_TYPES) {
    const p = RESIDENT_VARIANTS[t].map((o) => JSON.stringify(o)); assert.equal(new Set(p).size, p.length, t);
    for (let v = 1; v < residentVariantCount(t); v++) {
      const g = residentGeometry(t, { variant: v });
      for (const a of ["positions", "normals", "indices", "bones", "uvs"]) assert.deepEqual(g.mesh[a], geos[t].mesh[a], `${t} v${v} ${a}`);
      assert.equal(g.tris, geos[t].tris);
      const diff = g.mesh.colors.reduce((n, c, i) => n + (Math.abs(c - geos[t].mesh.colors[i]) > 0.02 ? 1 : 0), 0) / g.mesh.colors.length;
      assert.ok(diff > 0.05, `${t} v${v}: the colours change visibly (${diff.toFixed(2)})`);
    }
  }
});

test("determinism and the 4 passes: pass 1 = the massing parts (55-75% of the final), pass 2 = every form (grey), pass 3 / 4 = colours + atlas", () => {
  for (const t of RESIDENT_TYPES) {
    assert.deepEqual(residentGeometry(t).mesh.positions, geos[t].mesh.positions);
    const p1 = residentGeometry(t, { pass: 1 }), p2 = residentGeometry(t, { pass: 2 }), p3 = residentGeometry(t, { pass: 3 });
    const r = p1.tris / geos[t].tris;
    assert.ok(r >= 0.5 && r <= 0.8, `${t}: pass 1 is ${(r * 100).toFixed(0)}%`);
    assert.equal(p2.tris, geos[t].tris); assert.equal(p3.tris, geos[t].tris);
    for (let i = 0; i < p2.mesh.colors.length; i += 4) assert.ok(Math.abs(p2.mesh.colors[i] - p2.mesh.colors[i + 1]) < 0.01 && Math.abs(p2.mesh.colors[i + 1] - p2.mesh.colors[i + 2]) < 0.01, `${t}: pass 2 is grey`);
    console.log(`${t}: pass 1 ${p1.tris} (${(r * 100).toFixed(0)}%), pass 2-4 ${geos[t].tris}`);
  }
});

test("poses: idle / walk / talk finite and within limits, legs swing opposite, talk nods and gestures", () => {
  for (const t of RESIDENT_TYPES) for (const [s, tt] of [["idle", 0], ["idle", 2.7], ["walk", 0], ["walk", 1.3], ["walk", 99], ["talk", 0], ["talk", 0.25], ["talk", 3.1], ["walk", NaN], ["talk", Infinity]]) {
    const p = residentPose(t, s, tt);
    assert.ok(Number.isFinite(p.rootY) && p.rootY >= 0 && p.rootY < 0.04, `${t} ${s} rootY`);
    for (const b of ["torso", "head", "armL", "armR", "legL", "legR"]) { assert.equal(p[b].length, 3); for (const v of p[b]) assert.ok(Number.isFinite(v) && Math.abs(v) <= POSE_LIMIT, `${t} ${s} ${b} ${v}`); }
  }
  for (const t of RESIDENT_TYPES) {
    const w = residentPose(t, "walk", Math.PI / 2);
    assert.ok(Math.abs(w.legR[0] + w.legL[0]) < 1e-9 && Math.abs(w.legR[0]) > 0.15, `${t}: legs opposite`);
    assert.ok(w.legR[0] < 0 && w.armL[0] < 0, `${t}: right leg forward with the left arm`);
    const talk = residentPose(t, "talk", 0.25), idle = residentPose(t, "idle", 0.25);
    assert.ok(talk.head[0] > idle.head[0] + 0.15, `${t}: the nod`);
    assert.ok(residentPose(t, "talk", 1.3).armL[0] < -0.2, `${t}: the free hand comes up`);
  }
  assert.ok(Math.abs(residentPose("guard", "walk", Math.PI / 2).armR[0]) < 0.15, "the arm holding the halberd hardly swings");
});

test("the atlas: 512 x 512, painted once (cached), regions inside and not overlapping, faces painted, deterministic", () => {
  const a = residentAtlas();
  assert.equal(a.w, 512); assert.equal(a.h, 512); assert.equal(a.data.length, 512 * 512 * 4);
  assert.equal(residentAtlas(), a);
  const R = Object.entries(ATLAS_REGIONS);
  for (const [n, { r: [x, y, w, h] }] of R) assert.ok(x >= 0 && y >= 0 && x + w <= 512 && y + h <= 512, n);
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const [ax, ay, aw, ah] = R[i][1].r, [bx, by, bw, bh] = R[j][1].r;
    assert.ok(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay, `${R[i][0]} overlaps ${R[j][0]}`);
  }
  for (const t of RESIDENT_TYPES) { // each face has dark eye pixels and skin pixels
    const [x, y, w, h] = ATLAS_REGIONS["face_" + t].r; let dark = 0;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = (yy * 512 + xx) * 4; if (a.data[i] + a.data[i + 1] + a.data[i + 2] < 160) dark++; }
    assert.ok(dark > 40, `${t}: eyes painted (${dark})`);
  }
  const [px, py, pw, ph] = ATLAS_REGIONS.plain.r;
  for (let yy = py; yy < py + ph; yy += 7) for (let xx = px; xx < px + pw; xx += 7) assert.equal(a.data[(yy * 512 + xx) * 4], 255, "the plain region is white");
});

test("Babylon: one shared material (matte, cached) + one atlas texture for every resident; a group is one skinned mesh", async () => {
  const env = await loadMikoyEnv();
  const { buildResident, buildResidentGroup, createResidentMaterial } = await import("../src/world/dessert/residents.js");
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const m0 = scene.materials.length, t0 = scene.textures.length;
  const made = RESIDENT_TYPES.map((t) => buildResident(scene, t));
  const g = buildResidentGroup(scene, "guard", 5), c = buildResidentGroup(scene, "child", 4);
  assert.equal(scene.materials.length - m0, 1, "one new material");
  assert.equal(scene.textures.length - t0, 1, "one new texture (the atlas)");
  const { mat, tex } = createResidentMaterial(scene);
  assert.equal(createResidentMaterial(scene).mat, mat);
  assert.equal(mat.name, "matResident"); assert.equal(mat.diffuseTexture, tex);
  assert.ok(mat.specularColor.r === 0 && mat.specularColor.g === 0 && mat.specularColor.b === 0, "matte: no specular");
  for (const r of made) { assert.equal(r.mesh.material, mat); assert.equal(r.mesh.numBoneInfluencers, 1); assert.equal(r.skeleton.bones.length, r.geo.bones.length); assert.equal(r.mesh.getTotalIndices() / 3, r.tris); assert.equal(r.root.name, r.geo.name); }
  for (const r of made) { r.pose("walk", 1.2); r.pose("talk", 0.4); r.pose("idle", 0); }
  assert.equal(g.mesh.material, mat); assert.equal(g.boneCount, 9 * 5); assert.equal(g.skeleton.bones.length, 45);
  assert.equal(c.boneCount, 8 * 4); assert.deepEqual(c.variants, [0, 1, 2, 3]);
  assert.equal(g.mesh.getTotalIndices() / 3, g.tris);
  g.pose(2, "walk", 0.5, 3, -2, 1.1);
  assert.equal(g.bones[18].position.x, 3);
  engine.dispose();
});
