// T104: the cooking memory card game (pure: no DOM, no Babylon). 12 face-down cards = 6 pairs of ingredients. Flip two: a match stays
// open (+1 for the quest, main.js saves it), a mismatch stays face up until the caller calls hideMismatch() (the UI waits ~1 s), then both flip
// back. No third flip while two are open. No move limit, no timer, nothing is ever lost.
export const PAIRS = 6;
export const ROUNDS = 3; // T105: the cook quest = 3 rounds, each a fresh deal of 6 pairs (a different ingredient set per round)
export const SETS = [
  { name: "Sup sayur", items: [
    { id: "carrot", emoji: "\u{1F955}", name: "Wortel" },
    { id: "potato", emoji: "\u{1F954}", name: "Kentang" },
    { id: "onion", emoji: "\u{1F9C5}", name: "Bawang" },
    { id: "mushroom", emoji: "\u{1F344}", name: "Jamur" },
    { id: "fish", emoji: "\u{1F41F}", name: "Ikan" },
    { id: "bread", emoji: "\u{1F35E}", name: "Roti" },
  ] },
  { name: "Roti dan kue", items: [
    { id: "egg", emoji: "\u{1F95A}", name: "Telur" },
    { id: "milk", emoji: "\u{1F95B}", name: "Susu" },
    { id: "croissant", emoji: "\u{1F950}", name: "Croissant" },
    { id: "baguette", emoji: "\u{1F956}", name: "Roti panjang" },
    { id: "cookie", emoji: "\u{1F36A}", name: "Kue kering" },
    { id: "cupcake", emoji: "\u{1F9C1}", name: "Kue mangkuk" },
  ] },
  { name: "Buah dan kue manis", items: [
    { id: "apple", emoji: "\u{1F34E}", name: "Apel" },
    { id: "banana", emoji: "\u{1F34C}", name: "Pisang" },
    { id: "strawberry", emoji: "\u{1F353}", name: "Stroberi" },
    { id: "grapes", emoji: "\u{1F347}", name: "Anggur" },
    { id: "orange", emoji: "\u{1F34A}", name: "Jeruk" },
    { id: "cake", emoji: "\u{1F370}", name: "Kue" },
  ] },
];
export const INGREDIENTS = SETS[0].items; // round 1
export const setOfRound = (round) => SETS[Math.max(0, Math.min(ROUNDS - 1, Number.isInteger(round) ? round : 0))];

export function rng(seed) { // mulberry32: the same seed gives the same deal
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A new board for ingredient set `round` (0..2). `found` pairs (0..6) start open (T105: the saved counter is rounds now, so main.js passes 0); the rest are face down.
// cards: [{ kind: ingredient index 0..5, state: "down" | "up" | "matched" }]; open = indexes of the face-up unmatched cards (0..2).
export function createMemory({ seed = 1, found = 0, round = 0 } = {}) {
  const r = rng(seed);
  const kinds = [];
  for (let i = 0; i < PAIRS; i++) kinds.push(i, i);
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(r() * (i + 1))); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const n = Math.max(0, Math.min(PAIRS, Number.isInteger(found) ? found : 0));
  const cards = kinds.map((kind) => ({ kind, state: kind < n ? "matched" : "down" }));
  return { cards, open: [], found: n, mismatch: false, round: Math.max(0, Math.min(ROUNDS - 1, Number.isInteger(round) ? round : 0)) };
}

export const isDone = (run) => run.found >= PAIRS;
// Flip card `i`. -> { result: "none" | "flip" | "match" | "mismatch", a?, b? }
//   none: ignored (bad index, already open / matched, or two cards are still open); flip: the first card of a try is up;
//   match: the second matched (both stay open, run.found + 1); mismatch: both stay up until hideMismatch(run).
export function flipCard(run, i) {
  const c = run.cards[i];
  if (!c || c.state !== "down" || run.open.length >= 2) return { result: "none" };
  c.state = "up";
  run.open.push(i);
  if (run.open.length === 1) return { result: "flip", a: i };
  const [a, b] = run.open;
  if (run.cards[a].kind === run.cards[b].kind) {
    run.cards[a].state = "matched"; run.cards[b].state = "matched";
    run.open = []; run.found++;
    return { result: "match", a, b };
  }
  run.mismatch = true;
  return { result: "mismatch", a, b };
}
// After a mismatch the two cards flip back face down.
export function hideMismatch(run) {
  if (!run.mismatch) return false;
  for (const i of run.open) run.cards[i].state = "down";
  run.open = []; run.mismatch = false;
  return true;
}
// Keyboard / pad cursor on a grid with `cols` columns (12 cards): moves one step, stays inside the grid.
export function moveCursor(i, dir, cols) {
  const n = PAIRS * 2, rows = n / cols;
  let x = i % cols, y = Math.floor(i / cols);
  if (dir === "left") x = Math.max(0, x - 1);
  else if (dir === "right") x = Math.min(cols - 1, x + 1);
  else if (dir === "up") y = Math.max(0, y - 1);
  else if (dir === "down") y = Math.min(rows - 1, y + 1);
  return y * cols + x;
}
