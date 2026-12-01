import { el, UI_ROOT, createMenu, requestFullscreenLandscape } from "./util.js";

export const STAGE_INFO = [
  { id: "forest", name: "Magical Forest", emoji: "🌲" },
  { id: "snow", name: "Snow Mountain", emoji: "⛄" },
  { id: "candy", name: "Candyland", emoji: "🍭" },
];

// Title screen: big Play button + the 3 stages (locked ones greyed, no text).
// opts: { isUnlocked(id), onPlay(stageId) }. Play starts the furthest unlocked stage.
export function createTitle({ isUnlocked, onPlay }) {
  const screen = el("div", "screen title");
  screen.append(el("h1", null, "Super Koy Adventure"));
  const play = el("button", "btn big", "Play");
  play.addEventListener("click", () => {
    const open = STAGE_INFO.filter((s) => isUnlocked(s.id));
    onPlay(open[open.length - 1].id);
  });
  const list = el("div", "stages");
  const stageButtons = [];
  for (const s of STAGE_INFO) {
    const b = el("button", "btn stage");
    b.dataset.stage = s.id;
    b.append(el("span", "emoji", s.emoji), el("span", null, s.name));
    b.addEventListener("click", () => onPlay(s.id));
    stageButtons.push(b);
    list.append(b);
  }
  screen.append(play, list);
  screen.style.display = "none";
  screen.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") requestFullscreenLandscape(); });
  UI_ROOT().append(screen);

  const menu = createMenu(screen, () => [play, ...stageButtons]);
  return {
    show(message) {
      stageButtons.forEach((b) => {
        const open = isUnlocked(b.dataset.stage);
        b.disabled = !open;
        b.classList.toggle("locked", !open);
        const icon = b.firstChild;
        const info = STAGE_INFO.find((s) => s.id === b.dataset.stage);
        icon.textContent = open ? info.emoji : "🔒";
      });
      screen.querySelector(".note")?.remove();
      if (message) screen.append(el("p", "note", message));
      screen.style.display = "flex";
      menu.open();
    },
    hide() {
      screen.style.display = "none";
      menu.close();
    },
  };
}
