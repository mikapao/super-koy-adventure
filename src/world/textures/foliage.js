// Procedural foliage texture (T54): our own chunky pixels, recreated from the look of team/art/refs/foliage-ref.png
// (overlapping leaves in a staggered grid, each with a light half, a mid half and a darker vein, on a dark ground with
// small shadows), no image files. Pure (no Babylon, no DOM), like wood.js.
//
//   buildFoliageTexture(colors?) -> { w, h, data, mean: [r, g, b] (0..1) }   (cached per colours; 64 x 64)
//     Tiles seamlessly both ways. ONE texture is shared by the tree canopies (decor/models.js), the hedges
//     (decor/edging.js) and the billboard tree sprites (sprites/atlas.js); each species is a vertex-colour tint on it.
//     `mean` is the average colour: meshes divide their tint by it, so the tint is the overall colour and the leaves
//     only add pattern around it (same trick as the wood texture).
//     Foliage vertices carry uv.v + FOLIAGE_FLAG; the light plugin (pieces.js) samples this texture there.
import { hex } from "./trail.js";

export const FOLIAGE_W = 64, FOLIAGE_H = 64;
export const FOLIAGE_FLAG = 2000;        // foliage vertices: v + this (the light plugin reads it)
export const FOLIAGE_TILE_CANOPY = 2.2;  // metres per tile on tree canopies (a leaf is about 0.55 m)
export const FOLIAGE_TILE_HEDGE = 1.3;   // metres per tile on hedges and bushes (a leaf is about 0.32 m)

// Dark to light: shadow gap, vein / ground, mid half, light half. Low contrast, so tinted colours do not clip.
export const DEFAULT_FOLIAGE = ["#1f5a40", "#2f7c4d", "#47a45a", "#74d17a"];

function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cache = new Map();
export function buildFoliageTexture(colors = DEFAULT_FOLIAGE) {
  const key = colors.join();
  if (cache.has(key)) return cache.get(key);
  const W = FOLIAGE_W, H = FOLIAGE_H, rnd = rng32(5410);
  const pal = colors.map(hex);
  const tone = new Uint8Array(W * H).fill(1);
  const at = (x, y) => (((y % H) + H) % H) * W + (((x % W) + W) % W);
  const STEP = 16, A = 10.2, B = 6.4, ANG = -0.72; // grid pitch (px), leaf half length / half width, tilt (rad)
  const ca = Math.cos(ANG), sa = Math.sin(ANG);
  // Leaf at (cx, cy): returns the tone of pixel offset (dx, dy), or -1 outside the leaf. flip mirrors the leaf, dim
  // makes it one step darker.
  const leafTone = (dx, dy, flip, dim) => {
    const u = dx * ca + dy * sa, w = (flip ? -1 : 1) * (-dx * sa + dy * ca);
    const k = 1 - (u / A) * (u / A);
    if (k <= 0 || Math.abs(w) > B * k + 0.2) return -1;
    let t = Math.abs(w) < 0.75 && Math.abs(u) < A - 2 ? 1 : w < 0 ? 3 : 2; // vein, light half, mid half
    if (dim) t = Math.max(1, t - 1);
    return t;
  };
  const leaves = [];
  for (let r = 0; r < H / STEP; r++) for (let c = 0; c < W / STEP; c++) {
    leaves.push({ x: c * STEP + (r % 2) * (STEP / 2) + Math.floor(rnd() * 3) - 1, y: r * STEP + 4 + Math.floor(rnd() * 3) - 1, flip: rnd() < 0.25, dim: rnd() < 0.3, o: r * 7 + c });
  }
  // Painter's order (rows top to bottom), so each leaf overlaps its neighbours; a small shadow falls down-right of each.
  for (const L of leaves) {
    for (let dy = -12; dy <= 14; dy++) for (let dx = -12; dx <= 14; dx++) {
      if (leafTone(dx - 2, dy - 2, L.flip, L.dim) >= 0 && leafTone(dx, dy, L.flip, L.dim) < 0) tone[at(L.x + dx, L.y + dy)] = 0;
    }
    for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
      const t = leafTone(dx, dy, L.flip, L.dim);
      if (t >= 0) tone[at(L.x + dx, L.y + dy)] = t;
    }
  }
  const data = new Uint8Array(W * H * 4), sum = [0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    const c = pal[tone[i]];
    data[i * 4] = Math.round(c[0]); data[i * 4 + 1] = Math.round(c[1]); data[i * 4 + 2] = Math.round(c[2]); data[i * 4 + 3] = 255;
    sum[0] += data[i * 4]; sum[1] += data[i * 4 + 1]; sum[2] += data[i * 4 + 2];
  }
  const out = { w: W, h: H, data, mean: sum.map((s) => s / (W * H) / 255) };
  cache.set(key, out);
  return out;
}
