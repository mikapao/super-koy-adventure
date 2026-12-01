import { el, UI_ROOT, createMenu } from "./util.js";

// "Stage clear!" screen. opts: { onNext(), onTitle() }. show({ hasNext }) hides Next on the last stage.
export function createStageClear({ onNext, onTitle }) {
  const screen = el("div", "screen clear");
  screen.append(el("h1", null, "Stage clear!"));
  const next = el("button", "btn big", "Next");
  const title = el("button", "btn", "Back to title");
  next.addEventListener("click", () => onNext());
  title.addEventListener("click", () => onTitle());
  screen.append(next, title);
  screen.style.display = "none";
  UI_ROOT().append(screen);
  const menu = createMenu(screen, () => [next, title], () => onTitle());
  return {
    show({ hasNext }) {
      next.style.display = hasNext ? "" : "none";
      next.disabled = !hasNext;
      screen.style.display = "flex";
      menu.open();
    },
    hide() { screen.style.display = "none"; menu.close(); },
  };
}
