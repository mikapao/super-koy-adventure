// Forest decor (T31, T31b): scatter.js places it (pure, seeded); layers.js keeps full 3D only near the path and turns
// the mid/far trees into 2D billboard sprites, plus a dense billboard tree wall further out; ground.js is the
// continuous forest floor (banks, ravines under gaps); backdrop.js is the parallax treeline around the camera.
// Each ~40 m chunk of rail bakes into at most three meshes: lit (3D decor + forest floor), glowing (tips, caps) and
// billboards (one atlas texture). They stream like the stage chunks (chunks.js): enabled within +-80 m of rail
// distance from Mikoy, disabled up to 120 m, disposed beyond. Decor has no collision and is not pickable (camera and
// shadow rays ignore it), so it never blocks anything.
//
// createDecor(scene, { rail, pieces, stageId, theme, density, seed, killY, brooks }) -> { items, update(x, z), counts(), dispose(), shade }
//   brooks = the stage's stream crossings (T56, assemble.js `brooks`): the ground carves a stream bed through the forest
//            (ground.js), the river mesh carries the stream, decor is kept out of the water, and the lit mesh of the
//            gap's chunk carries the pale lip stones and broken-bridge posts (brook.js).
//   shade = decor/shade.js canopy shade of the 3D trees (T43), baked into the ground, knolls and small plants here;
//           pieces.js buildRibbonPart bakes it into the trail and edging when given as ctx.shade.
//   counts() = { items, chunks, built, active, triangles (active 3D decor), ground (active ground triangles),
//                billboards (active sprite quads), meshes (active decor meshes) }
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { planChunks, planDistance, CHUNK_SIZE, ACTIVE_RANGE, KEEP_RANGE } from "../chunks.js";
import { scatterDecor, decorByChunk } from "./scatter.js";
import { bakeChunk } from "./models.js";
import { createCanopyShade } from "./shade.js";
import { createGroundField, bakeGround, bakeWater, groundUVs } from "./ground.js";
import { brookGeometry } from "./brook.js";
import { buildGroundTexture, GROUND_TILE } from "../textures/ground.js";
import { buildWaterTexture, WATER_TILE } from "../textures/water.js";
import { splitLayers, scatterTreeWall } from "./layers.js";
import { createBackdrop } from "./backdrop.js";
import { buildForestAtlas } from "../sprites/atlas.js";
import { createBillboardMaterial, billboardGeometry } from "../sprites/billboards.js";
import { shadowCaster, shadowReceiver, seeThrough, warmSample, woodTexture, foliageTexture, HIDDEN_LAYER, LIGHT_FX } from "../pieces.js";

