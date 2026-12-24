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

// T49: phone / small-GPU detection (pure: the caller passes what the browser reports).
// env = { userAgent, maxTouchPoints, coarsePointer, maxTextureSize }. A phone or tablet (by user agent, or a touch screen
// with a coarse pointer, e.g. iPadOS that reports as a Mac) or a GPU whose largest texture is under 8192 counts.
export function isPhoneLike(env = {}) {
  const ua = String(env.userAgent || "");
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  if ((env.maxTouchPoints || 0) > 1 && env.coarsePointer) return true;
  if (env.maxTextureSize && env.maxTextureSize < 8192) return true;
  return false;
}

// Near-shadow settings for Graphics High (pieces.js createNearShadows options). Phones: a 512 map with the cheapest
// soft filter (one hardware-filtered lookup), Mikoy drawn into the map as one low-poly proxy, at most 10 casters.
// Desktop: 1024 map, medium filter, Mikoy's real parts, at most 40 casters.
export function shadowProfile(phone) {
  return phone
    ? { phone: true, mapSize: 512, quality: "low", maxCasters: 10, mikoyProxy: true }
    : { phone: false, mapSize: 1024, quality: "medium", maxCasters: 40, mikoyProxy: false };
}

// T143: the most a stage's natural-light block (stage file light.shadow, pieces.js createNearShadows configure) may ask for on this
// device. Desktop: the high PCF filter (softer, wider edges) and up to 6 decor casters (a look's props near the path, merged per area);
// phones keep the one-lookup filter of shadowProfile and draw at most 2 decor casters (one or two merged prop meshes: a few draw calls).
export function naturalShadowProfile(phone) {
  return phone ? { quality: "low", decorCasters: 2 } : { quality: "high", decorCasters: 6 };
}
