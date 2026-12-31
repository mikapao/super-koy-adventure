import { el, UI_ROOT, createMenu } from "./util.js";
import { SPOKES, spokeOf } from "../logic/dessertKeys.js"; // T135: the Dessert Town spokes

// T156: the balloon sky zone of Dessert Town (stage file candy-sky.json, kind "flight"): listed under Dessert Town, its checkpoints saved for Continue.
export const SKY_FLIGHT = { id: "candy-sky", name: "Sky flight" };
// T161: Magic Puppupping's castle (stage file candy-castle.json): listed under Dessert Town after the sky flight, its checkpoints saved for Continue.
export const CASTLE_ENTRY = { id: "candy-castle", name: "Castle" };

export const STAGE_INFO = [
  { id: "forest", name: "Magical Forest", emoji: "🌲" },
  { id: "snow", name: "Snow Mountain", emoji: "⛄" },
  { id: "candy", name: "Dessert Town", emoji: "🍭" }, // T133: the id stays candy
];

// T148: what the Stages panel's dropdown lists, grouped by stage, only the unlocked stages (pure: no DOM, tested in
// tests/stages-dropdown.test.mjs). counts = { stageId: checkpoint count } (missing = 0, still loading).
//   Magical Forest: Start, Checkpoint 1..n
//   Snow Mountain:  Village, then (only once the real snow map is ready, T98) Start, Checkpoint 1..n
//   Dessert Town:   "Dessert Town - start fresh" (T147 onPlayFresh), Hub, the 5 spokes by name (each from its start), "Sky flight" (T156: the
//                   balloon zone candy-sky from its start, with the instructions), "Castle" (T161: candy-castle from its dock); no checkpoints
//                   Owner 2026-12-31: "Hub - 5 spokes cleared" last (kind "spokes", onPlaySpokesDone: all 5 spokes done, story at the elder's
//                   balloon talk)
// Entry: { value, label, kind: "play" | "at" | "fresh" | "spokes", stage, index? } (kind "at" = onPlayAt(stage, index)).
export function stageEntries({ isUnlocked, hasSnowMap = () => false, counts = {} }) {
  const play = (stage, label) => ({ value: `play:${stage}`, label, kind: "play", stage });
  const groups = [];
  for (const s of STAGE_INFO) {
    if (!isUnlocked(s.id)) continue;
    const entries = [];
    const startAndCps = (id) => {
      entries.push(play(id, "Start"));
      for (let i = 0; i < (counts[id] || 0); i++) entries.push({ value: `at:${id}:${i}`, label: `Checkpoint ${i + 1}`, kind: "at", stage: id, index: i });
    };
    if (s.id === "candy") {
      entries.push({ value: "fresh:candy", label: "Dessert Town - start fresh", kind: "fresh", stage: "candy" });
      entries.push(play("candy", "Hub"));
      for (const sp of SPOKES) entries.push(play(sp.id, sp.name));
      entries.push(play(SKY_FLIGHT.id, SKY_FLIGHT.name)); // T156
      entries.push(play(CASTLE_ENTRY.id, CASTLE_ENTRY.name)); // T161
      entries.push({ value: "spokes:candy", label: "Hub - 5 spokes cleared", kind: "spokes", stage: "candy" }); // owner 2026-12-31: only the elder's balloon talk left
    } else if (s.id === "snow") {
      entries.push(play("village", "Village"));
      if (hasSnowMap()) startAndCps("snow");
    } else startAndCps(s.id);
    groups.push({ id: s.id, name: s.name, emoji: s.emoji, entries });
  }
  return groups;
}
// The dropdown's default entry (value): the saved Continue place's stage (a spoke -> that spoke, the hub -> Hub, the village ->
// Village, else that stage's Start), else the first entry of the newest unlocked stage. Dessert Town defaults to Hub, never to the
// fresh start (Play on the default must not wipe progress; for a new player Hub is the same first visit with the intro).
export function defaultEntry(groups, cont = null) {
  const has = (v) => groups.some((g) => g.entries.some((e) => e.value === v));
  const firstOf = (g) => (g.entries.find((e) => e.kind !== "fresh") || g.entries[0] || {}).value || null;
  if (cont && cont.stage) {
    if (has(`play:${cont.stage}`)) return `play:${cont.stage}`;
    const g = groups.find((x) => x.id === cont.stage || (x.id === "candy" && (spokeOf(cont.stage) || cont.stage === SKY_FLIGHT.id || cont.stage === CASTLE_ENTRY.id)));
    if (g) return firstOf(g);
  }
  return groups.length ? firstOf(groups[groups.length - 1]) : null;
}

