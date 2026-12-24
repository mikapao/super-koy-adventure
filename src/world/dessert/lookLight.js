// T143: the natural-light extras of each Dessert Town look (the hub and the spoke looks of spokeDecor.js SPOKE_LOOKS). Pure data.
//   cast:   the item kinds (kit.js trace part names) whose triangles near the path go into the look's shadow-only caster meshes
//           (pieces.js shadowDecorCaster): columns, arches, pillars, cones, sundaes, posts, rails, pinwheels ... (no ground, no big cliff
//           bodies: their shadows would darken whole stretches of the path);
//   blobs:  the item kinds that get a soft contact blob on the drawn ground round their foot (ao.js contactBlobs; props standing on the
//           plain vertex-coloured ground only);
//   roofs:  kinds that roof the path (the cliffs' tunnels): no caster triangle over them (the roof itself does not cast);
//   glazeBump / biscuitBump: the bump map (bump.js BUMPS name) of the look's glaze / biscuit material (null = none: the caramel flow glints
//           of S1 / S2 scroll as streaks, a bump there would only swim).
export const LOOK_LIGHT = {
  riverbank: {
    cast: ["crystalWall", "log", "macaron", "pillar", "arch", "reservoir", "dam", "liftShaft", "jetty", "floodgate", "pedestal", "curb", "plate"],
    blobs: ["log", "macaron", "pillar", "pedestal", "reeds", "arch"],
    glazeBump: null, biscuitBump: null,
  },
  meadow: {
    cast: ["cane", "stack", "gumdrop", "pillar", "mini", "jelly", "spire", "lantern", "cone", "arch", "pier", "pivot", "mallowBlock", "island", "curb", "pedestal"],
    blobs: ["cane", "stack", "gumdrop", "mini", "jelly", "lantern", "cone", "spire", "arch"],
    glazeBump: null, biscuitBump: null,
  },
  cliffs: {
    cast: ["sundae", "cone", "cake", "bench", "benchFoot", "swirl", "cane", "arch", "lolly", "cherry", "valve", "zipline", "parapet", "rimRoll", "portal", "pedestal", "ledge", "mouth", "slot"],
    blobs: ["sundae", "cone", "cane", "lolly", "swirl", "bench", "cake", "valve"],
    glazeBump: "cream", biscuitBump: null,
    roofs: ["tunnel"], // no prop shadow through the tunnel roofs
  },
  ruins: {
    cast: ["column", "tower", "colonnade", "courtcol", "courtwall", "pinwheelStick", "spinnerPost", "plinth", "startArch", "arch", "ruinArch", "post", "pier", "endwall", "pedestal", "lumps", "choc"],
    blobs: ["column", "plinth", "post", "pinwheelStick", "spinnerPost", "lumps", "tower"],
    glazeBump: "crumb", biscuitBump: "biscuit",
  },
  sky: {
    cast: ["pillar", "spire", "caneArch", "gumMachine", "lolly", "pinPost", "waferGate", "stairFrame"],
    blobs: [],
    glazeBump: "cloud", biscuitBump: "biscuit",
  },
  // the hub (hubGeo.js): its static mesh's parts; the moving parts (jelly drum, lift cup, cogs, spiral rail, lollipop discs) cast as they are
  hub: {
    cast: ["portal", "gates", "pedestals", "fountain", "border", "lamps", "lift", "drawbridge", "macaron", "bridge", "steps"],
    tile: 24, // metres: the hub's caster mesh is cut into tiles (the nearest few are drawn into the shadow map)
  },
};
/** The near-path radius (m) for caster triangles and contact blobs. */
export const NEAR_PATH = 14;
