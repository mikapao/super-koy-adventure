// Chunk streaming (team/02_design.md section 6). The stage's pieces are cut into chunks of ~40 m of rail
// distance; only chunks within +-80 m of rail distance from Mikoy have enabled meshes, the rest are
// disabled (kept for a while so walking back and forth does not rebuild) and later disposed.
// Collision data is not chunked: createWorld() still holds every piece.
//
// planChunks() is pure (no Babylon) so it can be tested in Node; createChunks() builds the meshes.
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { createRibbon, ribbonPointAt } from "./ribbon.js";
import { shadowReceiver, seeThrough } from "./pieces.js";

export const CHUNK_SIZE = 40;   // metres of rail per chunk
export const ACTIVE_RANGE = 80; // chunks within this rail distance of Mikoy are enabled
export const KEEP_RANGE = 120;  // built chunks beyond this rail distance are disposed (between: kept, disabled)
export const RIBBON_PART = 20;  // v2 ribbons are drawn in parts of at most this many metres (T35)
export const PART_STEP = 1;     // centre-line sample spacing of a drawn ribbon part (m)

// Rail as [x, y, z] points -> { segs, total } with x/z arc lengths (same projection as logic/rail.js).
function railSegments(points) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ ax: a[0], az: a[2], dx: dx / len, dz: dz / len, len, start: acc });
    acc += len;
  }
  return { segs, total: acc };
}

// Arc length (m) of the rail point closest to (x, z) in x/z.
function railDistance(rail, x, z) {
  let bestD = Infinity, bestT = 0;
  for (const s of rail.segs) {
    const u = Math.max(0, Math.min(s.len, (x - s.ax) * s.dx + (z - s.az) * s.dz));
    const d = (x - s.ax - s.dx * u) ** 2 + (z - s.az - s.dz * u) ** 2;
    if (d < bestD) { bestD = d; bestT = s.start + u; }
  }
  return bestT;
}

// A v2 ribbon (world/ribbon.js) cut into parts of at most RIBBON_PART m of arc length (render only, T35):
//   { type: "ribbonPart", rb (prepared ribbon, shared by its parts), s0, s1, samples: [{ s, x, y, z, tx, tz }]
//     every PART_STEP m (both ends included), x / y / z (the middle sample, used to place the part in a chunk),
//     width, color, role, bridge, clearing, side }
export function ribbonParts(p) {
  const rb = createRibbon(p);
  if (!rb) return [];
  const n = Math.max(1, Math.ceil(rb.length / RIBBON_PART - 1e-9));
  const parts = [];
  for (let k = 0; k < n; k++) {
    const s0 = (rb.length * k) / n, s1 = (rb.length * (k + 1)) / n;
    const m = Math.max(1, Math.ceil((s1 - s0) / PART_STEP - 1e-9));
    const samples = [];
    for (let i = 0; i <= m; i++) { const s = s0 + ((s1 - s0) * i) / m; samples.push({ s, ...ribbonPointAt(rb, s) }); }
    const mid = ribbonPointAt(rb, (s0 + s1) / 2);
    parts.push({
      type: "ribbonPart", rb, s0, s1, samples, x: mid.x, y: mid.y, z: mid.z, width: p.width,
      color: p.color, role: p.role, bridge: !!p.bridge, clearing: !!p.clearing, side: !!p.side,
    });
  }
  return parts;
}

// Long boxes are cut along their longer horizontal side so each slice belongs to one chunk (render only); v2
// ribbons are cut into ribbon parts.
function slice(p, size) {
  if (p.type === "ribbon") return ribbonParts(p);
  if (p.type !== "box") return [p];
  const alongX = p.w >= p.d;
  const len = alongX ? p.w : p.d;
  if (len <= size * 1.5) return [p];
  const n = Math.ceil(len / size), part = len / n;
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = (alongX ? p.x : p.z) - len / 2 + part * (i + 0.5);
    out.push(alongX ? { ...p, x: c, w: part } : { ...p, z: c, d: part });
  }
  return out;
}

// Pure. pieces = stage pieces, railPoints = [[x, y, z], ...]. Skips `seam` and `barrier` pieces (not drawn).
// Returns { size, total, chunks: [{ index, t0, t1, pieces: [{ piece, index }] }] }; `index` is the index of the
// piece in the stage's list (used for mesh names). Empty chunks are kept so chunk i covers [i*size, (i+1)*size).
export function planChunks(pieces, railPoints, size = CHUNK_SIZE) {
  const rail = railSegments(railPoints);
  const count = Math.max(1, Math.ceil(rail.total / size - 1e-9));
  const chunks = [];
  for (let i = 0; i < count; i++) chunks.push({ index: i, t0: i * size, t1: (i + 1) * size, pieces: [] });
  pieces.forEach((p, index) => {
    if (p.barrier || p.seam) return;
    for (const sl of slice(p, size)) {
      const cx = sl.type === "ramp" ? (sl.from.x + sl.to.x) / 2 : sl.x;
      const cz = sl.type === "ramp" ? (sl.from.z + sl.to.z) / 2 : sl.z;
      const t = rail.segs.length ? railDistance(rail, cx, cz) : 0;
      chunks[Math.min(count - 1, Math.max(0, Math.floor(t / size)))].pieces.push({ piece: sl, index });
    }
  });
  return { size, total: rail.total, chunks, rail };
}

