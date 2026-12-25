import { el, UI_ROOT, createMenu } from "./util.js";

// "Stage clear!" screen. opts: { onNext(), onTitle() }. show({ hasNext, gemsFound, gemsTotal }) hides Next on the last stage.
// soon: true = the Snow Mountain coming-soon line (T107), or a string = that line (T156: the sky flight's castle); back = the label of the
// second button (default "Back to title"; T156: "Back to Dessert Town" - main.js routes onTitle there).
export function createStageClear({ onNext, onTitle }) {
  const screen = el("div", "screen clear");
  screen.append(el("h1", null, "Stage clear!"));
  const gems = el("p", "gems-found", "");
  gems.style.cssText = "margin:0;font-size:30px;font-weight:bold;color:var(--ui-stage,#cd0076);text-align:center";
  const SOON = "Gunung Salju segera hadir!"; // T107: Snow Mountain is coming soon
  const soon = el("p", "clear-soon", SOON);
  soon.style.display = "none";
  const next = el("button", "btn big", "Next");
  const title = el("button", "btn", "Back to title");
  next.addEventListener("click", () => onNext());
  title.addEventListener("click", () => onTitle());
  screen.append(gems, soon, next, title);
  screen.style.display = "none";
  UI_ROOT().append(screen);
  const menu = createMenu(screen, () => [next, title], () => onTitle());
  return {
    show({ hasNext, gemsFound = 0, gemsTotal = 0, soon: comingSoon = false, back = "Back to title" }) {
      soon.style.display = comingSoon ? "" : "none";
      soon.textContent = typeof comingSoon === "string" ? comingSoon : SOON;
      title.textContent = back;
      gems.textContent = gemsTotal > 0 ? `You found ${gemsFound} of ${gemsTotal} gems!` : "";
      gems.style.display = gemsTotal > 0 ? "" : "none";
      next.style.display = hasNext ? "" : "none";
      next.disabled = !hasNext;
      screen.style.display = "flex";
      menu.open();
    },
    hide() { screen.style.display = "none"; menu.close(); },
  };
}
