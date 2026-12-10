// T87: pure geometry (no Babylon, no DOM) of the village perimeter (V4b): a palisade of pointed timber stakes in clusters (1.8..2.4 m,
// tilted up to 3 degrees), low stone wall sections along the outside foot and mounded snowdrifts banked inside and out. Visual only
// (the walking edge is clampToArea in area.js). Open at the bridge mouth and at the north gate. { opaque, snow, wood, tris }, flat shaded.
// T93: the stakes and their rails are in `wood` (painted wood texture, UVs from woodTex.js); the stone and curb stay in `opaque`.
import { SEED, rng, hex } from "./terrainGeo.js";

const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1];
const newBuf = () => ({ positions: [], normals: [], colors: [], indices: [] });
export const GAP = 0.13; // half width (radians) of the bridge and gate openings (about 4.2 m each side)
export const TIMBER = ["#7a5c40", "#6e5238", "#85674a", "#5f4731"], STONE = ["#7a7f8a", "#6D7480", "#868b96"], SNOW = "#B8CBE6", CURB = "#7A828C";

function tri(g, p0, p1, p2, col, hint) { // flat triangle, normal toward hint, left-handed front-face order (as terrainGeo.js)
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-9) return;
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { const t = p1; p1 = p2; p2 = t; n = [-n[0], -n[1], -n[2]]; }
  const b = g.positions.length / 3;
  for (const p of [p0, p2, p1]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0] / len, n[1] / len, n[2] / len); g.colors.push(col[0], col[1], col[2], 1); }
  g.indices.push(b, b + 1, b + 2);
}
const quad = (g, a, b, c, d, col, hint) => { tri(g, a, b, c, col, hint); tri(g, a, c, d, col, hint); };
const angDist = (a, b) => Math.abs((((a - b) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);

// A point in the ring frame: angle a (0 = north, east positive), radius r, height y.
const at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

// A pointed stake (3-sided prism + pyramid tip) at ring angle a, radius r; tilt = [radial lean, sideways lean] in radians.
function stake(g, a, r, h, w, tilt, col) {
  const out = [Math.sin(a), 0, Math.cos(a)], tan = [Math.cos(a), 0, -Math.sin(a)];
  const base = [out[0] * r, -0.15, out[2] * r];
  const lean = (y) => [base[0] + out[0] * Math.tan(tilt[0]) * y + tan[0] * Math.tan(tilt[1]) * y, y - 0.15, base[2] + out[2] * Math.tan(tilt[0]) * y + tan[2] * Math.tan(tilt[1]) * y];
  const corners = (y) => { // a triangle round the stake axis: one corner outward, two inward-sideways
    const c = lean(y);
    return [[c[0] + out[0] * w * 0.6, c[1], c[2] + out[2] * w * 0.6],
      [c[0] - out[0] * w * 0.3 + tan[0] * w * 0.55, c[1], c[2] - out[2] * w * 0.3 + tan[2] * w * 0.55],
      [c[0] - out[0] * w * 0.3 - tan[0] * w * 0.55, c[1], c[2] - out[2] * w * 0.3 - tan[2] * w * 0.55]];
  };
  const foot = corners(0.15), top = corners(h - 0.45), tip = lean(h);
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) % 3, m = [(foot[i][0] + foot[k][0]) / 2 - base[0], 0, (foot[i][2] + foot[k][2]) / 2 - base[2]];
    const c = shade(col, 0.88 + 0.12 * i);
    quad(g, foot[i], foot[k], top[k], top[i], c, m);
    tri(g, top[i], top[k], tip, shade(col, 1.12), [m[0], 0.8, m[2]]);
  }
}

// A slab-like block (5 faces) centred on a ring point: length along the tangent, thick radially, h high.
function block(g, a, r, len, thick, h, col, y0 = 0) {
  const out = [Math.sin(a), 0, Math.cos(a)], tan = [Math.cos(a), 0, -Math.sin(a)];
  const P = (l, t, y) => [out[0] * (r + t * thick / 2) + tan[0] * l * len / 2, y0 + y, out[2] * (r + t * thick / 2) + tan[2] * l * len / 2];
  quad(g, P(-1, -1, h), P(-1, 1, h), P(1, 1, h), P(1, -1, h), shade(col, 1.1), [0, 1, 0]);
  quad(g, P(-1, 1, 0), P(-1, 1, h), P(1, 1, h), P(1, 1, 0), shade(col, 0.95), out);
  quad(g, P(-1, -1, 0), P(-1, -1, h), P(1, -1, h), P(1, -1, 0), shade(col, 0.85), [-out[0], 0, -out[2]]);
  quad(g, P(1, -1, 0), P(1, -1, h), P(1, 1, h), P(1, 1, 0), shade(col, 0.9), tan);
  quad(g, P(-1, -1, 0), P(-1, -1, h), P(-1, 1, h), P(-1, 1, 0), shade(col, 0.9), [-tan[0], 0, -tan[2]]);
}

