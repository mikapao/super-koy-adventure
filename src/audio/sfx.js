// Soft magical chimes, synthesised with Web Audio (no audio files).
// The top half is pure (note tables, envelope maths, mute state) and works in Node.
// createSfx() is the only part that needs `AudioContext`; without one every call is a quiet no-op.

export const MASTER_VOLUME = 0.4;
export const MUTE_KEY = "ska.muted";

// MIDI note number -> frequency in Hz (A4 = 69 = 440 Hz).
export function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// Gentle percussive envelope: linear rise over `attack`, then exponential-style fall to 0 at `dur`.
// Returns a gain 0..1 for time t (seconds since the note began).
export function envelope(t, attack, dur) {
  if (t < 0 || t >= dur) return 0;
  if (t < attack) return attack > 0 ? t / attack : 1;
  const k = (t - attack) / Math.max(1e-6, dur - attack); // 0..1 through the decay
  return Math.pow(1 - k, 2);
}

// Each sound is a list of notes: { at (s after start), midi, dur, gain, type, slideTo (midi, optional) }.
// Notes are pitched in the C-major pentatonic family so everything sounds friendly together.
const N = (at, midi, dur, gain = 0.5, type = "sine", slideTo) => ({ at, midi, dur, gain, type, slideTo });

export const SOUNDS = {
  jump: [N(0, 72, 0.16, 0.45, "sine", 79)],
  land: [N(0, 55, 0.1, 0.5, "sine", 48)],
  shot: [N(0, 88, 0.12, 0.3, "triangle"), N(0.04, 91, 0.14, 0.25, "sine"), N(0.08, 95, 0.16, 0.2, "sine")],
  hit: [N(0, 84, 0.12, 0.45, "triangle"), N(0, 96, 0.08, 0.15, "sine")],
  poof: [N(0, 79, 0.2, 0.4, "triangle"), N(0.05, 86, 0.2, 0.3, "sine"), N(0.1, 91, 0.25, 0.25, "sine"), N(0.14, 96, 0.3, 0.2, "sine")],
  gem: [N(0, 88, 0.3, 0.4, "sine"), N(0, 100, 0.25, 0.15, "sine"), N(0.07, 93, 0.35, 0.35, "sine")],
  checkpoint: [N(0, 76, 0.3, 0.45, "sine"), N(0.14, 83, 0.5, 0.45, "sine"), N(0.14, 95, 0.4, 0.12, "sine")],
  hurt: [N(0, 55, 0.28, 0.5, "sine", 50)],
  clear: [N(0, 72, 0.3, 0.4, "sine"), N(0.14, 76, 0.3, 0.4, "sine"), N(0.28, 79, 0.3, 0.4, "sine"), N(0.42, 84, 0.7, 0.45, "sine"), N(0.42, 96, 0.5, 0.12, "sine")],
  button: [N(0, 84, 0.06, 0.3, "triangle")],
};

