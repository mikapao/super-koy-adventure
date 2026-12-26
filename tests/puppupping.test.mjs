// T158: Magic Puppupping, the Dessert Town villain (model only): src/actors/boss/puppuppingGeo.js pure geometry, puppuppingTex.js the atlas,
// puppupping.js the Babylon side. Triangle budget and per-part counts, height / grounding / centring, facing +Z with her right on +X, the
// named pivot bones, clean buffers (no degenerate triangles, outward winding), the atlas in the palette, two materials, the 4-pass protocol.
// Run: node --test tests/puppupping.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { puppuppingGeometry, auditCharacter, PART_BUDGET, MASS_PARTS, WAND_PARTS, PUPPUPPING_BONES, PUPPUPPING_NAME, PUPPUPPING_HEIGHT, PUPPUPPING_LIMIT,
  puppuppingParents, BONE } from "../src/actors/boss/puppuppingGeo.js";
import { puppuppingAtlas, ATLAS_REGIONS, ATLAS_SIZE, PALETTE, FACE_SPEC } from "../src/actors/boss/puppuppingTex.js";
import { FACE_BOX, HEAD } from "../src/actors/boss/puppuppingGeo.js";
import { loadMikoyEnv } from "./babylon-node.mjs";

const g = puppuppingGeometry(); // the game model: the wand in her right hand
const tri = (m, t) => [0, 1, 2].map((j) => { const i = m.indices[t * 3 + j]; return [m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]; });
const partTris = (geo, name, m = geo.mesh) => { const k = geo.partOrder.indexOf(name), out = []; for (let t = 0; t < m.indices.length / 3; t++) if (m.tp[t] === k) out.push(t); return out; };
const partVerts = (geo, name, m = geo.mesh) => partTris(geo, name, m).flatMap((t) => tri(m, t));
const boundsOf = (vs) => ({ min: [0, 1, 2].map((k) => Math.min(...vs.map((v) => v[k]))), max: [0, 1, 2].map((k) => Math.max(...vs.map((v) => v[k]))) });
const mean = (vs, k) => vs.reduce((s, v) => s + v[k], 0) / vs.length;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// T158c: the limit is 3,500 (owner 2026-12-26); the head, the hood, the bangs and the buns were rebuilt from the silhouette fit (finer facets)
// and are recorded exactly; every other part is still the prompt's table. T158d: the bangs rebuilt as one layered lock (320 -> 360)
const T158C_PARTS = { head: 458, hair_shell: 408, buns: 529, bangs: 360 };
test("triangle budget: <= 3,500 for body + wand + orb (3,291 since T158d), every part of the prompt's table counted, the per-part counts recorded", () => {
  assert.equal(PUPPUPPING_LIMIT, 3500);
  assert.ok(g.tris <= PUPPUPPING_LIMIT, `${g.tris} tris`);
  assert.ok(g.tris >= 0.88 * PUPPUPPING_LIMIT && g.tris <= 0.95 * PUPPUPPING_LIMIT, `${g.tris} tris: inside pass 2's 88-95 % of the limit`);
  assert.equal(g.tris, (g.mesh.indices.length + g.orbMesh.indices.length) / 3, "props in the hand: everything is in the two buffers");
  assert.equal(Object.values(g.parts).reduce((a, b) => a + b, 0), g.tris, "the parts add up");
  assert.deepEqual(Object.keys(g.parts).sort(), Object.keys(PART_BUDGET).sort(), "the prompt's parts");
  for (const [p, n] of Object.entries(g.parts)) {
    if (p in T158C_PARTS) { assert.equal(n, T158C_PARTS[p], `${p} (T158c)`); continue; }
    assert.ok(Math.abs(n - PART_BUDGET[p]) <= Math.max(8, PART_BUDGET[p] * 0.08), `${p}: ${n} vs ${PART_BUDGET[p]}`);
  }
  assert.equal(g.wandTris, WAND_PARTS.reduce((s, p) => s + g.parts[p], 0), "the wand's parts");
  for (const props of ["apart", "none"]) assert.equal(puppuppingGeometry({ props }).tris, g.tris, `${props}: the same model`);
  console.log(`puppupping: ${g.tris} tris (body ${g.bodyTris}, wand ${g.wandTris}) ${JSON.stringify(g.parts)}`);
});

