// T139: the three seal switches of Spoke 4 Crumbly Biscuit Ruins (the sunken cookie courtyard). Pure: no Babylon, no DOM.
// Each seal is a purple candy medallion on a biscuit pedestal: a stage piece (a `disc`, `seal: 0 | 1 | 2`: the medallion she stands on) she
// reaches through its own small challenge (T139b: off the main line, any order). Standing on the medallion lights its seal (a chime, the glow;
// T139b: it sinks SEALS.sink m and its collision follows: sealWorldPieces); a lit seal stays lit for this visit (a fall or a
// respawn at CP4 never puts it out: the rule stays simple and fair). When all three are lit, the arch gate at the top of the up-steps opens:
// its door slabs (movers with `gate: true`, logic/movers.js) slide apart over SEALS.open s (the game sets every door's `open` from
// gateOpenK). Before that the doors stand closed (solid) and a sign in front of them says what to do. A new stage load starts with every
// seal dark and the gate closed (createSeals / resetSeals).
//
//   sealDefs(pieces)              the seal plinths of a stage (sorted by `seal`): [{ i, x, z, top, r }]
//   createSeals(defs)             -> state { list: [{ ...def, lit }], phase: "closed" | "opening" | "open", t, open (0..1, eased) }
//   stepSeals(S, feet, grounded, dt) advances it; returns this step's events: { type: "lit", i, n } (n = seals lit now), { type: "allLit" }
//                                 (the doors start to slide: the rumble), { type: "opened" }
//   onSeal(def, feet)             do the feet stand on this plinth's top?
//   litCount(S), allLit(S), gateOpenK(S), resetSeals(S)
//   sealWorldPieces(pieces, S)    T139b: the pieces for the collision world with every lit medallion's top SEALS.sink m lower (the drawn
//                                 medallion sinks as much); the same array when none is lit. The gate's ring shows litCount (3 segments).

export const SEALS = { onY: 0.15, pad: 0.05, open: 2.4, sink: 0.05 };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

export function sealDefs(pieces) {
  return (pieces || []).filter((p) => p && Number.isInteger(p.seal) && p.type === "disc").sort((a, b) => a.seal - b.seal)
    .map((p) => ({ i: p.seal, x: p.x, z: p.z, top: p.y + p.h / 2, r: p.r }));
}

export function createSeals(defs) {
  return { list: (defs || []).map((d) => ({ ...d, lit: false })), phase: "closed", t: 0, open: 0 };
}

/** True when the feet { x, y, z } stand on the plinth's top (her centre over it, at its height). */
export function onSeal(def, feet) {
  return !!feet && Math.hypot(feet.x - def.x, feet.z - def.z) <= def.r + SEALS.pad && Math.abs(feet.y - def.top) <= SEALS.onY;
}

export const litCount = (S) => S.list.filter((s) => s.lit).length;
export const allLit = (S) => S.list.length > 0 && S.list.every((s) => s.lit);
/** How far open the arch gate is (0 closed .. 1 open, eased). */
export const gateOpenK = (S) => S.open;

export function stepSeals(S, feet, grounded, dt) {
  const evs = [];
  if (grounded && feet) for (const s of S.list) {
    if (s.lit || !onSeal(s, feet)) continue;
    s.lit = true;
    evs.push({ type: "lit", i: s.i, n: litCount(S) });
  }
  if (S.phase === "closed" && allLit(S)) { S.phase = "opening"; S.t = 0; evs.push({ type: "allLit" }); }
  if (S.phase === "opening") {
    S.t += dt;
    S.open = ease(S.t / SEALS.open);
    if (S.t >= SEALS.open) { S.phase = "open"; S.open = 1; evs.push({ type: "opened" }); }
  }
  return evs;
}

/** Every seal dark, the gate closed (a new stage load). */
export function resetSeals(S) {
  for (const s of S.list) s.lit = false;
  S.phase = "closed"; S.t = 0; S.open = 0;
  return S;
}

/** T139b: the collision pieces with each lit seal's medallion SEALS.sink m lower (its top sinks; its bottom stays). */
export function sealWorldPieces(pieces, S) {
  if (!S || !S.list.some((q) => q.lit)) return pieces;
  const lit = new Set(S.list.filter((q) => q.lit).map((q) => q.i));
  return pieces.map((p) => (p && p.type === "disc" && Number.isInteger(p.seal) && lit.has(p.seal) ? { ...p, y: p.y - SEALS.sink / 2, h: p.h - SEALS.sink } : p));
}
