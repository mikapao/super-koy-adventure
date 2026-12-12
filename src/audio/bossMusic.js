// T78: the forest boss track (public/audio/story/forest-boss.mp3), one shared player. The story starts it at
// [music forest-boss] and keeps it playing when the story ends; main.js carries it through the fight and fades it out
// at the defeat fade. Plays through the sfx master gain (Sound Off mutes it) at the stage music volume.

import { MUSIC_VOLUME, loopOffset } from "./music.js";

export const BOSS_TRACK = "forest-boss";
export const BOSS_FADE_IN = 1.5;
export const BOSS_FADE_OUT = 1;

export function bossTrackUrl(base = "/", track = BOSS_TRACK) { return `${base}audio/story/${track}.mp3`; }

// sfx = createSfx object. log = optional (text) => void for the ?stats console log.
// T128: opts.track = the track name (default forest-boss); opts.fallback = a track played instead when that file does not exist
// (the Ice Wolf trial: snow-boss, else forest-boss).
export function createBossMusic(sfx, base = "/", log = null, { track = BOSS_TRACK, fallback = null } = {}) {
  let want = false; // should exist (started and not faded out)
  let paused = false;
  let token = 0;
  let buffer = null;
  let cur = null; // { gain, src, startedAt }
  let offset = 0;
  let sources = 0; // how many playbacks were started since the last start() (stays 1 when it is never restarted)
  const say = (t) => { if (log) log(`[boss music${track === BOSS_TRACK ? "" : " " + track}] ${t}`); };

  function begin(fade) {
    const ctx = sfx.getContext();
    if (!ctx || !buffer || cur) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + fade);
    gain.connect(sfx.getOutput());
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start(0, offset);
    cur = { gain, src, startedAt: ctx.currentTime };
    sources++;
    say(`source started (#${sources}) at ${offset.toFixed(1)} s`);
  }
  function end(sec) {
    const c = cur, ctx = sfx.getContext();
    cur = null;
    if (!c || !ctx) return;
    const g = c.gain.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + sec);
    try { c.src.stop(now + sec + 0.05); } catch (e) { /* ignore */ }
    setTimeout(() => { try { c.gain.disconnect(); } catch (e) { /* ignore */ } }, (sec + 0.3) * 1000);
    return c;
  }

  return {
    // Starts the track (no-op when it is already playing or loading: never restarts).
    async start() {
      if (want) return;
      want = true; paused = false; offset = 0; sources = 0;
      const my = ++token;
      say("start");
      let ctx = sfx.getContext();
      for (let i = 0; !ctx && i < 600; i++) {
        await new Promise((r) => setTimeout(r, 500));
        if (my !== token) return;
        ctx = sfx.getContext();
      }
      if (!ctx) return;
      for (const name of fallback ? [track, fallback] : [track]) {
        if (buffer) break;
        try {
          const res = await fetch(bossTrackUrl(base, name));
          const type = res.headers.get("content-type") || "";
          if (res.ok && !type.includes("text/html")) { buffer = await ctx.decodeAudioData(await res.arrayBuffer()); say(`track ${name}`); }
        } catch (e) { buffer = null; }
        if (my !== token) return;
      }
      if (my !== token || !buffer) return;
      if (want && !paused) begin(BOSS_FADE_IN);
    },
    // Pause menu: silence now, remember the position.
    pause() {
      if (!want || paused) return;
      paused = true;
      const ctx = sfx.getContext(), c = cur;
      if (c && ctx && buffer) offset = loopOffset(offset, ctx.currentTime - c.startedAt, buffer.duration);
      end(0.3);
      say("paused");
    },
    resume() {
      if (!want || !paused) return;
      paused = false;
      begin(0.5);
      say("resumed");
    },
    // Fade out and forget (the defeat fade, leaving the stage).
    fadeOut(sec = BOSS_FADE_OUT) {
      if (!want) return;
      want = false; paused = false; token++;
      end(sec);
      say(`fade out over ${sec} s`);
    },
    isActive: () => want,
    info: () => ({ active: want, paused, sources, playing: !!cur, gain: cur ? cur.gain.gain.value : 0 }),
  };
}
