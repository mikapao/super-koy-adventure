// Full-screen black fader (T57): fade to / from black, plus a calm gold "Loading..." mark shown while it is black.
// Starts fully black so the first frames of the page never flash. fadeIn/fadeOut return promises.

export function createFader() {
  const root = document.createElement("div");
  root.className = "fader";
  root.style.opacity = "1";
  const loading = document.createElement("div");
  loading.className = "loading";
  const star = document.createElement("span");
  star.className = "loading-star";
  star.textContent = "★";
  const text = document.createElement("span");
  text.className = "loading-text";
  text.textContent = "Loading...";
  loading.append(star, text);
  root.append(loading);
  document.body.append(root);
  let level = 1; // target opacity
  let run = 0;

  function fadeTo(target, ms) {
    const my = ++run;
    level = target;
    return new Promise((resolve) => {
      root.style.pointerEvents = "auto"; // blocks taps while any black is showing
      root.style.transition = `opacity ${ms}ms ease-in-out`;
      void root.offsetWidth; // apply the transition before the new value
      root.style.opacity = String(target);
      setTimeout(() => {
        if (my === run && target === 0) root.style.pointerEvents = "none";
        resolve();
      }, ms + 30);
    });
  }

  return {
    fadeIn(ms = 700) { return fadeTo(0, ms); },
    fadeOut(ms = 700) { return fadeTo(1, ms); },
    showLoading(on) { loading.classList.toggle("on", !!on); },
    isBlack() { return level === 1; },
  };
}
