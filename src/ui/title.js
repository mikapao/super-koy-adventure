import { el, UI_ROOT, createMenu } from "./util.js";
import { SPOKES, spokeOf } from "../logic/dessertKeys.js"; // T135: the Dessert Town spokes

export const STAGE_INFO = [
  { id: "forest", name: "Magical Forest", emoji: "🌲" },
  { id: "snow", name: "Snow Mountain", emoji: "⛄" },
  { id: "candy", name: "Dessert Town", emoji: "🍭" }, // T133: the id stays candy
];

// Title screen (T57): full-screen key art with a gold Start button and a Stages button in the bottom-right corner.
// Stages opens a small gold panel with the 3 stages (locked ones greyed) and Back.
// opts: { isUnlocked(id), onPlay(stageId), base, getContinue(), onContinue(), onDev() }. Start plays the furthest unlocked stage.
// T79: under each unlocked stage a row of buttons: Start (from the beginning) and 1..n (checkpoints; n from
// getCheckpointCount(id) -> Promise<number>); a checkpoint button calls onPlayAt(stageId, index0).
// T66: getContinue() returns the saved checkpoint { stage, index } or null; when there is one a big gold Continue button
// (with a small place line) shows above Start. onDev (only given on ?dev) adds a small gold Dev button top-right.
// T147: onPlayFresh(stageId) (optional) = the big Dessert Town stage button: Dessert Town from scratch (main.js resets its progress first);
// its Hub / Spoke / checkpoint buttons keep calling onPlay / onPlayAt (progress kept). Without it the big button calls onPlay as before.
export function createTitle({ isUnlocked, onPlay, onPlayAt = () => {}, onPlayFresh = null, getCheckpointCount = async () => 0, base = "/", getContinue = () => null, onContinue = () => {}, onDev = null, hasSnowMap = () => false }) {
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

  const panel = el("div", "stage-panel");
  panel.style.display = "none";
  const stageButtons = [];
  const rows = {}; // stage id -> { row, buttons: [] }
  for (const s of STAGE_INFO) {
    const group = el("div", "stage-group");
    const b = el("button", "btn gold stage");
    b.dataset.stage = s.id;
    b.append(el("span", "emoji", s.emoji), el("span", null, s.name));
    b.addEventListener("click", () => (s.id === "candy" && onPlayFresh ? onPlayFresh(s.id) : onPlay(s.id))); // T147
    stageButtons.push(b);
    const row = el("div", "cp-row");
    rows[s.id] = { row, buttons: [], filled: false };
    group.append(b, row);
    panel.append(group);
  }
  // Builds a stage's Start + checkpoint buttons once (async: the count comes from the stage data).
  // T98: Snow Mountain shows a gold "Village" button; Start + checkpoints only once the real snow map is ready.
  // T135: Dessert Town shows a "Hub" button, then "Spoke 1".."Spoke 5" each followed by that spoke's checkpoint buttons.
  async function fillRow(id) {
    const r = rows[id];
    if (id === "candy") { await fillDessertRow(r); return; }
    const full = id !== "snow" || hasSnowMap();
    if (r.filled && r.full === full) return;
    r.filled = true;
    r.full = full;
    for (const b of r.buttons) b.remove();
    r.buttons = [];
    if (id === "snow") {
      const v = el("button", "btn gold cp start village", "Village");
      v.dataset.stage = "village";
      v.addEventListener("click", () => onPlay("village"));
      r.buttons.push(v);
    }
    let n = 0;
    if (full) { try { n = await getCheckpointCount(id); } catch (e) { n = 0; } }
    if (!full) { r.row.append(...r.buttons); if (panelOpen) menu.open(); return; }
    const startB = el("button", "btn gold cp start", "Start");
    startB.dataset.stage = id;
    startB.addEventListener("click", () => onPlay(id));
    r.buttons.push(startB);
    for (let i = 0; i < n; i++) {
      const c = el("button", "btn gold cp", String(i + 1));
      c.dataset.stage = id;
      c.dataset.cp = String(i);
      c.addEventListener("click", () => onPlayAt(id, i));
      r.buttons.push(c);
    }
    r.row.append(...r.buttons);
    if (panelOpen) menu.open();
  }
  async function fillDessertRow(r) {
    if (r.filled) return;
    r.filled = true;
    const hubB = el("button", "btn gold cp start", "Hub");
    hubB.dataset.stage = "candy";
    hubB.addEventListener("click", () => onPlay("candy"));
    const counts = await Promise.all(SPOKES.map((s) => getCheckpointCount(s.id).catch(() => 0)));
    const list = [hubB], sets = [hubB];
    SPOKES.forEach((s, k) => {
      const set = el("span", "spoke-set"); // a spoke and its checkpoints stay together when the row wraps
      set.style.cssText = "display:inline-flex;gap:inherit;align-items:center";
      const b = el("button", "btn gold cp start spoke", `Spoke ${s.n}`);
      b.dataset.stage = s.id;
      b.title = s.name;
      b.addEventListener("click", () => onPlay(s.id));
      list.push(b);
      set.append(b);
      for (let i = 0; i < counts[k]; i++) {
        const c = el("button", "btn gold cp", String(i + 1));
        c.dataset.stage = s.id;
        c.dataset.cp = String(i);
        c.addEventListener("click", () => onPlayAt(s.id, i));
        list.push(c);
        set.append(c);
      }
      sets.push(set);
    });
    r.buttons = list;
    r.row.append(...sets);
    if (panelOpen) menu.open();
  }
  // Focus order row by row: the stage button, then its Start + checkpoints, for each unlocked stage.
  const panelButtons = () => STAGE_INFO.flatMap((s, i) => [stageButtons[i], ...(isUnlocked(s.id) ? rows[s.id].buttons : [])]);
  const back = el("button", "btn gold back", "Back");
  panel.append(back);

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
    () => (panelOpen ? [...panelButtons(), back] : [...(hasContinue ? [cont] : []), start, stagesBtn, ...(devBtn ? [devBtn] : [])]),
    () => { if (panelOpen) setPanel(false); },
  );
  function setPanel(open) {
    panelOpen = open;
    panel.style.display = open ? "grid" : "none";
    main.style.display = open ? "none" : "flex";
    menu.open(); // focus the first button of the visible group
    if (open) for (const s of STAGE_INFO) if (isUnlocked(s.id)) fillRow(s.id);
  }
  stagesBtn.addEventListener("click", () => setPanel(true));
  back.addEventListener("click", () => setPanel(false));

  function refresh() {
    stageButtons.forEach((b) => {
      const open = isUnlocked(b.dataset.stage);
      b.disabled = !open;
      b.classList.toggle("locked", !open);
      const info = STAGE_INFO.find((s) => s.id === b.dataset.stage);
      b.firstChild.textContent = open ? info.emoji : "🔒";
      rows[b.dataset.stage].row.style.display = open ? "flex" : "none";
    });
    const c = getContinue();
    const spoke = c && spokeOf(c.stage); // T135: a Dessert Town spoke checkpoint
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
