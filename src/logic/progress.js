// Pure unlocked-stage logic + a storage adapter. `storage` is { getItem, setItem } (localStorage shape).
// No Babylon, no DOM. Broken or missing storage never throws: the game just starts with only the forest.

import { validateQuests } from "./quests.js"; // T100: the village quests

export const STAGE_ORDER = ["forest", "snow", "candy"];
// T135: the Dessert Town spokes (stage files candy-s1..s5.json). Not stages of their own in the unlock order (nextStage / unlock /
// cleared use STAGE_ORDER only), but their gem counts and the one saved checkpoint are kept like a stage's.
export const SUBSTAGES = ["candy-s1", "candy-s2", "candy-s3", "candy-s4", "candy-s5"];
// T156: the balloon sky zone from Dessert Town to Magic Puppupping's castle (stage file candy-sky.json, kind "flight"): not a stage of the unlock
// order either; its gem count and the one saved checkpoint (its 3 checkpoint clouds) are kept like a spoke's.
export const FLIGHTS = ["candy-sky"];
// T161: Magic Puppupping's castle (stage file candy-castle.json): not a stage of the unlock order either; its gems and its checkpoints (the dock,
// the theatre's entrance) are kept like a spoke's.
export const CASTLES = ["candy-castle"];
const SAVE_IDS = [...STAGE_ORDER, ...SUBSTAGES, ...FLIGHTS, ...CASTLES]; // ids that may hold gems / the checkpoint
const DESSERT_KEYS = 5;
export const STORAGE_KEY = "superKoyAdventure.progress";

export function nextStage(stageId) {
  const i = STAGE_ORDER.indexOf(stageId);
  return i >= 0 && i < STAGE_ORDER.length - 1 ? STAGE_ORDER[i + 1] : null;
}

export function createProgress(storage) {
  const p = { storage, unlocked: [STAGE_ORDER[0]], cleared: [], gems: {}, checkpoint: null, snowMapUnlocked: false, villageQuests: validateQuests(null), dessert: validDessert(null) }; // gems: best gem count per stage id; checkpoint: { stage, index } or null
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && Array.isArray(data.unlocked)) {
      for (const id of data.unlocked) {
        if (STAGE_ORDER.includes(id) && !p.unlocked.includes(id)) p.unlocked.push(id);
      }
    }
    if (data && Array.isArray(data.cleared)) { // T123 fix: stages really finished (Unlock all does not count)
      for (const id of data.cleared) if (STAGE_ORDER.includes(id) && !p.cleared.includes(id)) p.cleared.push(id);
    }
    if (data && data.gems && typeof data.gems === "object" && !Array.isArray(data.gems)) {
      for (const id of SAVE_IDS) { // T135: + the spokes
        const n = data.gems[id];
        if (Number.isInteger(n) && n > 0) p.gems[id] = n;
      }
    }
    p.checkpoint = validCheckpoint(data && data.checkpoint);
    p.snowMapUnlocked = !!data && data.snowMapUnlocked === true; // T98
    p.villageQuests = validateQuests(data && data.villageQuests); // T100: old saves have none = notStarted
    p.dessert = validDessert(data && data.dessert); // T135: old saves have none = no keys, intro not seen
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
  if (!Array.isArray(p.cleared)) p.cleared = [];
  if (STAGE_ORDER.includes(stageId) && !p.cleared.includes(stageId)) p.cleared.push(stageId); // T123 fix
  save(p);
  return added;
}

