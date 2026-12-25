// Stage music + looping ambience (T55). Web Audio buffer loops (gapless), fed through the sfx master gain
// so Sound Off mutes everything and the SFX stay on top. The top half is pure and works in Node.

export const MUSIC_VOLUME = 0.35;
export const AMBIENCE_VOLUME = 0.5;
export const FADE_IN = 1.5; // seconds
export const FADE_OUT = 0.6;

// Files for a stage: public/audio/<stageId>/bgm.mp3 and ambience.mp3 (null for a bad id). The id "title" is the title
// screen: public/audio/title/title.mp3.
// The music a stage plays (T137g): Dessert Town's hub and its 5 spokes share public/audio/candy/ (one track for the whole stage;
// the boss fight has its own music later). Every other stage plays its own folder.
export function musicId(stageId) {
  return typeof stageId === "string" && /^candy(-s\d+)?$/.test(stageId) ? "candy" : stageId;
}

// T156: the balloon sky zone (candy-sky) plays public/audio/candy/sky.mp3 when the owner adds one, else the Dessert Town music
// (audio/candy/bgm.mp3, the T137g track) - audioPaths gives that as `fallback` (createMusic loads it when the first file is missing).
export const MUSIC_FILES = { "candy-sky": { bgm: "candy/sky.mp3", fallback: "candy/bgm.mp3" } };

export function audioPaths(stageId, base = "/") {
  if (typeof stageId !== "string" || !/^[a-z0-9_-]+$/i.test(stageId)) return null;
  if (stageId === "title") return { bgm: `${base}audio/title/title.mp3`, ambience: null }; // T58: title screen music, no ambience
  const own = MUSIC_FILES[stageId];
  if (own) return { bgm: `${base}audio/${own.bgm}`, fallback: `${base}audio/${own.fallback}`, ambience: null }; // T156
  return { bgm: `${base}audio/${stageId}/bgm.mp3`, ambience: `${base}audio/${stageId}/ambience.mp3` };
}

// Gain at time t of a linear fade from `from` to `to` over `dur` seconds (clamped).
export function fadeValue(from, to, t, dur) {
  if (!Number.isFinite(t)) return t === Infinity ? to : from; // NaN / -Infinity -> start value
  if (!(dur > 0) || t >= dur) return to;
  if (t <= 0) return from;
  return from + (to - from) * (t / dur);
}

// Offset (seconds) into a looping buffer after `elapsed` seconds of playing from `offset`.
export function loopOffset(offset, elapsed, duration) {
  if (!(duration > 0) || !Number.isFinite(duration)) return 0;
  const o = Number.isFinite(offset) ? offset : 0, e = Number.isFinite(elapsed) ? elapsed : 0;
  return (((o + e) % duration) + duration) % duration;
}

// sfx = the object from createSfx (needs getContext() and getOutput()). Every call is a safe no-op without audio.
export function createMusic(sfx, base = "/") {
  const TRACKS = [["bgm", MUSIC_VOLUME], ["ambience", AMBIENCE_VOLUME]];
  let stageId = null;
  let token = 0; // bumps on every start/stop so late loads are dropped
  let want = false; // should be audible (playing, not paused)
  let tracks = []; // { buffer, vol, gain, src, startedAt, offset }
  let hold = false; // T57: loaded but kept silent until play() is called

  function begin(tr) {
    const ctx = sfx.getContext();
    if (!ctx || !tr.buffer || tr.src) return;
    const src = ctx.createBufferSource();
    src.buffer = tr.buffer;
    src.loop = true;
    src.connect(tr.gain);
    src.start(0, tr.offset);
    tr.src = src;
    tr.startedAt = ctx.currentTime;
  }
  function fadeTo(tr, target, dur) {
    const ctx = sfx.getContext();
    if (!ctx) return;
    const g = tr.gain.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + dur);
  }
  function halt(tr, delay) {
    const ctx = sfx.getContext();
    const src = tr.src;
    if (!src || !ctx) return;
    tr.offset = loopOffset(tr.offset, ctx.currentTime - tr.startedAt, tr.buffer.duration);
    tr.src = null;
    try { src.stop(ctx.currentTime + delay); } catch (e) { /* ignore */ }
  }
  function fadeIn() {
    want = true;
    for (const tr of tracks) { begin(tr); fadeTo(tr, tr.vol, FADE_IN); }
  }
  async function load(url, ctx) {
    if (!url) return null;
    try {
      const res = await fetch(url);
      const type = res.headers.get("content-type") || "";
      if (!res.ok || type.includes("text/html")) return null; // missing file (dev server answers with the page)
      return await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { return null; }
  }

  return {
    // Load (once per stage) and fade in. Safe to call before the first tap: it waits for the audio context.
    // The returned promise resolves when the buffers are ready (a missing file just gives silence, never an error).
    // opts.hold: stay silent after loading until play() (T57: the loading screen waits for this promise).
    async start(id, opts = {}) {
      if (id === stageId && tracks.length) { want = true; hold = !!opts.hold; if (!hold) fadeIn(); return; } // T137g: same track again (hub <-> spoke): play on from where it paused (a held start waits for play())
      this.stop(true);
      hold = !!opts.hold;
      const paths = audioPaths(id, base);
      if (!paths) return;
      const my = ++token;
      stageId = id;
      want = true;
      let ctx = sfx.getContext();
      for (let i = 0; !ctx && i < 600; i++) { // wait up to ~5 min for the first tap
        await new Promise((r) => setTimeout(r, 500));
        if (my !== token) return;
        ctx = sfx.getContext();
      }
      if (!ctx) return;
      const buffers = await Promise.all(TRACKS.map(([k]) => load(paths[k], ctx)));
      if (my !== token) return;
      if (!buffers[0] && paths.fallback) { buffers[0] = await load(paths.fallback, ctx); if (my !== token) return; } // T156: sky.mp3 missing -> the Dessert Town track
      tracks = TRACKS.map(([, vol], i) => {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(sfx.getOutput());
        return { buffer: buffers[i], vol, gain, src: null, startedAt: 0, offset: 0 };
      });
      if (want && !hold) fadeIn();
    },
    // End of a held start: fade in now (or as soon as the buffers arrive).
    play() { hold = false; if (tracks.length && want) fadeIn(); },
    // Pause / stage clear: fade out and remember the position.
    fadeOut(dur = FADE_OUT) {
      want = false;
      for (const tr of tracks) { fadeTo(tr, 0, dur); halt(tr, dur + 0.05); }
    },
    // T78 debug: the current gain of each track (the stage music must be 0 during the boss fight)
    id: () => stageId, // T137g: the music id loaded now (null after stop)
    info: () => ({ want, tracks: tracks.map((tr) => ({ playing: !!tr.src, gain: tr.gain.gain.value })) }),
    resume() { if (tracks.length) fadeIn(); else want = !!stageId; },
    // Leave the stage: fade out and forget the decoded buffers.
    stop(immediate = false) {
      token++;
      want = false;
      const old = tracks;
      tracks = [];
      stageId = null;
      const dur = immediate ? 0.05 : FADE_OUT;
      for (const tr of old) {
        fadeTo(tr, 0, dur);
        halt(tr, dur + 0.05);
        setTimeout(() => { try { tr.gain.disconnect(); } catch (e) { /* ignore */ } }, (dur + 0.2) * 1000);
      }
    },
  };
}
