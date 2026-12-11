// T100: the village quests (pure: no Babylon, no DOM). The Village Elder gives Mikha four tasks; when all four helpers are thanked the
// elder opens the north gate. State shape (saved in the progress save as `villageQuests`):
//   { stage: "notStarted" | "questsActive" | "allDone" | "gateOpen",
//     quests: { wood|fish|maths|cook: { state: "locked" | "offered" | "active" | "done" | "thanked", count } } }
// locked = the elder has not given the tasks yet; offered = the task is open but the giver has not explained it; active = explained,
// the activity can run (T101-T104 add to `count`); done = counter full (T126: the giver's thanks play at once, stepQuest; an old save
// stuck in done is thanked by talking to the giver); thanked = the giver said thanks.
export const QUEST_IDS = ["wood", "fish", "maths", "cook"];
export const QUEST_DEFS = {
  wood:  { name: "Kayu",   icon: "\u{1FAB5}", goal: 5, giver: { type: "adult_man", copy: 1 } },
  fish:  { name: "Ikan",   icon: "\u{1F41F}", goal: 3, giver: { type: "elder_woman", copy: 1 } },
  maths: { name: "Hitung", icon: "\u{1F522}", goal: 5, giver: { type: "child", copy: 1 } },
  cook:  { name: "Masak",  icon: "\u{1F372}", goal: 3, giver: { type: "adult_woman", copy: 1 } },
};
export const ELDER = { type: "elder_man", copy: 1 };
export const QUEST_STATES = ["locked", "offered", "active", "done", "thanked"];
export const QUEST_STAGES = ["notStarted", "questsActive", "allDone", "gateOpen"];

// T105: v 2 = the cook counter counts memory ROUNDS (goal 3); a save without v counted pairs (0..6): 6 pairs -> 1 round, fewer -> 0.
export const SAVE_VERSION = 2;
export function createQuests() {
  return { v: SAVE_VERSION, stage: "notStarted", quests: Object.fromEntries(QUEST_IDS.map((id) => [id, { state: "locked", count: 0 }])) };
}

// Any value -> a consistent quest state (unknown / broken -> notStarted). Never throws; returns a new object.
export function validateQuests(raw) {
  const out = createQuests();
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !QUEST_STAGES.includes(raw.stage) || raw.stage === "notStarted") return out;
  const oldCook = raw.v !== SAVE_VERSION; // T105
  const src = raw.quests && typeof raw.quests === "object" ? raw.quests : {};
  for (const id of QUEST_IDS) {
    const q = src[id], goal = QUEST_DEFS[id].goal;
    let state = q && QUEST_STATES.includes(q.state) ? q.state : "offered";
    if (state === "locked") state = "offered"; // the stage is running: nothing is locked any more
    let count = q && Number.isInteger(q.count) ? Math.max(0, Math.min(id === "cook" && oldCook ? 6 : goal, q.count)) : 0;
    if (oldCook && id === "cook" && state !== "done" && state !== "thanked") count = count >= 6 ? 1 : 0;
    if (state === "done" || state === "thanked") count = goal;
    else if (count >= goal) state = "done"; // a full counter is a finished task
    out.quests[id] = { state, count };
  }
  out.stage = raw.stage;
  const allThanked = QUEST_IDS.every((id) => out.quests[id].state === "thanked");
  if (!allThanked) out.stage = "questsActive";
  else if (out.stage === "questsActive") out.stage = "allDone";
  return out;
}

// The elder gave the tasks (first talk): the four quests open.
export function startQuests(q) {
  if (q.stage !== "notStarted") return false;
  q.stage = "questsActive";
  for (const id of QUEST_IDS) { q.quests[id].state = "offered"; q.quests[id].count = 0; }
  return true;
}
// The giver explained the task (offered -> active).
export function acceptQuest(q, id) {
  const e = q.quests[id];
  if (q.stage !== "questsActive" || !e || e.state !== "offered") return false;
  e.state = "active";
  return true;
}
// One step of an activity (T101-T104): only while the quest is active. Reaching the goal makes it done. Returns the new count.
export function addProgress(q, id, n = 1) {
  const e = q.quests[id];
  if (q.stage !== "questsActive" || !e || e.state !== "active" || !Number.isInteger(n) || n <= 0) return e ? e.count : 0;
  e.count = Math.min(QUEST_DEFS[id].goal, e.count + n);
  if (e.count >= QUEST_DEFS[id].goal) e.state = "done";
  return e.count;
}
// Dev / activity finished: the counter is full (from offered or active; done and thanked stay).
export function completeQuest(q, id) {
  const e = q.quests[id];
  if (q.stage !== "questsActive" || !e || e.state === "done" || e.state === "thanked") return false;
  e.count = QUEST_DEFS[id].goal;
  e.state = "done";
  return true;
}
// The giver said thanks (done -> thanked). All four thanked -> the stage is allDone (the elder opens the gate next).
export function thankQuest(q, id) {
  const e = q.quests[id];
  if (q.stage !== "questsActive" || !e || e.state !== "done") return false;
  e.state = "thanked";
  if (QUEST_IDS.every((k) => q.quests[k].state === "thanked")) q.stage = "allDone";
  return true;
}
export function openGate(q) {
  if (q.stage !== "allDone") return false;
  q.stage = "gateOpen";
  return true;
}
export const isGateOpen = (q) => q.stage === "gateOpen";

