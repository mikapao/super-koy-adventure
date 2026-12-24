// Small DOM helpers and menu navigation shared by the screens.
// Menus work with touch/mouse (click), keyboard (arrows, Enter = confirm, Escape = back)
// and gamepad (d-pad / left stick = move, A = confirm, B = back).

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

// Fullscreen + landscape lock (T67). The one helper for the whole game.
// Call it from an activation event only: pointerup, touchend, click or keydown (a touch pointerdown is NOT an
// activation in Chrome, so the request would be rejected). It can be called on every tap: it does nothing while the
// page is already full screen or a request is running, and tries again later if an earlier request failed or the
// player left full screen. Where there is no full-screen API (iPhone Safari) it quietly does nothing.
let fsPending = false;
const logFs = typeof location !== "undefined" && new URLSearchParams(location.search).has("stats")
  ? (m) => console.log(`[Super Koy] t=${Math.round(performance.now())}ms fullscreen: ${m}`)
  : () => {};
export function requestFullscreenLandscape(source = "") {
  try {
    const root = document.documentElement;
    if (!root || !root.requestFullscreen) return false; // no API here
    if (document.fullscreenElement || fsPending) return false;
    // Browsers that report activation: skip a call that could only be rejected (e.g. from a touch pointerdown).
    const ua = typeof navigator !== "undefined" ? navigator.userActivation : null;
    if (ua && !ua.isActive) return false;
    fsPending = true;
    logFs(`request from ${source || "event"}`);
    const p = root.requestFullscreen();
    if (p && p.then) {
      p.then(() => {
        fsPending = false;
        logFs("entered");
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {});
      }).catch((e) => { fsPending = false; logFs(`refused (${e && e.name})`); });
    } else fsPending = false;
    return true;
  } catch (e) { fsPending = false; return false; /* not allowed here: ignore */ }
}

export const UI_ROOT = () => document.getElementById("ui");

// Edge detector for gamepad buttons: poll() returns the button indexes that went down since the last poll.
export function createPadEdges() {
  let prev = new Set();
  return {
    // Call right after a screen appears so a button already held (e.g. jump) does not count as a press.
    reset() { prev = new Set(this.down()); },
    down() {
      const out = [];
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of pads) {
        if (!g || !g.connected) continue;
        g.buttons.forEach((b, i) => { if (b && b.pressed) out.push(i); });
        // left stick as d-pad (virtual buttons 100 up, 101 down, 102 left, 103 right)
        const x = g.axes[0] || 0, y = g.axes[1] || 0;
        if (y < -0.6) out.push(100);
        if (y > 0.6) out.push(101);
        if (x < -0.6) out.push(102);
        if (x > 0.6) out.push(103);
        break;
      }
      return out;
    },
    poll() {
      const now = new Set(this.down());
      const fresh = [...now].filter((i) => !prev.has(i));
      prev = now;
      return fresh;
    },
  };
}

// Makes a screen's buttons navigable. `screen` is the root element; `buttons()` returns the focusable
// buttons (in order). `onBack` runs on Escape / gamepad B. Returns { open(), close() }.
// T148: an item may be a <select> (the Stages dropdown): while it has the focus, up / down (arrow keys, d-pad, stick) change its
// entry (a "change" event fires), left / right move the focus, and Enter / A moves the focus on to the next item (the Play button).
export function createMenu(screen, buttons, onBack) {
  let active = false;
  let index = 0;
  let raf = 0;
  const edges = createPadEdges();

  const items = () => buttons().filter((b) => !b.disabled);
  function focus(i) {
    const list = items();
    if (!list.length) return;
    index = (i + list.length) % list.length;
    list.forEach((b, k) => b.classList.toggle("focus", k === index));
    list[index].focus({ preventScroll: true });
  }
  const move = (d) => focus(index + d);
  const isSelect = (b) => !!b && b.tagName === "SELECT";
  const confirm = () => { const b = items()[index]; if (isSelect(b)) move(1); else if (b) b.click(); };
  // up / down: on a focused dropdown step its entry (stops at the ends), else move the focus
  function vert(d) {
    const s = items()[index];
    if (!isSelect(s)) { move(d); return; }
    if (!s.options.length) return;
    const i = Math.max(0, Math.min(s.options.length - 1, s.selectedIndex + d));
    if (i === s.selectedIndex) return;
    s.selectedIndex = i;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function onKey(e) {
    if (!active) return;
    let handled = true;
    if (e.code === "Enter" || e.code === "NumpadEnter") confirm();
    else if (e.code === "Escape") { if (onBack) onBack(); }
    else if (e.code === "ArrowDown") vert(1);
    else if (e.code === "ArrowUp") vert(-1);
    else if (e.code === "ArrowRight") move(1);
    else if (e.code === "ArrowLeft") move(-1);
    else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }

  function tick() {
    if (!active) return;
    for (const b of edges.poll()) {
      if (b === 0) confirm();
      else if (b === 1) { if (onBack) onBack(); }
      else if (b === 13 || b === 101) vert(1);
      else if (b === 12 || b === 100) vert(-1);
      else if (b === 15 || b === 103) move(1);
      else if (b === 14 || b === 102) move(-1);
      if (!active) return;
    }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  screen.addEventListener("pointerdown", (e) => e.stopPropagation()); // menu taps are not game input
  window.addEventListener("keydown", onKey, true);

  return {
    open() {
      active = true;
      index = 0;
      edges.reset();
      focus(0);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    },
    close() {
      active = false;
      cancelAnimationFrame(raf);
    },
  };
}
