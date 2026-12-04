// Procedural forest-floor texture (T37): our own pixels, no image files. Pure (no Babylon, no DOM): returns an RGBA
// pixel buffer that decor/index.js turns into the texture of the decor material. Rows go bottom-up (v = 0 is row 0).
//
//   buildGroundTexture(colors) -> { w, h, data, mean: [r, g, b] (0..1) }   (cached per colours; 256 x 256)
//     Tiles seamlessly both ways, GROUND_TILE metres per tile (world-space UVs: u = x / GROUND_TILE, v = z / GROUND_TILE
//     on flat ground; on steep faces u runs along the face and v = y / GROUND_TILE).
//     Hand-painted look in the colours of the trail texture (textures/trail.js): soft posterised grass blotches, moss
//     and bare-earth patches, short fanned grass-blade strokes, small flowers, fallen leaves and a few pebbles.
//     `mean` is the average colour: the ground's vertex colours are divided by it (decor/ground.js groundUVs), so the
//     texture adds painted detail without changing the overall colour of the floor.
//     Texel (4, 4) is pure white (the middle of a daisy). Decor that is not ground (trees, mushrooms, ...) points all
//     its UVs at that texel (NEUTRAL_UV), so it is not changed by the texture at all and shares the ground's draw call.
import { DEFAULT_TRAIL, hex, mix, smooth, steps, h2, vnoise } from "./trail.js";

export const GROUND_W = 256;
export const GROUND_TILE = 8;                 // metres per texture tile
export const NEUTRAL_UV = [4.5 / GROUND_W, 4.5 / GROUND_W]; // centre of texel (4, 4): white

const FLOWERS = ["#fff3d6", "#ff9ec4", "#ffe27a", "#c9a6ff"];
const LEAVES = ["#e8a85a", "#c9763f", "#b38ad6"];

