// Small DOM helpers and menu navigation shared by the screens.
// Menus work with touch/mouse (click), keyboard (arrows, Enter = confirm, Escape = back)
// and gamepad (d-pad / left stick = move, A = confirm, B = back).

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

// Fullscreen + landscape lock, tried once, on the first touch (browsers need a user gesture).
let fullscreenTried = false;
export function requestFullscreenLandscape() {
  if (fullscreenTried) return;
  fullscreenTried = true;
  try {
    const root = document.documentElement;
    const p = root.requestFullscreen ? root.requestFullscreen() : null;
    if (p && p.then) {
      p.then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); })
        .catch(() => {});
    }
  } catch (e) { /* not allowed here: ignore */ }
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
  const confirm = () => { const b = items()[index]; if (b) b.click(); };

  function onKey(e) {
    if (!active) return;
    let handled = true;
    if (e.code === "Enter" || e.code === "NumpadEnter") confirm();
    else if (e.code === "Escape") { if (onBack) onBack(); }
    else if (e.code === "ArrowDown" || e.code === "ArrowRight") move(1);
    else if (e.code === "ArrowUp" || e.code === "ArrowLeft") move(-1);
    else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }

  function tick() {
    if (!active) return;
    for (const b of edges.poll()) {
      if (b === 0) confirm();
      else if (b === 1) { if (onBack) onBack(); }
      else if (b === 13 || b === 101 || b === 15 || b === 103) move(1);
      else if (b === 12 || b === 100 || b === 14 || b === 102) move(-1);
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