// Title screen (T57): full-screen key art with a gold Start button and a Stages button in the bottom-right corner.
// opts: { isUnlocked(id), onPlay(stageId), base, getContinue(), onContinue(), onDev() }. Start plays the furthest unlocked stage.
// T148: Stages opens a small gold panel with two dropdowns, Stage and Where (stageEntries above), a Play button and Back. Play calls onPlay(stageId)
// (a stage / Village / Hub / spoke start), onPlayAt(stageId, index0) (a checkpoint, T79) or onPlayFresh(stageId) (T147: Dessert Town
// from scratch; main.js resets its progress first; without onPlayFresh it calls onPlay). getCheckpointCount(id) -> Promise<number>.
// Keyboard / gamepad: the dropdown, Play and Back take focus in turn (createMenu); up / down on the dropdown change the entry.
// T66: getContinue() returns the saved checkpoint { stage, index } or null; when there is one a big gold Continue button
// (with a small place line) shows above Start. onDev (only given on ?dev) adds a small gold Dev button top-right.
export function createTitle({ isUnlocked, onPlay, onPlayAt = () => {}, onPlayFresh = null, onPlaySpokesDone = null, getCheckpointCount = async () => 0, base = "/", getContinue = () => null, onContinue = () => {}, onDev = null, hasSnowMap = () => false }) {
  const screen = el("div", "screen title");
  const art = el("img", "keyart");
  art.alt = "";
  art.draggable = false;
  const artReady = new Promise((resolve) => {
    art.addEventListener("load", resolve);
    art.addEventListener("error", resolve);
    setTimeout(resolve, 3000); // a slow or missing image must not hold the game back
  });
  art.src = `${base}keyarts/title-screen-1920.jpg`;
  screen.append(art);

  const main = el("div", "title-main");
  const cont = el("button", "btn gold big", "Continue");
  const contLine = el("p", "continue-line");
  const contWrap = el("div", "continue-wrap");
  contWrap.append(cont, contLine);
  contWrap.style.display = "none";
  cont.addEventListener("click", () => onContinue());
  let hasContinue = false;
  const start = el("button", "btn gold big", "Start");
  start.addEventListener("click", () => {
    const open = STAGE_INFO.filter((s) => isUnlocked(s.id));
    onPlay(open[open.length - 1].id);
  });
  const stagesBtn = el("button", "btn gold", "Stages");
  main.append(contWrap, start, stagesBtn);

  // T148b: the Stages panel = two dropdowns (native <select>s: the phone opens its own picker) + Play + Back.
  // "Stage" lists every unlocked stage; "Where" lists the chosen stage's entries only (stageEntries). Changing Stage refills Where.
  const panel = el("div", "stage-panel");
  panel.style.display = "none";
  const mkPick = (labelText, aria) => {
    const sel = el("select", "stage-select");
    sel.setAttribute("aria-label", aria);
    const wrap = el("div", "stage-select-wrap");
    wrap.append(sel, el("span", "stage-select-arrow", "\u25BC"));
    const row = el("div", "stage-field");
    row.append(el("span", "stage-label", labelText), wrap);
    return { sel, row };
  };
  const stageP = mkPick("Stage", "Stage");
  const whereP = mkPick("Where", "Where to play");
  const stagePick = stageP.sel, pick = whereP.sel;
  const playBtn = el("button", "btn gold play", "Play");
  const back = el("button", "btn gold back", "Back");
  const btnRow = el("div", "stage-panel-buttons");
  btnRow.append(playBtn, back);
  panel.append(stageP.row, whereP.row, btnRow);
  const counts = {}; // stage id -> checkpoint count (filled once, async: from the stage data)
  let groups = [];
  let chosen = null; // the last entry picked (kept while the game runs)
  const entryOf = (value) => { for (const g of groups) for (const e of g.entries) if (e.value === value) return { g, e }; return null; };
  const firstOf = (g) => (g.entries.find((e) => e.kind !== "fresh") || g.entries[0] || {}).value || null; // Dessert Town -> Hub
  // Refills Where with the entries of the stage chosen in Stage; `want` = the entry to select (else the stage's first non-fresh one).
  function fillWhere(want) {
    const g = groups.find((x) => x.id === stagePick.value);
    pick.replaceChildren(...(g ? g.entries : []).map((e) => { const o = el("option", null, e.label); o.value = e.value; return o; }));
    const v = want && g && g.entries.some((e) => e.value === want) ? want : g ? firstOf(g) : null;
    if (v) pick.value = v;
  }
  // (Re)builds both dropdowns from the unlocked stages; keeps the remembered choice when it is still listed, else the default.
  function fill() {
    groups = stageEntries({ isUnlocked, hasSnowMap, counts });
    stagePick.replaceChildren(...groups.map((g) => { const o = el("option", null, `${g.emoji} ${g.name}`); o.value = g.id; return o; }));
    const want = chosen && entryOf(chosen) ? chosen : defaultEntry(groups, getContinue());
    const f = want && entryOf(want);
    if (f) stagePick.value = f.g.id;
    fillWhere(f ? want : null);
  }
  // Checkpoint counts for the unlocked stages that list checkpoints (the forest, the real snow map); the dropdowns refill when they arrive.
  async function loadCounts() {
    const ids = groups.filter((g) => g.id !== "candy").map((g) => g.id).filter((id) => (id !== "snow" || hasSnowMap()) && counts[id] === undefined);
    if (!ids.length) return;
    await Promise.all(ids.map(async (id) => { try { counts[id] = await getCheckpointCount(id); } catch (e) { counts[id] = 0; } }));
    if (panelOpen) fill();
  }
  stagePick.addEventListener("change", () => { fillWhere(null); chosen = pick.value; });
  pick.addEventListener("change", () => { chosen = pick.value; });
  playBtn.addEventListener("click", () => {
    const f = entryOf(pick.value);
    if (!f) return;
    chosen = f.e.value;
    const e = f.e;
    if (e.kind === "at") onPlayAt(e.stage, e.index);
    else if (e.kind === "fresh" && onPlayFresh) onPlayFresh(e.stage); // T147
    else if (e.kind === "spokes" && onPlaySpokesDone) onPlaySpokesDone(e.stage); // owner 2026-12-31
    else onPlay(e.stage);
  });

  screen.append(main, panel);
  let devBtn = null;
  if (onDev) {
    devBtn = el("button", "btn gold dev-btn", "Dev");
    devBtn.addEventListener("click", () => onDev());
    screen.classList.add("has-dev");
    screen.append(devBtn);
  }
  screen.style.display = "none";
  UI_ROOT().append(screen);

  let panelOpen = false;
  const menu = createMenu(
    screen,
    () => (panelOpen ? [stagePick, pick, playBtn, back] : [...(hasContinue ? [cont] : []), start, stagesBtn, ...(devBtn ? [devBtn] : [])]),
    () => { if (panelOpen) setPanel(false); },
  );
  function setPanel(open) {
    panelOpen = open;
    panel.style.display = open ? "flex" : "none";
    main.style.display = open ? "none" : "flex";
    if (open) { fill(); loadCounts(); }
    menu.open(); // focus the first item of the visible group (the dropdown on the Stages panel)
  }
  stagesBtn.addEventListener("click", () => setPanel(true));
  back.addEventListener("click", () => setPanel(false));

  function refresh() {
    if (panelOpen) { fill(); loadCounts(); } // T148: e.g. the dev panel's Unlock all
    const c = getContinue();
    const spoke = c && (spokeOf(c.stage) || (c.stage === SKY_FLIGHT.id ? SKY_FLIGHT : c.stage === CASTLE_ENTRY.id ? CASTLE_ENTRY : null)); // T135: a Dessert Town spoke checkpoint (T156: or the sky flight's; T161: or the castle's)
    const place = c && (spoke ? STAGE_INFO.find((s) => s.id === "candy") : STAGE_INFO.find((s) => s.id === c.stage));
    hasContinue = !!place;
    contWrap.style.display = hasContinue ? "flex" : "none";
    start.classList.toggle("big", !hasContinue); // with Continue the big button is Continue; Start is a normal one
    if (hasContinue) contLine.textContent = spoke ? `${place.name} - ${spoke.name} - checkpoint ${c.index + 1}` : c.stage === "candy" ? place.name : `${place.name} - checkpoint ${c.index + 1}`; // T135: the hub has no checkpoints (Continue = the portal)
  }

  return {
    refresh,
    // The dev panel sits over the title: stop / resume the title's keyboard and gamepad focus meanwhile.
    setActive(on) { if (on) menu.open(); else menu.close(); },
    show(message) {
      refresh();
      screen.querySelector(".note")?.remove();
      if (message) screen.append(el("p", "note", message));
      panelOpen = false;
      panel.style.display = "none";
      main.style.display = "flex";
      screen.style.display = "block";
      menu.open();
    },
    hide() {
      screen.style.display = "none";
      menu.close();
    },
    // Resolves when the key art has loaded (or failed / timed out).
    ready: () => artReady,
  };
}
