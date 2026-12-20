// Palettes and stage themes. Pure data and helpers (no Babylon, no DOM) so it can be tested in Node.
// Palette hex values were sampled from the owner's sheet `team/art/palette-reference.png`.

export const PALETTES = {
  polybius: ["#000000", "#81fa98", "#c9ffdc", "#8cf6e2", "#55ebe1"],
  fizzyDrink: ["#e200de", "#dc48da", "#d484d3", "#cdbfcc", "#c6fac6"],
  clawMachine: ["#eafeff", "#54ffff", "#4a56f6", "#ba78fe", "#3a3340"],
  sugarRush: ["#ff5ea0", "#ff83b1", "#0085ca", "#22e0d8", "#efe506"],
  neonHearts: ["#300076", "#650077", "#990077", "#cd0076", "#ff0076"],
};

// Role -> colour for each stage. `sky` is [top, bottom]; `fog` is a colour or null.
// `trail` (T35) colours the procedural textures of the v2 path (textures/trail.js): earth trail, grass and moss
// toward the edges, the bank face, and the stepping-stone stone.
// Big surfaces stay light (the black of polybius is only for accents), so brightness stays close to M1.
export const THEMES = {
  forest: {
    ground: "#81fa98", groundSide: "#8cf6e2", wall: "#55ebe1", platform: "#c9ffdc", hazard: "#e200de",
    sky: ["#8cf6e2", "#c9ffdc"], fog: "#c9ffdc", fogStart: 40, fogEnd: 110, // soft mint mist
    checkpoint: "#cdbfcc", checkpointLit: "#dc48da", portal: "#d484d3",
    enemy: "#dc48da", enemyAccent: "#c9ffdc", gem: "#e200de", ui: "#ff0076",
    // T42 light: late-morning sun (lower, warmer), mint sky light from above, warm moss bounce from below.
    light: { sunDir: [-0.55, -0.82, -0.35], sunColor: "#ffecc8", sunIntensity: 0.85, sky: "#c9ffdc", ground: "#b8c27a", hemiIntensity: 0.3 },
    trail: {
      earth: "#b8926f", earthLight: "#d4b38c", earthDark: "#8d6b5d", pebble: "#e8dccb", pebbleDark: "#7f6a66",
      grass: "#5cd08c", grassLight: "#7fe0a0", grassDark: "#3fb27a", moss: "#46bf80", root: "#6e5068", bankEarth: "#7a5a58",
      stone: "#aaa3bb", stoneLight: "#c9c3d6", stoneDark: "#7f7893", stoneMoss: "#5fbf86",
    },
  },
  snow: {
    ground: "#eafeff", groundSide: "#54ffff", wall: "#ba78fe", platform: "#54ffff", hazard: "#3a3340",
    sky: ["#54ffff", "#eafeff"], fog: null,
    checkpoint: "#3a3340", checkpointLit: "#4a56f6", portal: "#ba78fe",
    enemy: "#4a56f6", enemyAccent: "#eafeff", gem: "#54ffff", ui: "#ff0076",
    light: { sunDir: [-0.5, -0.85, -0.3], sunColor: "#fff2de", sunIntensity: 0.85, sky: "#dff6ff", ground: "#c4d4ee", hemiIntensity: 0.3 },
    // T108: dusk tones for the Snow Mountain rail stage (the village sets its own colours); `edging` = the path edging palette (pieces.js
    // swaps it into decor/edging.js EDGING_COLORS while it builds): dark pine hedges, painted-wood logs, slate rocks, frosty moss.
    trail: {
      earth: "#9FB4D6", earthLight: "#B8CBE6", earthDark: "#7E94BC", pebble: "#C9D8F5", pebbleDark: "#6C7CA0",
      grass: "#A9BEDD", grassLight: "#BFD0EA", grassDark: "#8EA6CC", moss: "#7F9CB8", root: "#5B6A8C", bankEarth: "#6C7CA0",
      stone: "#7E86A6", stoneLight: "#9AA2C0", stoneDark: "#566080", stoneMoss: "#8EA6CC",
    },
    noEdging: true, // T108 pass 2: no hedge / log edging on the snow rail stage (bridges keep their rails)
    edging: {
      log: "#7B5535", logDark: "#55391F", logEnd: "#B89870", logRing: "#8F6A48",
      hedge: ["#2E4F4F", "#34585A", "#2A4646"], hedgeLight: ["#4A7474", "#52807F", "#436A6A"], hedgeDark: ["#1F3838", "#223F42", "#1B3232"],
      berry: ["#9FC8F0", "#E6F0FF", "#B8A8F0"],
      rock: "#56607A", rockDark: "#485673", moss: "#7F9CB8",
      plank: "#8F6A48", plankDark: "#6B4A30", rope: "#C9C0AE", post: "#55391F",
    },
  },
  candy: {
    ground: "#ff83b1", groundSide: "#ff5ea0", wall: "#22e0d8", platform: "#efe506", hazard: "#0085ca",
    sky: ["#ff83b1", "#efe506"], fog: null,
    checkpoint: "#0085ca", checkpointLit: "#efe506", portal: "#22e0d8",
    enemy: "#0085ca", enemyAccent: "#efe506", gem: "#efe506", ui: "#ff0076",
    light: { sunDir: [-0.5, -0.85, -0.3], sunColor: "#fff0d8", sunIntensity: 0.85, sky: "#ffe6f0", ground: "#f0b0c8", hemiIntensity: 0.3 },
    trail: {
      earth: "#f2c8a0", earthLight: "#ffe0c0", earthDark: "#d49a7c", pebble: "#ffffff", pebbleDark: "#c47a8c",
      grass: "#ff83b1", grassLight: "#ffb0cc", grassDark: "#ff5ea0", moss: "#ff9ec4", root: "#b0507a", bankEarth: "#c86a8c",
      stone: "#22e0d8", stoneLight: "#8cf6ee", stoneDark: "#0fa8b0", stoneMoss: "#efe506",
    },
  },
  // T135: the Dessert Town spokes (candy-s1..s5.json, rail stages): the hub's pastel dusk (sky / fog / light as candy.json) and a wafer
  // trail with strawberry-frosting banks; `edging` swaps the path edging to chocolate logs, frosting hedges and sprinkle berries.
  dessert: {
    ground: "#F6E3B4", groundSide: "#EBC47E", wall: "#F8C9DA", platform: "#FFF6E6", hazard: "#7E4C35",
    sky: ["#F3A6C6", "#FFDCC0"], fog: "#F6D2C8", fogMode: "exp2", fogDensity: 0.0085,
    checkpoint: "#C9B6F0", checkpointLit: "#F08ACB", portal: "#F49AB9",
    enemy: "#E25AB5", enemyAccent: "#FFF6E6", gem: "#F27BAA", ui: "#ff0076",
    light: { sunDir: [-0.5, -0.7, -0.5], sunColor: "#FFDDBE", sunIntensity: 0.72, sky: "#FFE1EC", ground: "#E2B49C", hemiIntensity: 0.42, rimColor: "#FFC9DE", rimIntensity: 0.42 },
    trail: {
      earth: "#F0CF8E", earthLight: "#F6E3B4", earthDark: "#D9A45B", pebble: "#FFF6E8", pebbleDark: "#C47A2C",
      grass: "#F8C9DA", grassLight: "#FFE1EC", grassDark: "#F49AB9", moss: "#A6E3CC", root: "#7E4C35", bankEarth: "#C47A2C",
      stone: "#CFCBD6", stoneLight: "#E4D3F2", stoneDark: "#A9A4B3", stoneMoss: "#A6E3CC",
    },
    edging: {
      log: "#7E4C35", logDark: "#4E2B1E", logEnd: "#E2B370", logRing: "#6B3E2A",
      hedge: ["#F49AB9", "#A6E3CC", "#E4D3F2"], hedgeLight: ["#F8C9DA", "#C3EB86", "#F3E8FF"], hedgeDark: ["#E26E98", "#7FCBAE", "#C9B6F0"],
      berry: ["#D9333F", "#FFE58A", "#5FD3E0"],
      rock: "#CFCBD6", rockDark: "#A9A4B3", moss: "#A6E3CC",
      plank: "#E2B370", plankDark: "#C47A2C", rope: "#FFF6E8", post: "#7E4C35",
    },
  },
};

// Accepts a theme name ("forest"), an old-style theme object ({ sky, ground, wall, fog }) or nothing.
// Always returns a full theme: roles missing from an object are filled in from the forest theme.
export function resolveTheme(nameOrObject) {
  if (typeof nameOrObject === "string") {
    const t = THEMES[nameOrObject];
    if (!t) throw new Error(`Unknown theme "${nameOrObject}"`);
    return { ...t };
  }
  if (nameOrObject && typeof nameOrObject === "object") return { ...THEMES.forest, ...nameOrObject };
  return { ...THEMES.forest };
}
