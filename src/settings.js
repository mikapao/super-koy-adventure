// Player settings kept in a Storage-like object ({ getItem, setItem }, i.e. localStorage); null storage = not remembered.
// Pure: no Babylon, no DOM. Broken or blocked storage never throws.
//
// graphics: "high" = near real-time shadows (T44), "low" = blob shadow only.
//           null = never chosen: the game starts on High and may drop to Low by itself on a slow device
//           (see shouldAutoLow); a choice made in the pause menu is saved and turns that off.
export const GRAPHICS_KEY = "ska.graphics";

export function loadGraphics(storage) {
  try {
    const v = storage ? storage.getItem(GRAPHICS_KEY) : null;
    return v === "high" || v === "low" ? v : null;
  } catch (e) { return null; }
}

export function saveGraphics(storage, value) {
  try { if (storage && (value === "high" || value === "low")) storage.setItem(GRAPHICS_KEY, value); } catch (e) { /* ignore */ }
}

// Auto-Low watch: feed one fps sample per second of play. Returns true once the last `seconds` samples were all
// below `minFps` (a short dip, e.g. while a chunk is built, does not count).
export function createFpsWatch({ minFps = 30, seconds = 8 } = {}) {
  let low = 0;
  return {
    sample(fps) {
      low = fps < minFps ? low + 1 : 0;
      return low >= seconds;
    },
    reset() { low = 0; },
  };
}
