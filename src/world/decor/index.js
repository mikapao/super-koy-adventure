// Forest decor (T31): scatter.js places it (pure, seeded), models.js bakes each ~40 m chunk of rail into two meshes
// (lit + glowing), and this file streams them like the stage chunks (chunks.js): enabled within +-80 m of rail
// distance from Mikoy, disabled up to 120 m, disposed beyond. Decor has no collision and is not pickable (camera and
// shadow rays ignore it), so it never blocks anything.
//
// createDecor(scene, { rail, pieces, stageId, theme, density, seed }) -> { items, update(x, z), counts(), dispose() }
//   counts() = { items, chunks (with decor), built, active, triangles (active) }
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { planChunks, planDistance, CHUNK_SIZE, ACTIVE_RANGE, KEEP_RANGE } from "../chunks.js";
import { scatterDecor, decorByChunk } from "./scatter.js";
import { bakeChunk } from "./models.js";

export function createDecor(scene, { rail = [], pieces = [], stageId = "", theme = {}, density = 1, seed = 1 } = {}) {
  const { items } = scatterDecor({ rail, pieces, seed, density, stageId });
  const byChunk = decorByChunk(items, CHUNK_SIZE);
  const plan = planChunks([], rail, CHUNK_SIZE); // rail projection only
  const fog = theme.fog || "#c9ffdc";

  const mat = new StandardMaterial(`decor-${stageId}-mat`, scene); // colours come from the vertices
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.72, 0.72, 0.72);
  mat.specularColor = Color3.Black();
  const glowMat = new StandardMaterial(`decor-${stageId}-glow`, scene); // full-bright vertex colour
  glowMat.diffuseColor = Color3.Black();
  glowMat.emissiveColor = Color3.White();
  glowMat.specularColor = Color3.Black();

  const toMesh = (name, g, material) => {
    if (!g.p.length) return null;
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = g.p; vd.normals = g.n; vd.colors = g.c;
    vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
    vd.applyToMesh(m);
    m.material = material;
    m.isPickable = false;
    m.freezeWorldMatrix();
    return m;
  };

  const built = new Map(); // chunk index -> { meshes, enabled }
  let lastKey = null;

  function build(index) {
    const { solid, glow } = bakeChunk(byChunk.get(index), fog);
    const meshes = [toMesh(`decor-${stageId}-c${index}-0`, solid, mat), toMesh(`decor-${stageId}-c${index}-1`, glow, glowMat)].filter(Boolean);
    return { meshes, enabled: true };
  }
  const setEnabled = (e, on) => { if (e.enabled !== on) { e.enabled = on; e.meshes.forEach((m) => m.setEnabled(on)); } };

  function update(x, z) {
    const t = planDistance(plan, x, z);
    const first = Math.floor((t - ACTIVE_RANGE) / CHUNK_SIZE), last = Math.floor((t + ACTIVE_RANGE) / CHUNK_SIZE);
    const key = first + ":" + last;
    if (key === lastKey) return;
    lastKey = key;
    for (const index of byChunk.keys()) {
      const entry = built.get(index);
      if (index >= first && index <= last) {
        if (entry) setEnabled(entry, true);
        else built.set(index, build(index));
      } else if (entry) {
        const gap = Math.max(index * CHUNK_SIZE - t, t - (index + 1) * CHUNK_SIZE);
        if (gap > KEEP_RANGE) { entry.meshes.forEach((m) => m.dispose()); built.delete(index); }
        else setEnabled(entry, false);
      }
    }
  }

  function counts() {
    let on = 0, tris = 0;
    for (const e of built.values()) if (e.enabled) { on++; for (const m of e.meshes) tris += m.getTotalIndices() / 3; }
    return { items: items.length, chunks: byChunk.size, built: built.size, active: on, triangles: tris };
  }

  function dispose() {
    for (const e of built.values()) e.meshes.forEach((m) => m.dispose());
    built.clear();
    lastKey = null;
    mat.dispose(); glowMat.dispose();
  }

  return { items, update, counts, dispose };
}
