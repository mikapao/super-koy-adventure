import { el, UI_ROOT, createMenu } from "./util.js";
import { STAGE_INFO, SKY_FLIGHT, CASTLE_ENTRY } from "./title.js"; // (T156: + the sky flight row; T161: + the castle row)
import { SPOKES } from "../logic/dessertKeys.js"; // T135: a Go-to row per Dessert Town spoke (Start, its checkpoints, End zone)

// T66: the ?dev test panel (testers only). Loaded with a dynamic import, and only when the URL has ?dev.
// opts: {
//   options: { skipStory, invincible, fps }   the live dev options object (the panel changes it in place)
//   onOptions()                               called after a toggle (main.js saves them)
//   loadInfo(stageId) -> Promise<{ checkpoints: n, wolf?, spawns? }>   rejects when the stage cannot be loaded (T128: wolf = it has the Ice Wolf arena; T133: spawns = hub spawn names)
//   onGo(stageId, { checkpoint?, endZone?, wolfRound?, spawn? }) -> false when busy (the panel then stays open)
//   onUnlockAll(), onReset(), getFps(), onClose()
//   onQuest(action) -> status text   (T100, village quests: action = "start" | "wood" | "fish" | "maths" | "cook" | "all" | "reset")
//   onSpokes(action) -> status text  (T137e: "done" | "reset"; T145: "riverPolluted" | "riverClean", the hub's chocolate river)
//   onDessertStory(step) -> status text  (T152: sets the saved Dessert Town story step 0..4; live in the hub; T154: + 5 = the balloon on Tier 3)
//   onCastle(action) -> status text  (T161: "shut" | "open", the castle's keyhole door; saved, live in the castle)
//   onCastleDone(on) -> status text  (T163: true = "Castle done" (the Magic Show won, the river clean), false = "Castle not done"; saved)
// }
// Returns { open(), close(), isOpen() }.
export function createDevPanel({ options, onOptions, loadInfo, onGo, onUnlockAll, onReset, getFps, onClose, onQuest = null, onSpokes = null, onDessertStory = null, onCastle = null, onCastleDone = null }) {
  const screen = el("div", "screen dev-panel");
  screen.style.display = "none";
  const box = el("div", "dev-box");
  box.append(el("h2", null, "Dev tools"));

  // ---- Go to ----
  const goSection = el("div", "dev-section");
  goSection.append(el("h3", null, "Go to"));
  const goButtons = []; // every Go-to button, in order (for keyboard / gamepad focus)
  const goList = STAGE_INFO.flatMap((s) => (s.id === "candy" ? [s, ...SPOKES.map((k) => ({ id: k.id, emoji: "🗝️", name: `S${k.n} ${k.name}` })), { id: SKY_FLIGHT.id, emoji: "🎈", name: SKY_FLIGHT.name }, { id: CASTLE_ENTRY.id, emoji: "🏰", name: CASTLE_ENTRY.name }] : [s])); // T161: + the castle (Start, CP1-2, End zone); T135: the hub row keeps its gate buttons (back to any hub gate); T156: + the sky flight (Start, CP1-3, End zone)
  const rows = goList.map((s) => {
    const row = el("div", "dev-row");
    const label = el("span", "dev-label", `${s.emoji} ${s.name}`);
    const btns = el("span", "dev-btns");
    row.append(label, btns);
    goSection.append(row);
    return { id: s.id, btns, buttons: [] };
  });
  function go(id, spec) {
    if (onGo(id, spec) === false) return;
    hide();
  }
  function addGo(row, text, spec) {
    const b = el("button", "btn gold dev-go", text);
    b.addEventListener("click", () => go(row.id, spec));
    row.btns.append(b);
    row.buttons.push(b);
    return b;
  }
  function fillRows() {
    for (const row of rows) {
      row.btns.textContent = "";
      row.buttons = [];
      const wait = el("span", "dev-msg", "loading...");
      row.btns.append(wait);
      let p;
      try { p = Promise.resolve(loadInfo(row.id)); } catch (e) { p = Promise.reject(e); }
      p.then((info) => {
        row.btns.textContent = "";
        row.buttons = [];
        addGo(row, "Start", { checkpoint: -1 });
        for (let i = 0; i < info.checkpoints; i++) addGo(row, `CP${i + 1}`, { checkpoint: i });
        if (info.spawns) { for (const sp of info.spawns) if (sp !== "portal") addGo(row, sp, { spawn: sp }); } // T133: the hub's spawn spots (Start = the portal)
        else addGo(row, "End zone", { endZone: true });
        if (info.wolf && info.checkpoints) { // T128: the Ice Wolf trial: its arena checkpoint, and straight into the lamp rounds (T130; no boss story)
          const at = info.checkpoints - 1;
          addGo(row, "Wolf arena", { checkpoint: at });
          addGo(row, "Wolf round 3", { checkpoint: at, wolfRound: 3 });
          addGo(row, "Wolf round 4", { checkpoint: at, wolfRound: 4 });
        }
        menu.open();
      }).catch(() => {
        row.btns.textContent = "";
        row.buttons = [];
        row.btns.append(el("span", "dev-msg", "Not built yet - cannot load this stage"));
      });
    }
  }

  // ---- Toggles ----
  const toggles = el("div", "dev-section dev-toggles");
  const toggleBtns = [];
  function addToggle(key, text, after) {
    const b = el("button", "btn gold dev-toggle");
    const show = () => { b.textContent = `${text}: ${options[key] ? "On" : "Off"}`; b.classList.toggle("on", !!options[key]); };
    b.addEventListener("click", () => { options[key] = !options[key]; show(); if (after) after(); onOptions(); });
    show();
    toggles.append(b);
    toggleBtns.push({ b, show });
    return b;
  }
  const skip = addToggle("skipStory", "Skip story");
  const hurt = addToggle("invincible", "Can't get hurt");
  const fps = addToggle("fps", "Show fps", () => applyFps());

  // ---- Actions ----
  const actions = el("div", "dev-section");
  const unlock = el("button", "btn gold dev-action", "Unlock all stages");
  const unlockMsg = el("span", "dev-msg", "");
  unlock.addEventListener("click", () => { onUnlockAll(); unlockMsg.textContent = "All stages unlocked"; });
  const reset = el("button", "btn gold dev-action", "Reset save");
  const confirmRow = el("span", "dev-confirm");
  confirmRow.style.display = "none";
  const confirmText = el("span", "dev-msg", "Clear progress, checkpoint and settings?");
  const yes = el("button", "btn gold dev-action", "Yes, reset");
  const no = el("button", "btn gold dev-action", "Cancel");
  confirmRow.append(confirmText, yes, no);
  let confirming = false;
  const setConfirm = (on) => { confirming = on; confirmRow.style.display = on ? "inline-flex" : "none"; reset.style.display = on ? "none" : ""; menu.open(); };
  reset.addEventListener("click", () => setConfirm(true));
  no.addEventListener("click", () => setConfirm(false));
  yes.addEventListener("click", () => onReset());
  const close = el("button", "btn gold dev-action dev-close", "Close");
  close.addEventListener("click", () => closePanel());
  const line1 = el("div", "dev-line");
  line1.append(unlock, unlockMsg);
  const line2 = el("div", "dev-line");
  line2.append(reset, confirmRow);
  actions.append(line1, line2);

  // ---- T100: village quests ----
  const questSection = el("div", "dev-section");
  const questBtns = [];
  const questMsg = el("div", "dev-msg", "");
  if (onQuest) {
    questSection.append(el("h3", null, "Village quests"));
    const line = el("div", "dev-line");
    for (const [action, text] of [["start", "Quest: start"], ["wood", "complete wood"], ["fish", "fish"], ["maths", "maths"], ["cook", "cook"], ["all", "all"], ["reset", "reset"]]) {
      const b = el("button", "btn gold dev-action", text);
      b.dataset.quest = action;
      b.addEventListener("click", () => { questMsg.textContent = onQuest(action) || ""; });
      line.append(b);
      questBtns.push(b);
    }
    questSection.append(line, questMsg);
  }

  // ---- T137e: Dessert Town spokes done (the glowing hub gates) ----
  const spokeSection = el("div", "dev-section");
  const spokeBtns = [];
  const spokeMsg = el("div", "dev-msg", "");
  if (onSpokes) {
    spokeSection.append(el("h3", null, "Dessert spokes"));
    const line = el("div", "dev-line");
    for (const [action, text] of [["done", "All spokes done"], ["reset", "Spokes reset"], ["riverPolluted", "River polluted"], ["riverClean", "River clean"]]) { // T145: the hub river (saved; applied live in the hub)
      const b = el("button", "btn gold dev-action", text);
      b.dataset.spokes = action;
      b.addEventListener("click", () => { spokeMsg.textContent = onSpokes(action) || ""; });
      line.append(b);
      spokeBtns.push(b);
    }
    spokeSection.append(line, spokeMsg);
  }

  // ---- T152: Dessert Town story step (0 not arrived, 1 intro seen, 2 baker scene done, 3 guard scene done, 4 elder scene done; T154: 5 the
  // balloon scene done, the balloon stands on Tier 3) ----
  const storySection = el("div", "dev-section");
  const storyBtns = [];
  const storyMsg = el("div", "dev-msg", "");
  if (onDessertStory) {
    storySection.append(el("h3", null, "Dessert story"));
    const line = el("div", "dev-line");
    for (let n = 0; n <= 5; n++) {
      const b = el("button", "btn gold dev-action", `Step ${n}`);
      b.dataset.story = String(n);
      b.addEventListener("click", () => { storyMsg.textContent = onDessertStory(n) || ""; });
      line.append(b);
      storyBtns.push(b);
    }
    storySection.append(line, storyMsg);
  }

  // ---- T161: the castle's keyhole door (saved; live in the castle) ----
  const castleSection = el("div", "dev-section");
  const castleBtns = [];
  const castleMsg = el("div", "dev-msg", "");
  if (onCastle) {
    castleSection.append(el("h3", null, "Castle"));
    const line = el("div", "dev-line");
    for (const [action, text] of [["shut", "Castle door shut"], ["open", "Castle door open"]]) {
      const b = el("button", "btn gold dev-action", text);
      b.dataset.castle = action;
      b.addEventListener("click", () => { castleMsg.textContent = onCastle(action) || ""; });
      line.append(b);
      castleBtns.push(b);
    }
    castleSection.append(line);
    if (onCastleDone) { // T163: the Magic Show won / not yet (saved; the castle shows it on its next load)
      const line2 = el("div", "dev-line");
      for (const [on, text] of [[true, "Castle done"], [false, "Castle not done"]]) {
        const b = el("button", "btn gold dev-action", text);
        b.dataset.castleDone = on ? "1" : "0";
        b.addEventListener("click", () => { castleMsg.textContent = onCastleDone(on) || ""; });
        line2.append(b);
        castleBtns.push(b);
      }
      castleSection.append(line2);
    }
    castleSection.append(castleMsg);
  }

  box.append(goSection, ...(onQuest ? [questSection] : []), ...(onSpokes ? [spokeSection] : []), ...(onDessertStory ? [storySection] : []), ...(onCastle ? [castleSection] : []), toggles, actions, close);
  // Always-visible close button in the screen's top-right corner (the box scrolls on phones, so "Close" can be off screen).
  const closeX = el("button", "btn gold dev-close-x", "✕");
  closeX.setAttribute("aria-label", "Close dev tools");
  closeX.addEventListener("click", () => closePanel());
  screen.append(box, closeX);
  UI_ROOT().append(screen);

  // ---- fps overlay (same idea as ?stats, switchable here) ----
  let fpsEl = null, fpsTimer = 0;
  function applyFps() {
    if (options.fps && !fpsEl) {
      fpsEl = document.createElement("div");
      fpsEl.style.cssText = "position:fixed;bottom:4px;left:4px;z-index:60;padding:4px 8px;background:rgba(0,0,0,.6);color:#fff;font:14px/1.3 monospace;border-radius:4px;pointer-events:none";
      document.body.appendChild(fpsEl);
      fpsTimer = setInterval(() => { fpsEl.textContent = `fps ${Math.round(getFps())}`; }, 500);
    } else if (!options.fps && fpsEl) {
      clearInterval(fpsTimer);
      fpsEl.remove();
      fpsEl = null;
    }
  }
  applyFps();

  const menu = createMenu(
    screen,
    () => [...rows.flatMap((r) => r.buttons), ...questBtns, ...spokeBtns, ...storyBtns, ...castleBtns, ...toggleBtns.map((t) => t.b), unlock, ...(confirming ? [yes, no] : [reset]), close],
    () => { if (confirming) setConfirm(false); else closePanel(); },
  );

  let opened = false;
  function open() {
    opened = true;
    toggleBtns.forEach((t) => t.show());
    unlockMsg.textContent = "";
    setConfirm(false);
    screen.style.display = "flex";
    fillRows();
    menu.open();
  }
  function hide() {
    opened = false;
    screen.style.display = "none";
    menu.close();
  }
  function closePanel() { hide(); onClose(); }

  return { open, close: closePanel, isOpen: () => opened };
}
