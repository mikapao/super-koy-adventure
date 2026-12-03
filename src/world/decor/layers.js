// Near / mid / far layers of the forest (T31b). Pure (no Babylon, no DOM).
// Full 3D only near the path (what Mikoy walks past); everything further out is a 2D billboard sprite rendered
// from the same models (sprites/atlas.js), batched one mesh per chunk.
//
//   splitLayers(items, { rail, pieces, field }) -> { near, far }
//     near = T31 scatter items within NEAR_LAT m of the path edge (kept 3D; knolls are always kept)
//     far  = billboard instances [{ key, x, y, z, scale, t }] for the T31 trees and mushrooms beyond NEAR_LAT
//            (flowers that far out are too small to see and are dropped)
//   scatterTreeWall({ rail, pieces, seed, density, stageId, field }) -> billboard instances
//     A dense, natural band of tall trees (WALL_FROM .. WALL_TO m from the path edge) on both sides of the whole
//     path, so the view sideways is forest, not horizon. Seeded and deterministic; thinner in "glade" stretches.
// `field` is the ground (ground.js createGroundField), used to stand every billboard on the forest floor.
import { mulberry32 } from "../../logic/animals.js";
import { railSampler, pathTest, noise1, PATH_HALF } from "./scatter.js";
import { GROUND } from "./ground.js";

export const NEAR_LAT = 8;  // metres from the path edge: 3D within, billboards beyond
export const WALL_FROM = 10.5, WALL_TO = 46;

const strHash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// Ground height under (x, z) for a billboard whose model base is at `y` (sprites carry 3.2 m of extra trunk, so a
// tree may stand up to ~3 m above the ground; lower it when the ground falls away further, e.g. into a ravine).
function standY(field, x, z, y, scale) {
  const g = field ? field.height(x, z) : null;
  if (!g) return y;
  return g.h < y - 2.6 * scale ? g.h + 0.2 : Math.min(y, g.h + 0.6);
}

export function splitLayers(items, { rail = [], pieces = [], field = null } = {}) {
  // Near = within NEAR_LAT of the rail line or of a grey-box floor footprint (the same test as logic/animals.js
  // isOnPath). v2 ribbons and stones are left out of this split on purpose (T35): the rail runs along the main ribbon,
  // and scatter.js already keeps every item off side paths and clearings.
  const solid = (pieces || []).filter((p) => !p.barrier && !p.seam && p.type !== "ribbon" && p.type !== "disc");
  const onPath = pathTest(rail, solid);
  const isNear = (x, z) => onPath(x, z, PATH_HALF + NEAR_LAT, NEAR_LAT);
  const near = [], far = [];
  for (const it of items) {
    if (it.kind === "knoll" || isNear(it.x, it.z)) { near.push(it); continue; }
    if (it.kind === "tree") far.push({ key: `tree${it.variant}${it.glow ? "" : "n"}`, x: it.x, y: standY(field, it.x, it.z, it.y, it.scale), z: it.z, scale: it.scale, t: it.t });
    else if (it.kind === "mushrooms") far.push({ key: `mush${it.variant}`, x: it.x, y: it.y, z: it.z, scale: it.scale, t: it.t });
  }
  return { near, far };
}

export function scatterTreeWall({ rail = [], pieces = [], seed = 1, density = 1, stageId = "", field = null } = {}) {
  const R = railSampler(rail);
  if (!R.ok || !(density > 0)) return [];
  const rng = mulberry32((strHash(stageId + ":wall") ^ Math.imul(seed | 0, 2246822519)) >>> 0);
  const solid = (pieces || []).filter((p) => !p.barrier && !p.seam);
  const onPath = pathTest(rail, solid);
  const out = [];
  for (const side of [-1, 1]) {
    const thick = noise1(rng, R.total, 30 + rng() * 20);
    let t = -8 + rng() * 2; // start a little behind the start so the first view is closed too
    while (t < R.total + 8) {
      const f = thick(Math.max(0, t));
      if (rng() < 0.5 + 0.6 * f) {
        const tt = Math.max(0, Math.min(R.total, t));
        const p = R.at(tt), extra = t - tt; // beyond the rail ends: carry on straight
        const tx = p.nz, tz = -p.nx;      // rail direction (left normal turned back)
        const lat = PATH_HALF + WALL_FROM + Math.pow(rng(), 0.8) * (WALL_TO - WALL_FROM);
        const x = p.x + side * p.nx * lat + tx * extra + (rng() - 0.5) * 3;
        const z = p.z + side * p.nz * lat + tz * extra + (rng() - 0.5) * 3;
        if (!onPath(x, z, PATH_HALF + NEAR_LAT, NEAR_LAT)) {
          const variant = Math.floor(rng() * 3), scale = 1.1 + rng() * 1.0;
          const g = field ? field.height(x, z) : null;
          const y = (g ? g.h : p.y - GROUND.FLOOR_DROP) - 0.2;
          out.push({ key: `tree${variant}${rng() < 0.3 ? "" : "n"}`, x, y, z, scale, t: tt });
        }
      }
      t += (1.1 + rng() * 2.2) / density;
    }
  }
  return out;
}
