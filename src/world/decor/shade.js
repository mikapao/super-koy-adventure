// Soft canopy shade under the 3D trees (T43, lighting step C). Pure (no Babylon, no DOM).
//
//   createCanopyShade(trees, { sunDir }) -> { at(x, z) -> 0..1 light factor (1 = no shade), trees }
//     trees = scatter.js tree items ({ x, z, variant, scale }); sunDir = the theme's sun direction [x, y, z]
//
// Each tree throws a soft, blotchy patch of shade (a few overlapping soft discs, irregular edge) a little down-sun of
// its trunk, plus a darker contact ring right at the trunk foot. at(x, z) is a pure function of the world position
// and the whole stage's tree list, so the ground, knolls, trail and edging of neighbouring chunks all get the same
// value at a shared vertex: no seams at chunk borders. Baked into vertex colours when a chunk is built (no runtime cost).
import { CANOPY } from "./scatter.js";

export const SHADE = {
  CANOPY: 0.3,     // darkest canopy shade (light factor 1 - CANOPY where blotches overlap fully)
  BASE: 0.32,      // extra darkening right at a trunk foot
  BASE_R: [0.55, 1.6], // contact ring: full at BASE_R[0] * scale from the trunk, gone at BASE_R[1] * scale
  REACH: 1.25,     // shade reaches this times the canopy radius from its centre
  SUN: 0.65,       // fraction of the true sun offset used (keeps the shade mostly under its own tree)
  CELL: 8,         // lookup grid cell (m)
};
const HEIGHT = [5.5, 5.2, 5.8]; // canopy middle height of tree variants 0-2 at scale 1 (m), models.js

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const cellKey = (i, j) => (i + 50000) * 100000 + (j + 50000); // numeric grid key (cells of +-400 km)
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export function createCanopyShade(trees = [], { sunDir = [-0.55, -0.82, -0.35] } = {}) {
  const sy = Math.min(-0.2, sunDir[1]); // shade falls along the sun's travel; never stretches more than 5x the height
  const offX = (sunDir[0] / -sy) * SHADE.SUN, offZ = (sunDir[2] / -sy) * SHADE.SUN;
  const grid = new Map();
  const C = SHADE.CELL;
  const list = [];
  for (const t of trees) {
    if (!t || t.kind !== "tree") continue;
    const v = (t.variant || 0) % 3, s = t.scale || 1, R = CANOPY[v] * s, H = HEIGHT[v] * s;
    const cx = t.x + offX * H, cz = t.z + offZ * H;
    // blotches: the main soft disc plus three smaller ones around it (per-tree seeded), so the patch is not a circle
    const k = t.x * 0.731 + t.z * 1.373;
    const blobs = [[cx, cz, R * 0.95]];
    for (let i = 0; i < 3; i++) {
      const a = hash(k + i * 3.1) * Math.PI * 2, d = R * (0.35 + 0.3 * hash(k + i * 5.7));
      blobs.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d, R * (0.5 + 0.2 * hash(k + i * 7.9))]);
    }
    const e = { x: t.x, z: t.z, s, blobs };
    list.push(e);
    let x0 = t.x, x1 = t.x, z0 = t.z, z1 = t.z;
    for (const [bx, bz, br] of blobs) { const r = br * SHADE.REACH; x0 = Math.min(x0, bx - r); x1 = Math.max(x1, bx + r); z0 = Math.min(z0, bz - r); z1 = Math.max(z1, bz + r); }
    const rb = SHADE.BASE_R[1] * s;
    x0 = Math.min(x0, t.x - rb); x1 = Math.max(x1, t.x + rb); z0 = Math.min(z0, t.z - rb); z1 = Math.max(z1, t.z + rb);
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++)
      for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
        const key = cellKey(i, j);
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(e);
      }
  }

  function at(x, z) {
    const cell = grid.get(cellKey(Math.floor(x / C), Math.floor(z / C)));
    if (!cell) return 1;
    // a soft wobble of the distance so the patch edges are ragged, not round
    const wob = 0.16 * (Math.sin(x * 1.37 + z * 0.61) * 0.6 + Math.sin(x * 0.53 - z * 1.71) * 0.4);
    let light = 1, base = 0;
    for (const e of cell) {
      let occ = 0;
      for (const [bx, bz, br] of e.blobs) {
        const q = Math.hypot(x - bx, z - bz) / br + wob;
        occ = Math.max(occ, 1 - smooth(0.45, SHADE.REACH, q));
      }
      light *= 1 - occ * 0.75; // overlapping trees: deeper shade, but it saturates
      base = Math.max(base, 1 - smooth(SHADE.BASE_R[0] * e.s, SHADE.BASE_R[1] * e.s, Math.hypot(x - e.x, z - e.z)));
    }
    const shade = 1 - SHADE.CANOPY * Math.min(1, (1 - light) / 0.75);
    return shade * (1 - SHADE.BASE * base);
  }

  return { at, trees: list.length };
}
