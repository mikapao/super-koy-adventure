// Painted 2D river-water texture (T51): our own pixels, no image files. Pure (no Babylon, no DOM): returns an RGBA pixel
// buffer that decor/index.js turns into the texture of the river material (one tiling texture, scrolled slowly).
//
//   buildWaterTexture(colors?) -> { w, h, data }   (256 x 256, cached; tiles seamlessly both ways, WATER_TILE m per tile)
//     Soft blues (deeper teal blobs, lighter shallows), posterised a little like the trail and ground paintings, long
//     soft ripple lines, a few small light glints. Calm: low contrast, no hard flashes.
import { hex, mix, smooth, steps, h2, vnoise } from "./trail.js";

export const WATER_W = 256;
export const WATER_TILE = 10; // metres per texture tile (world-space UVs: u = x / WATER_TILE, v = z / WATER_TILE)

export const DEFAULT_WATER = { deep: "#3f8fcf", mid: "#5eb2e2", light: "#8fd4ee", foam: "#e6f8ff" };

const cache = new Map();
export function buildWaterTexture(colors = DEFAULT_WATER) {
  const C = { ...DEFAULT_WATER, ...colors };
  const key = [C.deep, C.mid, C.light, C.foam].join();
  if (cache.has(key)) return cache.get(key);
  const W = WATER_W, H = WATER_W;
  const deep = hex(C.deep), mid = hex(C.mid), light = hex(C.light), foam = hex(C.foam);
  const nz = (x, y, cell, seed) => vnoise(x, y, cell, W / cell, H / cell, seed);
  const buf = new Float32Array(W * H * 3);
  const TAU = Math.PI * 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n1 = nz(x, y, 64, 211) * 0.6 + nz(x, y, 32, 212) * 0.3 + nz(x, y, 8, 213) * 0.1;
      let c = mix(mix(deep, mid, steps(n1, 4) * 0.85), light, smooth(0.62, 0.9, n1) * 0.35);
      // long soft ripple lines: sine bands bent by noise, thin and gentle (periods divide the tile, so they wrap)
      const bend = (nz(x, y, 64, 214) - 0.5) * 2.2;
      const r = Math.sin((y / H) * TAU * 6 + Math.sin((x / W) * TAU * 2) * 1.4 + bend);
      const line = smooth(0.82, 0.97, r) * (0.35 + 0.65 * nz(x, y, 32, 215));
      c = mix(c, light, line * 0.55);
      const o = (y * W + x) * 3;
      buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
    }
  }
  // Glints: small soft light dashes on a coarse jittered grid (wrapped), never bright enough to flash.
  const dot = (cx, cy, rx, ry, a) => {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
        const k = a * (1 - smooth(0.4, 1, d));
        if (k <= 0) continue;
        const o = ((((y % H) + H) % H) * W + (((x % W) + W) % W)) * 3;
        buf[o] += (foam[0] - buf[o]) * k; buf[o + 1] += (foam[1] - buf[o + 1]) * k; buf[o + 2] += (foam[2] - buf[o + 2]) * k;
      }
    }
  };
  const G = 32;
  for (let i = 0; i < W / G; i++) {
    for (let j = 0; j < H / G; j++) {
      if (h2(i, j, 221) < 0.55) continue;
      dot((i + h2(i, j, 222)) * G, (j + h2(i, j, 223)) * G, 3 + h2(i, j, 224) * 4, 1.1, 0.5 + h2(i, j, 225) * 0.25);
    }
  }
  const data = new Uint8Array(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    data[p * 4] = Math.round(buf[p * 3]); data[p * 4 + 1] = Math.round(buf[p * 3 + 1]); data[p * 4 + 2] = Math.round(buf[p * 3 + 2]); data[p * 4 + 3] = 255;
  }
  const out = { w: W, h: H, data };
  cache.set(key, out);
  return out;
}
