import { el } from "./util.js";

// T100: the village quest list, a small gold panel top-left under the hearts (DOM only). Four rows: icon, name and "2/5" (or a tick when
// the helper has said thanks). Tap / click folds it to a small scroll icon and back. Calm: no timers, nothing red.
// createQuestList(parent) -> { setRows(rows | null) (null hides it), isFolded(), toggle() }
export function createQuestList(parent) {
  const box = el("div", "questlist");
  box.style.display = "none";
  const head = el("div", "ql-head");
  const scroll = el("span", "ql-scroll", "\u{1F4DC}");
  const title = el("span", "ql-title", "Tugas");
  head.append(scroll, title);
  const list = el("div", "ql-rows");
  box.append(head, list);
  box.setAttribute("role", "button");
  box.setAttribute("aria-label", "Quest list");
  let folded = false, key = "";
  const showFold = () => { box.classList.toggle("folded", folded); };
  const toggle = () => { folded = !folded; showFold(); };
  box.addEventListener("pointerdown", (e) => e.stopPropagation()); // not game input (no camera drag, no shot)
  box.addEventListener("click", toggle);
  parent.append(box);
  return {
    toggle,
    isFolded: () => folded,
    setRows(rows) {
      if (!rows) { box.style.display = "none"; return; }
      box.style.display = "block";
      const k = JSON.stringify(rows.map((r) => [r.id, r.text, r.done]));
      if (k === key) return;
      key = k;
      list.textContent = "";
      for (const r of rows) {
        const row = el("div", "ql-row" + (r.done ? " done" : ""));
        row.dataset.quest = r.id;
        row.append(el("span", "ql-icon", r.icon), el("span", "ql-text", r.text), el("span", "ql-tick", r.done ? "✓" : ""));
        list.append(row);
      }
    },
  };
}
