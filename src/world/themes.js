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
    trail: {
      earth: "#dfe9f2", earthLight: "#f4fbff", earthDark: "#b9c6dc", pebble: "#ffffff", pebbleDark: "#9aa6c4",
      grass: "#eafeff", grassLight: "#ffffff", grassDark: "#c8e4f2", moss: "#b6e8f0", root: "#8a86b0", bankEarth: "#a9b4d4",
      stone: "#b4b0d6", stoneLight: "#d6d4f0", stoneDark: "#8a86b0", stoneMoss: "#eafeff",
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
