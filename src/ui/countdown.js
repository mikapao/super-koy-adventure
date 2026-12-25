import { el, UI_ROOT } from "./util.js";

// T156: the sky flight's gentle cloud "3, 2, 1" before the balloon starts (design team/plans/balloon-sky-zone.md 2.9): a soft white cloud near
// the top of the screen with the number in it, one per second, then a short word ("Terbang!"). No timer pressure: it only says when the
// balloon starts. run({ from, word, onTick(n) }) resolves when the word has shown; cancel() hides it at once (the promise then resolves).
export function createCountdown() {
  const root = el("div", "sky-count");
  const cloud = el("div", "sky-count-cloud");
  for (let i = 0; i < 4; i++) cloud.append(el("i"));
  const num = el("div", "sky-count-num", "");
  cloud.append(num);
  root.append(cloud);
  UI_ROOT().append(root);
  let token = 0;
  const sleep = (ms, my) => new Promise((r) => setTimeout(() => r(my === token), ms));
  return {
    async run({ from = 3, word = "Terbang!", onTick = null, ms = 900 } = {}) {
      const my = ++token;
      for (let n = from; n >= 0; n--) {
        num.textContent = n > 0 ? String(n) : word;
        num.classList.toggle("word", n === 0);
        root.classList.add("on");
        if (onTick) onTick(n);
        if (!(await sleep(n > 0 ? ms : ms * 0.8, my))) return false;
        root.classList.remove("on");
        if (!(await sleep(n > 0 ? 120 : 0, my))) return false;
      }
      return true;
    },
    cancel() { token++; root.classList.remove("on"); },
    shown: () => root.classList.contains("on"),
  };
}
