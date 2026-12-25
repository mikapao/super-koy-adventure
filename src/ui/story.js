import { el, UI_ROOT, createPadEdges } from "./util.js";
import { parseCast, parseScript, stepsFrom, splitWords, NARRATOR, wordDelay, formatErrors } from "../logic/story.js";
import { MUSIC_VOLUME } from "../audio/music.js";

// Story scenes (T59): full-screen pictures with a slow pan, a gold / purple dialog box with a name tag, text that
// appears word by word. A tap (or Space / Enter / gamepad A) finishes the line, the next one goes on. No Skip button.
// Scripts are plain text in public/story/<id>.txt (format: src/logic/story.js and public/story/README.md).

const ID_RE = /^[a-z0-9_-]+$/i;
const CROSSFADE_MS = 900;
const STORY_FADE_MS = 700;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Text file from the web root, or null when it is missing (the dev server answers a missing file with the page).
async function fetchText(url) {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    if ((res.headers.get("content-type") || "").includes("text/html")) return null;
    const text = await res.text();
    return /^\s*<(!doctype|html)/i.test(text) ? null : text;
  } catch (e) { return null; }
}

// Loads and parses public/story/<id>.txt with the cast. Missing or empty script -> { steps: [] } (no scenes).
// `errors` is a list of readable strings; a script with errors is shown as an error message instead of played.
export async function loadStory(id, base = "/") {
  const none = { id, steps: [], cast: {}, errors: [] };
  if (typeof id !== "string" || !ID_RE.test(id)) return none;
  const [scriptText, castText] = await Promise.all([fetchText(`${base}story/${id}.txt`), fetchText(`${base}story/cast.txt`)]);
  if (scriptText == null) return none;
  const castRes = parseCast(castText || "");
  const res = parseScript(scriptText, castRes.cast);
  if (!res.steps.length && !res.errors.length) return none;
  const errors = [];
  if (castText == null) errors.push("cast.txt is missing (public/story/cast.txt)");
  errors.push(...formatErrors("cast.txt", castRes.errors), ...formatErrors(`${id}.txt`, res.errors));
  return { id, steps: res.steps, cast: castRes.cast, errors };
}

// Story music: public/audio/story/<name>.mp3, looping, continuous across scenes until another name / off. Own gain
// into the sfx master (so Sound Off mutes it). A missing file is silence.
function createStoryMusic(sfx, base, shared = {}) {
  let current = null; // { name, gain, src } or { name, shared: player } (T78: a shared track outlives the story)
  let token = 0;
  const cache = new Map();

  async function loadBuffer(name, ctx) {
    if (cache.has(name)) return cache.get(name);
    let buf = null;
    try {
      const res = await fetch(`${base}audio/story/${name}.mp3`);
      const type = res.headers.get("content-type") || "";
      if (res.ok && !type.includes("text/html")) buf = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { buf = null; }
    cache.set(name, buf);
    return buf;
  }
  function fadeOutCurrent(sec) {
    const c = current, ctx = sfx.getContext();
    current = null;
    if (c && c.shared) { c.shared.fadeOut(sec); return; }
    if (!c || !ctx) return;
    const g = c.gain.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + sec);
    try { c.src.stop(now + sec + 0.05); } catch (e) { /* ignore */ }
    setTimeout(() => { try { c.gain.disconnect(); } catch (e) { /* ignore */ } }, (sec + 0.3) * 1000);
  }

  return {
    // name = track name, or null for off. The same name again keeps the running track (continuous).
    async set(name) {
      if (name && current && current.name === name) return;
      const my = ++token;
      if (name && shared[name]) { // T78: e.g. forest-boss, played by the shared boss player (keeps going after the story)
        if (current && !current.shared) fadeOutCurrent(0.8);
        current = { name, shared: shared[name] };
        shared[name].start();
        return;
      }
      fadeOutCurrent(name ? 0.8 : 1);
      if (!name) return;
      let ctx = sfx.getContext();
      for (let i = 0; !ctx && i < 600; i++) { // waits for the first tap, like the stage music
        await sleep(500);
        if (my !== token) return;
        ctx = sfx.getContext();
      }
      if (!ctx) return;
      const buf = await loadBuffer(name, ctx);
      if (my !== token || !buf) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(sfx.getOutput());
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(gain);
      src.start(0);
      gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 1.5);
      current = { name, gain, src };
    },
    // At the end of the story: a shared track is left playing (the caller owns it from here on).
    stop(sec = 1) { token++; if (current && current.shared) current = null; else fadeOutCurrent(sec); },
  };
}