// The saved shape stays { unlocked } until a gem count or checkpoint exists, then
// { unlocked, gems: { stageId: best }, checkpoint: { stage, index } }.
function save(p) {
  try {
    const data = { unlocked: p.unlocked };
    if (Array.isArray(p.cleared) && p.cleared.length) data.cleared = p.cleared; // T123 fix
    if (p.snowMapUnlocked === true) data.snowMapUnlocked = true; // T98
    if (p.villageQuests && p.villageQuests.stage !== "notStarted") data.villageQuests = p.villageQuests; // T100
    if (Object.keys(p.gems || {}).length) data.gems = p.gems;
    if (p.dessert && (p.dessert.keys.some(Boolean) || p.dessert.done.some(Boolean) || p.dessert.introSeen || p.dessert.riverClean === true || p.dessert.story > 0 || p.dessert.skyDone === true || p.dessert.castleDoor === true || p.dessert.castleArrived === true || p.dessert.castleDone === true || p.dessert.castleHome === true)) { // T135; T137e: done; T145: riverClean (only when true); T152: story; T156: skyDone; T161: castleDoor; T163: castleArrived / castleDone / castleHome
      data.dessert = { keys: p.dessert.keys.slice(), done: p.dessert.done.slice(), introSeen: p.dessert.introSeen };
      if (p.dessert.riverClean === true) data.dessert.riverClean = true;
      if (p.dessert.skyDone === true) data.dessert.skyDone = true; // T156
      if (p.dessert.castleDoor === true) data.dessert.castleDoor = true; // T161
      for (const k of CASTLE_FLAGS) if (p.dessert[k] === true) data.dessert[k] = true; // T163
      if (Number.isInteger(p.dessert.story) && p.dessert.story !== legacyStory(p.dessert)) data.dessert.story = p.dessert.story; // T152: only when the old fields alone would load a different step
    }
    if (p.checkpoint) {
      data.checkpoint = { stage: p.checkpoint.stage, index: p.checkpoint.index };
      if (p.checkpoint.gems) { data.checkpoint.gems = p.checkpoint.gems; data.checkpoint.gemTotal = p.checkpoint.gemTotal; }
    }
    if (p.storage) p.storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) { /* storage full or blocked: progress lasts for this session only */ }
}

// Best number of gems found in a stage (0 if none yet).
export function bestGems(p, stageId) {
  return (p.gems && Object.hasOwn(p.gems, stageId) && p.gems[stageId]) || 0;
}

// Keeps the best count per stage and saves. Returns the best count after the update.
export function recordGems(p, stageId, count) {
  if (!SAVE_IDS.includes(stageId) || !Number.isInteger(count) || count < 0) return bestGems(p, stageId); // T135: + the spokes
  if (!p.gems) p.gems = {};
  if (count > bestGems(p, stageId)) { p.gems[stageId] = count; save(p); }
  return bestGems(p, stageId);
}

function validCheckpoint(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  if (!SAVE_IDS.includes(c.stage) || !Number.isInteger(c.index) || c.index < 0) return null; // T135: + the spokes
  const out = { stage: c.stage, index: c.index };
  const gems = validGems(c.gems, c.gemTotal);
  if (gems) { out.gems = gems; out.gemTotal = c.gemTotal; }
  return out;
}

// T80: sorted unique integer gem indices within [0, total), or null (no gems) for anything else.
function validGems(gems, total) {
  if (!Array.isArray(gems) || !gems.length || !Number.isInteger(total) || total <= 0 || gems.length > total) return null;
  for (const g of gems) if (!Number.isInteger(g) || g < 0 || g >= total) return null;
  const out = Array.from(new Set(gems)).sort((a, b) => a - b);
  return out.length === gems.length ? out : null;
}

// T66: the last checkpoint Mikoy touched ({ stage, index } or null). Only one is kept.
export function loadCheckpoint(p) {
  if (!p.checkpoint) return null;
  const c = { stage: p.checkpoint.stage, index: p.checkpoint.index };
  if (p.checkpoint.gems) { c.gems = p.checkpoint.gems.slice(); c.gemTotal = p.checkpoint.gemTotal; } // T80
  return c;
}

// Saves the checkpoint (index is 0-based) with the collected gem indices and the stage's gem total (T80). A bad stage /
// index is ignored; an unchanged one does not write again (the same checkpoint writes again only with more gems).
export function saveCheckpoint(p, stageId, index, gems = [], gemTotal = 0) {
  const c = validCheckpoint({ stage: stageId, index, gems, gemTotal });
  if (!c) return false;
  if (p.checkpoint && p.checkpoint.stage === c.stage && p.checkpoint.index === c.index
    && (c.gems ? c.gems.length : 0) <= (p.checkpoint.gems ? p.checkpoint.gems.length : 0)) return true;
  p.checkpoint = c;
  save(p);
  return true;
}

