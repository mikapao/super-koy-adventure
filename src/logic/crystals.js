// T113: the Snow Mountain crystal light puzzles (pure: no Babylon, no DOM).
// A puzzle = 3-4 ice crystals on stone pedestals. Near them the crystals SHOW the order (glow one after another with a chime, again every
// REPEAT s while it is not solved). Mikha shoots them in the same order: a right hit lights the crystal steady, a wrong hit dims all of them
// softly (no penalty) and the order shows again, all right = solved. A solved "bridge" puzzle grows a crystal ice bridge over a 24 m chasm
// (segment by segment, collision per grown segment); a solved "door" puzzle opens the sealed ice door of the cave (blocker removed).
// Defs come from the set pieces (setpieces/crystal.js, assemble.js -> stage.crystals). A run = the puzzles of one stage visit.
import { closestOnRail } from "./rail.js";

export const CRYSTAL = {
  nearR: 16,          // m from the row of crystals: closer than this the show runs
  showStep: 2.0,      // s from one crystal's glow start to the next one's (T116, owner: was 0.85)
  glowDur: 1.1,       // s one crystal glows in the show
  showTail: 0.5,      // s after the last glow before the show counts as over
  loopGap: 4.0,       // s from the LAST crystal's glow start to the FIRST crystal's glow start when the show plays again (T116)
  repeat: 4.0 - 1.1 - 0.5, // s of quiet after the show is over (= loopGap - glowDur - showTail), then the show plays again
  wrongDim: 1.1,      // s everything stays dim after a wrong hit, then the show plays again
  chordDelay: 0.8,    // s between the last right hit and the bridge / door starting to move (the happy chord plays)
  growTime: 1.5,      // s the ice bridge takes to grow over the chasm
  doorTime: 1.4,      // s the door takes to open
  radius: 0.55,       // shot hit radius of a crystal (m)
  base: 0.18,         // glow level of a quiet crystal
  aimRange: 18, aimCone: 30, // pickCrystal: metres and degrees around the facing direction
};

// The four crystal colours (index = colour id): blue, pink, yellow, green.
export const CRYSTAL_COLORS = ["#5fb4ff", "#ff7fc4", "#ffd84a", "#6fe08c"];
export const CRYSTAL_NAMES = ["blue", "pink", "yellow", "green"];

const smooth = (u) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };

// A puzzle from its def. solved = starts solved (a checkpoint jump past it).
export function createPuzzle(def, index = 0, solved = false) {
  const p = {
    def, index, id: def.id, kind: def.kind, order: def.order.slice(), n: def.order.length,
    crystals: def.crystals.map((c, i) => ({
      crystal: true, puzzle: index, id: i, x: c.x, y: c.y, z: c.z, color: c.color, radius: CRYSTAL.radius, alive: true, lit: false,
    })),
    near: false, showT: -1, showN: 0, idle: 0, progress: 0, wrongT: 0, solved: false, solvedT: -1,
  };
  if (solved) markSolved(p);
  return p;
}

// Instantly solved (a checkpoint jump past it, or the bot): all lit, bridge fully grown / door open.
export function markSolved(p) {
  p.solved = true; p.solvedT = 1e6; p.progress = p.n; p.showT = -1; p.wrongT = 0;
  for (const c of p.crystals) { c.lit = true; c.alive = false; }
}

// A run: `solvedIds` = puzzles that start solved.
export function createCrystalRun(defs, solvedIds = []) {
  const puzzles = (defs || []).map((d, i) => createPuzzle(d, i, solvedIds.includes(d.id)));
  return { puzzles, all: puzzles.flatMap((p) => p.crystals) };
}

// Puzzles whose reference point (the gap centre / the door) lies behind `point` along the rail count as solved (a Stages-panel checkpoint
// jump or the end zone). Returns the number marked.
export function solveBefore(run, rail, point, margin = 0.5) {
  if (!run || !run.puzzles.length || !rail || rail.length < 2 || !point) return 0;
  const at = closestOnRail(rail, point).t;
  let n = 0;
  for (const p of run.puzzles) {
    const ref = p.def.ref || p.def;
    if (!p.solved && closestOnRail(rail, ref).t < at - margin) { markSolved(p); n++; }
  }
  return n;
}

function startShow(p) { p.showT = 0; p.showN = 0; }

// Time. `near` = Mikha is within CRYSTAL.nearR of the puzzle. Returns events: { type: "show", index (crystal id), color } for each crystal the
// show lights (main.js plays its chime).
export function stepPuzzle(p, dt, near) {
  const ev = [];
  if (p.solved) { p.solvedT += dt; return ev; }
  if (p.wrongT > 0) { // dimmed after a wrong hit; then the order shows again
    p.wrongT -= dt; p.near = near;
    if (p.wrongT <= 0) { p.wrongT = 0; p.idle = 0; if (near) startShow(p); }
    return ev;
  }
  if (!near) { p.near = false; p.showT = -1; return ev; }
  if (!p.near) { p.near = true; p.idle = 0; startShow(p); } // she comes near: the show starts at once
  if (p.showT >= 0) {
    p.showT += dt;
    while (p.showN < p.n && p.showT >= p.showN * CRYSTAL.showStep) {
      const id = p.order[p.showN];
      ev.push({ type: "show", index: id, color: p.crystals[id].color });
      p.showN++;
    }
    const over = p.showT - ((p.n - 1) * CRYSTAL.showStep + CRYSTAL.glowDur + CRYSTAL.showTail);
    if (over >= 0) { p.showT = -1; p.idle = over; } // the time left over in this frame counts as quiet time (slow frames do not stretch the 4 s)
  } else {
    p.idle += dt;
    if (p.idle >= CRYSTAL.repeat) { const over = p.idle - CRYSTAL.repeat; startShow(p); p.showT = over; } // ... and as show time
  }
  return ev;
}

