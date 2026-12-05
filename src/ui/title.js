import { el, UI_ROOT, createMenu, requestFullscreenLandscape } from "./util.js";

export const STAGE_INFO = [
  { id: "forest", name: "Magical Forest", emoji: "🌲" },
  { id: "snow", name: "Snow Mountain", emoji: "⛄" },
  { id: "candy", name: "Candyland", emoji: "🍭" },
];

// Title screen (T57): full-screen key art with a gold Start button and a Stages button in the bottom-right corner.
// Stages opens a small gold panel with the 3 stages (locked ones greyed) and Back.
// opts: { isUnlocked(id), onPlay(stageId), base }. Start plays the furthest unlocked stage.
export function createTitle({ isUnlocked, onPlay, base = "/" }) {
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
  const start = el("button", "btn gold big", "Start");
  start.addEventListener("click", () => {
    const open = STAGE_INFO.filter((s) => isUnlocked(s.id));
    onPlay(open[open.length - 1].id);
  });
  const stagesBtn = el("button", "btn gold", "Stages");
  main.append(start, stagesBtn);

  const panel = el("div", "stage-panel");
  panel.style.display = "none";
  const stageButtons = [];
  for (const s of STAGE_INFO) {
    const b = el("button", "btn gold stage");
    b.dataset.stage = s.id;
    b.append(el("span", "emoji", s.emoji), el("span", null, s.name));
    b.addEventListener("click", () => onPlay(s.id));
    stageButtons.push(b);
    panel.append(b);
  }
  const back = el("button", "btn gold back", "Back");
  panel.append(back);

  screen.append(main, panel);
  screen.style.display = "none";
  screen.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") requestFullscreenLandscape(); });
  UI_ROOT().append(screen);

  let panelOpen = false;
  const menu = createMenu(
    screen,
    () => (panelOpen ? [...stageButtons, back] : [start, stagesBtn]),
    () => { if (panelOpen) setPanel(false); },
  );
  function setPanel(open) {
    panelOpen = open;
    panel.style.display = open ? "grid" : "none";
    main.style.display = open ? "none" : "flex";
    menu.open(); // focus the first button of the visible group
  }
  stagesBtn.addEventListener("click", () => setPanel(true));
  back.addEventListener("click", () => setPanel(false));

  return {
    show(message) {
      stageButtons.forEach((b) => {
        const open = isUnlocked(b.dataset.stage);
        b.disabled = !open;
        b.classList.toggle("locked", !open);
        const info = STAGE_INFO.find((s) => s.id === b.dataset.stage);
        b.firstChild.textContent = open ? info.emoji : "🔒";
      });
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