// Clears the saved checkpoint. With a stage id, only when it belongs to that stage (Start / stage pick / goal).
export function clearCheckpoint(p, stageId) {
  if (!p.checkpoint) return;
  if (stageId !== undefined && p.checkpoint.stage !== stageId) return;
  p.checkpoint = null;
  save(p);
}

// T66 dev panel: unlocks every stage and saves it like normal progress.
export function unlockAll(p) {
  p.unlocked = STAGE_ORDER.slice();
  save(p);
}

// T98: the Snow Mountain stage plays the village until a quest unlocks the real map (flag `snowMapUnlocked`, nothing sets it yet).
export function setSnowMapUnlocked(p, on = true) {
  p.snowMapUnlocked = on === true;
  save(p);
}

// True when "snow" means the real map: the flag is set AND stages/snow.json exists.
export function snowMapReady(p, snowFileExists) {
  return !!(p && p.snowMapUnlocked === true && snowFileExists);
}

// The stage file to load for a stage id: "snow" -> "village" unless the real map is ready; everything else unchanged.
export function resolveStageId(p, stageId, snowFileExists) {
  return stageId === "snow" && !snowMapReady(p, snowFileExists) ? "village" : stageId;
}

// T100: the village quest state (live object; main.js changes it with logic/quests.js and calls saveVillageQuests).
export function getVillageQuests(p) {
  if (!p.villageQuests) p.villageQuests = validateQuests(null);
  return p.villageQuests;
}
export function saveVillageQuests(p) {
  save(p);
}
export function resetVillageQuests(p) {
  p.villageQuests = validateQuests(null);
  save(p);
}

