// T143: the bump (normal) maps of the Dessert Town textures, made in code from the same height data that paints each colour map (the
// wafer's grooves and bevels, the rock's pillows, the biscuit's mottling + docker holes + crumbs, the crumb heap's lumps, the cream's folds,
// the cloud billows). Pure code (no Babylon, no DOM), tested in Node (tests/dessert-light.test.mjs).
//   normalFromHeight(height, S, k) -> { w, h, data (RGBA bytes) }   a tangent-space normal map (x along u, y along v, z out of the face;
//     encoded 0.5 + 0.5 n), central differences that wrap round the tile edges (a seamless height gives a seamless map); k = the slope scale.
//   BUMPS[name](size?) -> { w, h, data, mean, level }   the normal map of a texture (same size and tiling as its colour map) and the
//     strength (Babylon bumpTexture.level) its material uses.
// Babylon builds the tangent frame from the uv derivatives (no tangent attribute), so the planar world uvs of every face work as they are.
import { waferImage, WAFER } from "./waferTex.js";
import { rockImage, ROCK } from "./rockTex.js";
import { biscuitImage, BISCUIT } from "./biscuitTex.js";
import { crumbImage, CRUMB } from "./crumbTex.js";
import { creamImage, CREAM } from "./creamTex.js";
import { cloudImage, CLOUD } from "./cloudTex.js";
import { spongeImage } from "./spongeTex.js"; // T144

/** A tangent-space normal map of a seamless S x S height field (Float32Array, row y = v). k scales the slopes (height units per texel).
 *  T144: H rows (default S: square) and clampV (the rows do not wrap: a tile that spans a whole wall, like the sponge; u still wraps). */
export function normalFromHeight(height, S, k = 1, H = S, clampV = false) {
  const data = new Uint8Array(S * H * 4), at = (x, y) => height[(clampV ? Math.max(0, Math.min(H - 1, y)) : ((y % H) + H) % H) * S + (((x % S) + S) % S)];
  let sx = 0, sy = 0, sz = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) {
    const dx = ((at(x + 1, y) - at(x - 1, y)) / 2) * k, dy = ((at(x, y + 1) - at(x, y - 1)) / 2) * k;
    const l = Math.hypot(dx, dy, 1), nx = -dx / l, ny = -dy / l, nz = 1 / l, i = (y * S + x) * 4;
    data[i] = Math.round((nx * 0.5 + 0.5) * 255); data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255); data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255); data[i + 3] = 255;
    sx += nx; sy += ny; sz += nz;
  }
  const n = S * H;
  return { w: S, h: H, data, mean: [sx / n, sy / n, sz / n] };
}

// slope scales (per texel of the colour map's own size) and material strengths, tuned on the shots (team/reports/T143-shots)
export const BUMP = {
  wafer: { k: 1.8, level: 1 },     // the grooves round every wafer square
  rock: { k: 6, level: 1 },        // the bulging stones
  biscuit: { k: 4, level: 1 },     // docker holes, crumbs, the baked mottling
  crumb: { k: 1.2, level: 1 },     // the crumb lumps
  cream: { k: 2, level: 0.8 },     // soft folds of the marbled cream
  cloud: { k: 2.5, level: 0.8 },   // fluffy billows
  sponge: { k: 2.2, level: 0.9, clampV: true },  // T144: the chocolate sponge's pores and crumb (the cream stripes a hair proud)
};
const make = (img, b) => ({ ...normalFromHeight(img.height, img.w, b.k, img.h, !!b.clampV), level: b.level });
/** The normal map of an already made colour image (its `height`) under the BUMP entry `name` (no second texture build at load). */
export const bumpFrom = (img, name) => make(img, BUMP[name]);
export const BUMPS = {
  wafer: (size = WAFER.px) => make(waferImage(size), BUMP.wafer),
  rock: (size = ROCK.px) => make(rockImage(size), BUMP.rock),
  biscuit: (size = BISCUIT.px) => make(biscuitImage(size), BUMP.biscuit),
  crumb: (size = CRUMB.px) => make(crumbImage(size), BUMP.crumb),
  cream: (size = CREAM.px) => make(creamImage(size), BUMP.cream),
  cloud: (size = CLOUD.px) => make(cloudImage(size), BUMP.cloud),
  sponge: (layers) => make(spongeImage(layers), BUMP.sponge), // T144 (the default hub's layers; a W x H tile, seamless in u)
};
