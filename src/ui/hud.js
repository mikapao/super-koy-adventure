import { el, UI_ROOT, createMenu } from "./util.js";

// In-game HUD: hearts top-left (no score, no timer), big pause button top-right, and the pause menu.
// opts: { max, onPause(), onResume(), onTitle(), isMuted(), onToggleSound() }
export function createHud({ max = 3, onPause, onResume, onTitle, isMuted = () => false, onToggleSound = () => {} }) {
  const root = UI_ROOT();
  const hud = el("div", "hud");
  const hearts = el("div", "hearts");
  const heartEls = [];
  for (let i = 0; i < max; i++) { const h = el("span", "heart", "♥"); heartEls.push(h); hearts.append(h); }
  const pauseBtn = el("button", "btn pause", "❚❚");
  pauseBtn.setAttribute("aria-label", "Pause");
  pauseBtn.addEventListener("click", () => onPause());
  pauseBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  const gemBox = el("div", "gemcount");
  const gemIcon = el("span", "gem-icon", "◆");
  const gemText = el("span", "gem-text", "0 / 0");
  gemBox.append(gemIcon, gemText);
  gemBox.style.display = "none";
  let lastFound = -1, lastTotal = -1;
  hud.append(hearts, gemBox, pauseBtn);
  hud.style.display = "none";
  root.append(hud);

  const screen = el("div", "screen pause");
  screen.append(el("h1", null, "Paused"));
  const resume = el("button", "btn big", "Resume");
  const title = el("button", "btn", "Back to title");
  resume.addEventListener("click", () => onResume());
  title.addEventListener("click", () => onTitle());
  const sound = el("button", "btn", "");
  const showSound = () => { sound.textContent = isMuted() ? "Sound: Off" : "Sound: On"; };
  sound.addEventListener("click", () => { onToggleSound(); showSound(); });
  showSound();
  screen.append(resume, sound, title);
  screen.style.display = "none";
  root.append(screen);
  const menu = createMenu(screen, () => [resume, sound, title], () => onResume());

  return {
    show() { hud.style.display = "block"; },
    hide() { hud.style.display = "none"; },
    setHearts(n) { heartEls.forEach((h, i) => h.classList.toggle("empty", i >= n)); },
    // Gem counter "N / M"; hidden when the stage has no gems. Soft pop only when the count goes up.
    setGems(found, total) {
      if (found === lastFound && total === lastTotal) return;
      const grew = found > lastFound && lastFound >= 0 && total === lastTotal;
      lastFound = found; lastTotal = total;
      gemBox.style.display = total > 0 ? "flex" : "none";
      gemText.textContent = `${found} / ${total}`;
      if (grew) {
        gemBox.classList.remove("pop");
        void gemBox.offsetWidth; // restart the animation
        gemBox.classList.add("pop");
      }
    },
    showPause() { showSound(); screen.style.display = "flex"; menu.open(); },
    hidePause() { screen.style.display = "none"; menu.close(); },
  };
}