// ---- T135: Dessert Town (the spoke keys and the hub's first-visit story flag) ----
// Saved as dessert: { keys: [bool x 5], introSeen } (only once something is set). keys[n - 1] = the key of spoke n (spoke 5 has none yet).
// T137e: + done: [bool x 5], spoke n was left through its end gate at least once (the hub gate glows). A found key counts as done (old saves).
// T145: + riverClean: the hub's chocolate river is clean again (false = polluted: green mist + a purple / green swirl tint; the default).
// Nothing in the game sets it yet but the dev panel (the boss fight will).
// T152: + story: the Dessert Town story step (DESSERT_STORY_MAX = 4; see below). introSeen is kept in step with it (introSeen = story >= 1).
// T154: + step 5 (DESSERT_STORY_MAX = 5): the balloon scene after all 5 spokes; old saves keep their T152 mapping (at most step 4).
// T156: + skyDone: the balloon flight (candy-sky) reached the castle's landing dock at least once (for the castle stage later; only when true).
// T161: + castleDoor: the castle's keyhole door was opened with the 5 keys (it stays open on later visits; only when true).
// T163: + castleArrived (the arrival scene at the castle dock was seen: Puppupping's ribbon ties the balloon), castleDone (the Magic Show was
// won: the friendly Puppupping, the clean cauldron, the residents' thank-you talks), castleHome (the "river clean" banner was shown in the hub
// after the castle was done: once). Each saved only when true.
const CASTLE_FLAGS = ["castleArrived", "castleDone", "castleHome"];
function validDessert(d) {
  const keys = Array.from({ length: DESSERT_KEYS }, (_, i) => !!d && Array.isArray(d.keys) && d.keys[i] === true);
  const done = Array.from({ length: DESSERT_KEYS }, (_, i) => keys[i] || (!!d && Array.isArray(d.done) && d.done[i] === true));
  const old = { keys, done, introSeen: !!d && d.introSeen === true };
  const story = !!d && Number.isInteger(d.story) && d.story >= 0 && d.story <= DESSERT_STORY_MAX ? d.story : legacyStory(old);
  const out = { keys, done, introSeen: story >= 1, riverClean: !!d && d.riverClean === true, story, skyDone: !!d && d.skyDone === true, castleDoor: !!d && d.castleDoor === true };
  for (const k of CASTLE_FLAGS) out[k] = !!d && d[k] === true; // T163
  return out;
}
// T152: the step an old save (no `story` field) loads as: intro not seen = 0; intro seen = 1 (the baker is next), or 4 (the whole chain done)
// when a key was found or a spoke was finished, so a player who already played is not sent back through the scenes.
function legacyStory(d) {
  if (!d.introSeen) return 0;
  return d.keys.some(Boolean) || d.done.some(Boolean) ? DESSERT_CHAIN_DONE : 1; // (T154: 4, never the balloon step: its scene plays first)
}
function dessertOf(p) {
  if (!p.dessert || !Array.isArray(p.dessert.keys) || p.dessert.keys.length !== DESSERT_KEYS || !Array.isArray(p.dessert.done) || p.dessert.done.length !== DESSERT_KEYS || !Number.isInteger(p.dessert.story)) p.dessert = validDessert(p.dessert);
  return p.dessert;
}
/** T137e: the 5 "spoke completed" flags (a copy; a found key counts as done). */
export function getDessertDone(p) {
  const d = dessertOf(p);
  return d.done.map((v, i) => v || d.keys[i]);
}
/** T137e: records spoke n (1..5) as completed and saves. Returns true when it is new (false: already done, a key already found, or a bad n). */
export function markSpokeDone(p, n) {
  if (!Number.isInteger(n) || n < 1 || n > DESSERT_KEYS) return false;
  const d = dessertOf(p);
  if (d.done[n - 1] || d.keys[n - 1]) return false;
  d.done[n - 1] = true;
  save(p);
  return true;
}
/** T137e dev tool: all spokes done (true) or none (false: the keys go too, since a key counts as done). */
export function setAllSpokesDone(p, on) {
  const d = dessertOf(p);
  for (let i = 0; i < DESSERT_KEYS; i++) { d.done[i] = !!on; if (!on) d.keys[i] = false; }
  save(p);
}
/** The 5 key flags (a copy). */
export function getDessertKeys(p) {
  return dessertOf(p).keys.slice();
}
/** Records key n (1..5) and saves. Returns true when it is new (false: already found, or a bad n). */
export function collectKey(p, n) {
  if (!Number.isInteger(n) || n < 1 || n > DESSERT_KEYS) return false;
  const d = dessertOf(p);
  if (d.keys[n - 1]) return false;
  d.keys[n - 1] = true;
  save(p);
  return true;
}
/** Has the hub's intro story been seen (it plays on the first visit only)? */
export function dessertIntroSeen(p) {
  return dessertOf(p).introSeen;
}
export function markDessertIntroSeen(p) { // T152: = story step 1 (never lowers a later step)
  const d = dessertOf(p);
  if (d.story >= 1) return;
  d.story = 1;
  d.introSeen = true;
  save(p);
}
/** T145: is the hub's chocolate river clean (true) or still polluted (false, the default)? */
export function getDessertRiverClean(p) {
  return dessertOf(p).riverClean === true;
}
/** T145: sets the river clean (true) or polluted (false) and saves. Returns the new value. */
export function setDessertRiverClean(p, on) {
  const d = dessertOf(p);
  d.riverClean = on === true;
  save(p);
  return d.riverClean;
}
/** T156: has the balloon flight reached the castle's landing dock (stage candy-sky finished)? */
export function getSkyDone(p) {
  return dessertOf(p).skyDone === true;
}
/** T156: records the balloon flight as finished (or not: the dev / a fresh start) and saves. Returns the new value. */
export function setSkyDone(p, on = true) {
  const d = dessertOf(p);
  d.skyDone = on === true;
  save(p);
  return d.skyDone;
}
/** T161: has the castle's keyhole door been opened (the 5 keys are in; it stays open)? */
export function getCastleDoor(p) {
  return dessertOf(p).castleDoor === true;
}
/** T161: records the castle door as opened (or shut again: the dev buttons, a fresh start) and saves. Returns the new value. */
export function setCastleDoor(p, on = true) {
  const d = dessertOf(p);
  d.castleDoor = on === true;
  save(p);
  return d.castleDoor;
}
/** T163: the castle's saved flags: "castleArrived" | "castleDone" | "castleHome" (see validDessert). */
export function getCastleFlag(p, name) {
  return CASTLE_FLAGS.includes(name) && dessertOf(p)[name] === true;
}
/** T163: sets one castle flag (true / false) and saves. Returns the new value (false for an unknown name). */
export function setCastleFlag(p, name, on = true) {
  if (!CASTLE_FLAGS.includes(name)) return false;
  const d = dessertOf(p);
  d[name] = on === true;
  save(p);
  return d[name];
}
/** T147: Dessert Town from scratch (the Stages panel's big Dessert Town button): no spoke done, no keys, the intro story again, the river
 *  polluted, the sky flight not done (T156), the castle door shut (T161), and a saved checkpoint in Dessert Town (the hub, a spoke or the sky flight) forgotten. Other stages, unlocks, quests and every best gem count
 *  are kept. Saves; returns true when there was Dessert Town progress to clear. */
