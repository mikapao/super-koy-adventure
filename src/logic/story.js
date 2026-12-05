// Story scripts (T59). Pure text parsing, no Babylon / DOM, so it runs in Node tests.
//
// A script is a plain text file (public/story/<id>.txt):
//   # a note (ignored)          [scene forest_scene01]   picture        [music forest-a] / [music off]
//   mikha: Hello!   narrator: ...  (no name tag)   [wait 2]  pause 2 s                     [shake]  small screen shake
// The cast file (public/story/cast.txt) has one line per character:   key = Name | Alias | #colour

export const BOX_LIMIT = 140; // most characters in one dialog box (about three lines on a phone)
export const COMMANDS = ["scene", "music", "wait", "shake"];
export const MAX_WAIT = 30;
export const NARRATOR = "narrator"; // built-in speaker: no cast entry needed, no name tag

const NAME_RE = /^[a-z0-9_-]+$/i;
const COLOUR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const clean = (text) => String(text == null ? "" : text).replace(/^﻿/, "").split(/\r\n|\r|\n/);

// Cast file -> { cast: { key: { name, alias, color } }, errors: [{ line, message }] }
export function parseCast(text) {
  const cast = {}, errors = [];
  clean(text).forEach((raw, i) => {
    const line = i + 1, s = raw.trim();
    if (!s || s.startsWith("#")) return;
    const eq = s.indexOf("=");
    if (eq < 1) { errors.push({ line, message: `Cast line should look like  key = Name | Alias | #colour  (got "${s}")` }); return; }
    const key = s.slice(0, eq).trim().toLowerCase();
    const parts = s.slice(eq + 1).split("|").map((p) => p.trim());
    if (!NAME_RE.test(key)) { errors.push({ line, message: `Cast key "${key}" may only use letters, numbers, - and _` }); return; }
    if (!parts[0]) { errors.push({ line, message: `Cast line "${key}" has no name` }); return; }
    const color = parts[2] || "#ffd54a";
    if (!COLOUR_RE.test(color)) { errors.push({ line, message: `Colour "${color}" should look like #ffd54a` }); return; }
    cast[key] = { name: parts[0], alias: parts[1] || "", color };
  });
  return { cast, errors };
}

// Script text -> { steps, errors }. Steps carry their line number:
//   { type: "scene", name } { type: "say", who, text } { type: "music", name (null = off) } { type: "wait", seconds } { type: "shake" }
// `cast` (from parseCast) is optional; when given, an unknown speaker is an error.
export function parseScript(text, cast = null) {
  const steps = [], errors = [];
  let haveScene = false;
  const err = (line, message) => errors.push({ line, message });
  clean(text).forEach((raw, i) => {
    const line = i + 1, s = raw.trim();
    if (!s || s.startsWith("#")) return;
    const cmd = /^\[([^\]]*)\]\s*(?:#.*)?$/.exec(s);
    if (s.startsWith("[")) {
      if (!cmd) { err(line, `A [command] line must end with ]  (got "${s}")`); return; }
      const [name, ...args] = cmd[1].trim().split(/\s+/);
      const arg = args.join(" ");
      const lower = (name || "").toLowerCase();
      if (!COMMANDS.includes(lower)) { err(line, `Unknown command [${name}]. Known commands: ${COMMANDS.join(", ")}`); return; }
      if (lower === "scene") {
        if (!arg) err(line, "[scene] needs a picture name, like [scene forest_scene01]");
        else if (!NAME_RE.test(arg)) err(line, `Picture name "${arg}" may only use letters, numbers, - and _ (no .jpg)`);
        else { steps.push({ type: "scene", line, name: arg }); haveScene = true; }
      } else if (lower === "music") {
        if (!arg) err(line, "[music] needs a name, like [music forest-a], or [music off]");
        else if (arg.toLowerCase() === "off") steps.push({ type: "music", line, name: null });
        else if (!NAME_RE.test(arg)) err(line, `Music name "${arg}" may only use letters, numbers, - and _ (no .mp3)`);
        else steps.push({ type: "music", line, name: arg });
      } else if (lower === "wait") {
        const n = Number(arg);
        if (!arg || !Number.isFinite(n) || n < 0 || n > MAX_WAIT) err(line, `[wait] needs a number of seconds from 0 to ${MAX_WAIT}, like [wait 2]`);
        else steps.push({ type: "wait", line, seconds: n });
      } else {
        if (arg) err(line, "[shake] takes nothing after it");
        else steps.push({ type: "shake", line });
      }
      return;
    }
    const say = /^([a-z0-9_-]+)\s*:\s*(.*)$/i.exec(s);
    if (!say) { err(line, `I do not understand this line. A dialog line looks like  mikha: Hello!  (got "${s}")`); return; }
    const who = say[1].toLowerCase(), body = say[2].trim();
    if (cast && who !== NARRATOR && !cast[who]) { err(line, `Unknown speaker "${say[1]}". The cast has: ${Object.keys(cast).join(", ") || "(nobody)"}`); return; }
    if (!body) { err(line, `"${say[1]}:" has no text after it`); return; }
    if (body.length > BOX_LIMIT) { err(line, `This line is ${body.length} characters; the box fits ${BOX_LIMIT}. Split it into two lines.`); return; }
    if (!haveScene) { err(line, "Put a [scene ...] line before the first dialog line"); return; }
    steps.push({ type: "say", line, who, text: body });
  });
  return { steps, errors };
}

// ?story=<id>&line=N: the steps to play when starting at line N. The picture and music that were set before line N
// are applied first (without dialog), then everything from line N on.
export function stepsFrom(steps, startLine) {
  if (!(startLine > 1)) return steps.slice();
  let scene = null, music = null;
  const rest = [];
  for (const st of steps) {
    if (st.line >= startLine) rest.push(st);
    else if (st.type === "scene") scene = st;
    else if (st.type === "music") music = st;
  }
  return [...(music ? [music] : []), ...(scene && !(rest[0] && rest[0].type === "scene") ? [scene] : []), ...rest];
}

// Words of a dialog line, each keeping its trailing space, for word-by-word display.
export function splitWords(text) {
  return String(text || "").split(/\s+/).filter(Boolean);
}

// Seconds to wait after showing `word` (a little longer after punctuation).
export function wordDelay(word, base = 0.16) {
  const w = String(word || "");
  if (/[.!?]["')]?$/.test(w)) return base + 0.32;
  if (/[,;:]["')]?$/.test(w)) return base + 0.14;
  return base;
}

// One readable line per error for the screen / console: "forest-intro.txt line 7: message".
export function formatErrors(file, errors) {
  return errors.map((e) => `${file} line ${e.line}: ${e.message}`);
}
