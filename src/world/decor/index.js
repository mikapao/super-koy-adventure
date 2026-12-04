// Forest decor (T31, T31b): scatter.js places it (pure, seeded); layers.js keeps full 3D only near the path and turns
// the mid/far trees into 2D billboard sprites, plus a dense billboard tree wall further out; ground.js is the
// continuous forest floor (banks, ravines under gaps); backdrop.js is the parallax treeline around the camera.
// Each ~40 m chunk of rail bakes into at most three meshes: lit (3D decor + forest floor), glowing (tips, caps) and
// billboards (one atlas texture). They stream like the stage chunks (chunks.js): enabled within +-80 m of rail
// distance from Mikoy, disabled up to 120 m, disposed beyond. Decor has no collision and is not pickable (camera and
// shadow rays ignore it), so it never blocks anything.
//
// createDecor(scene, { rail, pieces, stageId, theme, density, seed, killY }) -> { items, update(x, z), counts(), dispose(), shade }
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
import { createGroundField, bakeGround, groundUVs } from "./ground.js";
import { buildGroundTexture, GROUND_TILE, NEUTRAL_UV } from "../textures/ground.js";
import { splitLayers, scatterTreeWall } from "./layers.js";
import { createBackdrop } from "./backdrop.js";
import { buildForestAtlas } from "../sprites/atlas.js";
import { createBillboardMaterial, billboardGeometry } from "../sprites/billboards.js";
import { shadowCaster, shadowReceiver, HIDDEN_LAYER } from "../pieces.js";

export function createDecor(scene, { rail = [], pieces = [], stageId = "", theme = {}, density = 1, seed = 1, killY = -8 } = {}) {
  const { items } = scatterDecor({ rail, pieces, seed, density, stageId });
  const field = createGroundField({ rail, pieces, killY });
  const { near, far } = splitLayers(items, { rail, pieces, field });
  const wall = scatterTreeWall({ rail, pieces, seed, density, stageId, field });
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
  const atlas = buildForestAtlas();
  const atlasTex = RawTexture.CreateRGBATexture(atlas.data, atlas.w, atlas.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  atlasTex.wrapU = atlasTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const boardMat = createBillboardMaterial(scene, atlasTex, `decor-${stageId}-boards`);
  const backdrop = createBackdrop(scene, { fog, stageId });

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
    const ground = bakeGround(field, index, CHUNK_SIZE, fog, { shade });
    const decorTris = solid.p.length / 9 + glow.p.length / 9 + earth.p.length / 9;
    const painted = { p: earth.p.concat(ground.p), n: earth.n.concat(ground.n), c: earth.c.concat(ground.c) };
    const paintedUV = groundUVs(painted, gimg.mean, GROUND_TILE);
    const neutral = new Array((solid.p.length / 3) * 2);
    for (let i = 0; i < neutral.length; i += 2) { neutral[i] = NEUTRAL_UV[0]; neutral[i + 1] = NEUTRAL_UV[1]; }
    const lit = { p: solid.p.concat(painted.p), n: solid.n.concat(painted.n), c: solid.c.concat(painted.c), uv: neutral.concat(paintedUV) };
    const boards = toBoards(`decor-${stageId}-c${index}-2`, boardsByChunk.get(index));
    const litMesh = toMesh(`decor-${stageId}-c${index}-0`, lit, mat);
    shadowReceiver(litMesh); // T44: near shadows land on the forest floor, knolls and the 3D decor
    // T44: shadow-only copy of the 3D trees, mushrooms and logs (no ground): drawn into the near shadow map only.
    const caster = toMesh(`decor-${stageId}-c${index}-sh`, { p: solid.p, n: solid.n }, mat); // no colours: depth only
    if (caster) { caster.layerMask = HIDDEN_LAYER; shadowCaster(caster); }
    const meshes = [litMesh, toMesh(`decor-${stageId}-c${index}-1`, glow, glowMat), boards, caster].filter(Boolean);
    return { meshes, enabled: true, tris: decorTris, ground: ground.p.length / 9, boards: boards ? boards.metadata.billboards : 0 };
  }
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
    groundTex.dispose(); mat.dispose(); glowMat.dispose(); boardMat.dispose(); atlasTex.dispose();
  }

  return { items, update, counts, dispose, shade };
}