test("auditCharacter: height 2.15 +- 0.02 m without the QA prop, feet on y 0 (|minY| <= 0.005), centred, outward winding; it fails a bad model", () => {
  for (const props of ["hand", "apart", "none"]) {
    const geo = props === "hand" ? g : puppuppingGeometry({ props }), a = auditCharacter(geo);
    assert.ok(a.ok, `${props}: ${a.issues.join("; ")}`);
    assert.ok(Math.abs(a.height - PUPPUPPING_HEIGHT) <= 0.02 && a.height >= 2.0 && a.height <= 2.3, `${props}: ${a.height}`);
    assert.ok(Math.abs(a.minY) <= 0.005, `${props}: minY ${a.minY}`);
    assert.equal(a.badWinding, 0);
  }
  const all = []; for (let i = 0; i < g.mesh.positions.length; i += 3) all.push([g.mesh.positions[i], g.mesh.positions[i + 1], g.mesh.positions[i + 2]]);
  assert.ok(Math.min(...all.map((v) => v[1])) >= -0.005, "nothing under the floor (the wand too)");
  const b = g.bodyBounds;
  assert.ok(Math.abs(b.max[1] - 2.15) < 1e-6, "the top of the buns is 2.15 m");
  assert.ok(Math.abs((b.min[0] + b.max[0]) / 2) < 0.02, `centred on x = 0 (${b.min[0]}, ${b.max[0]})`);
  const feet = partVerts(puppuppingGeometry({ props: "none" }), "lower_body_legs").filter((v) => v[1] < 0.05);
  assert.ok(Math.abs(mean(feet, 0)) < 0.01 && Math.abs(mean(feet, 2)) < 0.03, "the feet are centred on x = z = 0");
  assert.ok(!auditCharacter({ ...g, tris: 3600 }).ok, "over 3,500 tris fails");
  assert.ok(!auditCharacter({ ...g, bodyBounds: { min: [0, 0, 0], max: [0, 2.4, 0] } }).ok, "a 2.4 m model fails");
  assert.ok(!auditCharacter({ ...g, bodyBounds: { min: [0, 0.02, 0], max: [0, 2.17, 0] } }).ok, "a floating model fails");
});

test("faces +Z (the face and the chest gem at the front), +X is her right (the wand in her hand, her right bun / arm / leg on +x)", () => {
  const geo = puppuppingGeometry({ props: "none" });
  const head = partVerts(geo, "head"), gem = partVerts(geo, "chest_gem"), bodice = partVerts(geo, "bodice");
  // the face: the head's triangles carrying the face region of the atlas sit at the front
  const [fx, fy, fw, fh] = ATLAS_REGIONS.face.r, inFace = (u, v) => u * ATLAS_SIZE >= fx && u * ATLAS_SIZE <= fx + fw && v * ATLAS_SIZE >= fy && v * ATLAS_SIZE <= fy + fh;
  const faceTris = partTris(geo, "head").filter((t) => { const i = geo.mesh.indices[t * 3]; return inFace(geo.mesh.uvs[i * 2], geo.mesh.uvs[i * 2 + 1]); });
  assert.ok(faceTris.length >= 14, `${faceTris.length} face triangles`);
  const faceZ = mean(faceTris.flatMap((t) => tri(geo.mesh, t)), 2);
  assert.ok(faceZ > 0.2 && faceZ > boundsOf(head).max[2] * 0.6, `the face at the front (z ${faceZ})`);
  assert.ok(boundsOf(gem).max[2] > boundsOf(bodice).max[2] + 0.02, "the gem stands out from the bodice (profile)");
  assert.ok(Math.abs(mean(gem, 0)) < 0.01, "the gem is on the centre line");
  const wand = partVerts(g, "wand_shaft");
  assert.ok(mean(wand, 0) > 0.35, `props: "hand" puts the wand at +X (${mean(wand, 0)})`);
  assert.ok(puppuppingGeometry({ props: "apart" }).pivots[BONE.prop_crescent_wand_root][0] > 0.7, "apart: standing beside her right side");
  const bones = g.mesh.bones, byBone = (b) => { const out = []; for (let i = 0; i < bones.length; i++) if (bones[i] === b) out.push(g.mesh.positions[i * 3]); return out.reduce((s, x) => s + x, 0) / out.length; };
  assert.ok(byBone(BONE.bun_R_pivot) > 0.4 && byBone(BONE.bun_L_pivot) < -0.4, "buns: R on +x, L on -x");
  assert.ok(byBone(BONE.arm_R_pivot) > 0.25 && byBone(BONE.arm_L_pivot) < -0.25, "arms");
  assert.ok(byBone(BONE.leg_R_pivot) > 0.1 && byBone(BONE.leg_L_pivot) < -0.1, "legs");
  // the bangs sweep from viewer-left (+x) high to viewer-right (-x) low; the buns sit high and back
  const bangs = partVerts(geo, "bangs");
  assert.ok(boundsOf(bangs).max[2] > boundsOf(head).max[2], "the bangs stand out over the forehead in profile");
  const buns = partVerts(geo, "buns");
  assert.ok(mean(buns, 2) < -0.15 && mean(buns, 1) > 1.6, "the buns sit high on the head, toward the back");
});