// opts: { base, sfx, fader, shared } (shared: { trackName: player with start()/fadeOut(sec) } for tracks that outlive the story, T78). play(script, { startLine }) shows the scenes (script from loadStory) and resolves when
// done; the screen is black again at that point (the fader is faded out). The caller fades to black before play().
export function createStory({ base = "/", sfx, fader, shared = {} }) {
  const music = createStoryMusic(sfx, base, shared);
  const root = el("div", "screen story");
  root.style.display = "none";
  const pics = el("div", "story-pics");
  const layers = [el("img", "story-pic"), el("img", "story-pic")];
  for (const l of layers) { l.alt = ""; l.draggable = false; pics.append(l); }
  const box = el("div", "story-box");
  const tag = el("div", "story-tag");
  const tagName = el("span", "story-name");
  const tagAlias = el("span", "story-alias");
  tag.append(tagName, tagAlias);
  const text = el("div", "story-text");
  const next = el("span", "story-next", "▼");
  const art = el("div", "story-art"); // T156: a small picture beside the text (the sky flight's instructions: the joystick and its arrows)
  art.style.display = "none";
  box.append(tag, art, text, next);
  const choicesBox = el("div", "story-choices"); // T103: answer buttons under the question
  choicesBox.style.display = "none";
  const errPanel = el("div", "story-errors");
  errPanel.style.display = "none";
  box.append(choicesBox);
  root.append(pics, box, errPanel);
  UI_ROOT().append(root);

  // ---- input: one "press" for tap / Space / Enter / gamepad A ----
  let open = false, onPress = null, raf = 0;
  const edges = createPadEdges();
  function press() { const f = onPress; if (f) { onPress = null; f(); } }
  // Resolves true on a press, false after `ms` (no timeout when ms is undefined).
  function waitPress(ms) {
    return new Promise((resolve) => {
      let t = 0;
      onPress = () => { clearTimeout(t); resolve(true); };
      if (ms != null) t = setTimeout(() => { onPress = null; resolve(false); }, ms);
    });
  }
  root.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); press(); });
  // T103: a question with answer buttons (ask() below). choose(i) resolves it: i = the option, -1 = closed ("Selesai" / Esc / pad B).
  let choice = null; // { resolve, count, focus, buttons }
  function choose(i) { const c = choice; if (c) { choice = null; c.resolve(i); } }
  function focusChoice(i) {
    const c = choice;
    if (!c) return;
    const free = c.buttons.map((b, k) => (b.disabled ? -1 : k)).filter((k) => k >= 0);
    if (!free.length) return;
    const at = free.indexOf(c.focus);
    c.focus = free[(((at < 0 ? (i > 0 ? -1 : 0) : at) + i) % free.length + free.length) % free.length];
    c.buttons.forEach((b, k) => b.classList.toggle("focus", k === c.focus));
  }
  function choiceKey(e) { // returns true when the key was used
    const c = choice;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) { const k = +digit[1] - 1; if (k < c.count && !c.buttons[k].disabled) choose(k); return true; }
    if (e.code === "ArrowLeft" || e.code === "ArrowUp") { focusChoice(-1); return true; }
    if (e.code === "ArrowRight" || e.code === "ArrowDown") { focusChoice(1); return true; }
    if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") {
      if (c.focus < 0) focusChoice(1); else choose(c.focus);
      return true;
    }
    if (e.code === "Escape") { choose(-1); return true; }
    return false;
  }
  window.addEventListener("keydown", (e) => {
    if (!open) return;
    if (choice) { if (choiceKey(e)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.code === "Space" || e.code === "Enter" || e.code === "NumpadEnter") {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) press();
    }
  }, true);
  function padTick() {
    if (!open) return;
    const pressed = edges.poll();
    if (choice) {
      if (pressed.includes(14) || pressed.includes(12) || pressed.includes(102) || pressed.includes(100)) focusChoice(-1);
      if (pressed.includes(15) || pressed.includes(13) || pressed.includes(103) || pressed.includes(101)) focusChoice(1);
      if (pressed.includes(0) || pressed.includes(3)) { if (choice.focus < 0) focusChoice(1); else choose(choice.focus); }
      else if (pressed.includes(1)) choose(-1);
    } else if (pressed.includes(0)) press();
    raf = requestAnimationFrame(padTick);
  }

  // Soft blip per word (drawn straight on the audio context; Sound Off silences it through the master gain).
  function blip() {
    const ctx = sfx.getContext(), out = sfx.getOutput();
    if (!ctx || !out || ctx.state !== "running") return;
    const now = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 640 + Math.random() * 180;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // ---- pictures ----
  let cur = -1, panFlip = false;
  function loadImage(img, url) {
    return new Promise((resolve) => {
      const done = () => { img.removeEventListener("load", done); img.removeEventListener("error", done); resolve(); };
      img.addEventListener("load", done);
      img.addEventListener("error", () => { console.warn(`[Super Koy] story picture not found: ${url}`); done(); });
      setTimeout(resolve, 4000); // a slow or missing picture must not hold the story
      img.src = url;
    });
  }
  async function showPicture(name, instant) {
    const url = `${base}keyarts/${name}-1920.jpg`;
    const nxt = layers[cur < 0 ? 0 : 1 - cur], old = cur < 0 ? null : layers[cur];
    await loadImage(nxt, url);
    nxt.style.transition = "none";
    nxt.style.opacity = "0";
    nxt.style.zIndex = "2";
    nxt.classList.remove("pan-a", "pan-b");
    void nxt.offsetWidth; // restart the pan animation
    nxt.classList.add(panFlip ? "pan-b" : "pan-a");
    panFlip = !panFlip;
    void nxt.offsetWidth;
    nxt.style.transition = instant ? "none" : `opacity ${CROSSFADE_MS}ms ease-in-out`;
    nxt.style.opacity = "1";
    if (old) old.style.zIndex = "1";
    cur = layers.indexOf(nxt);
    if (!instant) await sleep(CROSSFADE_MS + 40);
    if (old) { old.style.transition = "none"; old.style.opacity = "0"; }
  }

  // ---- dialog ----
  // hold = false (T156): the line is shown in full and say() returns at once, without waiting for the next tap (buttons come next).
  async function say(step, cast, hold = true) {
    const narrator = step.who === NARRATOR; // built-in, always wins over a cast entry: no name tag at all
    const who = narrator ? { name: "", alias: "", color: "#ffd54a" } : cast[step.who] || { name: step.who, alias: "", color: "#ffd54a" };
    box.classList.toggle("narrator", narrator);
    tagName.textContent = who.name;
    tagAlias.textContent = who.alias;
    tagAlias.style.display = who.alias ? "" : "none";
    tag.style.setProperty("--tag", who.color);
    text.textContent = "";
    next.style.visibility = "hidden";
    const spans = splitWords(step.text).map((w, i, all) => {
      const s = el("span", "story-word", w);
      text.append(s, i < all.length - 1 ? document.createTextNode(" ") : "");
      return s;
    });
    box.classList.add("on");
    for (let i = 0; i < spans.length; i++) {
      spans[i].classList.add("on");
      blip();
      if (await waitPress(wordDelay(step.text.split(/\s+/)[i] || "") * 1000)) break; // a tap shows the rest at once
    }
    for (const s of spans) s.classList.add("on");
    if (!hold) return;
    next.style.visibility = "visible";
    await waitPress(); // the next tap goes on
    next.style.visibility = "hidden";
  }
  // T156: a row of big buttons under the last line (no "Selesai" button): resolves with the index picked; Enter / Space / pad A = the focused
  // one (focus starts on `focus`), Esc / pad B = `focus` too, the arrow keys / d-pad move the focus, a digit picks that button.
  function buttons(labels, focus = labels.length - 1) {
    next.style.visibility = "hidden";
    choicesBox.textContent = "";
    const list = labels.map((label, k) => {
      const b = el("button", "story-choice", String(label));
      b.dataset.choice = String(k);
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); choose(k); });
      b.addEventListener("keydown", (e) => e.preventDefault());
      choicesBox.append(b);
      return b;
    });
    list.forEach((b, k) => b.classList.toggle("focus", k === focus));
    choicesBox.style.display = "flex";
    box.classList.add("asking");
    return new Promise((resolve) => {
      choice = { resolve: (i) => resolve(i < 0 ? focus : i), count: labels.length, focus, buttons: list };
      edges.reset();
    }).finally(() => { choice = null; choicesBox.style.display = "none"; choicesBox.textContent = ""; box.classList.remove("asking"); });
  }

  // T103: a question in the box (shown at once, not word by word) with big answer buttons. opts: { who, text, choices: [string], cast, disabled: [index],
  // closeLabel }. Resolves with the picked index, or -1 for "Selesai" / Esc / pad B. Needs talk() to be open (see talkOpen / talkClose).
  function ask({ who, text: line, choices, cast = {}, disabled = [], closeLabel = "Selesai" }) {
    const c = cast[who] || { name: who, alias: "", color: "#ffd54a" };
    box.classList.remove("narrator");
    tagName.textContent = c.name;
    tagAlias.textContent = c.alias || "";
    tagAlias.style.display = c.alias ? "" : "none";
    tag.style.setProperty("--tag", c.color);
    text.textContent = line;
    next.style.visibility = "hidden";
    choicesBox.textContent = "";
    const buttons = choices.map((label, k) => {
      const b = el("button", "story-choice", String(label));
      b.disabled = disabled.includes(k);
      b.dataset.choice = String(k);
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); if (!b.disabled) choose(k); });
      b.addEventListener("keydown", (e) => e.preventDefault()); // keys are read by the window handler above
      choicesBox.append(b);
      return b;
    });
    const stop = el("button", "story-choice-stop", closeLabel);
    stop.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); choose(-1); });
    stop.addEventListener("keydown", (e) => e.preventDefault());
    choicesBox.append(stop);
    choicesBox.style.display = "flex";
    box.classList.add("on", "asking");
    return new Promise((resolve) => {
      choice = { resolve, count: choices.length, focus: -1, buttons };
      edges.reset();
    }).finally(() => { choice = null; choicesBox.style.display = "none"; choicesBox.textContent = ""; box.classList.remove("asking"); });
  }
  // A short line in the box for the quiz (right / try again): fully shown at once, goes on after `ms` or at a tap.
  async function note({ who, text: line, cast = {}, ms = 1300 }) {
    const c = cast[who] || { name: who, alias: "", color: "#ffd54a" };
    box.classList.remove("narrator");
    tagName.textContent = c.name;
    tagAlias.textContent = c.alias || "";
    tagAlias.style.display = c.alias ? "" : "none";
    tag.style.setProperty("--tag", c.color);
    text.textContent = line;
    next.style.visibility = "hidden";
    box.classList.add("on");
    await waitPress(ms);
  }

  function begin() {
    open = true;
    cur = -1; panFlip = false;
    for (const l of layers) { l.style.opacity = "0"; l.removeAttribute("src"); l.classList.remove("pan-a", "pan-b"); }
    box.classList.remove("on");
    text.textContent = "";
    errPanel.style.display = "none";
    onPress = null;
    edges.reset();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(padTick);
    root.style.display = "block";
  }
  function end() {
    open = false;
    onPress = null;
    cancelAnimationFrame(raf);
    root.style.display = "none";
    box.classList.remove("on");
  }

  async function showErrors(script) {
    const lines = script.errors;
    for (const m of lines) console.error(`[Super Koy] story script: ${m}`);
    begin();
    errPanel.textContent = "";
    errPanel.append(el("h2", null, `Story script problem (${script.id}.txt)`));
    const ul = el("ul");
    for (const m of lines.slice(0, 8)) ul.append(el("li", null, m));
    if (lines.length > 8) ul.append(el("li", null, `... and ${lines.length - 8} more`));
    errPanel.append(ul, el("p", "story-errors-hint", "Fix the file, refresh the page. Tap to go on."));
    errPanel.style.display = "block";
    await fader.fadeIn(STORY_FADE_MS);
    await waitPress();
    await fader.fadeOut(STORY_FADE_MS);
    end();
  }

  return {
    // T96: a villager's dialog over the live game (no black screen, no picture, no fader, no music): only the `say` lines are shown, in the
    // same gold box; a tap / Space / Enter / pad A goes on. Resolves after the last line. A script with errors is only logged.
    async talk(script) {
      if (!script) return;
      if (script.errors && script.errors.length) { for (const m of script.errors) console.error(`[Super Koy] story script: ${m}`); return; }
      const lines = script.steps.filter((s) => s.type === "say");
      if (!lines.length) return;
      root.classList.add("talk");
      begin();
      try { for (const st of lines) await say(st, script.cast); }
      finally { box.classList.remove("on"); end(); root.classList.remove("talk"); }
    },
    // T156: instructions in the dialog box over the live game (the sky flight): the `say` lines word by word (a tap goes on), `picture` (HTML,
    // e.g. an inline SVG) beside the text, and under the last line two buttons: again (shows the lines again from the first) and go (closes).
    // Keyboard / pad: the usual confirm (Enter / Space / A) = go. Resolves with { repeats } (how many times "again" was picked).
    async instructions(script, { picture = "", again = "Ulangi", go = "Lanjut" } = {}) {
      if (!script) return { repeats: 0 };
      if (script.errors && script.errors.length) { for (const m of script.errors) console.error(`[Super Koy] story script: ${m}`); return { repeats: 0 }; }
      const lines = script.steps.filter((s) => s.type === "say");
      if (!lines.length) return { repeats: 0 };
      root.classList.add("talk");
      begin();
      art.innerHTML = picture; art.style.display = picture ? "" : "none"; box.classList.toggle("with-art", !!picture);
      let repeats = 0;
      try {
        for (;;) {
          for (let i = 0; i < lines.length; i++) await say(lines[i], script.cast, i < lines.length - 1);
          if ((await buttons([again, go], 1)) !== 0) break;
          repeats++;
        }
      } finally { box.classList.remove("on", "with-art"); art.style.display = "none"; art.innerHTML = ""; end(); root.classList.remove("talk"); }
      return { repeats };
    },
    // T103: the dialog box stays open over the live game while `run({ ask, note })` plays a quiz; resolves with run's result.
    async quiz(run) {
      root.classList.add("talk");
      begin();
      try { return await run({ ask, note }); }
      finally { choose(-1); box.classList.remove("on"); end(); root.classList.remove("talk"); }
    },
    async play(script, opts = {}) {
      if (!script) return;
      if (script.errors && script.errors.length) { await showErrors(script); return; }
      const steps = stepsFrom(script.steps, opts.startLine);
      if (!steps.length) return;
      begin();
      try {
        const firstScene = steps.find((s) => s.type === "scene");
        if (firstScene) await showPicture(firstScene.name, true); // ready under the black before the fade in
        await fader.fadeIn(STORY_FADE_MS);
        let skipFirst = firstScene;
        for (const st of steps) {
          if (st === skipFirst) { skipFirst = null; continue; }
          if (st.type === "scene") { box.classList.remove("on"); await showPicture(st.name, false); }
          else if (st.type === "say") await say(st, script.cast);
          else if (st.type === "music") music.set(st.name);
          else if (st.type === "wait") await sleep(st.seconds * 1000);
          else if (st.type === "shake") { pics.classList.remove("shake"); void pics.offsetWidth; pics.classList.add("shake"); }
        }
      } finally {
        music.stop(1);
        box.classList.remove("on");
        await fader.fadeOut(STORY_FADE_MS);
        end();
      }
    },
  };
}
