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
    const notes = SOUNDS[name];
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

  const api = {
    unlock,
    play,
    getContext: () => ctx, // for the music module (T55); null until the first tap
    getOutput: () => master,
    isMuted: () => muted,
    setMuted(b) { muted = !!b; saveMuted(storage, muted); applyVolume(); },
    toggleMuted() { api.setMuted(!muted); return muted; },
  };
  for (const name of Object.keys(SOUNDS)) api[name] = () => play(name);
  return api;
}
