// Procedural mossy-log raft texture (T38): our own pixels, no image files. Pure (no Babylon, no DOM), like trail.js.
//
//   buildRaftTexture(colors) -> { w, h, data }   (cached; 128 x 128, tiles both ways, RAFT_LEN metres per tile)
//     Four round logs side by side (u), grain running along v: lighter crown, darker rim, dark gaps between logs,
//     soft moss patches and a few little leaves. Softly posterised like the trail textures.

import { DEFAULT_TRAIL, hex, mix, steps, vnoise, h2 } from "./trail.js";

export const RAFT_W = 128, RAFT_LEN = 2; // metres per tile
const LOGS = 4;

export const DEFAULT_RAFT = { wood: "#b98c62", woodLight: "#d9b184", woodDark: "#7f5a4a", moss: DEFAULT_TRAIL.moss, mossLight: DEFAULT_TRAIL.grassLight };

const cache = new Map();
export function buildRaftTexture(colors = {}) {
  const C = { ...DEFAULT_RAFT, ...colors };
  const key = JSON.stringify(C);
  if (cache.has(key)) return cache.get(key);
  const W = RAFT_W, H = RAFT_W, logW = W / LOGS;
  const data = new Uint8Array(W * H * 4);
  const wood = hex(C.wood), light = hex(C.woodLight), dark = hex(C.woodDark), moss = hex(C.moss), mossL = hex(C.mossLight);
  const nz = (x, y, cell, seed) => vnoise(x, y, cell, W / cell, H / cell, seed);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const li = Math.floor(x / logW), lx = (x % logW + 0.5) / logW; // which log, 0..1 across it
      const round = 1 - Math.abs(lx - 0.5) * 2;                       // 1 on the crown, 0 at the rim
      // grain: thin lines along the log, wobbling slowly
      const grain = nz(x * 3, y, 24, 31 + li) * 0.6 + nz(x, y, 6, 37) * 0.4;
      let c = mix(wood, light, steps(round * 0.8 + (grain - 0.5) * 0.5, 4) * 0.8);
      if (round < 0.22) c = mix(c, dark, 0.65);                       // shaded rim / gap between logs
      if (nz(x * 4, y, 16, 41 + li) > 0.74) c = mix(c, dark, 0.3);    // grain streaks
      // knots: a small dark ring on some logs
      const kx = li * logW + logW / 2, ky = h2(li, 3, 51) * H;
      const kd = Math.hypot(x - kx, (y - ky) * 1.4);
      if (h2(li, 4, 52) > 0.35 && kd < 5) c = mix(c, dark, kd < 3 ? 0.7 : 0.4);
      // moss: soft patches, mostly on the rims and in the gaps
      const m = nz(x, y, 32, 61) * 0.6 + nz(x, y, 8, 62) * 0.4 + (0.5 - round) * 0.35;
      if (m > 0.6) c = mix(c, nz(x, y, 4, 63) > 0.7 ? mossL : moss, m > 0.68 ? 0.9 : 0.5);
      const o = (y * W + x) * 4;
      data[o] = Math.round(c[0]); data[o + 1] = Math.round(c[1]); data[o + 2] = Math.round(c[2]); data[o + 3] = 255;
    }
  }
  const out = { w: W, h: H, data };
  cache.set(key, out);
  return out;
}
