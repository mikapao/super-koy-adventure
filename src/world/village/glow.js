// T91: pure helpers (no Babylon, no DOM) for the dusk look of the snow village: the warm light pools baked into vertex colours.
// A pool is { x, z, r, k }: full warm amber (#D9A76A) at its centre, fading smoothly to the dusk snow at distance r. The ground
// (terrainGeo.js), the trodden paths (propsGeo.js) and the bridge deck (bridgeGeo.js) tint their vertices with glowAt / applyGlow.

export const WARM = "#D9A76A";
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const WARM_RGB = hexRgb(WARM);
const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const SNOW_LUM = lum(hexRgb("#86A0C8")); // the dusk snow the pools blend into
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// Warmth 0..1 at (x, z): the strongest pool.
export function glowAt(pools, x, z) {
  let g = 0;
  for (const p of pools) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r) g = Math.max(g, (p.k ?? 1) * (1 - smooth(d / p.r)));
  }
  return g;
}
// Blends a vertex colour toward the amber (keeping its own brightness: dark earth stays darker than snow) by g.
export function applyGlow(col, g) {
  if (g <= 0) return col;
  const k = Math.max(0.5, Math.min(1.1, lum(col) / SNOW_LUM)) * 1.3, m = Math.min(1, g * 0.92); // a touch brighter than the snow: the pool is light
  return [0, 1, 2].map((i) => col[i] + (Math.min(1, WARM_RGB[i] * k) - col[i]) * m).concat(1);
}
// The pools of an area (assembleArea output): one under every lamp, at the hall door, in front of the hearth's fire pit and at the
// bridge arch (the deck's village end, lit by the arch lanterns).
export function areaGlowPools(area) {
  const pools = [];
  const f = area.furnishing || { hearth: null, list: [] };
  for (const p of f.list || []) if (p.type === "lamp") pools.push({ x: p.x, z: p.z, r: 6, k: 1 });
  const hall = (area.buildings || []).find((b) => b.kind === "hall");
  if (hall && hall.door) pools.push({ x: hall.door.x, z: hall.door.z - 1.2, r: 7, k: 1 });
  if (f.hearth) {
    const l = Math.hypot(f.hearth.x, f.hearth.z) || 1; // the pit is in front of the mouth, toward the plaza centre
    pools.push({ x: f.hearth.x - (f.hearth.x / l) * 1.8, z: f.hearth.z - (f.hearth.z / l) * 1.8, r: 5.5, k: 1 });
  }
  const b = area.areaBounds;
  if (b && b.radius != null) pools.push({ x: Math.sin(b.angle) * (b.radius + 1.5), z: Math.cos(b.angle) * (b.radius + 1.5), r: 7.5, k: 1 });
  return pools;
}