// T45: faint light shafts over some glades: a tall soft additive beam (crossed quads) that
// slowly fades in and out (period 20-34 s, peak alpha 0.22, never a sudden change). Off in Graphics Low.
const SHAFT = { w: 3.2, h: 9, peak: 0.22 };
function shaftTexture(scene) {
  const W = 32, H = 128, data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs(x / (W - 1) - 0.5) * 2, v = y / (H - 1); // v = 0 at the top
    const side = Math.pow(Math.max(0, Math.cos(u * Math.PI / 2)), 2);
    const along = Math.min(1, v * 3) * (1 - Math.pow(v, 3)); // fades in from the top, thins out near the ground
    const i = (y * W + x) * 4;
    data[i] = 255; data[i + 1] = 244; data[i + 2] = 190; data[i + 3] = Math.round(255 * side * along);
  }
  const t = RawTexture.CreateRGBATexture(data, W, H, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

// T56: scatter items standing in a stream are dropped; a knoll reaching into one is dropped with everything on it.
function keepOutOfStreams(items, field) {
  if (!field.streams.length) return items;
  const gone = items.filter((it) => it.kind === "knoll" && field.inStream(it.x, it.z, it.r * 0.9));
  const onGone = (it) => gone.some((k) => k.t === it.t && Math.hypot(it.x - k.x, it.z - k.z) <= k.r + 0.3);
  return items.filter((it) => {
    if (it.kind === "knoll") return !gone.includes(it);
    if (gone.length && onGone(it)) return false;
    return !field.inStream(it.x, it.z, it.kind === "tree" ? 0.7 * (it.scale || 1) : 0.3);
  });
}

export function createDecor(scene, { rail = [], pieces = [], stageId = "", theme = {}, density = 1, seed = 1, killY = -8, brooks = [] } = {}) {
  const field = createGroundField({ rail, pieces, killY, brooks });
  const scattered = scatterDecor({ rail, pieces, seed, density, stageId });
  const items = keepOutOfStreams(scattered.items, field);
  const split = splitLayers(items, { rail, pieces, field });
  const far = split.far;
  const near = split.near.concat(keepOutOfStreams(scattered.cap || [], field)); // T77: end-cap forest, always full 3D
  let wall = scatterTreeWall({ rail, pieces, seed, density, stageId, field });
  if (field.streams.length) wall = wall.filter((it) => !field.inStream(it.x, it.z, 1.2 * it.scale));
  // T43: soft canopy shade under every 3D tree (whole stage, so chunks meet without seams); also handed to the
  // trail and edging (returned as `shade`).
  const shade = createCanopyShade(near.filter((it) => it.kind === "tree"), { sunDir: theme.light && theme.light.sunDir });
  const nearByChunk = decorByChunk(near, CHUNK_SIZE);
  const boardsByChunk = decorByChunk(far.concat(wall), CHUNK_SIZE);
  const plan = planChunks([], rail, CHUNK_SIZE); // rail projection only
  const chunkCount = plan.chunks.length;
  const fog = theme.fog || "#c9ffdc";

  const mat = new StandardMaterial(`decor-${stageId}-mat`, scene); // colours come from the vertices
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.72, 0.72, 0.72);
  mat.specularColor = Color3.Black();
  const glowMat = new StandardMaterial(`decor-${stageId}-glow`, scene); // full-bright vertex colour
  glowMat.diffuseColor = Color3.Black();
  glowMat.emissiveColor = Color3.White();
  glowMat.specularColor = Color3.Black();
  // Painted forest floor (T37): the decor material carries one tiling texture. Ground and knoll triangles get world-space
  // UVs; all other decor points at the texture's white texel, so it is unchanged and the chunk stays one lit mesh.
  const gimg = buildGroundTexture(theme.trail);
  const groundTex = RawTexture.CreateRGBATexture(gimg.data, gimg.w, gimg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  groundTex.wrapU = groundTex.wrapV = Texture.WRAP_ADDRESSMODE;
  groundTex.anisotropicFilteringLevel = 4;
  mat.diffuseTexture = groundTex;
  // T53: trunks, branches and stumps are wood: the same lit mesh, with the shared wood texture as a second sampler of the light
  // plugin (wood vertices carry uv.v + 1000, see models.js / pieces.js), so no extra draw call.
  const wood = woodTexture(scene);
  const leaf = foliageTexture(scene); // T54: canopies lie on the shared leaf texture (third sampler, v + 2000)
  seeThrough(mat, wood.tex, leaf.tex); seeThrough(glowMat); // T47: near decor dithers away between the camera and Mikoy
  const atlas = buildForestAtlas();
  const atlasTex = RawTexture.CreateRGBATexture(atlas.data, atlas.w, atlas.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  atlasTex.wrapU = atlasTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const boardMat = createBillboardMaterial(scene, atlasTex, `decor-${stageId}-boards`);
  const backdrop = createBackdrop(scene, { fog, stageId });
  // T51: the river under every gap: one painted water tile (world-space UVs), one material, scrolled slowly; one flat
  // mesh per chunk that has a ravine. Plugged at creation and warmed like the rest (T49), never cloned.
  const wimg = buildWaterTexture(theme.water);
  const waterTex = RawTexture.CreateRGBATexture(wimg.data, wimg.w, wimg.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  waterTex.wrapU = waterTex.wrapV = Texture.WRAP_ADDRESSMODE;
  waterTex.anisotropicFilteringLevel = 4;
  waterTex.uOffset = 0.25; waterTex.vOffset = 0.25; // never the identity matrix: Babylon picks another shader for that
  const waterMat = new StandardMaterial(`decor-${stageId}-water`, scene);
  waterMat.diffuseTexture = waterTex;
  waterMat.diffuseColor = Color3.Black();
  waterMat.emissiveColor = new Color3(0.92, 0.92, 0.92);
  waterMat.specularColor = Color3.Black();
  waterMat.disableLighting = true;
  waterMat.backFaceCulling = false;
  seeThrough(waterMat);
  const shaftTex = shaftTexture(scene);
  const shaftMat = new StandardMaterial(`decor-${stageId}-shaft`, scene);
  shaftMat.diffuseTexture = shaftTex;
  shaftMat.useAlphaFromDiffuseTexture = true;
  shaftMat.diffuseColor = Color3.Black();
  shaftMat.emissiveColor = new Color3(1, 0.95, 0.72);
  shaftMat.specularColor = Color3.Black();
  shaftMat.disableLighting = true;
  shaftMat.backFaceCulling = false;
  shaftMat.disableDepthWrite = true;
  shaftMat.alphaMode = 1; // additive
  // T49: a one-quad, never-drawn shaft so main.js compiles the shaft shader before play (the first glade with a shaft
  // may be far down the trail); pieces.js warmShaders disposes it.
  const shaftWarm = new Mesh(`decor-${stageId}-shaft-warm`, scene);
  {
    const s = shaftWarm;
    const vd = new VertexData();
    vd.positions = [0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0]; vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.indices = [0, 1, 2, 0, 2, 3];
    vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    vd.applyToMesh(s);
    s.material = shaftMat;
    s.isPickable = false;
    s.visibility = 0;
    s.setEnabled(false);
    warmSample(s);
  }
  const waterWarm = new Mesh(`decor-${stageId}-water-warm`, scene); // same for the river shader
  {
    const vd = new VertexData();
    vd.positions = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]; vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.indices = [0, 1, 2, 0, 2, 3];
    vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    vd.applyToMesh(waterWarm);
    waterWarm.material = waterMat;
    waterWarm.isPickable = false;
    waterWarm.setEnabled(false);
    warmSample(waterWarm);
  }

  const toMesh = (name, g, material) => {
    if (!g.p.length) return null;
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = g.p; vd.normals = g.n; vd.colors = g.c;
    if (g.uv) vd.uvs = g.uv;
    vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
    vd.applyToMesh(m);
    m.material = material;
    m.isPickable = false;
    m.freezeWorldMatrix();
    return m;
  };
  const toBoards = (name, list) => {
    if (!list || !list.length) return null;
    const b = billboardGeometry(list, atlas.cells);
    if (!b.quads) return null;
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = b.positions; vd.uvs = b.uvs; vd.uvs2 = b.uvs2; vd.indices = b.indices;
    vd.applyToMesh(m);
    m.material = boardMat;
    m.isPickable = false;
    m.buildBoundingInfo(new Vector3(...b.min), new Vector3(...b.max)); // quads turn to the camera: use their full sweep
    m.freezeWorldMatrix();
    m.metadata = { billboards: b.quads };
    return m;
  };

  const built = new Map(); // chunk index -> { meshes, enabled, tris, ground, boards }
  let lastKey = null;

  function build(index) {
    const { solid, glow, earth } = bakeChunk(nearByChunk.get(index) || [], fog, { shade });
    for (const S of field.streams) { // T56: lip stones and broken-bridge posts at the stream crossings of this chunk
      if (Math.max(0, Math.floor(S.t / CHUNK_SIZE)) !== index) continue;
      const bg = brookGeometry(S.b);
      solid.p.push(...bg.p); solid.n.push(...bg.n); solid.c.push(...bg.c); solid.uv.push(...bg.uv);
    }
    const ground = bakeGround(field, index, CHUNK_SIZE, fog, { shade });
    const decorTris = solid.p.length / 9 + glow.p.length / 9 + earth.p.length / 9;
    const painted = { p: earth.p.concat(ground.p), n: earth.n.concat(ground.n), c: earth.c.concat(ground.c) };
    const paintedUV = groundUVs(painted, gimg.mean, GROUND_TILE);
    // T53: solid carries its own uv (white floor texel, or wood uv with v + 1000): wood tints are divided by the wood mean
    // T54: canopy vertices (v > 1500) are divided by the foliage mean instead
    for (let i = 0, nv = solid.uv.length / 2; i < nv; i++) {
      const vv = solid.uv[i * 2 + 1], wc = vv > 1500 ? leaf.mean : wood.mean;
      if (vv > 500) { solid.c[i * 4] /= wc[0]; solid.c[i * 4 + 1] /= wc[1]; solid.c[i * 4 + 2] /= wc[2]; }
    }
    const lit = { p: solid.p.concat(painted.p), n: solid.n.concat(painted.n), c: solid.c.concat(painted.c), uv: solid.uv.concat(paintedUV) };
    const boards = toBoards(`decor-${stageId}-c${index}-2`, boardsByChunk.get(index));
    const litMesh = toMesh(`decor-${stageId}-c${index}-0`, lit, mat);
    shadowReceiver(litMesh); // T44: near shadows land on the forest floor, knolls and the 3D decor
    // T44: shadow-only copy of the 3D trees, mushrooms and logs (no ground): drawn into the near shadow map only.
    const caster = toMesh(`decor-${stageId}-c${index}-sh`, { p: solid.p, n: solid.n }, mat); // no colours: depth only
    if (caster) { caster.layerMask = HIDDEN_LAYER; shadowCaster(caster); }
    // T45: a shaft over about every third glade knoll (deterministic from the knoll's seed): two crossed quads each, all
    // of the chunk in one mesh (the test's mesh budget), fading together.
    let shaft = null;
    {
      const P = [], UV = [], I = [];
      let seed = 0;
      for (const k of nearByChunk.get(index) || []) {
        if (k.kind !== "knoll" || k.seed % 3 !== 0) continue;
        seed = seed || k.seed;
        for (let q = 0; q < 2; q++) {
          const a = k.yaw + q * Math.PI / 2, dx = Math.cos(a) * SHAFT.w / 2, dz = Math.sin(a) * SHAFT.w / 2;
          const y0 = k.y - 0.3, y1 = y0 + SHAFT.h, n = P.length / 3;
          P.push(k.x - dx, y1, k.z - dz, k.x + dx, y1, k.z + dz, k.x + dx, y0, k.z + dz, k.x - dx, y0, k.z - dz);
          UV.push(0, 0, 1, 0, 1, 1, 0, 1);
          I.push(n, n + 1, n + 2, n, n + 2, n + 3);
        }
      }
      // Always one shaft mesh per chunk (empty when the chunk has no shaft), so the stage's mesh count does not depend
      // on where glades happen to fall (tests/barrier.test.mjs compares mesh counts).
      shaft = new Mesh(`decor-${stageId}-c${index}-sf`, scene);
      shaft.isPickable = false;
      if (P.length) {
        const vd = new VertexData();
        vd.positions = P; vd.uvs = UV; vd.indices = I;
        vd.normals = P.map((_, i) => (i % 3 === 1 ? 1 : 0));
        vd.applyToMesh(shaft);
        shaft.material = shaftMat;
        shaft.visibility = 0;
        shaft.freezeWorldMatrix();
        shaft.metadata = { period: 20 + (seed % 14), phase: (seed % 97) / 97 * 6.283 };
      }
    }
    // T51: the river (flat quads over the ravine); like the shaft mesh, one per chunk (empty when there is no ravine).
    const wg = bakeWater(field, index, CHUNK_SIZE, WATER_TILE);
    const water = new Mesh(`decor-${stageId}-c${index}-wt`, scene);
    water.isPickable = false;
    if (wg.quads) {
      const vd = new VertexData();
      vd.positions = wg.p; vd.normals = wg.n; vd.uvs = wg.uv; vd.indices = Array.from({ length: wg.p.length / 3 }, (_, i) => i);
      vd.applyToMesh(water);
      water.material = waterMat;
      water.freezeWorldMatrix();
    }
    const meshes = [shaft, litMesh, toMesh(`decor-${stageId}-c${index}-1`, glow, glowMat), boards, caster, water].filter(Boolean);
    return { meshes, enabled: true, tris: decorTris, ground: ground.p.length / 9, boards: boards ? boards.metadata.billboards : 0 };
  }
  // Shaft fade: a slow sine, squared so each shaft is mostly faint and swells gently.
  const fadeObs = scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    waterTex.uOffset = (t * 0.012) % 1; waterTex.vOffset = (t * 0.02) % 1; // T51: the river drifts slowly (a tile in 50-80 s)
    for (const e of built.values()) {
      if (!e.enabled) continue;
      for (const s of e.meshes) {
        const md = s.metadata;
        if (!md || !md.period) continue;
        const w = 0.5 + 0.5 * Math.sin((t / md.period) * 6.283 + md.phase);
        s.visibility = LIGHT_FX.on ? SHAFT.peak * w * w : 0;
        s.isVisible = s.visibility > 0.01;
      }
    }
  });
  const setEnabled = (e, on) => { if (e.enabled !== on) { e.enabled = on; e.meshes.forEach((m) => m.setEnabled(on)); } };

  function update(x, z) {
    const t = planDistance(plan, x, z);
    const first = Math.floor((t - ACTIVE_RANGE) / CHUNK_SIZE), last = Math.floor((t + ACTIVE_RANGE) / CHUNK_SIZE);
    const key = first + ":" + last;
    if (key === lastKey) return;
    lastKey = key;
    for (let index = Math.max(0, first); index <= Math.min(chunkCount - 1, last); index++) {
      const entry = built.get(index);
      if (entry) setEnabled(entry, true);
      else built.set(index, build(index));
    }
    for (const [index, entry] of built) {
      if (index >= first && index <= last) continue;
      const gap = Math.max(index * CHUNK_SIZE - t, t - (index + 1) * CHUNK_SIZE);
      if (gap > KEEP_RANGE) { entry.meshes.forEach((m) => m.dispose()); built.delete(index); }
      else setEnabled(entry, false);
    }
  }

  function counts() {
    let on = 0, tris = 0, ground = 0, boards = 0, meshes = 0;
    for (const e of built.values()) if (e.enabled) { on++; tris += e.tris; ground += e.ground; boards += e.boards; meshes += e.meshes.filter((m) => m.layerMask !== HIDDEN_LAYER).length; }
    return { items: items.length, chunks: chunkCount, built: built.size, active: on, triangles: tris, ground, billboards: boards, meshes: meshes + backdrop.meshes.length };
  }

  function dispose() {
    for (const e of built.values()) e.meshes.forEach((m) => m.dispose());
    built.clear();
    lastKey = null;
    backdrop.dispose();
    scene.onBeforeRenderObservable.remove(fadeObs);
    if (!shaftWarm.isDisposed()) shaftWarm.dispose();
    if (!waterWarm.isDisposed()) waterWarm.dispose();
    shaftMat.dispose(); shaftTex.dispose(); waterMat.dispose(); waterTex.dispose();
    groundTex.dispose(); mat.dispose(); glowMat.dispose(); boardMat.dispose(); atlasTex.dispose();
  }

  return { items, update, counts, dispose, shade };
}