// A bolt hit crystal `ci` of puzzle p: "right" (lit steady), "solved" (the last right one), "wrong" (all dim, order shows again) or "ignored".
export function hitCrystal(p, ci) {
  const c = p && p.crystals[ci];
  if (!c || p.solved || !c.alive || p.wrongT > 0) return "ignored";
  if (c.lit) return "ignored";
  p.showT = -1; // a hit ends the show in progress
  p.idle = 0;
  if (ci === p.order[p.progress]) {
    c.lit = true; c.alive = false; p.progress++; // a lit crystal lets shots fly past (they must not be eaten on the way to the next one)
    if (p.progress >= p.n) { p.solved = true; p.solvedT = 0; for (const k of p.crystals) { k.lit = true; k.alive = false; } return "solved"; }
    return "right";
  }
  for (const k of p.crystals) { k.lit = false; k.alive = true; }
  p.progress = 0; p.wrongT = CRYSTAL.wrongDim;
  return "wrong";
}

// Glow level 0..1 of crystal i (the view): steady when lit or solved, a soft pulse while the show lights it, dim otherwise.
export function crystalLevel(p, i, time = 0) {
  const B = CRYSTAL.base;
  if (p.solved) return 0.85 + 0.15 * Math.sin(time * 2.2 + i);
  if (p.wrongT > 0) return B * 0.6;
  if (p.showT >= 0) {
    const k = p.order.indexOf(i), u = (p.showT - k * CRYSTAL.showStep) / CRYSTAL.glowDur;
    if (u >= 0 && u < 1) return B + (1 - B) * Math.sin(Math.PI * u);
    return B;
  }
  return p.crystals[i].lit ? 1 : B;
}

// ---- the bridge / the door ----
// Growth 0..1 of the bridge (or the door) after the solve (chord delay, then growTime / doorTime).
export function growth(p, time = p.kind === "door" ? CRYSTAL.doorTime : CRYSTAL.growTime) {
  if (!p.solved) return 0;
  return Math.max(0, Math.min(1, (p.solvedT - CRYSTAL.chordDelay) / time));
}
// Bridge: how many of its `segs` segments are shown (ceil) and how many are fully grown = walkable (floor).
export function segmentsShown(p) { return p.kind === "bridge" ? Math.ceil(growth(p) * p.def.bridge.segs.length - 1e-9) + 0 : 0; }
export function segmentsWalkable(p) { return p.kind === "bridge" ? Math.floor(growth(p) * p.def.bridge.segs.length + 1e-9) : 0; }
// Segment i's grow scale 0..1 (smooth), for the view.
export function segmentScale(p, i) { return smooth(growth(p) * p.def.bridge.segs.length - i); }
// Door: open 0..1 (smooth) for the view; blocks while it is not fully open.
export const doorOpen = (p) => (p.kind === "door" ? smooth(growth(p)) : 0);
export const doorBlocks = (p) => p.kind === "door" && growth(p) < 1;

// The extra collision pieces right now: the grown bridge segments and the closed doors (obox pieces, same shape as stage pieces).
export function worldPieces(run) {
  const out = [];
  for (const p of run.puzzles) {
    if (p.kind === "bridge") { const k = segmentsWalkable(p); for (let i = 0; i < k; i++) out.push(...p.def.bridge.segs[i].pieces); }
    else if (doorBlocks(p)) out.push(...p.def.door.pieces);
  }
  return out;
}
// Changes when worldPieces changes (main.js rebuilds the collision world then).
export function worldSignature(run) {
  return run.puzzles.map((p) => (p.kind === "bridge" ? segmentsWalkable(p) : doorBlocks(p) ? "d" : "o")).join(",");
}

// The crystal Mikha would hit: smallest angle off her facing within aimCone, up to aimRange metres; only crystals still shootable. Null when none.
export function pickCrystal(origin, yaw, run, { range = CRYSTAL.aimRange, coneDeg = CRYSTAL.aimCone } = {}) {
  if (!run) return null;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), minCos = Math.cos((coneDeg * Math.PI) / 180);
  let best = null, bestCos = -2;
  for (const c of run.all) {
    if (!c.alive) continue;
    const dx = c.x - origin.x, dz = c.z - origin.z, d = Math.hypot(dx, dz);
    if (d > range) continue;
    const cs = d > 1e-6 ? (dx * fx + dz * fz) / d : 1;
    if (cs < minCos - 1e-9) continue;
    if (cs > bestCos) { best = c; bestCos = cs; }
  }
  return best;
}