// A rounded snow mound: 6-sided, a low rim and a ridge, stretched along the wall (rx) and across it (rz).
function mound(g, a, r, rx, rz, h, col) {
  const out = [Math.sin(a), 0, Math.cos(a)], tan = [Math.cos(a), 0, -Math.sin(a)];
  const ring = (k, y, s) => Array.from({ length: 6 }, (_, i) => {
    const t = (i / 6) * Math.PI * 2 + 0.3, u = Math.cos(t) * rx * k * s, v = Math.sin(t) * rz * k * s;
    return [out[0] * (r + v) + tan[0] * u, y, out[2] * (r + v) + tan[2] * u];
  });
  const lo = ring(1, -0.1, 1), hi = ring(0.55, h * 0.8, 1), c = at(a, r, h);
  for (let i = 0; i < 6; i++) {
    const k = (i + 1) % 6, m = [(lo[i][0] + lo[k][0]) / 2 - out[0] * r, 0.6, (lo[i][2] + lo[k][2]) / 2 - out[2] * r];
    quad(g, lo[i], lo[k], hi[k], hi[i], shade(col, 0.94 + 0.06 * (i % 2)), m);
    tri(g, hi[i], hi[k], c, shade(col, 1.0), [m[0] * 0.3, 1, m[2] * 0.3]);
  }
}

// R = the village radius (32). `bridgeAngle` and `gateAngle` in radians. Returns { opaque, snow, wood, tris, stakes, stones, drifts }.
export function palisadeGeometry({ R = 32, bridgeAngle = Math.PI, gateAngle = 0 } = {}) {
  const opaque = newBuf(), snow = newBuf(), wood = newBuf(), rnd = rng(SEED + 51);
  const open = (a) => angDist(a, bridgeAngle) < GAP || angDist(a, gateAngle) < GAP;
  const rr = R + 0.45;
  const timber = TIMBER.map(hex), stone = STONE.map(hex), white = hex(SNOW);
  let stakes = 0, stones = 0, drifts = 0;
  // -- stake clusters: 5..9 stakes sharing a height band, with a gap of a few cm between clusters; a rail joins each cluster --
  let a = 0;
  while (a < Math.PI * 2) {
    const n = 5 + Math.floor(rnd() * 5), col = timber[Math.floor(rnd() * timber.length)];
    const base = 1.85 + 0.35 * rnd(), lean = (rnd() - 0.5) * 2 * 0.05; // radians, +-3 degrees
    const a0 = a;
    for (let i = 0; i < n; i++) {
      const w = 0.42, step = (w * 0.9) / rr;
      if (!open(a)) {
        const h = Math.max(1.8, Math.min(2.4, base + (rnd() - 0.5) * 0.4));
        stake(wood, a, rr + (rnd() - 0.5) * 0.12, h, w, [lean + (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.06], shade(col, 0.9 + 0.2 * rnd()));
        stakes++;
      }
      a += step;
    }
    a += 0.01 + 0.012 * rnd(); // the little gap between clusters
    const am = (a0 + a) / 2;
    if (!open(a0) && !open(a)) for (const y of [0.7, 1.45]) block(wood, am, rr - 0.3, (a - a0) * rr, 0.12, 0.16, shade(col, 0.7), y);
  }
  // -- low stone wall sections along the outside foot (about 6 sections of 5..8 blocks) --
  const sections = 5; // T107: 5 (was 9): the cave took the triangles; the wall foot is behind the stakes from the camera
  for (let s = 0; s < sections; s++) {
    const a0 = ((s + 0.15 + 0.5 * rnd()) / sections) * Math.PI * 2, cnt = 5 + Math.floor(rnd() * 4);
    for (let i = 0; i < cnt; i++) {
      const aa = a0 + (i * 1.05) / (rr + 1.1);
      if (open(aa) || open(aa - 0.05) || open(aa + 0.05)) continue;
      block(opaque, aa, rr + 1.15, 1.2, 0.8, 0.45 + 0.3 * rnd(), stone[Math.floor(rnd() * stone.length)]);
      stones++;
    }
  }
  // -- T90: a continuous low stone curb (0.45 m, #7A828C) under the stakes, open only at the bridge mouth and the north gate arch --
  const curbC = hex(CURB);
  let curb = 0;
  for (let aa = 0; aa < Math.PI * 2; aa += 1.15 / rr) {
    if (open(aa)) continue;
    block(opaque, aa, rr - 0.05, 1.3, 1.0, 0.55, shade(curbC, 0.88 + 0.24 * rnd()), -0.1);
    curb++;
  }
  // -- snowdrifts along the base, outside and inside; a few higher ones, never in the gaps --
  const doRing = (r0, hMax, gapAng, jit) => {
    for (let aa = rnd() * 0.05; aa < Math.PI * 2; aa += (2.1 + 1.0 * rnd()) / r0) {
      if (angDist(aa, bridgeAngle) < gapAng || angDist(aa, gateAngle) < gapAng) continue;
      const h = (0.3 + 0.7 * rnd()) * hMax;
      mound(snow, aa, r0 + (rnd() - 0.5) * jit, 1.4 + 1.2 * rnd(), 0.7 + 0.5 * rnd(), h, white);
      drifts++;
    }
  };
  doRing(R + 1.7, 0.85, GAP + 0.04, 0.5);   // outside, over the stone wall's foot
  doRing(R - 0.6, 0.5, GAP + 0.04, 0.3); // inside, low: Mikoy walks beside it
  return { opaque, snow, wood, tris: (opaque.indices.length + snow.indices.length + wood.indices.length) / 3, stakes, stones, drifts, curb };
}
