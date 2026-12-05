// Procedural wood-grain texture (T53): our own chunky pixels, recreated from the look of team/art/refs/wood-ref.png (long
// horizontal streaks in warm browns, stepped dark dashes), no image files. Pure (no Babylon, no DOM), like ground.js.
//
//   buildWoodTexture(colors?) -> { w, h, data, mean: [r, g, b] (0..1) }   (cached per colours; 128 x 64)
//     Tiles seamlessly both ways. The grain runs along u (the image's x axis): WOOD_U metres per tile along the grain and
//     WOOD_V metres across it. ONE texture is shared by rolling logs, tree trunks and branches, stumps, edging logs, the
//     raft and the bridge planks; each object's colour is a vertex-colour (or diffuse colour) tint on it.
//     `mean` is the average colour: meshes divide their tint by it, so the tint is the object's overall colour and the
//     grain only adds streaks around it. The 5 x 5 block around texel (4, 4) is flat `mean` colour: geometry that is not
//     wood (hedges, rocks, moss, rope) points all its UVs at WOOD_NEUTRAL_UV, so on a shared mesh it is the tint alone.
import { hex } from "./trail.js";

export const WOOD_W = 128, WOOD_H = 64;
export const WOOD_U = 2.0, WOOD_V = 1.0;                    // metres per tile: along the grain, across it
export const WOOD_NEUTRAL_UV = [4.5 / WOOD_W, 4.5 / WOOD_H]; // centre of the flat block
export const WOOD_FLAG = 1000;                               // decor: wood vertices carry v + WOOD_FLAG (see pieces.js plugin)

// Light to dark; the first four are the streak tones, the last two the dark dashes.
export const DEFAULT_WOOD = ["#cf905a", "#c0814d", "#b0733f", "#9d6335", "#7a4528", "#5a3019"];

// Small seeded generator (mulberry32), so the texture is the same on every run.
function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cache = new Map();
export function buildWoodTexture(colors = DEFAULT_WOOD) {
  const key = colors.join();
  if (cache.has(key)) return cache.get(key);
  const W = WOOD_W, H = WOOD_H, rnd = rng32(5310);
  const pal = colors.map(hex);
  const tone = new Uint8Array(W * H);
  const at = (x, y) => (((y % H) + H) % H) * W + (((x % W) + W) % W);
  // 1. Horizontal bands 2-3 texels high, each a run of segments 8-37 texels long in neighbouring light tones.
  let y = 0;
  while (y < H) {
    let bh = 2 + Math.floor(rnd() * 2);
    if (H - y - bh < 2) bh = H - y;
    let x = 0, t = Math.floor(rnd() * 4);
    while (x < W) {
      const len = Math.min(8 + Math.floor(rnd() * 30), W - x);
      t = Math.max(0, Math.min(3, t + (rnd() < 0.5 ? -1 : 1) * Math.round(rnd() * 2)));
      for (let r = 0; r < bh; r++) for (let i = 0; i < len; i++) tone[at(x + i, y + r)] = t;
      x += len;
    }
    y += bh;
  }
  // 2. Dark stepped dashes (the long dark streaks of the reference): thin, ends stepped in, now and then a one-texel bump.
  const dash = (x0, y0, len, th, t) => {
    for (let r = 0; r < th; r++) {
      const inset = r === 0 || r === th - 1 ? 2 + Math.floor(rnd() * 3) : 0;
      for (let i = inset; i < len - inset; i++) tone[at(x0 + i, y0 + r)] = t;
    }
    if (rnd() < 0.7) { const bx = x0 + 4 + Math.floor(rnd() * Math.max(1, len - 14)), bl = 6 + Math.floor(rnd() * 8); for (let i = 0; i < bl; i++) tone[at(bx + i, y0 - 1)] = t; }
  };
  for (let k = 0; k < 16; k++) dash(Math.floor(rnd() * W), Math.floor(rnd() * H), 22 + Math.floor(rnd() * 50), 2 + Math.floor(rnd() * 2), rnd() < 0.65 ? 4 : 5);
  for (let k = 0; k < 8; k++) dash(Math.floor(rnd() * W), Math.floor(rnd() * H), 14 + Math.floor(rnd() * 24), 2, 0); // a few light highlights
  // 3. Colours, the mean, and the flat neutral block (mean computed first, then the block, then the mean again).
  const data = new Uint8Array(W * H * 4);
  const sum = [0, 0, 0];
  const paint = () => {
    sum[0] = sum[1] = sum[2] = 0;
    for (let i = 0; i < W * H; i++) { const c = pal[tone[i]]; sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; }
    return sum.map((s) => s / (W * H));
  };
  let mean = paint();
  const block = (x, y2) => x >= 2 && x <= 6 && y2 >= 2 && y2 <= 6;
  for (let yy = 0; yy < H; yy++) {
    for (let xx = 0; xx < W; xx++) {
      const c = block(xx, yy) ? mean : pal[tone[yy * W + xx]], o = (yy * W + xx) * 4;
      data[o] = Math.round(c[0]); data[o + 1] = Math.round(c[1]); data[o + 2] = Math.round(c[2]); data[o + 3] = 255;
    }
  }
  // `mean` is the rounded 8-bit colour the block holds (not the exact average of the finished picture, which differs by
  // under 1/255): dividing a tint by `mean` and sampling the block gives back the tint.
  const out = { w: W, h: H, data, mean: [Math.round(mean[0]) / 255, Math.round(mean[1]) / 255, Math.round(mean[2]) / 255] };
  cache.set(key, out);
  return out;
}
