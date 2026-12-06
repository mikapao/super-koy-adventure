// "Tap to play" start screen (T67). Shown once at boot over the black fader. Browsers only allow sound and full screen
// after a real user gesture, so the first tap / click / key / gamepad A does that work and only then does the title
// fade in (with its music). Listens on pointerup / click / keydown (activation events), not pointerdown.
// opts: { onGesture(e) } runs synchronously inside the gesture (unlock audio, request full screen).
// Returns { wait() } -> Promise that resolves after the gesture, once the splash text has faded away.

export function createSplash({ onGesture }) {
  const root = document.createElement("div");
  root.className = "splash";
  const star = document.createElement("span");
  star.className = "splash-star";
  star.textContent = "★";
  const text = document.createElement("span");
  text.className = "splash-text";
  const touch = navigator.maxTouchPoints > 0 && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  text.textContent = touch ? "Tap to play" : "Click or press any key";
  root.append(star, text);
  document.body.append(root);

  let done = false;
  let finish = () => {};
  const gone = new Promise((resolve) => { finish = resolve; });
  let raf = 0;
  const IGNORED_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Escape", "Tab", "NumLock", "ScrollLock", "ContextMenu"]);

  function go(e) {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    for (const [type, fn] of listeners) window.removeEventListener(type, fn, true);
    try { onGesture(e); } catch (err) { console.error("[Super Koy] splash gesture failed", err); }
    root.classList.add("out");
    setTimeout(() => { root.remove(); finish(); }, 330);
  }
  const listeners = [
    ["pointerup", (e) => { if (e.pointerType === "mouse" && e.button > 0) return; go(e); }],
    ["click", (e) => go(e)],
    ["keydown", (e) => { if (!IGNORED_KEYS.has(e.key)) go(e); }],
  ];
  for (const [type, fn] of listeners) window.addEventListener(type, fn, true);

  // Gamepad A (button 0). Browsers may not count a pad press as a user gesture; the unlock is tried anyway.
  let padHeld = null;
  function pollPad() {
    if (done) return;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let a = false;
    for (const g of pads) { if (g && g.connected && g.buttons[0] && g.buttons[0].pressed) a = true; }
    if (padHeld === null) padHeld = a; // a button already held at boot does not count
    else if (a && !padHeld) { go({ type: "gamepad" }); return; }
    else padHeld = a;
    raf = requestAnimationFrame(pollPad);
  }
  raf = requestAnimationFrame(pollPad);

  return { wait: () => gone };
}
