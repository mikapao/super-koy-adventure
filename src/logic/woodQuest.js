// T101: the woodcutter's quest (pure: no Babylon, no DOM). While the wood quest is active, 5 special trees stand in the snow clearing south of
// the bridge. A magic shot chops (6 hits), the tree falls and drops a wood bundle, walking over the bundle collects it (the counter lives in
// logic/quests.js). One "run" = the trees of one visit: { trees, bundles }. Trees standing at the start = 5 - the saved counter.
export const WOOD = { trees: 5, hp: 6, shotRadius: 0.75, colliderR: 0.35, pickupR: 0.95, fellTime: 0.8, shakeTime: 0.28, bundleOffset: 0.95 };

// Where the 5 trees stand: [lat, metres past the clearing's near edge] in the bridge frame. Inside the clearing (|lat| <= 7 walkable), beside
// the walk line from the spawn to the deck (lat 0), spread so each one is a short walk from the last. The area camera stands 8.5 m south of her
// looking north, so the trees sit in the north half of the clearing (in front of the camera, to the left and right of the spawn).
const SPOTS = [[-4.6, 1.8], [4.5, 2.8], [-2.6, 5.0], [2.9, 6.0], [-5.2, 7.2]];

// clearing = { lat0, lat1, t0, t1 } (area.clearing), bridgeAngle (radians, area.areaBounds.angle). Returns [{ id, x, z, lat, t }].
export function woodTreeSpots(clearing, bridgeAngle) {
  const u = [Math.sin(bridgeAngle), Math.cos(bridgeAngle)], v = [Math.cos(bridgeAngle), -Math.sin(bridgeAngle)];
  return SPOTS.map(([lat, dt], id) => {
    const l = Math.max(clearing.lat0 + 1.5, Math.min(clearing.lat1 - 1.5, lat)), t = Math.min(clearing.t1 - 1.2, clearing.t0 + dt);
    return { id, lat: l, t, x: u[0] * t + v[0] * l, z: u[1] * t + v[1] * l, dir: u };
  });
}

// A run: `count` = bundles already handed in or collected (saved), so trees 0..count-1 are gone and the rest stand.
export function createWoodRun(spots, count = 0) {
  const c = Math.max(0, Math.min(spots.length, Math.floor(count) || 0));
  const trees = spots.map((s) => ({
    tree: true, id: s.id, x: s.x, y: 0, z: s.z, radius: WOOD.shotRadius, // radius / y / alive: what the magic bolts test
    alive: s.id >= c, hp: WOOD.hp, maxHp: WOOD.hp, state: s.id >= c ? "standing" : "gone", t: 0, hitT: 0,
  }));
  const bundles = spots.map((s) => ({ id: s.id, x: s.x - s.dir[0] * WOOD.bundleOffset, z: s.z - s.dir[1] * WOOD.bundleOffset, state: "none" })); // none | drop | taken
  return { trees, bundles };
}

// A bolt hit a standing tree: "hit" (HP down, shake), "felled" (HP 0: it falls, the bundle drops) or "ignored".
export function hitTree(run, tree) {
  if (!tree || !tree.alive || tree.state !== "standing") return "ignored";
  tree.hp = Math.max(0, tree.hp - 1);
  tree.hitT = WOOD.shakeTime;
  if (tree.hp > 0) return "hit";
  tree.alive = false; tree.state = "falling"; tree.t = 0;
  const b = run.bundles[tree.id];
  if (b && b.state === "none") b.state = "drop";
  return "felled";
}

// Time: shakes end, falling trees finish (falling -> gone).
export function stepWood(run, dt) {
  for (const t of run.trees) {
    if (t.hitT > 0) t.hitT = Math.max(0, t.hitT - dt);
    if (t.state === "falling") { t.t += dt; if (t.t >= WOOD.fellTime) t.state = "gone"; }
  }
}

// Walking over a dropped bundle collects it. Returns how many she picked up now.
export function collectBundles(run, feet, r = WOOD.pickupR) {
  let n = 0;
  for (const b of run.bundles) {
    if (b.state !== "drop") continue;
    if (Math.hypot(b.x - feet.x, b.z - feet.z) < r) { b.state = "taken"; n++; }
  }
  return n;
}

// The trees that are solid right now (a falling or gone tree is not).
export const solidTrees = (run) => run.trees.filter((t) => t.state === "standing");
export const standingCount = (run) => solidTrees(run).length;
export const treeFrac = (t) => t.hp / t.maxHp;
// Trees that show an HP bar: standing and already hit.
export const barTrees = (run) => run.trees.filter((t) => t.state === "standing" && t.hp < t.maxHp);
