import { el } from "./util.js";
import { DIRS, FISH_GOAL, arrowPos, inRing } from "../logic/fishing.js";

// T102: the fishing minigame overlay (DOM only, gold style, calm). Mikha's line on top, a lane where arrows scroll from the right to a target
// ring on the left, a catch meter, a fish counter, four big arrow buttons (touch / mouse; keys and pad come through core/input.js) and a small
// "Selesai" button. createFishingUi(parent, { onTap(dir), onClose() }) ->
//   { open(fishCount, goal), close(), isOpen(), render(f), tapFlash(dir, result), showCatch(fishCount, goal, last), hideCatch(), setFish(n, goal) }
const ARROW_ROT = { up: 0, right: 90, down: 180, left: 270 };
const ARROW_PATH = "M32 6 L56 34 L40 34 L40 58 L24 58 L24 34 L8 34 Z";
const RING_X = 14; // % of the lane width where the ring centre is

export function arrowSvg(dir, size = 52) {
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" style="transform:rotate(${ARROW_ROT[dir] || 0}deg);filter:drop-shadow(0 2px 2px rgba(80,40,0,.45))"><path d="${ARROW_PATH}" fill="#fff6dc" stroke="#b9801c" stroke-width="4" stroke-linejoin="round"/></svg>`;
}
// T105: the lane and the buttons show a little fish whose NOSE points the arrow's way (the picture faces left; up / down turn it, right mirrors it
// so the belly stays down). The old arrow stays exported for anyone who wants it.
const FISH_XFORM = { left: "", up: "rotate(90deg)", down: "rotate(-90deg)", right: "scaleX(-1)" };
export function fishIcon(dir, size = 64) {
  return `<svg viewBox="0 0 96 64" width="${size}" height="${Math.round(size * 2 / 3)}" aria-hidden="true" style="transform:${FISH_XFORM[dir] || ""};filter:drop-shadow(0 2px 2px rgba(80,40,0,.45))"><path d="M6 32 Q28 4 62 14 Q80 20 90 32 Q80 44 62 50 Q28 60 6 32 Z" fill="#ffb347" stroke="#b9601c" stroke-width="4" stroke-linejoin="round"/><path d="M80 32 L96 14 L96 50 Z" fill="#ff8c42" stroke="#b9601c" stroke-width="4" stroke-linejoin="round"/><circle cx="24" cy="27" r="5" fill="#3a1a00"/><circle cx="25.5" cy="25.5" r="1.8" fill="#fff"/><path d="M42 20 Q48 32 42 44" fill="none" stroke="#b9601c" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}
export const FISH_SVG = '<svg viewBox="0 0 96 64" width="150" height="100" aria-hidden="true" style="filter:drop-shadow(0 3px 3px rgba(60,30,0,.4))"><path d="M6 32 Q28 4 62 14 Q80 20 90 32 Q80 44 62 50 Q28 60 6 32 Z" fill="#ffb347" stroke="#b9601c" stroke-width="3" stroke-linejoin="round"/><path d="M80 32 L96 14 L96 50 Z" fill="#ff8c42" stroke="#b9601c" stroke-width="3" stroke-linejoin="round"/><circle cx="26" cy="27" r="4.5" fill="#3a1a00"/><circle cx="27.5" cy="25.5" r="1.5" fill="#fff"/><path d="M40 20 Q46 32 40 44" fill="none" stroke="#b9601c" stroke-width="3" stroke-linecap="round"/><path d="M12 36 Q18 40 24 37" fill="none" stroke="#b9601c" stroke-width="2.5" stroke-linecap="round"/></svg>';

export function createFishingUi(parent, { onTap = () => {}, onClose = () => {} } = {}) {
  const root = el("div", "fishing");
  root.style.display = "none";
  root.addEventListener("pointerdown", (e) => e.stopPropagation()); // not game input (no joystick, no camera drag)

  const top = el("div", "fi-top");
  const line = el("div", "fi-line", "Ayo pancing ikan!");
  const count = el("div", "fi-count");
  top.append(line, count);

  const lane = el("div", "fi-lane");
  const ring = el("div", "fi-ring");
  ring.style.left = `${RING_X}%`;
  lane.append(ring);
  const arrowEls = new Map(); // arrow id -> element

  const meter = el("div", "fi-meter");
  const segs = [];
  for (let i = 0; i < FISH_GOAL; i++) { const s = el("span", "fi-seg"); segs.push(s); meter.append(s); }

  const catchBox = el("div", "fi-catch");
  catchBox.innerHTML = FISH_SVG;
  const catchText = el("div", "fi-catch-text", "Dapat ikan!");
  catchBox.append(catchText);
  catchBox.style.display = "none";

  const bottom = el("div", "fi-bottom");
  const done = el("button", "btn gold fi-done", "Selesai");
  done.addEventListener("click", () => onClose());
  const pad = el("div", "fi-pad");
  const btns = {};
  for (const dir of ["left", "up", "down", "right"]) {
    const b = el("button", "fi-btn");
    b.dataset.dir = dir;
    b.setAttribute("aria-label", dir);
    b.innerHTML = fishIcon(dir, 62); // T105: the same fish as in the lane
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); onTap(dir); });
    b.addEventListener("keydown", (e) => e.preventDefault()); // keys are read by core/input.js, not by a focused button
    btns[dir] = b;
    pad.append(b);
  }
  bottom.append(done, pad);
  root.append(top, lane, meter, catchBox, bottom);
  parent.append(root);

  let open = false, ringLit = false;
  const touchUi = () => document.getElementById("touch");
  const flash = (node, cls, ms = 260) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); setTimeout(() => node.classList.remove(cls), ms); };

  return {
    isOpen: () => open,
    open(fish, goal) {
      open = true;
      root.style.display = "block";
      const t = touchUi(); if (t) t.style.visibility = "hidden"; // jump / shoot / interact buttons are not used here
      this.setFish(fish, goal);
      this.hideCatch();
    },
    close() {
      open = false;
      root.style.display = "none";
      for (const e of arrowEls.values()) e.remove();
      arrowEls.clear();
      const t = touchUi(); if (t) t.style.visibility = "";
    },
    setFish(n, goal) { count.textContent = `\u{1F41F} ${n} / ${goal}`; },
    // f = the logic state (logic/fishing.js): places the arrows, lights the ring when one is inside, fills the meter.
    render(f) {
      let any = false;
      const live = new Set();
      for (const a of f.arrows) {
        live.add(a.id);
        let e = arrowEls.get(a.id);
        if (!e) { e = el("div", "fi-arrow"); e.innerHTML = fishIcon(a.dir, 66); arrowEls.set(a.id, e); lane.append(e); }
        const p = arrowPos(f, a);
        e.style.left = `${RING_X + p * (100 - RING_X - 6)}%`;
        e.style.opacity = a.state === "hit" ? "0" : String(Math.max(0, Math.min(1, 1 + p * 2.2)));
        e.classList.toggle("hit", a.state === "hit");
        if (a.state === "fly" && inRing(f, a)) any = true;
      }
      for (const [id, e] of arrowEls) if (!live.has(id)) { e.remove(); arrowEls.delete(id); }
      if (any !== ringLit) { ringLit = any; ring.classList.toggle("lit", any); }
      segs.forEach((s, i) => s.classList.toggle("on", i < f.meter));
    },
    // result "hit" | "wrong" | "none": sparkle on the ring for a good tap, a soft grey blink on the button otherwise.
    tapFlash(dir, result) {
      if (btns[dir]) flash(btns[dir], result === "hit" ? "good" : "soft");
      if (result === "hit") flash(ring, "spark", 420);
    },
    showCatch(fish, goal) { this.setFish(fish, goal); catchBox.style.display = "flex"; },
    hideCatch() { catchBox.style.display = "none"; },
    DIRS,
  };
}