test("pivots: the named bones with the right parents; every vertex on exactly one named bone; the wand follows arm_R in the hand", () => {
  assert.deepEqual(g.bones, [PUPPUPPING_NAME, "torso_pivot", "head_pivot", "bun_R_pivot", "bun_L_pivot", "arm_R_pivot", "arm_L_pivot", "leg_R_pivot", "leg_L_pivot", "prop_crescent_wand_root"]);
  assert.equal(PUPPUPPING_NAME, "boss_magic_puppupping_root");
  assert.deepEqual(g.parents, [-1, 0, 1, 2, 2, 1, 1, 0, 0, 5]);
  assert.deepEqual(puppuppingParents("apart"), [-1, 0, 1, 2, 2, 1, 1, 0, 0, 0]);
  for (const m of [g.mesh, g.orbMesh]) {
    assert.equal(m.bones.length, m.positions.length / 3);
    for (const b of m.bones) assert.ok(Number.isInteger(b) && b >= 0 && b < PUPPUPPING_BONES.length);
  }
  assert.ok(g.orbMesh.bones.every((b) => b === BONE.prop_crescent_wand_root), "the orb rides the prop bone");
  const expect = { head: "head_pivot", hair_shell: "head_pivot", bangs: "head_pivot", collar: "torso_pivot", bodice: "torso_pivot", chest_gem: "torso_pivot", wand_crescent: "prop_crescent_wand_root" };
  for (const [p, bn] of Object.entries(expect)) for (const t of partTris(g, p)) assert.equal(g.mesh.bones[g.mesh.indices[t * 3]], BONE[bn], p);
  // a triangle never spans two bones (rigid parts move cleanly)
  for (let t = 0; t < g.mesh.indices.length / 3; t++) { const [a, b, c] = [0, 1, 2].map((j) => g.mesh.bones[g.mesh.indices[t * 3 + j]]); assert.ok(a === b && b === c, `triangle ${t}`); }
  // the pivots: the head at the neck, the arms at the shoulders, the grip at the right hand
  const P = (n) => g.pivots[BONE[n]];
  assert.ok(P("head_pivot")[1] > 0.7 && P("head_pivot")[1] < 0.9);
  assert.ok(P("arm_R_pivot")[0] > 0.15 && P("arm_L_pivot")[0] < -0.15);
  assert.ok(Math.hypot(...sub(P("prop_crescent_wand_root"), g.handSocket)) < 1e-9, "the prop bone is the hand socket");
  assert.ok(P("bun_R_pivot")[1] > 1.5 && P("bun_R_pivot")[0] > 0.2);
});

test("buffers: no degenerate triangles, flat facets with unit normals, outward (sampled on the closed parts), uvs and colours in range", () => {
  for (const m of [g.mesh, g.orbMesh, g.wandMesh, g.wandOrbMesh]) {
    const n = m.positions.length / 3;
    assert.equal(m.normals.length, n * 3); assert.equal(m.colors.length, n * 4); assert.equal(m.uvs.length, n * 2);
    for (let t = 0; t < m.indices.length / 3; t++) {
      const [a, b, c] = tri(m, t), area = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
      assert.ok(area > 1e-7, `degenerate triangle ${t} (${area})`);
    }
    for (let i = 0; i < n; i++) { const l = Math.hypot(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]); assert.ok(Math.abs(l - 1) < 1e-6); }
    for (const v of m.uvs) assert.ok(v >= 0 && v <= 1);
    for (const v of m.colors) assert.ok(v >= 0 && v <= 1);
  }
  // outward: on the closed, roughly convex parts each triangle faces away from its own part's centre (sampled: every 3rd)
  const geo = puppuppingGeometry({ props: "apart" });
  const centreOf = (vs) => [mean(vs, 0), mean(vs, 1), mean(vs, 2)];
  const checkClosed = (m, name, split) => {
    const ts = partTris(geo, name, m);
    const groups = split ? split(ts) : [ts];
    for (const ids of groups) {
      const c = centreOf(ids.flatMap((t) => tri(m, t)));
      let bad = 0;
      for (let k = 0; k < ids.length; k += 3) { const t = ids[k], i = m.indices[t * 3], nn = [m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]], p = centreOf(tri(m, t)); if (dot(nn, sub(p, c)) < 0) bad++; }
      assert.ok(bad === 0, `${name}: ${bad} sampled triangles face inward`);
    }
  };
  const bySide = (ts) => [ts.filter((t) => tri(geo.mesh, t)[0][0] > 0), ts.filter((t) => tri(geo.mesh, t)[0][0] <= 0)];
  checkClosed(geo.mesh, "buns", bySide);
  checkClosed(geo.mesh, "arms", bySide);
  checkClosed(geo.orbMesh, "wand_orb");
  const head = puppuppingGeometry({ props: "none" });
  { const ts = partTris(head, "head"); const c = centreOf(ts.flatMap((t) => tri(head.mesh, t))); for (const t of ts) { const i = head.mesh.indices[t * 3]; const p = centreOf(tri(head.mesh, t)); const fn = cross(sub(tri(head.mesh, t)[2], tri(head.mesh, t)[0]), sub(tri(head.mesh, t)[1], tri(head.mesh, t)[0])); assert.ok(dot(fn, sub(p, c)) > 0, "head facet outward"); void i; } }
});