export function resetDessert(p) {
  const d = dessertOf(p);
  const cpHere = !!p.checkpoint && (p.checkpoint.stage === "candy" || SUBSTAGES.includes(p.checkpoint.stage) || FLIGHTS.includes(p.checkpoint.stage) || CASTLES.includes(p.checkpoint.stage)); // T156: + the sky flight; T161: + the castle
  const had = cpHere || d.keys.some(Boolean) || d.done.some(Boolean) || d.introSeen || d.riverClean === true || d.skyDone === true || d.castleDoor === true || CASTLE_FLAGS.some((k) => d[k] === true); // (T163: + the castle flags)
  p.dessert = validDessert(null);
  if (cpHere) p.checkpoint = null;
  save(p);
  return had;
}
/** Owner 2026-12-31 (Stages panel "Hub - 5 spokes cleared"): Dessert Town as if all 5 spokes were just finished: a fresh Dessert Town save
 *  (resetDessert: river polluted, no sky / castle progress, no saved checkpoint here), then all 5 keys + spokes done and the story at step 4
 *  (the intro and the baker / guard / elder scenes seen), so the gold star is over the elder and her talk plays the balloon scene (-> step 5). */
export function setDessertSpokesCleared(p) {
  resetDessert(p);
  const d = dessertOf(p);
  for (let i = 0; i < DESSERT_KEYS; i++) { d.keys[i] = true; d.done[i] = true; }
  d.story = DESSERT_CHAIN_DONE;
  d.introSeen = true;
  save(p);
}