// T105: later note sounds (kept apart from SOUNDS, the ten chimes of T26).
export const EXTRA_SOUNDS = {
  // T105: a soft flat "wah-wah" horn for a missed fishing tap: two muted descending notes (triangle + a faint octave above so phone speakers
  // carry it), quiet and short (~0.45 s).
  miss: [N(0, 55, 0.22, 0.22, "triangle", 53), N(0, 67, 0.2, 0.06, "sine", 65), N(0.22, 51, 0.26, 0.22, "triangle", 47), N(0.22, 63, 0.24, 0.06, "sine", 59)],
  // T113: the crystal puzzles. One bell chime per crystal colour (blue, pink, yellow, green: G5 C6 E6 G6, pentatonic like the rest), a soft low
  // "bloop" for a wrong hit, a happy rising chord when the puzzle is solved.
  crystalA: [N(0, 79, 0.7, 0.34, "sine"), N(0, 91, 0.5, 0.09, "sine")],
  crystalB: [N(0, 84, 0.7, 0.34, "sine"), N(0, 96, 0.5, 0.09, "sine")],
  crystalC: [N(0, 88, 0.7, 0.34, "sine"), N(0, 100, 0.5, 0.09, "sine")],
  crystalD: [N(0, 91, 0.7, 0.32, "sine"), N(0, 103, 0.5, 0.08, "sine")],
  crystalWrong: [N(0, 64, 0.3, 0.26, "sine", 55), N(0.05, 52, 0.28, 0.12, "triangle", 48)],
  // T114: the falling icicles: a tiny shaky tinkle when one starts to warn, a bright glassy crack + tinkles when it shatters (soft, short)
  icicleShake: [N(0, 100, 0.07, 0.12, "sine", 102), N(0.05, 103, 0.07, 0.1, "sine", 99), N(0.1, 100, 0.07, 0.1, "sine", 103)],
  icicleCrack: [N(0, 96, 0.09, 0.3, "triangle", 70), N(0, 108, 0.12, 0.12, "sine", 100), N(0.05, 103, 0.18, 0.15, "sine", 96), N(0.09, 108, 0.2, 0.1, "sine", 103), N(0.13, 100, 0.25, 0.1, "sine", 108)],
  // T136b: the soggy biscuit raft: a soft low wobbly "squelch" (two quick downward slides) when it starts to wobble and again as it sinks
  squelch: [N(0, 62, 0.14, 0.3, "sine", 50), N(0.1, 58, 0.18, 0.26, "triangle", 45), N(0.1, 70, 0.12, 0.06, "sine", 62)],
  // T139: a Spoke 4 crumble tile / span: a soft crunchy "crumble" (quick low triangle ticks sliding down) when it starts to shake and as it drops
  crumble: [N(0, 64, 0.07, 0.22, "triangle", 57), N(0.06, 60, 0.07, 0.2, "triangle", 52), N(0.12, 57, 0.1, 0.18, "triangle", 48), N(0.12, 76, 0.05, 0.05, "sine", 70)],
  crystalDone: [N(0, 72, 0.9, 0.3, "sine"), N(0.07, 76, 0.9, 0.3, "sine"), N(0.14, 79, 0.9, 0.3, "sine"), N(0.21, 84, 1.1, 0.32, "sine"), N(0.21, 96, 0.8, 0.1, "sine")],
  // T156: the balloon sky zone. boing = a bump into a candy (soft and round, never harsh: a low sine springing up and back down twice, a faint
  // octave over it); puff = a soft little cloud puff at the window's edge; whoosh = the take-off (a soft rising sweep, T157 at the hub; the
  // flight's start after the 3-2-1).
  boing: [N(0, 50, 0.16, 0.32, "sine", 62), N(0.12, 62, 0.2, 0.26, "sine", 55), N(0.3, 57, 0.18, 0.16, "sine", 60), N(0, 74, 0.14, 0.05, "sine", 86)],
  puff: [N(0, 79, 0.12, 0.1, "sine", 72), N(0.03, 84, 0.12, 0.06, "triangle", 77)],
  whoosh: [N(0, 55, 0.5, 0.16, "sine", 67), N(0.12, 62, 0.55, 0.12, "sine", 74), N(0.25, 67, 0.6, 0.08, "triangle", 79)],
};

// T78: the boss sounds need noise, so they are parameter tables (not note lists). Times in seconds, pitches in Hz.
export const BOSS_SOUNDS = {
  // A short stone crunch: low-passed noise burst + a low thump + a few tiny crackle clicks.
  rockCrush: {
    dur: 0.34,
    noise: { dur: 0.3, lpFrom: 1400, lpTo: 600, gain: 0.5 },
    thump: { from: 90, to: 55, dur: 0.2, gain: 0.6 },
    clicks: [{ at: 0.03, hz: 1800 }, { at: 0.08, hz: 1200 }, { at: 0.13, hz: 900 }],
  },
  // A big cartoon growl: low sawtooth with a slow pitch rise-then-fall and a 7 Hz wobble, soft, with a little noise.
  roar: {
    dur: 1.0,
    type: "sawtooth",
    pitch: [{ at: 0, hz: 70 }, { at: 0.35, hz: 110 }, { at: 1.0, hz: 72 }],
    vibratoHz: 7, vibratoDepth: 6,
    filterHz: 420, filterQ: 1.2,
    attack: 0.12, gain: 0.5,
    noise: { gain: 0.12, hz: 500 },
  },
};

// T112: the wind whoosh (continuous, see createSfx().wind): band-pass noise, soft.
export const WIND_SOUND = { gain: 0.45, hzLow: 320, hzHigh: 900 };

// Mute state kept in a Storage-like object ({ getItem, setItem }); null storage = not remembered.
export function loadMuted(storage) {
  try { return !!storage && storage.getItem(MUTE_KEY) === "1"; } catch (e) { return false; }
}
export function saveMuted(storage, muted) {
  try { if (storage) storage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) { /* ignore */ }
}