test("the atlas: 512 x 512, painted once, regions inside and apart, only the palette's colours (and blends of two at the edges)", () => {
  const a = puppuppingAtlas();
  assert.equal(a.w, 512); assert.equal(a.h, 512); assert.equal(a.data.length, 512 * 512 * 4);
  assert.equal(puppuppingAtlas(), a, "cached");
  const R = Object.entries(ATLAS_REGIONS);
  for (const [n, { r: [x, y, w, h] }] of R) assert.ok(x >= 0 && y >= 0 && x + w <= 512 && y + h <= 512, n);
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const [ax, ay, aw, ah] = R[i][1].r, [bx, by, bw, bh] = R[j][1].r;
    assert.ok(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay, `${R[i][0]} overlaps ${R[j][0]}`);
  }
  const pal = Object.values(PALETTE).map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
  // distance from c to the segment between two palette colours (a blend), in 0..255 units
  const segDist = (c, p, q) => { const d = sub(q, p), t = Math.max(0, Math.min(1, dot(sub(c, p), d) / (dot(d, d) || 1))); return Math.hypot(...sub(c, [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t])); };
  let off = 0, n = 0;
  for (const [name, { r: [x, y, w, h] }] of R) for (let yy = y; yy < y + h; yy += 2) for (let xx = x; xx < x + w; xx += 2) {
    const i = (yy * 512 + xx) * 4, c = [a.data[i], a.data[i + 1], a.data[i + 2]];
    let best = 1e9;
    for (let p = 0; p < pal.length && best > 6; p++) for (let q = p; q < pal.length; q++) best = Math.min(best, segDist(c, pal[p], pal[q]));
    n++; if (best > 6) { off++; if (off < 5) console.log(name, xx, yy, c, best.toFixed(1)); }
  }
  assert.ok(off / n < 0.02, `${off} of ${n} sampled texels are not palette colours or a two-colour blend`);
  const count = (name, test2) => { const [x, y, w, h] = ATLAS_REGIONS[name].r; let k = 0; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = (yy * 512 + xx) * 4; if (test2(a.data[i], a.data[i + 1], a.data[i + 2])) k++; } return k; };
  assert.ok(count("face", (r, g2, b) => r < 140 && g2 < 60 && b < 70) > 400, "the face has burgundy liner / iris");
  assert.ok(count("face", (r, g2, b) => r > 250 && g2 > 250 && b > 250) > 60, "white catchlights");
  assert.ok(count("face", (r, g2, b) => b > 200 && r < 150) > 100, "violet cheek marks");
  assert.ok(count("bun", (r, g2, b) => Math.abs(r - 0xD4) < 8 && g2 < 60) > 1000 && count("bun", (r, g2, b) => Math.abs(r - 0x6D) < 8 && g2 < 40) > 1000, "crimson and burgundy on the buns");
  assert.ok(count("belly", (r, g2, b) => b > 200 && g2 > 170) > 20 && count("belly", (r, g2, b) => r > 220 && g2 > 190 && b < 130) > 20, "sky-blue and yellow teardrops");
  const [px, py, pw, ph] = ATLAS_REGIONS.plain.r;
  for (let yy = py; yy < py + ph; yy += 7) for (let xx = px; xx < px + pw; xx += 7) assert.equal(a.data[(yy * 512 + xx) * 4], 255, "the plain region is white");
});

test("vertex colours: the palette (with a hair of facet variation), white on the painted parts; passes 1-2 grey", () => {
  const pal = Object.values(PALETTE).map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255));
  for (const m of [g.mesh]) for (let i = 0; i < m.colors.length; i += 12) {
    const c = [m.colors[i], m.colors[i + 1], m.colors[i + 2]];
    const ok = pal.some((p) => { const k = (c[0] + c[1] + c[2]) / Math.max(1e-6, p[0] + p[1] + p[2]); return k > 0.9 && k < 1.12 && Math.hypot(c[0] - p[0] * k, c[1] - p[1] * k, c[2] - p[2] * k) < 0.03; });
    assert.ok(ok, `vertex colour ${c.map((v) => v.toFixed(3))}`);
  }
  for (const pass of [1, 2]) { const m = puppuppingGeometry({ pass }).mesh; for (let i = 0; i < m.colors.length; i += 40) assert.ok(Math.abs(m.colors[i] - m.colors[i + 2]) < 1e-6, `pass ${pass} is grey`); }
});

test("the 4-pass protocol: pass 1 is the massing blockout at 55-65 % of the budget, pass 2 88-95 %, tris never go down, same scale", () => {
  const P = [1, 2, 3, 4].map((pass) => puppuppingGeometry({ pass }));
  assert.ok(P[0].tris >= 0.55 * PUPPUPPING_LIMIT && P[0].tris <= 0.65 * PUPPUPPING_LIMIT, `pass 1: ${P[0].tris}`);
  assert.deepEqual(Object.keys(P[0].parts).sort(), MASS_PARTS.slice().sort(), "pass 1 = the massing parts");
  assert.ok(P[1].tris >= 0.88 * PUPPUPPING_LIMIT && P[1].tris <= 0.95 * PUPPUPPING_LIMIT, `pass 2: ${P[1].tris}`);
  assert.ok(P[0].tris < P[1].tris && P[1].tris <= P[2].tris && P[2].tris <= P[3].tris, P.map((p) => p.tris).join(" / "));
  for (const p of P) { assert.ok(Math.abs(p.height - 2.15) < 1e-9, "the metric check is real in every pass"); assert.equal(p.scale, P[3].scale); }
});

