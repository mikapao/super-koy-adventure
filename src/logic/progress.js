// Pure unlocked-stage logic + a storage adapter. `storage` is { getItem, setItem } (localStorage shape).
// No Babylon, no DOM. Broken or missing storage never throws: the game just starts with only the forest.

export const STAGE_ORDER = ["forest", "snow", "candy"];
export const STORAGE_KEY = "superKoyAdventure.progress";

export function nextStage(stageId) {
  const i = STAGE_ORDER.indexOf(stageId);
  return i >= 0 && i < STAGE_ORDER.length - 1 ? STAGE_ORDER[i + 1] : null;
}

export function createProgress(storage) {
  const p = { storage, unlocked: [STAGE_ORDER[0]] };
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && Array.isArray(data.unlocked)) {
      for (const id of data.unlocked) {
        if (STAGE_ORDER.includes(id) && !p.unlocked.includes(id)) p.unlocked.push(id);
      }
    }
  } catch (e) { /* unreadable save: start fresh */ }
  return p;
}

export function isUnlocked(p, stageId) {
  return p.unlocked.includes(stageId);
}

// Unlocks the stage after `stageId` and saves. Returns the newly unlocked stage id, or null if
// there is none (last stage, unknown id, or already unlocked).
export function completeStage(p, stageId) {
  const next = nextStage(stageId);
  let added = null;
  if (next && !p.unlocked.includes(next)) { p.unlocked.push(next); added = next; }
  try {
    if (p.storage) p.storage.setItem(STORAGE_KEY, JSON.stringify({ unlocked: p.unlocked }));
  } catch (e) { /* storage full or blocked: progress lasts for this session only */ }
  return added;
}
