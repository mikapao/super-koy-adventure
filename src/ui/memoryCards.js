import { el } from "./util.js";
import { SETS, PAIRS } from "../logic/memoryCards.js";

// T104: the cooking memory game overlay (DOM only, gold style, calm). The woman's line on top, "Masak n / 3" (rounds), 12 cards in a grid (4 x 3 on a
// wide screen, 3 x 4 on a portrait phone: CSS decides, cols() tells the cursor), a small "Selesai" button. Keys / pad come through
// core/input.js (main.js moves the cursor); taps and clicks are handled here.
// createMemoryUi(parent, { onFlip(i), onClose() }) ->
//   { open(found, goal), close(), isOpen(), render(run), setCursor(i), cols(), sparkle(a, b), showDone() }
const TITLE = "Ayo masak sup bersama!";
export const POT = "\u{1F372}";

export function createMemoryUi(parent, { onFlip = () => {}, onClose = () => {}, onNext = () => {} } = {}) {
  const root = el("div", "memory");
  root.style.display = "none";
  root.addEventListener("pointerdown", (e) => e.stopPropagation()); // not game input (no joystick, no camera drag)

  const top = el("div", "mc-top");
  const line = el("div", "mc-line", TITLE);
  const round = el("div", "mc-round");
  const count = el("div", "mc-count");
  top.append(line, round, count);

  const grid = el("div", "mc-grid");
  const cards = [];
  for (let i = 0; i < PAIRS * 2; i++) {
    const b = el("button", "mc-card");
    b.dataset.i = String(i);
    b.setAttribute("aria-label", `card ${i + 1}`);
    const inner = el("div", "mc-inner");
    const back = el("div", "mc-face mc-back", "?");
    const front = el("div", "mc-face mc-front");
    inner.append(back, front);
    b.append(inner);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); onFlip(i); });
    b.addEventListener("keydown", (e) => e.preventDefault()); // keys are read by core/input.js, not by a focused button
    cards.push({ b, front });
    grid.append(b);
  }

  const doneBox = el("div", "mc-done");
  doneBox.append(el("div", "mc-pot", POT), el("div", "mc-done-text", "Supnya siap!"));
  doneBox.style.display = "none";

  // T105: between rounds "Bagus!" + a "Lanjut" button (Enter / Space / pad A also go on: main.js)
  const between = el("div", "mc-done mc-between");
  const next = el("button", "btn gold mc-next", "Lanjut");
  next.addEventListener("click", () => onNext());
  between.append(el("div", "mc-pot", "\u{1F31F}"), el("div", "mc-done-text", "Bagus!"), next);
  between.style.display = "none";

  const bottom = el("div", "mc-bottom");
  const done = el("button", "btn gold mc-stop", "Selesai");
  done.addEventListener("click", () => onClose());
  bottom.append(done);
  root.append(top, grid, doneBox, between, bottom);
  parent.append(root);

  let open = false;
  const touchUi = () => document.getElementById("touch");

  return {
    isOpen: () => open,
    open(found, goal) {
      open = true;
      root.style.display = "flex";
      doneBox.style.display = "none";
      between.style.display = "none";
      line.textContent = TITLE;
      const t = touchUi(); if (t) t.style.visibility = "hidden";
      count.textContent = `${POT} ${found} / ${goal}`;
    },
    close() {
      open = false;
      root.style.display = "none";
      const t = touchUi(); if (t) t.style.visibility = "";
    },
    // Columns of the grid right now (the cursor needs it): 4 on a landscape screen, 3 on a portrait one.
    cols() { return new Set(cards.map((c) => c.b.offsetLeft)).size || 4; },
    setCursor(i) { cards.forEach((c, k) => c.b.classList.toggle("sel", k === i)); },
    // T105: "Ronde 2 dari 3" + the set's name
    setRound(n, total, name) { round.textContent = `Ronde ${n} dari ${total}: ${name}`; between.style.display = "none"; },
    showBetween() { between.style.display = "flex"; },
    betweenShown() { return between.style.display !== "none"; },
    hideBetween() { between.style.display = "none"; },
    setCount(found, goal) { count.textContent = `${POT} ${found} / ${goal}`; },
    render(run) {
      run.cards.forEach((c, i) => {
        const v = cards[i];
        const rk = String(run.round || 0);
        if (v.front.dataset.kind !== String(c.kind) || v.front.dataset.round !== rk) { v.front.textContent = SETS[run.round || 0].items[c.kind].emoji; v.front.dataset.kind = String(c.kind); v.front.dataset.round = rk; }
        v.b.classList.toggle("up", c.state !== "down");
        v.b.classList.toggle("matched", c.state === "matched");
      });
    },
    sparkle(a, b) { for (const i of [a, b]) { const n = cards[i].b; n.classList.remove("spark"); void n.offsetWidth; n.classList.add("spark"); setTimeout(() => n.classList.remove("spark"), 700); } },
    showDone() { doneBox.style.display = "flex"; },
  };
}