const cache = new Map();
export function buildGroundTexture(colors = DEFAULT_TRAIL) {
  const C = { ...DEFAULT_TRAIL, ...colors };
  const key = [C.grass, C.grassLight, C.grassDark, C.moss, C.earthDark, C.bankEarth, C.pebbleDark, C.stoneDark].join();
  if (cache.has(key)) return cache.get(key);
  const W = GROUND_W, H = GROUND_W;
  const col = (h) => hex(h);
  const grass = col(C.grass), light = col(C.grassLight), dark = col(C.grassDark), moss = col(C.moss);
  const earth = mix(col(C.earthDark), col(C.bankEarth), 0.5), pebble = col(C.stoneDark), pebbleHi = col(C.pebble);
  const mossWarm = mix(moss, [150, 200, 100], 0.4); // sunny yellow-green moss
  const buf = new Float32Array(W * H * 3);
  const nz = (x, y, cell, seed) => vnoise(x, y, cell, W / cell, H / cell, seed);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n1 = nz(x, y, 64, 31) * 0.55 + nz(x, y, 16, 32) * 0.3 + nz(x, y, 4, 33) * 0.15;
      let c = mix(mix(dark, [20, 120, 100], 0.35), light, steps(n1, 4) * 0.8);
      if (nz(x, y, 64, 34) > 0.66) c = mix(c, light, 0.55);                       // sunny areas
      if (nz(x, y, 32, 35) > 0.7) c = mix(c, nz(x, y, 8, 36) > 0.5 ? mossWarm : moss, 0.7); // moss patches
      if (nz(x, y, 64, 37) > 0.8 && nz(x, y, 8, 38) > 0.4) c = mix(c, earth, 0.5);   // bare earth blotches
      const o = (y * W + x) * 3;
      buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
    }
  }
  // Soft round stamp with wrap-around: colour c at strength a, radius r.
  const dot = (cx, cy, r, c, a = 1, soft = 0.9) => {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const k = a * (1 - smooth(r - soft, r, d));
        if (k <= 0) continue;
        const o = (((y % H) + H) % H * W + (((x % W) + W) % W)) * 3;
        buf[o] += (c[0] - buf[o]) * k; buf[o + 1] += (c[1] - buf[o + 1]) * k; buf[o + 2] += (c[2] - buf[o + 2]) * k;
      }
    }
  };
  // Grass tufts: three curved blades fanned from one root, dark at the root, light at the tip.
  const T = 24;
  for (let i = 0; i < W / T; i++) {
    for (let j = 0; j < H / T; j++) {
      if (h2(i, j, 41) < 0.12) continue;
      const rx = (i + h2(i, j, 42)) * T, ry = (j + h2(i, j, 43)) * T, big = h2(i, j, 44);
      for (let b = 0; b < 3; b++) {
        const ang = Math.PI / 2 + (b - 1) * 0.5 + (h2(i, j, 45 + b) - 0.5) * 0.5, len = 10 + big * 8 + h2(i, j, 50 + b) * 4;
        const bend = (h2(i, j, 55 + b) - 0.5) * 0.9, tipLight = h2(i, j, 60 + b) > 0.35 ? light : mix(light, grass, 0.5);
        for (let s = 0; s <= 8; s++) {
          const t = s / 8, a2 = ang + bend * t * t;
          const px = rx + Math.cos(a2) * len * t, py = ry + Math.sin(a2) * len * t;
          dot(px, py, 2.4 - t * 1.2, mix(dark, tipLight, Math.min(1, t * 1.1)), 0.85, 0.8);
        }
      }
    }
  }
  // Flowers (5 round petals around a yellow heart), fallen leaves and pebbles on a coarse jittered grid.
  const F = 64;
  for (let i = 0; i < W / F; i++) {
    for (let j = 0; j < H / F; j++) {
      const n = h2(i, j, 71) < 0.35 ? 0 : h2(i, j, 71) < 0.75 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const fx = (i + h2(i, j, 72 + k)) * F, fy = (j + h2(i, j, 76 + k)) * F, cc = col(FLOWERS[Math.floor(h2(i, j, 80 + k) * FLOWERS.length)]);
        const r = 3 + h2(i, j, 84 + k) * 1.2;
        for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2 + h2(i, j, 88 + k) * 6; dot(fx + Math.cos(a) * r * 1.35, fy + Math.sin(a) * r * 1.35, r, cc, 1, 0.8); }
        dot(fx, fy, r * 0.75, col("#ffd04a"), 1, 0.7);
      }
      for (let k = 0; k < 2; k++) { // leaves: small tilted ellipses with a dark vein side
        if (h2(i, j, 92 + k) < 0.45) continue;
        const lx = (i + h2(i, j, 94 + k)) * F, ly = (j + h2(i, j, 96 + k)) * F, a = h2(i, j, 98 + k) * Math.PI, lc = col(LEAVES[Math.floor(h2(i, j, 100 + k) * LEAVES.length)]);
        for (let s = -3; s <= 3; s++) { const w = 1.5 - Math.abs(s) * 0.3; dot(lx + Math.cos(a) * s, ly + Math.sin(a) * s, w, s < 0 ? mix(lc, dark, 0.25) : lc, 0.95, 0.7); }
      }
      if (h2(i, j, 102) > 0.5) { // a pebble with a light top
        const px = (i + h2(i, j, 103)) * F, py = (j + h2(i, j, 104)) * F, pr = 2 + h2(i, j, 105) * 1.5;
        dot(px, py, pr, pebble, 1, 0.8); dot(px - 0.6, py + 0.7, pr * 0.55, pebbleHi, 0.5, 0.7);
      }
    }
  }
  // Posterise lightly (soft flat shades, like the trail) and write out; the neutral white daisy sits at texel (4, 4).
  const data = new Uint8Array(W * H * 4);
  const sum = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 3, q = (y * W + x) * 4;
      let r = buf[o], g = buf[o + 1], b = buf[o + 2];
      const dd = Math.hypot(x + 0.5 - 6, y + 0.5 - 6); // a small white daisy, clear of the tile edges
      if (dd < 4.8) { r = g = b = 255; }
      data[q] = Math.round(r); data[q + 1] = Math.round(g); data[q + 2] = Math.round(b); data[q + 3] = 255;
      sum[0] += r; sum[1] += g; sum[2] += b;
    }
  }
  const n = W * H * 255;
  const out = { w: W, h: H, data, mean: [sum[0] / n, sum[1] / n, sum[2] / n] };
  cache.set(key, out);
  return out;
}
