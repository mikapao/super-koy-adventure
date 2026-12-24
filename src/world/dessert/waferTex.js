// T134c: the wafer emboss ("flat bump") of the Dessert Town hub's wafer floors. Pure code (no Babylon, no DOM), like village/woodTex.js.
//   waferImage(size = WAFER.px) -> { w, h, data (RGBA bytes), mean: [r, g, b] 0..1 }
// One tile = WAFER.m metres (both ways) = WAFER.cells x WAFER.cells raised wafer squares: a darker groove round every square (centred on
// the cell border, so the first and last texel rows / columns are both groove and the tile repeats without a seam), a lit bevel on the
// +u / +v sides of each square (the hub sun comes from the north-east = +x / +z), a shaded bevel on the -u / -v sides, and the flat top
// with a few faint toasted speckles. The texture is a MULTIPLIER on the vertex colours (the cream / light-tan checker keeps its colours):
// flat shading only, no normal map. matDessertWafer (hubGeo.js) maps u = x / WAFER.m, v = z / WAFER.m.
export const WAFER = {
  m: 1.0,          // metres per tile
  cells: 4,        // raised squares per tile side (0.25 m each)
  px: 128,         // texels per tile side (32 per square)
  groove: 2,       // texels of groove on each side of a cell border (4 texels = 3 cm wide)
  bevel: 3,        // texels of bevel inside the groove
  tone: { groove: 0.7, dark: 0.82, light: 1.0, top: 0.94, speck: 0.88 },
};

/** The wafer tile (size x size texels, RGBA bytes). Deterministic; seamless both ways. */
export function waferImage(size = WAFER.px) {
  const S = size, cell = S / WAFER.cells, G = WAFER.groove * (S / WAFER.px), B = WAFER.bevel * (S / WAFER.px), T = WAFER.tone;
  const data = new Uint8Array(S * S * 4), height = new Float32Array(S * S); // T143: the height the emboss paints (bump.js)
  let seed = 4127;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const speck = new Float32Array(S * S);
  for (let k = 0; k < 40; k++) { // faint toasted speckles on the square tops (never in the groove / bevel band)
    const cx = Math.floor(rnd() * S), cy = Math.floor(rnd() * S), r = 1 + rnd() * 1.2;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy) <= r) { const x = (cx + dx + S) % S, y = (cy + dy + S) % S; speck[y * S + x] = 1; }
  }
  let sr = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const lx = (x % cell) + 0.5, ly = (y % cell) + 0.5; // texel centre inside its cell, 0..cell
    const dl = lx, dr = cell - lx, db = ly, dt = cell - ly; // distances to the cell's 4 borders
    const dMin = Math.min(dl, dr, db, dt);
    let v;
    if (dMin <= G) v = T.groove;
    else if (dMin <= G + B) v = dMin === dr || dMin === dt ? T.light : T.dark; // mitred bevels: the nearest border decides the side
    else v = speck[y * S + x] ? T.speck : T.top;
    height[y * S + x] = dMin <= G ? 0 : dMin <= G + B ? (dMin - G) / B : speck[y * S + x] ? 0.85 : 1; // T143: groove 0, bevel ramp, top 1
    const c = Math.round(v * 255), i = (y * S + x) * 4;
    data[i] = c; data[i + 1] = c; data[i + 2] = Math.round(c * 0.985); data[i + 3] = 255; // a hair warmer than grey
    sr += v;
  }
  const m = sr / (S * S);
  return { w: S, h: S, data, mean: [m, m, m * 0.985], height };
}

/** The wafer uv of a world point [x, y, z] (world-scale, one tile per WAFER.m metres). */
export const waferUV = (p) => [p[0] / WAFER.m, p[2] / WAFER.m];