test("Babylon: one skinned mesh + the orb on the same skeleton, two materials (matte body with the atlas, unlit orb glow), cached, no clones", async () => {
  const env = await loadMikoyEnv();
  const { createPuppupping, createPuppuppingMaterials, buildWandMesh } = await import("../src/actors/boss/puppupping.js");
  const engine = new env.NullEngine(), scene = new env.Scene(engine);
  const m0 = scene.materials.length, t0 = scene.textures.length;
  const a = createPuppupping(scene), b = createPuppupping(scene, { props: "apart", name: "pup-b" });
  buildWandMesh(scene, a.geo);
  assert.equal(scene.materials.length - m0, 2, "two new materials");
  assert.equal(scene.textures.length - t0, 1, "one new texture (the atlas)");
  const { mat, orbMat, tex } = createPuppuppingMaterials(scene);
  assert.equal(createPuppuppingMaterials(scene).mat, mat);
  assert.equal(mat.name, "matPuppupping"); assert.equal(orbMat.name, "matPuppuppingOrb"); assert.equal(mat.diffuseTexture, tex);
  for (const m of [mat, orbMat]) assert.ok(m.specularColor.r === 0 && m.specularColor.g === 0 && m.specularColor.b === 0, `${m.name}: matte`);
  assert.ok(orbMat.disableLighting && orbMat.emissiveColor.b > 0.9 && orbMat.emissiveColor.r > 0.7, "the orb: a soft lavender glow");
  assert.equal(a.root.name, "boss_magic_puppupping_root");
  assert.ok(a.root.position.equalsToFloats(0, 0, 0) && a.root.scaling.equalsToFloats(1, 1, 1), "an identity root (scale and grounding are baked)");
  assert.equal(a.mesh.material, mat); assert.equal(a.orb.material, orbMat);
  assert.equal(a.mesh.skeleton, a.skeleton); assert.equal(a.orb.skeleton, a.skeleton); assert.equal(a.mesh.numBoneInfluencers, 1);
  assert.equal(a.skeleton.bones.length, 10);
  assert.deepEqual(Object.keys(a.pivots), PUPPUPPING_BONES);
  assert.equal(a.pivots.prop_crescent_wand_root.getParent(), a.pivots.arm_R_pivot, "in the hand the wand follows arm_R_pivot");
  assert.equal(b.pivots.prop_crescent_wand_root.getParent(), b.pivots.boss_magic_puppupping_root);
  assert.equal(a.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), a.tris);
  assert.ok(!a.mesh.edgesRenderer, "no outlines");
  // the rig check: rotating a pivot moves its part (the wand with the raised arm)
  a.setPivot("arm_R_pivot", [0, 0, 1.2]); a.setPivot("head_pivot", [0, 0, 0.2]); a.setPivot("bun_R_pivot", [0.2, 0, 0]);
  a.skeleton.computeAbsoluteMatrices(true);
  const grip = a.pivots.prop_crescent_wand_root.getAbsoluteTransform().getTranslation();
  assert.ok(grip.y > a.geo.handSocket[1] + 0.25, `the raised arm lifts the wand (${grip.y})`);
  assert.throws(() => a.setPivot("tail_pivot", [0, 0, 0]));
  engine.dispose();
});

// ---------------------------------------------------------------- T158b / T158c: the side profile ----------------------------------------------------------------
const bare = puppuppingGeometry({ props: "none" }), S = bare.scale; // (sheet metres -> metres; the body's feet are at sheet y 0)
const eyeY = (FACE_BOX.cy + FACE_SPEC.eye[1] * FACE_BOX.r) * S, mouthY = (FACE_BOX.cy + FACE_SPEC.mouth.y * FACE_BOX.r) * S;
const headV = partVerts(bare, "head");
const tipV = headV.reduce((b, v) => (v[2] > b[2] ? v : b));
// the head's centre line (x = 0: the ring vertices of the front column), bottom to top, without the nose
const centre = [...new Map(headV.filter((v) => Math.abs(v[0]) < 1e-6 && Math.hypot(v[1] - tipV[1], v[2] - tipV[2]) > 0.03).map((v) => [v[1].toFixed(4), v])).values()].sort((a, b) => a[1] - b[1]);
const faceZAt = (y) => { for (let i = 1; i < centre.length; i++) if (centre[i][1] >= y) { const a = centre[i - 1], b = centre[i], t = (y - a[1]) / (b[1] - a[1]); return a[2] + (b[2] - a[2]) * t; } return centre[centre.length - 1][2]; };

test("T158c nose: a tiny soft nose on the centre line between the eyes and the smile, 0.01-0.03 m out of the face", () => {
  assert.ok(Math.abs(tipV[0]) < 0.01, `the tip on the centre line (x ${tipV[0]})`);
  assert.ok(tipV[1] < eyeY - 0.03 && tipV[1] > mouthY + 0.01, `the tip between the eye (${eyeY.toFixed(3)}) and the mouth (${mouthY.toFixed(3)}): y ${tipV[1].toFixed(3)}`);
  const out = tipV[2] - faceZAt(tipV[1]);
  assert.ok(out >= 0.01 && out <= 0.03, `the nose stands ${out.toFixed(3)} m out of the face under it (small: it reads in profile, nearly just the painted dot from the front)`);
  const nose = headV.filter((v) => Math.hypot(v[0], v[1] - tipV[1]) < 0.06 && v[2] > faceZAt(v[1]) + 0.004);
  assert.ok(nose.length && Math.max(...nose.map((v) => Math.abs(v[0]))) < 0.045, "a small nose (under 9 cm wide)");
  const bangs = partVerts(bare, "bangs"), forehead = headV.filter((v) => v[1] > eyeY + 0.1);
  assert.ok(boundsOf(bangs).max[2] > boundsOf(forehead).max[2], "the bangs still stand out over the forehead");
});