// Creates the sound player. `storage` is window.localStorage (or null).
// Returns { unlock(), play(name), setMuted(b), isMuted(), toggleMuted(), jump(), land(), ... one method per sound }.
export function createSfx(storage = null) {
  let muted = loadMuted(storage);
  let ctx = null, master = null;
  let lastAt = {}; // sound name -> ctx time, so a sound never stacks on itself within 40 ms

  function applyVolume() {
    if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
  }

  // Call from a user gesture (tap / key). Creates (or resumes) the audio context.
  function unlock() {
    try {
      if (!ctx) {
        const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.connect(ctx.destination);
        applyVolume();
      }
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { ctx = null; }
  }

  function play(name) {
    const notes = SOUNDS[name] || EXTRA_SOUNDS[name];
    if (!notes || !ctx || muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (lastAt[name] !== undefined && now - lastAt[name] < 0.04) return;
    lastAt[name] = now;
    for (const n of notes) {
      const t0 = now + n.at;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(midiToHz(n.midi), t0);
      if (n.slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(midiToHz(n.slideTo), t0 + n.dur);
      const attack = 0.008;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(n.gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    }
  }

  let noiseBuf = null;
  function noise(seconds) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    return src;
  }
  // Starts a one-shot oscillator through its own envelope into `dest`.
  function blip(type, hzFrom, hzTo, t0, dur, peak, dest) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hzFrom, t0);
    if (hzTo !== hzFrom) osc.frequency.exponentialRampToValueAtTime(hzTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  let roarUntil = 0; // ctx time the current roar ends: no stacking
  function playBoss(name) {
    const def = BOSS_SOUNDS[name];
    if (!def || !ctx || muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (name === "roar" && now < roarUntil) return;
    if (lastAt[name] !== undefined && now - lastAt[name] < 0.04) return;
    lastAt[name] = now;
    if (name === "roar") {
      roarUntil = now + def.dur;
      const end = now + def.dur;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0, now);
      out.gain.linearRampToValueAtTime(def.gain, now + def.attack);
      out.gain.linearRampToValueAtTime(def.gain * 0.8, now + def.dur * 0.6);
      out.gain.linearRampToValueAtTime(0, end);
      const filt = ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = def.filterHz;
      filt.Q.value = def.filterQ;
      filt.connect(out);
      out.connect(master);
      const osc = ctx.createOscillator();
      osc.type = def.type;
      osc.frequency.setValueAtTime(def.pitch[0].hz, now);
      for (const p of def.pitch.slice(1)) osc.frequency.linearRampToValueAtTime(p.hz, now + p.at);
      const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
      lfo.frequency.value = def.vibratoHz;
      lfoGain.gain.value = def.vibratoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(filt);
      const n = noise(def.dur), ng = ctx.createGain();
      ng.gain.value = def.noise.gain;
      const nf = ctx.createBiquadFilter();
      nf.type = "lowpass";
      nf.frequency.value = def.noise.hz;
      n.connect(nf);
      nf.connect(ng);
      ng.connect(out);
      for (const o of [osc, lfo, n]) { o.start(now); o.stop(end + 0.05); }
      return;
    }
    // rockCrush
    const nz = def.noise, nsrc = noise(nz.dur), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
    nf.type = "lowpass";
    nf.frequency.setValueAtTime(nz.lpFrom, now);
    nf.frequency.exponentialRampToValueAtTime(nz.lpTo, now + nz.dur);
    ng.gain.setValueAtTime(0, now);
    ng.gain.linearRampToValueAtTime(nz.gain, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + nz.dur);
    nsrc.connect(nf);
    nf.connect(ng);
    ng.connect(master);
    nsrc.start(now);
    nsrc.stop(now + nz.dur + 0.02);
    blip("sine", def.thump.from, def.thump.to, now, def.thump.dur, def.thump.gain, master);
    for (const c of def.clicks) blip("square", c.hz, c.hz * 0.6, now + c.at, 0.018, 0.08, master);
  }

  // T112: the wind's whoosh: looped noise through a band-pass filter, its loudness and pitch follow `level` (0..1, set every frame by
  // main.js). Soft (WIND_GAIN at most), silent at 0, and muted with everything else (the master gain). Made on the first level > 0.
  let windNodes = null;
  function wind(level) {
    const l = Math.min(1, Math.max(0, +level || 0));
    if (!ctx || (!windNodes && l <= 0.01)) return;
    if (!windNodes) {
      const src = noise(1), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = "bandpass"; f.Q.value = 0.7; f.frequency.value = WIND_SOUND.hzLow;
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
      windNodes = { f, g };
    }
    const now = ctx.currentTime;
    windNodes.g.gain.setTargetAtTime(l * WIND_SOUND.gain, now, 0.08);
    windNodes.f.frequency.setTargetAtTime(WIND_SOUND.hzLow + (WIND_SOUND.hzHigh - WIND_SOUND.hzLow) * l, now, 0.12);
  }

  const api = {
    unlock,
    wind,
    play,
    getContext: () => ctx, // for the music module (T55); null until the first tap
    getOutput: () => master,
    isMuted: () => muted,
    setMuted(b) { muted = !!b; saveMuted(storage, muted); applyVolume(); },
    toggleMuted() { api.setMuted(!muted); return muted; },
  };
  for (const name of Object.keys(SOUNDS)) api[name] = () => play(name);
  for (const name of Object.keys(EXTRA_SOUNDS)) api[name] = () => play(name); // T105: miss()
  api.crystal = (i) => play(["crystalA", "crystalB", "crystalC", "crystalD"][((i | 0) % 4 + 4) % 4]); // T113: the chime of crystal colour i
  for (const name of Object.keys(BOSS_SOUNDS)) api[name] = () => playBoss(name); // T78: rockCrush(), roar()
  return api;
}
