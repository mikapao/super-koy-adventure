// T135: the Dessert Town spokes and their keys. Pure (no Babylon, no DOM), tested in tests/dessert-spokes.test.mjs.
// The hub (public/stages/candy.json) has 5 spoke gates S1..S5; gate N loads the spoke stage file public/stages/candy-sN.json, and the
// spoke's end gate brings Mikoy back to the hub at spawn "gateN" (the stage file's "returnTo"). Spokes 1-4 hide a key just before their end
// gate; spoke 5 has none (its end is the boss deck of a later milestone). Keys are saved in progress.js (dessert.keys).
// Key gating (2 keys -> Tier 2, 4 -> Tier 3, 5 -> the boss) is recorded here but NOT enforced yet (every hub link stays open).

export const SPOKES = [
  { n: 1, id: "candy-s1", gate: "S1", spawn: "gate1", name: "Caramel Riverbank", color: "caramel" },
  { n: 2, id: "candy-s2", gate: "S2", spawn: "gate2", name: "Marshmallow Meadow", color: "magB" },
  { n: 3, id: "candy-s3", gate: "S3", spawn: "gate3", name: "Cupcake Cliffs", color: "straw" },
  { n: 4, id: "candy-s4", gate: "S4", spawn: "gate4", name: "Crumbly Biscuit Ruins", color: "graham" },
  { n: 5, id: "candy-s5", gate: "S5", spawn: "gate5", name: "Candy Cane Sky-Bridge", color: "caneR" },
];
export const KEY_COUNT = 5;
export const KEY_GATES = { tier2: 2, tier3: 4, boss: 5 }; // keys needed (not enforced in this milestone)

/** The spoke entry for a stage id ("candy-s3"), or null. */
export const spokeOf = (stageId) => SPOKES.find((s) => s.id === stageId) || null;
/** The spoke a hub gate ("S3") leads to, or null. */
export const spokeOfGate = (gateId) => SPOKES.find((s) => s.gate === gateId) || null;
/** Is this a spoke stage id? */
export const isSpoke = (stageId) => !!spokeOf(stageId);

/** Number of keys found in a keys array ([bool x 5]). */
export const keyCount = (keys) => (Array.isArray(keys) ? keys.filter((k) => k === true).length : 0);
/** Would a key gate be open with these keys? which = "tier2" | "tier3" | "boss". Recorded only: main.js does not call it yet. */
export const keyGateOpen = (keys, which) => keyCount(keys) >= (KEY_GATES[which] ?? Infinity);

// ---- the hub gates (the interact trigger) ----
export const HUB_GATE = { frontIn: 0.55, r: 1.2, up: 1.0 }; // the trigger: within r of the point frontIn m inside the arch, at the tier's floor height
/**
 * The hub gate Mikoy stands at, or null. gates = hub.gates (hubPlan.js: { id, x, y, z, bearing, goal, spawn }), feet = { x, y, z }.
 * The trigger sits just inside the arch (the spawn spot on return lies 2 m inside, outside the trigger, so the button does not pop up at once).
 */
export function hubGateAt(gates, feet) {
  if (!Array.isArray(gates) || !feet) return null;
  for (const g of gates) {
    const yaw = g.goal ? g.goal.yaw || 0 : 0, fx = Math.sin(yaw), fz = Math.cos(yaw); // local +z = outward
    const px = g.x - fx * HUB_GATE.frontIn, pz = g.z - fz * HUB_GATE.frontIn;
    if (Math.hypot(feet.x - px, feet.z - pz) <= HUB_GATE.r && Math.abs(feet.y - g.y) <= HUB_GATE.up) return g;
  }
  return null;
}

// ---- T137e: the glowing hub gates ----
/** Which hub gates glow: [bool x 5] in gate order, true exactly for the done spokes (done = progress getDessertDone); `hideN` (1..5) = a gate that lights up a moment later (kept dark for now). */
export function glowFlags(done, hideN = 0) {
  return SPOKES.map((sp, i) => !!(Array.isArray(done) && done[i] === true) && sp.n !== hideN);
}

// ---- the key pickup in a spoke ----
export const KEY = { before: 5, float: 1.0, r: 1.1, bob: 0.12, spin: 3.2 }; // m before the goal, float height over the floor, touch radius, bob (m), s per turn
/** Where a spoke's key floats: `before` m back from the goal along the gate's facing (the goal pad is straight), `float` m over the floor. */
export function keySpot(goal, def = {}) {
  const yaw = goal.yaw || 0, d = Number.isFinite(def.before) ? def.before : KEY.before;
  return { x: goal.x - Math.sin(yaw) * d, y: goal.y + (Number.isFinite(def.float) ? def.float : KEY.float), z: goal.z - Math.cos(yaw) * d, floor: goal.y };
}
/** Does Mikoy (feet, radius pr) touch the key? */
export function touchesKey(spot, feet, pr = 0.3) {
  if (!spot || !feet) return false;
  return Math.hypot(feet.x - spot.x, feet.z - spot.z) <= KEY.r + pr && feet.y > spot.floor - 0.6 && feet.y < spot.y + 1.2;
}
/** The key's look at time t: { bob (y offset), yaw } (a slow spin and a gentle bob). */
export function keyPose(t) {
  return { bob: Math.sin(t * 2.1) * KEY.bob, yaw: ((t / KEY.spin) % 1) * 2 * Math.PI };
}

// ---- the end of a spoke ----
/**
 * What happens at a spoke's end gate (main.js finishStage, the returnTo branch). Pure: returns
 * { stage, spawn, keyN (the key to record, or 0), banner } for stage json fields returnTo / key and whether the key was picked up this run.
 * T140: without a key the banner is returnTo.banner when the file has one (Spoke 5's "Sky-Bridge done!"), else "Back to Dessert Town".
 */
export function spokeReturn(stageId, returnTo, keyDef, keyGot) {
  const sp = spokeOf(stageId);
  const keyN = keyDef && keyGot && sp && Number.isInteger(keyDef.n) ? keyDef.n : 0;
  return {
    stage: (returnTo && returnTo.stage) || "candy",
    spawn: (returnTo && returnTo.spawn) || (sp ? sp.spawn : null),
    keyN,
    banner: keyN ? `Key ${keyN} found!` : (returnTo && typeof returnTo.banner === "string" && returnTo.banner) || "Back to Dessert Town", // T140: a spoke without a key may name its own friendly line (Spoke 5: "Sky-Bridge done!")
  };
}

// ---- story ----
/** T135: does starting this stage play its "<id>-intro" story? The hub only on the first visit (saved flag), the spokes never. */
export function introWanted(stageId, introSeen) {
  if (isSpoke(stageId)) return false;
  if (stageId === "candy") return !introSeen;
  return true;
}
