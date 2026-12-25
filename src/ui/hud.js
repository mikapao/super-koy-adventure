import { el, UI_ROOT, createMenu } from "./util.js";
import { createQuestList } from "./quests.js"; // T100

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
  // T101: small gold HP bars over the woodcutter quest's trees (one per tree that was hit, pooled; DOM like the boss bar)
  const treeBars = [];
  for (let i = 0; i < 5; i++) { const b = el("div", "treebar"), f = el("div", "treefill"); b.append(f); b.style.display = "none"; treeBars.push({ b, f }); }
  // T76: the hint over the stone gate while Mikoy stands in front of it: a round gold badge with the arch icon (+ "E" on desktop).
  const gateHint = el("div", "gatehint");
  gateHint.innerHTML = '<svg class="ico-fish" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true" style="filter:drop-shadow(0 2px 2px rgba(120,80,10,.5))"><path d="M10 56 L44 10" fill="none" stroke="#a5651a" stroke-width="5" stroke-linecap="round"/><path d="M44 10 Q58 12 56 30" fill="none" stroke="#fff6dc" stroke-width="2.5" stroke-linecap="round"/><path d="M56 30 Q56 40 50 40" fill="none" stroke="#b9801c" stroke-width="3" stroke-linecap="round"/><path d="M30 52 Q40 44 52 50 Q40 58 30 52 Z" fill="#ffb347" stroke="#b9601c" stroke-width="2.5" stroke-linejoin="round"/><path d="M52 50 L60 44 L60 58 Z" fill="#ff8c42" stroke="#b9601c" stroke-width="2.5" stroke-linejoin="round"/><circle cx="36" cy="50" r="1.8" fill="#3a1a00"/></svg><svg class="ico-gate" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true" style="filter:drop-shadow(0 2px 2px rgba(120,80,10,.5))"><path d="M14 58 L14 30 Q14 10 32 10 Q50 10 50 30 L50 58 Z" fill="#fff6dc" stroke="#b9801c" stroke-width="3" stroke-linejoin="round"/><path d="M24 58 L24 33 Q24 22 32 22 Q40 22 40 33 L40 58 Z" fill="#c98f2a"/><path d="M54 6 L56.5 12 L62.5 12.8 L58 17 L59.2 23 L54 20 L48.8 23 L50 17 L45.5 12.8 L51.5 12 Z" fill="#ffc933" stroke="#ffc933" stroke-width="2" stroke-linejoin="round"/></svg><svg class="ico-talk" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true" style="filter:drop-shadow(0 2px 2px rgba(120,80,10,.5))"><path d="M10 14 Q10 8 16 8 L48 8 Q54 8 54 14 L54 38 Q54 44 48 44 L28 44 L16 56 L18 44 L16 44 Q10 44 10 38 Z" fill="#fff6dc" stroke="#b9801c" stroke-width="3" stroke-linejoin="round"/><circle cx="22" cy="26" r="4" fill="#c98f2a"/><circle cx="32" cy="26" r="4" fill="#c98f2a"/><circle cx="42" cy="26" r="4" fill="#c98f2a"/></svg>' + (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 ? "" : '<span class="key">E</span>');
  gateHint.style.display = "none"; // T102: the fishing-rod icon (kind "fish") is the first svg of the hint
  // T102: a small bobbing fish badge over the fishing spot on the bridge while the fish quest is active (DOM only: no 3D cost)
  const fishMark = el("div", "fishmark", "\u{1F3A3}");
  fishMark.style.display = "none";
  // T105: small bobbing gold stars over the villagers whose quest is waiting (pooled DOM markers like the tree bars; 5 = 4 givers + the elder)
  const STAR_SVG = '<svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><path d="M32 4 L40 24 L61 25 L45 38 L50 59 L32 47 L14 59 L19 38 L3 25 L24 24 Z" fill="#ffd83a" stroke="#fff6dc" stroke-width="4" stroke-linejoin="round"/></svg>';
  const questMarks = [];
  for (let i = 0; i < 5; i++) { const m = el("div", "questmark"); m.innerHTML = STAR_SVG; m.style.display = "none"; questMarks.push(m); }
  hud.append(hearts, gemBox, bossBar, ...treeBars.map((t) => t.b), ...questMarks, fishMark, gateHint, pauseBtn);
  const questList = createQuestList(hud); // T100: the village quest list (hidden until main.js gives it rows)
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
    // T101: bars = [{ frac 0..1, x, y }] (screen px of each bar's centre); the rest of the pool is hidden. setTreeBars([]) hides all.
    setTreeBars(bars) {
      treeBars.forEach((t, i) => {
        const d = bars[i];
        if (!d) { if (t.b.style.display !== "none") t.b.style.display = "none"; return; }
        t.b.style.display = "block";
        t.b.style.left = `${Math.round(d.x)}px`;
        t.b.style.top = `${Math.round(d.y)}px`;
        t.f.style.width = `${Math.max(0, Math.min(1, d.frac)) * 100}%`;
      });
    },
    // T76: the screen position (CSS px) of the hint's centre; hideGateHint() when Mikoy is not in front of the gate.
    setGateHint(x, y, kind = "gate") { // kind "talk" (a villager) shows the speech bubble, "fish" (T102) the fishing rod, instead of the gate arch
      gateHint.classList.toggle("talk", kind === "talk");
      gateHint.classList.toggle("fish", kind === "fish");
      gateHint.style.display = "flex";
      gateHint.style.left = `${Math.round(x)}px`;
      gateHint.style.top = `${Math.round(y)}px`;
    },
    hideGateHint() { gateHint.style.display = "none"; },
    // T105: points = [{ x, y }] screen px of each star's centre (at most 5); the rest of the pool is hidden. setQuestMarks([]) hides all.
    setQuestMarks(points) {
      questMarks.forEach((m, i) => {
        const d = points[i];
        if (!d) { if (m.style.display !== "none") m.style.display = "none"; return; }
        m.style.display = "flex";
        m.style.left = `${Math.round(d.x)}px`;
        m.style.top = `${Math.round(d.y)}px`;
      });
    },
    // T102: screen position of the fishing-spot badge, or null to hide it
    setFishMark(p) { if (!p) { fishMark.style.display = "none"; return; } fishMark.style.display = "flex"; fishMark.style.left = `${Math.round(p.x)}px`; fishMark.style.top = `${Math.round(p.y)}px`; },
    setQuests(rows) { questList.setRows(rows); }, // T100: rows from logic/quests.js questRows(), or null to hide the list
    // T156: the sky flight's touch controls: the left joystick only (the jump / shoot / interact buttons of index.html are hidden; the pause
    // button stays). on = false puts them back as they were.
    setStickOnly(on) {
      for (const id of ["btn-jump", "btn-shoot", "btn-interact"]) { const b = typeof document !== "undefined" && document.getElementById(id); if (b) b.style.display = on ? "none" : ""; }
    },
    showPause() { showSound(); showGfx(); screen.style.display = "flex"; menu.open(); },
    hidePause() { screen.style.display = "none"; menu.close(); },
  };
}
