// T123: which outfit Mikoy wears. Pure rule (no Babylon / DOM), tested in tests/outfit.test.mjs.
// outfitFor(progress, stageId) -> "dress" | "winter"
//   - once Snow Mountain is completed (completeStage("snow") unlocked the stage after it) -> "dress" everywhere;
//   - stage "snow" (the real Snow Mountain map) -> "winter";
//   - stage "village" after the elder's first talk (the village quests have started) -> "winter";
//   - everything else (forest, candy, the village before the elder's first talk, unknown ids) -> "dress".
// outfitOverride(search) -> "dress" | "winter" | null: the dev URL option ?outfit=dress|winter (not saved).

import { nextStage } from "./progress.js";

export const OUTFITS = ["dress", "winter"];

export function snowCompleted(progress) {
  const after = nextStage("snow");
  return !!(progress && after && Array.isArray(progress.unlocked) && progress.unlocked.includes(after));
}

export function outfitFor(progress, stageId) {
  if (snowCompleted(progress)) return "dress";
  if (stageId === "snow") return "winter";
  if (stageId === "village") {
    const q = progress && progress.villageQuests;
    return q && typeof q.stage === "string" && q.stage !== "notStarted" ? "winter" : "dress";
  }
  return "dress";
}

export function outfitOverride(search) {
  try {
    const v = new URLSearchParams(search || "").get("outfit");
    return OUTFITS.includes(v) ? v : null;
  } catch (e) {
    return null;
  }
}
