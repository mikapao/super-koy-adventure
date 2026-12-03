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
// Big surfaces stay light (the black of polybius is only for accents), so brightness stays close to M1.
export const THEMES = {
  forest: {
    ground: "#81fa98", groundSide: "#8cf6e2", wall: "#55ebe1", platform: "#c9ffdc", hazard: "#e200de",
    sky: ["#8cf6e2", "#c9ffdc"], fog: "#c9ffdc", fogStart: 40, fogEnd: 110, // soft mint mist
    checkpoint: "#cdbfcc", checkpointLit: "#dc48da", portal: "#d484d3",
    enemy: "#dc48da", enemyAccent: "#c9ffdc", gem: "#e200de", ui: "#ff0076",
  },
  snow: {
    ground: "#eafeff", groundSide: "#54ffff", wall: "#ba78fe", platform: "#54ffff", hazard: "#3a3340",
    sky: ["#54ffff", "#eafeff"], fog: null,
    checkpoint: "#3a3340", checkpointLit: "#4a56f6", portal: "#ba78fe",
    enemy: "#4a56f6", enemyAccent: "#eafeff", gem: "#54ffff", ui: "#ff0076",
  },
  candy: {
    ground: "#ff83b1", groundSide: "#ff5ea0", wall: "#22e0d8", platform: "#efe506", hazard: "#0085ca",
    sky: ["#ff83b1", "#efe506"], fog: null,
    checkpoint: "#0085ca", checkpointLit: "#efe506", portal: "#22e0d8",
    enemy: "#0085ca", enemyAccent: "#efe506", gem: "#efe506", ui: "#ff0076",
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