// ---- T152: the Dessert Town story chain ----
// The owner's 7 intro pictures are split over 4 scenes: picture 01 on the first hub visit (candy-intro, step 0 -> 1), 02-03 when Mikoy talks
// to the Gingerbread Baker (step 1 -> 2), 04-05 when she talks to guard-3 at the top of the drawbridge (2 -> 3), 06-07 when she talks to the
// Wafer Elder (3 -> 4). Steps 0-3: the residents do not know her yet; step 4: everyone knows Super Koy.
// T154: step 5: once all 5 spokes are done (getDessertDone), the elder (the star is back over her at step 4) plays candy-story-balloon: she
// thanks Super Koy for the 5 candy keys and shows the giant balloon that can fly up to Magic Puppupping's flying castle (4 -> 5). From step 5
// the balloon stands on Tier 3 (dessertBalloonShown; main.js applyBalloon) and the elder's talk is candy-elder-step5.
export const DESSERT_STORY_MAX = 5;
const DESSERT_CHAIN_DONE = 4; // the T152 chain's last step (old saves load at most this)
/** The talk scenes in order: at `step`, talking to the resident `npc` plays `script` (full-screen pictures) and then sets `next`. */
export const DESSERT_SCENES = [
  { step: 1, npc: "baker", script: "candy-story-baker", next: 2 },
  { step: 2, npc: "guard-3", script: "candy-story-guard", next: 3 },
  { step: 3, npc: "elder", script: "candy-story-elder", next: 4 },
  { step: 4, npc: "elder", script: "candy-story-balloon", next: 5, allSpokes: true }, // T154: only once all 5 spokes are done
];
const allDone = (done) => Array.isArray(done) && done.length >= DESSERT_KEYS && done.slice(0, DESSERT_KEYS).every(Boolean);
/** T154: the scene waiting at this step (with `done` = getDessertDone: a scene that needs all 5 spokes waits for them), or undefined. */
const sceneAt = (step, done) => DESSERT_SCENES.find((x) => x.step === step && (!x.allSpokes || allDone(done)));
/** T154: is the giant balloon on Tier 3 at this story step (5: after the elder's balloon scene)? */
export function dessertBalloonShown(step) {
  return Number.isInteger(step) && step >= 5;
}
/** Step 4: residents next to (or talking about) one spoke say a "-done" line once that spoke is finished (resident id -> spoke n). */
export const DESSERT_SPOKE_TALK = { "messenger-1": 1, "guard-2": 2, "guard-4": 3, "messenger-2": 4, "guard-5": 5 };
/** The saved story step 0..5. */
export function getDessertStory(p) {
  return dessertOf(p).story;
}
/** Sets the story step (0..5; clamped, whole numbers only) and saves; introSeen follows (step >= 1). Returns the new step. */
export function setDessertStory(p, n) {
  const d = dessertOf(p);
  const v = Math.max(0, Math.min(DESSERT_STORY_MAX, Math.round(Number(n) || 0)));
  d.story = v;
  d.introSeen = v >= 1;
  save(p);
  return v;
}
/** The resident id whose talk plays the next scene at this step (the one with the gold star), or null (step 0: the intro first; step 4: the
 *  spokes first (T154: with `done` all true the elder again); step 5: done). */
export function dessertStoryNpc(step, done = null) {
  const s = sceneAt(step, done);
  return s ? s.npc : null;
}
/** What talking to resident `id` (its own script `script`, e.g. "candy-baker") does at story `step`:
 *  { kind: "scene", script, next } for the scene this step waits for, else { kind: "normal", script } with the step's talk file:
 *  steps 0-3 `<script>-step<1..3>` (step 0 uses step 1's file: nobody knows her yet), step 4 `<script>` (she is Super Koy), or `<script>-done`
 *  for the residents of DESSERT_SPOKE_TALK whose spoke is finished (`done` = getDessertDone). A missing file falls back to `<script>` in main.js.
 *  T154: step 4 with all 5 spokes done: the elder plays the balloon scene (-> 5); step 5: the elder's `<script>-step5` (the balloon), everyone
 *  else as at step 4.
 *  T163: castleDone (the Magic Show won): every normal talk is `<script>-thanks` (a thank-you line), with `fallback` = the talk it would be
 *  otherwise (main.js plays that one when the -thanks file is missing). */
/** T163: a talk route once the castle is done (castleDone): a normal talk becomes `<script>-thanks` with `fallback` = the talk it was; a scene
 *  stays a scene. */
export function thanksRoute(route, script, castleDone) {
  if (castleDone !== true || !route || route.kind !== "normal") return route;
  return { kind: "normal", script: `${script}-thanks`, fallback: route.script };
}
export function dessertTalkRoute(step, id, script, done = null, castleDone = false) {
  const s = sceneAt(step, done);
  if (s && s.npc === id) return { kind: "scene", script: s.script, next: s.next };
  if (castleDone === true) return thanksRoute(dessertTalkRoute(step, id, script, done, false), script, true); // T163
  if (step < DESSERT_CHAIN_DONE) return { kind: "normal", script: `${script}-step${Math.max(1, step)}` };
  if (step >= 5 && id === "elder") return { kind: "normal", script: `${script}-step5` };
  const n = DESSERT_SPOKE_TALK[id];
  if (n && Array.isArray(done) && done[n - 1]) return { kind: "normal", script: `${script}-done` };
  return { kind: "normal", script };
}