// The quest a villager gives (by NPC type and copy number), or null.
export function questOfGiver(type, copy = 1) {
  return QUEST_IDS.find((id) => QUEST_DEFS[id].giver.type === type && QUEST_DEFS[id].giver.copy === copy) || null;
}

// What a talk with this villager does. Returns { kind, script, quest?, after? }:
//   kind: "normal" (the T96/T97 lines) | "elder-first" | "elder-reminder" | "elder-done" | "giver-offer" | "giver-progress" | "giver-done"
//   script: the public/story id to play (without .txt); `after`: the state change to apply when the dialog is over
//   ("start" | "accept" | "thank" | "openGate" | null). `normal` uses the villager's own script (script null).
export function routeTalk(q, type, copy, normalScript = null) {
  const normal = { kind: "normal", script: normalScript, after: null };
  if (type === ELDER.type && copy === ELDER.copy) {
    if (q.stage === "notStarted") return { kind: "elder-first", script: "village-elder-quest", after: "start" };
    if (q.stage === "questsActive") return { kind: "elder-reminder", script: "village-elder_man-quest-progress", after: null };
    if (q.stage === "allDone") return { kind: "elder-done", script: "village-elder-done", after: "openGate" };
    return normal;
  }
  const id = questOfGiver(type, copy);
  if (!id || q.stage !== "questsActive") return normal;
  const e = q.quests[id], base = `village-${type}${copy === 1 ? "" : `-${copy}`}-quest`;
  if (e.state === "offered") return { kind: "giver-offer", script: `${base}-offer`, quest: id, after: "accept" };
  if (e.state === "active") return { kind: "giver-progress", script: `${base}-progress`, quest: id, after: null };
  if (e.state === "done") return { kind: "giver-done", script: `${base}-done`, quest: id, after: "thank" };
  return normal; // thanked: back to the everyday lines
}

// T126: the giver's closing talk for a finished quest (state "done"), in the routeTalk shape plus `giver` ({ type, copy }), or null.
export function thanksTalk(q, id) {
  const e = q && q.quests && q.quests[id];
  if (!e || q.stage !== "questsActive" || e.state !== "done") return null;
  const { type, copy } = QUEST_DEFS[id].giver;
  return { ...routeTalk(q, type, copy), giver: { type, copy } };
}
// T126: one activity step (addProgress) and what happens when it fills the counter: the giver's closing talk plays at once, without
// walking back (the game queues `thanks` and plays it as soon as no dialog / minigame overlay is open; the talk's after "thank" ticks it).
// Returns { count, filled, thanks }: filled = THIS step moved the quest from active to done; thanks = thanksTalk(q, id) then, else null.
// A quest that was already done (an old save) is not filled again: talking to the giver still thanks it (routeTalk "giver-done").
export function stepQuest(q, id, n = 1) {
  const e = q && q.quests && q.quests[id];
  const was = e ? e.state : null;
  const count = addProgress(q, id, n);
  const filled = was === "active" && e.state === "done";
  return { count, filled, thanks: filled ? thanksTalk(q, id) : null };
}

// The rows of the quest list: [{ id, name, icon, state, count, goal, done (tick), text }]. "Kayu 2/5", or "Kayu" with a tick when thanked.
export function questRows(q) {
  return QUEST_IDS.map((id) => {
    const d = QUEST_DEFS[id], e = q.quests[id], ticked = e.state === "thanked";
    const shown = e.state === "offered" ? 0 : e.count;
    return { id, name: d.name, icon: d.icon, state: e.state, count: e.count, goal: d.goal, done: ticked, text: ticked ? d.name : `${d.name} ${shown}/${d.goal}` };
  });
}
// The list shows after the elder's first talk (and stays when the gate is open, all ticked).
export const showsList = (q) => q.stage !== "notStarted";
