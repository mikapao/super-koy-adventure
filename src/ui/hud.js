import { el, UI_ROOT, createMenu } from "./util.js";

// In-game HUD: hearts top-left (no score, no timer), big pause button top-right, and the pause menu.
// opts: { max, onPause(), onResume(), onTitle(), isMuted(), onToggleSound(), getGraphics() -> "high" | "low", onToggleGraphics() }
export function createHud({ max = 3, onPause, onResume, onTitle, isMuted = () => false, onToggleSound = () => {}, getGraphics = () => "high", onToggleGraphics = () => {}, onDev = null }) {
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
  // T70: boss progress bar (gold frame, shrinking fill), placed over the fence / the bear by main.js. No numbers, no text.
  const bossBar = el("div", "bossbar");
  const bossFill = el("div", "bossfill");
  bossBar.append(bossFill);
  bossBar.style.display = "none";
  hud.append(hearts, gemBox, bossBar, pauseBtn);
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
  // T44: Graphics High (near real-time shadows) / Low (blob shadow only); saved by main.js.
  const gfx = el("button", "btn", "");
  const showGfx = () => { gfx.textContent = getGraphics() === "low" ? "Graphics: Low" : "Graphics: High"; };
  gfx.addEventListener("click", () => { onToggleGraphics(); showGfx(); });
  showGfx();
  // T66: onDev is only given with ?dev in the URL.
  const devBtn = onDev ? el("button", "btn", "Dev") : null;
  if (devBtn) devBtn.addEventListener("click", () => onDev());
  screen.append(resume, sound, gfx, ...(devBtn ? [devBtn] : []), title);
  screen.style.display = "none";
  root.append(screen);
  const menu = createMenu(screen, () => [resume, sound, gfx, ...(devBtn ? [devBtn] : []), title], () => onResume());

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
    // T70: fill fraction 0..1 and the screen position (CSS px) of the bar's centre. hideBossBar() when there is none.
    setBossBar(frac, x, y) {
      bossBar.style.display = "block";
      bossBar.style.left = `${Math.round(x)}px`;
      bossBar.style.top = `${Math.round(y)}px`;
      bossFill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    },
    hideBossBar() { bossBar.style.display = "none"; },
    showPause() { showSound(); showGfx(); screen.style.display = "flex"; menu.open(); },
    hidePause() { screen.style.display = "none"; menu.close(); },
  };
}
