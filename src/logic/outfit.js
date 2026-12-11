// T123: which outfit Mikoy wears. Pure rule (no Babylon / DOM), tested in tests/outfit.test.mjs.
// outfitFor(progress, stageId) -> "dress" | "winter"
//   - once Snow Mountain is completed (completeStage("snow") recorded it in progress.cleared) -> "dress" everywhere;
//   - stage "snow" (the real Snow Mountain map) -> "winter";
//   - stage "village" after the elder's first talk (the village quests have started) -> "winter";
//   - everything else (forest, candy, the village before the elder's first talk, unknown ids) -> "dress".
// outfitOverride(search) -> "dress" | "winter" | null: the dev URL option ?outfit=dress|winter (not saved).

export const OUTFITS = ["dress", "winter"];

// Snow Mountain really finished (completeStage("snow") records it in progress.cleared). Unlocking the next stage is NOT enough:
// the dev panel's "Unlock all" unlocks every stage, and that must not take the jacket away (owner test 2026-12-12).
export function snowCompleted(progress) {
  return !!(progress && Array.isArray(progress.cleared) && progress.cleared.includes("snow"));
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