test("T158c face profile: forehead -> brow -> a recessed eye band -> the nose -> a full cheek / mouth -> a chin curving back under; the eye sits back on the cheek", () => {
  const face = centre.filter((v) => v[1] < (HEAD.eye[1] + 0.2) * S);
  assert.ok(face.length >= 7, `${face.length} centre-line profile points from the chin to the forehead`);
  const brow = faceZAt(eyeY + 0.07), eye = faceZAt(eyeY), cheek = Math.max(...face.filter((v) => v[1] < tipV[1]).map((v) => v[2])), chin = face[0][2];
  assert.ok(brow > eye + 0.005, `the brow (${brow.toFixed(3)}) stands over the eye band (${eye.toFixed(3)})`);
  assert.ok(cheek > eye + 0.02, `the full cheek / mouth (${cheek.toFixed(3)}) stands out of the profile below the eye (${eye.toFixed(3)})`);
  assert.ok(tipV[2] > cheek && tipV[2] > eye + 0.03, "the nose is the frontmost point");
  assert.ok(cheek - chin > 0.1, `the chin curves back under (${cheek.toFixed(3)} -> ${chin.toFixed(3)})`);
  assert.ok(Math.max(...face.map((v) => v[2])) - Math.min(...face.map((v) => v[2])) > 0.15, "the profile depth varies clearly");
  // the eye sits back on the cheek in profile (the sheet: in the middle of the skin), not at the front edge: the head's surface where the
  // painted eye centre lands (HEAD.eye from the front) is clearly behind the face front at that height
  const ring = headV.filter((v) => Math.abs(v[1] - eyeY) < 0.02 && v[0] > 0);
  const eyeZ = ring.reduce((b, v) => (Math.abs(v[0] - HEAD.eye[0] * S) < Math.abs(b[0] - HEAD.eye[0] * S) ? v : b))[2];
  assert.ok(eye - eyeZ > 0.09, `the eye centre is ${(eye - eyeZ).toFixed(3)} m behind the face front (T158b: 0.05)`);
  // round full cheeks: at the mouth height the face still turns back toward the sides
  const mr = headV.filter((v) => Math.abs(v[1] - mouthY) < 0.03 && v[2] > 0), side = mr.filter((v) => Math.abs(v[0]) > 0.3);
  assert.ok(side.length && Math.max(...side.map((v) => v[2])) < faceZAt(mouthY) - 0.03, "the cheek turns back toward the side");
});
test("T158b side view: the hood opens back to mid-depth, a big skin area with the eye and the cheek mark shows at 90 / 270 deg", () => {
  // a small orthographic z-buffer from +x (her right) and from -x over the head, the hair shell, the bangs and the buns (2 cm cells)
  const cell = 0.02, parts = ["head", "hair_shell", "bangs", "buns"];
  for (const side of [1, -1]) {
    const buf = new Map();
    for (const name of parts) for (const t of partTris(bare, name)) {
      const P = tri(bare.mesh, t), zs = P.map((p) => p[2]), ys = P.map((p) => p[1]);
      for (let z = Math.floor(Math.min(...zs) / cell); z <= Math.ceil(Math.max(...zs) / cell); z++) for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.ceil(Math.max(...ys) / cell); y++) {
        const pz = (z + 0.5) * cell, py = (y + 0.5) * cell, [a, b, c] = P;
        const d = (b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue;
        const u = ((pz - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (py - a[1])) / d, w = ((b[2] - a[2]) * (py - a[1]) - (pz - a[2]) * (b[1] - a[1])) / d;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const x = side * (a[0] + u * (b[0] - a[0]) + w * (c[0] - a[0])), k = z + "," + y, o = buf.get(k);
        if (!o || x > o.x) buf.set(k, { x, name });
      }
    }
    const at = (z, y) => buf.get(Math.floor(z / cell) + "," + Math.floor(y / cell))?.name;
    const skin = [...buf.values()].filter((o) => o.name === "head").length * cell * cell;
    console.log(`T158b side ${side}: ${skin.toFixed(3)} m2 of skin in profile`);
    assert.ok(skin > 0.18, `side ${side}: ${skin.toFixed(3)} m2 of skin in profile (T158: 0.12)`);
    const eyeZ = headV.filter((v) => Math.abs(v[1] - eyeY) < 0.05 && side * v[0] > 0.18).reduce((s, v, i, A) => s + v[2] / A.length, 0);
    assert.equal(at(eyeZ, eyeY), "head", `side ${side}: the eye's place on the cheek is skin, not hair`);
    assert.equal(at(0.12, (eyeY + mouthY) / 2), "head", `side ${side}: skin back toward mid-depth below the eye`);
    assert.equal(at(-0.25, eyeY), "hair_shell", `side ${side}: hair behind`);
  }
});

test("T158c bun paint: crimson, a burgundy zigzag band round the base (where the bun meets the head), big burgundy hearts and stars on the crimson", async () => {
  const { BUN_PAINT, BUN_REPEATS, BUN_U_SPAN, MARGIN } = await import("../src/actors/boss/puppuppingTex.js");
  const a = puppuppingAtlas(), [rx, ry, rw, rh] = ATLAS_REGIONS.bun.r;
  const at = (u, v) => { const x = rx + MARGIN + Math.round((u / BUN_U_SPAN) * (rw - 2 * MARGIN)), y = ry + MARGIN + Math.round(v * (rh - 2 * MARGIN)), i = (y * 512 + x) * 4; return [a.data[i], a.data[i + 1], a.data[i + 2]]; };
  const isB = (c) => Math.abs(c[0] - 0x6d) < 14 && c[1] < 40, isC = (c) => Math.abs(c[0] - 0xd4) < 14 && c[1] < 60;
  const P = 1 / BUN_REPEATS;
  for (let k = 0; k < BUN_REPEATS; k++) {
    for (let f = 0; f < 1; f += 0.05) assert.ok(isB(at((k + f) * P, BUN_PAINT.band - BUN_PAINT.zig - 0.03)), `the band is burgundy all round (u ${((k + f) * P).toFixed(3)})`);
    assert.ok(isC(at((k + 0.25) * P, BUN_PAINT.heart[0])) && isC(at((k + 0.75) * P, 0.66)), "crimson between the motifs");
    assert.ok(isB(at(k * P, BUN_PAINT.heart[0])), "a burgundy heart (u 0 of each repeat: the bun's front)");
    assert.ok(isB(at((k + 0.5) * P, BUN_PAINT.star[0])), "a burgundy star");
  }
  // big: the heart is over 0.15 m wide on the bun (readable from 3 m): texels -> the bun's circumference at the heart's latitude
  const { BUN } = await import("../src/actors/boss/puppuppingGeo.js");
  let w = 0; for (let f = -0.25; f < 0.25; f += 0.002) if (isB(at((((f % 1) + 1) % 1) * P, BUN_PAINT.heart[0] + 0.03))) w++;
  const metres = w * 0.002 * P * 2 * Math.PI * BUN.r * Math.sin(Math.PI * (BUN_PAINT.heart[0] + 0.03)) * S;
  assert.ok(metres > 0.15, `the heart is ${metres.toFixed(3)} m wide`);
  console.log(`T158c bun heart: ${metres.toFixed(3)} m wide`);
});

// ---------------------------------------------------------------- T158d: the bangs as one layered lock, the calm hood ----------------------------------------------------------------
// the bangs' triangles split by colour: magenta-pink (red over blue) and electric violet (blue over red)
const bangT = partTris(bare, "bangs"), colOfT = (t) => { const i = bare.mesh.indices[t * 3]; return [bare.mesh.colors[i * 4], bare.mesh.colors[i * 4 + 1], bare.mesh.colors[i * 4 + 2]]; };
const pinkT = bangT.filter((t) => colOfT(t)[0] > colOfT(t)[2]), violetT = bangT.filter((t) => colOfT(t)[0] <= colOfT(t)[2]);
test("T158d bangs: one connected lock: the pink layer lies ON the violet along its length (they touch or overlap, no gap), the pink in front", () => {
  assert.ok(pinkT.length >= 100 && violetT.length >= 100, `${pinkT.length} pink and ${violetT.length} violet triangles`);
  // a front-view (+z) depth buffer per layer, 1 cm cells: the nearest and the farthest surface in each cell
  const cell = 0.01, buf = (ts) => {
    const m = new Map();
    for (const t of ts) {
      const P = tri(bare.mesh, t), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), [a, b, c] = P;
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue;
      for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.ceil(Math.max(...xs) / cell); x++) for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.ceil(Math.max(...ys) / cell); y++) {
        const px = (x + 0.5) * cell, py = (y + 0.5) * cell, u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / d, w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / d;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const z = a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]), k = x + "," + y, o = m.get(k);
        m.set(k, o ? { lo: Math.min(o.lo, z), hi: Math.max(o.hi, z), x: px, y: py } : { lo: z, hi: z, x: px, y: py });
      }
    }
    return m;
  };
  const P = buf(pinkT), V = buf(violetT);
  // along the pink's length (from its root, the highest point, to its tip, the point furthest to -x): 8 stretches, the first 7 of them
  // over the violet (the tip runs on past it, on the hood, as on the sheet)
  const pv = pinkT.flatMap((t) => tri(bare.mesh, t)), root = pv.reduce((r, v) => (v[1] > r[1] ? v : r)), tip = pv.reduce((r, v) => (v[0] < r[0] ? v : r));
  const ax = [tip[0] - root[0], tip[1] - root[1]], L2 = ax[0] ** 2 + ax[1] ** 2, along = (o) => ((o.x - root[0]) * ax[0] + (o.y - root[1]) * ax[1]) / L2;
  const bins = Array.from({ length: 8 }, () => ({ both: 0, touch: 0, front: 0 }));
  for (const [k, p] of P) {
    const v = V.get(k); if (!v) continue;
    const s = along(p); if (s < 0 || s >= 1) continue;
    const b = bins[Math.floor(s * 8)]; b.both++;
    if (p.lo <= v.hi + 0.006) b.touch++; // the pink's underside reaches the violet's top: no gap between the layers (6 mm)
    if (p.hi >= v.hi - 0.002) b.front++; // where they overlap the pink is the nearer surface
  }
  console.log(`T158d bangs overlap along the pink: ${bins.map((b) => `${b.both}/${b.touch}/${b.front}`).join(" ")} (cells: both / touching / pink in front)`);
  for (let i = 0; i < 7; i++) {
    assert.ok(bins[i].both >= 10, `stretch ${i + 1} of 8: the pink overlaps the violet (${bins[i].both} cells)`);
    assert.ok(bins[i].touch / bins[i].both >= 0.98, `stretch ${i + 1}: the layers touch (${bins[i].touch} of ${bins[i].both} cells)`);
    assert.ok(bins[i].front / bins[i].both >= 0.98, `stretch ${i + 1}: the pink lies in front of the violet (${bins[i].front} of ${bins[i].both} cells)`);
  }
  // one lock: the pink's front-view cells and the violet's form one connected region (no separate blobs)
  const all = new Set([...P.keys(), ...V.keys()]), seen = new Set(), st = [all.values().next().value];
  while (st.length) { const k = st.pop(); if (seen.has(k) || !all.has(k)) continue; seen.add(k); const [x, y] = k.split(",").map(Number); st.push(`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`); }
  assert.equal(seen.size, all.size, "the bangs are one connected shape from the front");
  // it sweeps from viewer-left (+x) high to viewer-right (-x) low, and the violet shows under and along the pink on viewer-left and below
  assert.ok(root[0] > tip[0] + 0.3 && root[1] > tip[1] + 0.25, "the pink sweeps from high +x to low -x");
  const vv = violetT.flatMap((t) => tri(bare.mesh, t));
  assert.ok(Math.max(...vv.map((v) => v[0])) > Math.max(...pv.map((v) => v[0])) + 0.1 && Math.min(...vv.map((v) => v[1])) < Math.min(...pv.map((v) => v[1])) - 0.1, "the violet band shows on viewer-left and along the lower edge");
});
test("T158d bangs: the lock stays above the painted brows (and so clear of the eyes)", () => {
  const [[bix, biy], [box, boy]] = FACE_SPEC.brow, [r0, r1] = FACE_SPEC.browR, bv = partVerts(bare, "bangs");
  let worst = 1;
  for (const sd of [1, -1]) for (let t = 0; t <= 1.0001; t += 0.05) {
    // a point on the brow's centre line (face coordinates) -> its angle round the head (the wrapped face mapping) and its top edge's height
    const nx = bix + (box - bix) * t, ny = biy + (boy - biy) * t, rr = r0 + (r1 - r0) * t;
    const ang = (sd * nx * FACE_BOX.r) / FACE_BOX.R, top = (FACE_BOX.cy + (ny + rr) * FACE_BOX.r) * S;
    const near = bv.filter((v) => v[2] > 0 && Math.abs(Math.atan2(v[0], v[2]) - ang) < 0.05);
    if (near.length) worst = Math.min(worst, Math.min(...near.map((v) => v[1])) - top);
  }
  assert.ok(worst > 0.02, `the lock's lowest point over a brow is ${worst.toFixed(3)} m above the brow's top`);
  assert.ok(Math.min(...bv.map((v) => v[1])) > eyeY + 0.08, "well above the eyes");
});
test("T158d hood: calm even facets (every quad of the dome folds outward, so no valley folds where the hood hugs the nape), symmetric", () => {
  const ts = partTris(bare, "hair_shell"), nOf = (t) => { const i = bare.mesh.indices[t * 3]; return [bare.mesh.normals[i * 3], bare.mesh.normals[i * 3 + 1], bare.mesh.normals[i * 3 + 2]]; };
  // the dome's quads and the lip's: after the 24 crown triangles, pairs of triangles sharing a diagonal
  const quads = ts.slice(24);
  assert.equal(quads.length % 2, 0);
  let valley = 0;
  for (let q = 0; q < quads.length; q += 2) {
    const A = tri(bare.mesh, quads[q]), B = tri(bare.mesh, quads[q + 1]), nA = nOf(quads[q]);
    // B's corner that is not on the shared diagonal lies below A's plane (outward = the normal side) for a convex (ridge) fold
    const key = (p) => p.map((v) => v.toFixed(6)).join(","), inA = new Set(A.map(key)), far = B.find((p) => !inA.has(key(p)));
    if (dot(sub(far, A[0]), nA) > 1e-6) valley++;
  }
  assert.equal(valley, 0, `${valley} quads of the dome fold inward (valley folds)`);
  // her right and left are mirror images (the T158c busy patch was on her right back only)
  // (the quads across the centre line, front and back, map onto themselves with the other diagonal: compared are the dome's facets wholly
  // on one side; the lip under the rim is left out: its nearly flat quads beside the nape's centre may take either diagonal)
  const side = (sg) => ts.slice(0, ts.length - 48).map((t) => tri(bare.mesh, t)).filter((P) => P.every((p) => sg * p[0] > 1e-4)).map((P) => [0, 1, 2].map((k) => (P[0][k] + P[1][k] + P[2][k]) / 3));
  const cs = [...side(1), ...side(-1)];
  const R = cs.filter((c) => c[0] > 1e-4).map((c) => c.map((v) => v.toFixed(3)).join(",")).sort(), Lm = cs.filter((c) => c[0] < -1e-4).map((c) => [(-c[0]).toFixed(3), c[1].toFixed(3), c[2].toFixed(3)].join(",")).sort();
  assert.deepEqual(R, Lm, "the hood's facets are symmetric left / right");
});