// Pure (T49). One stage piece of each kind that chunks draw differently (box, ramp, disc, obox, ribbon part, bridge
// ribbon part), as chunk pieces (a ribbon -> its first ribbon part). main.js builds these once before play so their
// shaders are compiled before the first chunk that needs them streams in. Skips `seam` and `barrier` pieces.
export function chunkSamplePieces(pieces) {
  const kinds = new Map();
  for (const p of pieces) {
    if (p.barrier || p.seam) continue;
    const kind = p.type === "ribbon" ? (p.bridge ? "bridge" : "ribbon") : p.type;
    if (kinds.has(kind)) continue;
    const sample = p.type === "ribbon" ? ribbonParts(p)[0] : p;
    if (sample) kinds.set(kind, sample);
  }
  return [...kinds.values()];
}

// Rail distance of (x, z) on a plan (for tests and for update()).
export function planDistance(plan, x, z) {
  return plan.rail.segs.length ? railDistance(plan.rail, x, z) : 0;
}

// Builds and streams the chunk meshes. buildPiece(piece, index) -> a Babylon mesh with a material, or an array of
// them (made by stage.js / pieces.js: theme colours, turned ramps, ribbon parts with their edging). Meshes are merged
// per material; a merged mesh is "track" (hit by camera and shadow rays) unless its source meshes say
// metadata.track === false (path edging). Returns { update(x, z), dispose(), counts(), plan }.
export function createChunks({ pieces, rail, stageId, buildPiece, size = CHUNK_SIZE, active = ACTIVE_RANGE, keep = KEEP_RANGE }) {
  const plan = planChunks(pieces, rail, size);
  const built = new Map(); // chunk index -> { meshes, enabled }
  let lastKey = null;

  function build(chunk) {
    const byMaterial = new Map();
    for (const { piece, index } of chunk.pieces) {
      const built = buildPiece(piece, index);
      for (const m of Array.isArray(built) ? built : [built]) {
        if (!m) continue;
        if (!byMaterial.has(m.material)) byMaterial.set(m.material, []);
        byMaterial.get(m.material).push(m);
      }
    }
    const meshes = [];
    let n = 0;
    for (const [material, list] of byMaterial) {
      const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false);
      merged.name = `stage-${stageId}-c${chunk.index}-${n++}`;
      merged.material = material;
      seeThrough(material); // T47/T49: the light plugin (see-through, near shadow, dapple) before the first draw
      const track = list.some((m) => !(m.metadata && m.metadata.track === false));
      merged.metadata = { track };
      merged.isPickable = track;
      merged.freezeWorldMatrix();
      merged.computeWorldMatrix(true); // so rays work before the first render
      shadowReceiver(merged); // T44: near real-time shadows land on the trail, edging and floors
      meshes.push(merged);
    }
    return { meshes, enabled: true };
  }

  const setEnabled = (entry, on) => {
    if (entry.enabled === on) return;
    entry.enabled = on;
    for (const m of entry.meshes) m.setEnabled(on);
  };

  // Call with Mikoy's feet position whenever she moves (cheap when the chunk window has not changed).
  function update(x, z) {
    const t = planDistance(plan, x, z);
    const first = Math.max(0, Math.floor((t - active) / size));
    const last = Math.min(plan.chunks.length - 1, Math.floor((t + active) / size));
    const key = first + ":" + last;
    if (key === lastKey) return;
    lastKey = key;
    for (const chunk of plan.chunks) {
      if (!chunk.pieces.length) continue;
      const near = chunk.index >= first && chunk.index <= last;
      const entry = built.get(chunk.index);
      if (near) {
        if (entry) setEnabled(entry, true);
        else built.set(chunk.index, build(chunk));
      } else if (entry) {
        const gap = Math.max(chunk.t0 - t, t - chunk.t1);
        if (gap > keep) {
          entry.meshes.forEach((m) => m.dispose());
          built.delete(chunk.index);
        } else {
          setEnabled(entry, false);
        }
      }
    }
  }

  function dispose() {
    for (const entry of built.values()) entry.meshes.forEach((m) => m.dispose());
    built.clear();
    lastKey = null;
  }

  // { chunks: total, built: with meshes, active: enabled }
  function counts() {
    let on = 0;
    for (const e of built.values()) if (e.enabled) on++;
    return { chunks: plan.chunks.length, built: built.size, active: on };
  }

  return { update, dispose, counts, plan };
}
