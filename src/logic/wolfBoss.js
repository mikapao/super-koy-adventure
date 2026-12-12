// Snow Mountain boss fight rules: the Ice Wolf Guardian trial (T125). Pure logic: no Babylon, no DOM. Stepped per frame,
// testable in Node. Design: team/01_plan.md "Snow Mountain boss: Ice Wolf Guardian trial".
// Rounds (b.round): 1 matador, 2 matador, 3 lamps, 4 lamps -> defeated. A short pause between rounds.
//   b.phase: "idle" | "matador" | "lamps" | "pause" | "defeated"
//   Matador: watch (turn to Mikha) -> crouch (the lane locks on her; moving early re-aims; the last part is fixed) -> charge along
//     the lane -> crash into the first pillar on it (pillar gone, dizzy: shoot the forehead crystal, 4 hits = a crack) or slide to
//     the edge -> recover -> watch. 3 cracks end the round.
//   Lamps (T130, owner change 2026-12-12; replaces the T125 mirrors): the wolf stands armoured on wolfSpot1/2 (shots bounce off it);
//     moon-crystal lamps stand round the lake (lamps1: round 3, lamps2: round 4). One star shot lights a lamp; a lit lamp stays lit for
//     the whole round and sends its own moonbeam to the wolf (b.beams). When every lamp of the round is lit, the armour melts (meltTime),
//     then the round ends. A telegraphed frost breath now and then: dodge only (-1 heart in its red zone), it never touches the lamps.
//     Lamps are unlit at the start of each lamp round and after a restart.
// Directions: heading 0 = +z, PI/2 = +x (as everywhere in the game).

/** Fight constants (all tunable here). */
export const WOLF = {
  rounds: 4,
  matadorRounds: 2,       // rounds 1..2 are matador, 3..4 lamps
  phasePause: 2.0,        // s between rounds
  // matador
  watch: 2.5,             // s the wolf stands and turns to face Mikha
  turnSpeed: 4.0,         // rad/s while watching
  crouch: 1.3,            // s of crouch (lane shown)
  crouchLock: 0.5,        // the last s of the crouch: the lane stays fixed
  reaimRadius: 1.2,       // m round the aim point she may move in during the first part of the crouch
  // T129: the wolf is 0.7x its T124 size (ears 4.2 m); every size below that matches its body is 0.7x its T125 value
  laneWidth: 1.82,        // m, the wolf's body (T125: 2.6)
  chargeSpeed: 14,        // m/s
  noseReach: 1.4,         // m from the wolf's centre to its nose (where it meets a pillar) (T125: 2.0)
  edgeMargin: 1.5,        // m inside the arena edge where a lane ends
  hitY: 2.0,              // feet below this (m above the ice) can be hit by the charge: a jump (apex 1.6 m) does not dodge it (kept at 0.7x:
                          //   the smaller wolf's back is still 2.8 m high)
  crashTime: 0.6,         // s of crash before dizzy
  dizzy: 6.0,             // s
  slideTime: 0.8,         // s sliding at the edge (no pillar on the lane)
  recover: 1.0,           // s
  crackHits: 4,           // star hits on the crystal per crack (kept across dizzies)
  cracksPerRound: 3,
  // lamps (T130)
  maxLamps: 4,            // the most lamps in one round (the visuals build this many beams)
  lampReach: 10,          // m: the shot lock reaches a lamp from this close (main.js aim): the lamps stand far enough apart that she walks to each
  lampRadius: 0.6,        // m, the lamp's shot target (a crystal on a small stone post)
  lampHeight: 1.9,        // m
  meltTime: 3.5,          // s the armour melts once every lamp of the round is lit
  breathEvery: [7.0, 6.0],// s between breaths (rounds 3, 4)
  breathWindup: 1.5,      // s of red zone warning
  breathTime: 0.7,        // s the wolf breathes (after the hit check)
  breathRadius: 2.0,      // m
  breathHitY: 1.0,        // feet below this are hit by the breath
  // shot targets (T129: 0.7x; the crystal sits where the forehead crystal is in the dizzy sit, wolfPose.js CROWN)
  bodyRadius: 1.26,       // m (T125: 1.8)
  bodyHeight: 2.1,        // m (T125: 3.0)
  crystalAhead: 0.7,      // m in front of the wolf's centre (T125: noseReach * 0.8 = 1.6)
  crystalY: 2.75,         // m over the ice: the bottom of the crystal target (T125: 2.6 with a 6 m wolf)
  crystalRadius: 0.49,    // m (T125: 0.7)
  crystalHeight: 0.63,    // m (T125: 0.9)
};

const MAX_DT = 0.1; // a long frame is cut to this (s)

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const smooth = (k) => { const u = Math.min(1, Math.max(0, k)); return u * u * (3 - 2 * u); };
const wrapAngle = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

function makeLamps(list, groundY) {
  return (list || []).slice(0, WOLF.maxLamps).map((l, i) => ({
    index: i, x: l.x, z: l.z, lit: false,
    target: { wolf: "lamp", index: i, lamp: null, x: l.x, y: groundY, z: l.z, radius: WOLF.lampRadius, height: WOLF.lampHeight, alive: false },
  })).map((l) => { l.target.lamp = l; return l; });
}

/**
 * Create a fight in the "idle" phase.
 * @param {{arena:{x:number,z:number,r:number}, groundY:number, wolfHome:{x:number,z:number}, pillars:Array<{x:number,z:number,r:number}>,
 *   lamps1:Array<{x:number,z:number}>, lamps2:Array<{x:number,z:number}>, wolfSpot1:{x:number,z:number}, wolfSpot2:{x:number,z:number}}} def
 * @param {() => number} [rng] returns [0,1) (kept for the API shape; the rules are deterministic)
 */
export function createWolfBoss(def, rng = Math.random) {
  const g = def.groundY;
  const b = {
    def,
    rng,
    phase: "idle",
    round: 1,
    time: 0,            // s in the current phase / pause
    cracks: 0,
    crystalHits: 0,
    melt: 0,            // s the armour has melted this round (only once every lamp is lit)
    melting: false,     // every lamp of the round is lit: the armour is melting
    breathTimer: 0,
    chargeHit: false,
    pending: [],        // events made by damageWolfBoss, handed out by the next updateWolfBoss
    wolf: { x: def.wolfHome.x, z: def.wolfHome.z, heading: 0, state: "idle", t: 0 },
    lane: { active: false, sx: 0, sz: 0, ex: 0, ez: 0, ux: 0, uz: 1, len: 0, width: WOLF.laneWidth, warn: 0, locked: false,
      aimX: 0, aimZ: 0, stopAt: 0, pillar: null },
    pillars: (def.pillars || []).map((p, i) => ({ index: i, x: p.x, z: p.z, r: p.r, alive: false })),
    lampSets: [makeLamps(def.lamps1, g), makeLamps(def.lamps2, g)],
    lamps: [],          // the active set ([] outside the lamp rounds)
    beams: [],          // one per lit lamp: { lamp, x0, z0 (the lamp), x1, z1 (the wolf) }
    breath: { active: false, x: 0, z: 0, r: WOLF.breathRadius, warn: 0 },
    // Shot targets: created once, identity kept for the whole fight.
    bodyTarget: { wolf: "body", x: def.wolfHome.x, y: g, z: def.wolfHome.z, radius: WOLF.bodyRadius, height: WOLF.bodyHeight, alive: false },
    crystalTarget: { wolf: "crystal", x: def.wolfHome.x, y: g + WOLF.crystalY, z: def.wolfHome.z, radius: WOLF.crystalRadius, height: WOLF.crystalHeight, alive: false },
    targets: [],
  };
  b.targets = [b.bodyTarget, b.crystalTarget, ...b.lampSets[0].map((l) => l.target), ...b.lampSets[1].map((l) => l.target)];
  b.wolf.heading = Math.atan2(def.arena.x - def.wolfHome.x, def.arena.z - def.wolfHome.z) || 0;
  syncTargets(b);
  return b;
}

function syncTargets(b) {
  const w = b.wolf, fighting = b.phase === "matador" || b.phase === "lamps";
  b.bodyTarget.x = w.x; b.bodyTarget.z = w.z;
  b.crystalTarget.x = w.x + Math.sin(w.heading) * WOLF.crystalAhead;
  b.crystalTarget.z = w.z + Math.cos(w.heading) * WOLF.crystalAhead;
  b.crystalTarget.alive = fighting && w.state === "dizzy";
  b.bodyTarget.alive = fighting && w.state !== "dizzy";
  for (const set of b.lampSets) for (const l of set) l.target.alive = b.phase === "lamps" && b.lamps === set && !l.lit;
}

function setWolf(b, state) {
  b.wolf.state = state;
  b.wolf.t = 0;
}

function clearLane(b) {
  b.lane.active = false; b.lane.warn = 0; b.lane.locked = false; b.lane.pillar = null;
}

function clearBreath(b) {
  b.breath.active = false; b.breath.warn = 0;
}

function unlightAll(b) {
  for (const set of b.lampSets) for (const l of set) l.lit = false;
}

function beginRound(b, round) {
  const { def } = b;
  b.round = round;
  b.time = 0;
  b.cracks = 0;
  b.crystalHits = 0;
  b.melt = 0;
  b.melting = false;
  b.chargeHit = false;
  clearLane(b);
  clearBreath(b);
  if (round <= WOLF.matadorRounds) {
    b.phase = "matador";
    for (const p of b.pillars) p.alive = true; // they grow back between the matador rounds
    b.lamps = [];
    b.wolf.x = def.wolfHome.x; b.wolf.z = def.wolfHome.z;
    setWolf(b, "watch");
  } else {
    b.phase = "lamps";
    for (const p of b.pillars) p.alive = false;
    const set = b.lampSets[round - WOLF.matadorRounds - 1];
    unlightAll(b); // every lamp round starts dark
    b.lamps = set;
    const spot = round === WOLF.matadorRounds + 1 ? def.wolfSpot1 : def.wolfSpot2;
    b.wolf.x = spot.x; b.wolf.z = spot.z;
    b.breathTimer = WOLF.breathEvery[round - WOLF.matadorRounds - 1];
    setWolf(b, "armoured");
  }
  syncBeams(b);
  syncTargets(b);
}

function resetAll(b) {
  b.pending.length = 0;
  unlightAll(b);
  for (const p of b.pillars) p.alive = false;
}

/** Start the fight: idle -> round 1 (matador). */
export function startWolfBoss(b) {
  if (b.phase !== "idle") return;
  resetAll(b);
  beginRound(b, 1);
}

/** Back to round 1 with everything reset (after losing all hearts). Idle and defeated stay as they are. */
export function restartWolfBoss(b) {
  if (b.phase === "idle" || b.phase === "defeated") return;
  resetAll(b);
  beginRound(b, 1);
}

/** Back to "idle": round 1, everything reset; the fight starts again at startWolfBoss. Defeated stays. */
export function resetWolfBoss(b) {
  if (b.phase === "defeated") return;
  resetAll(b);
  b.phase = "idle";
  b.round = 1;
  b.time = 0;
  b.cracks = 0;
  b.crystalHits = 0;
  b.melt = 0;
  b.melting = false;
  b.chargeHit = false;
  clearLane(b);
  clearBreath(b);
  b.lamps = [];
  syncBeams(b);
  b.wolf.x = b.def.wolfHome.x; b.wolf.z = b.def.wolfHome.z;
  setWolf(b, "idle");
  syncTargets(b);
}

// ---------- geometry ----------

/** Distance along the ray (px,pz)+t(ux,uz) to where it leaves the circle (cx,cz,r); 0 if it starts outside going out. */
function rayExit(px, pz, ux, uz, cx, cz, r) {
  const ox = px - cx, oz = pz - cz;
  const bb = ox * ux + oz * uz, c = ox * ox + oz * oz - r * r;
  const disc = bb * bb - c;
  if (disc < 0) return 0;
  return Math.max(0, -bb + Math.sqrt(disc));
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let k = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  k = Math.min(1, Math.max(0, k));
  return Math.hypot(px - (ax + dx * k), pz - (az + dz * k));
}

/**
 * Is the straight shot from `from` to the lamp free? Blocked by the wolf's body (bodyRadius round `wolf`), another lamp of `lamps`
 * (lampRadius) or a standing pillar of `pillars` (only `alive` ones). 2D on the lake.
 */
export function lampShotClear(from, lamp, { wolf = null, lamps = [], pillars = [] } = {}) {
  if (wolf && segDist(wolf.x, wolf.z, from.x, from.z, lamp.x, lamp.z) < WOLF.bodyRadius) return false;
  for (const l of lamps) if (l !== lamp && !(l.x === lamp.x && l.z === lamp.z) && segDist(l.x, l.z, from.x, from.z, lamp.x, lamp.z) < WOLF.lampRadius) return false;
  for (const p of pillars) if (p.alive && segDist(p.x, p.z, from.x, from.z, lamp.x, lamp.z) < p.r) return false;
  return true;
}

function clampToArena(b, x, z) {
  const A = b.def.arena, lim = A.r - WOLF.edgeMargin;
  if (!finite(x) || !finite(z)) return { x: A.x, z: A.z };
  const dx = x - A.x, dz = z - A.z, d = Math.hypot(dx, dz);
  if (d <= lim || d === 0) return { x, z };
  return { x: A.x + (dx / d) * lim, z: A.z + (dz / d) * lim };
}

// ---------- matador ----------

function aimLane(b, feet) {
  const w = b.wolf, L = b.lane, A = b.def.arena;
  const aim = clampToArena(b, feet.x, feet.z);
  let dx = aim.x - w.x, dz = aim.z - w.z, d = Math.hypot(dx, dz);
  if (d < 0.5) { dx = Math.sin(w.heading); dz = Math.cos(w.heading); d = 1; }
  L.ux = dx / d; L.uz = dz / d;
  L.sx = w.x; L.sz = w.z;
  L.len = rayExit(w.x, w.z, L.ux, L.uz, A.x, A.z, A.r - WOLF.edgeMargin);
  L.ex = w.x + L.ux * L.len; L.ez = w.z + L.uz * L.len;
  L.aimX = aim.x; L.aimZ = aim.z;
  L.width = WOLF.laneWidth;
  L.active = true;
  L.locked = false;
  L.warn = 0.4;
  w.heading = Math.atan2(L.ux, L.uz);
}

/** The first live pillar on the lane: sets lane.pillar and lane.stopAt (wolf centre distance where it meets it). */
function findPillar(b) {
  const L = b.lane, hw = WOLF.laneWidth / 2;
  L.pillar = null;
  L.stopAt = L.len;
  for (const p of b.pillars) {
    if (!p.alive) continue;
    const ox = p.x - L.sx, oz = p.z - L.sz;
    const along = ox * L.ux + oz * L.uz;
    const perp = Math.abs(ox * L.uz - oz * L.ux);
    if (along <= 0 || perp >= p.r + hw) continue;
    const stop = Math.max(0, along - p.r - WOLF.noseReach);
    if (stop < L.stopAt || (stop === L.stopAt && !L.pillar)) { L.stopAt = stop; L.pillar = p; }
  }
}

function toWatch(b, events) {
  clearLane(b);
  if (b.pillars.length && b.pillars.every((p) => !p.alive)) { // never a dead end
    for (const p of b.pillars) p.alive = true;
    events.push({ type: "pillarsBack" });
  }
  setWolf(b, "watch");
}

function turnToward(w, x, z, maxTurn) {
  const want = Math.atan2(x - w.x, z - w.z);
  const d = wrapAngle(want - w.heading);
  w.heading = wrapAngle(w.heading + Math.max(-maxTurn, Math.min(maxTurn, d)));
}

function updateMatador(b, dt, feet, playerRadius, events) {
  const w = b.wolf, L = b.lane;
  w.t += dt;
  switch (w.state) {
    case "watch":
      if (finite(feet.x) && finite(feet.z)) turnToward(w, feet.x, feet.z, WOLF.turnSpeed * dt);
      if (w.t >= WOLF.watch) {
        setWolf(b, "crouch");
        aimLane(b, feet);
        events.push({ type: "crouch" });
      }
      break;
    case "crouch": {
      const free = WOLF.crouch - WOLF.crouchLock;
      if (w.t < free) {
        const at = clampToArena(b, feet.x, feet.z); // standing past the lane's end circle is not "moving"
        if (Math.hypot(at.x - L.aimX, at.z - L.aimZ) > WOLF.reaimRadius) {
          aimLane(b, feet); // she moved too early: the lane follows her and the crouch starts again
          w.t = 0;
          events.push({ type: "reaim" });
        }
      } else L.locked = true;
      L.warn = 0.4 + 0.6 * smooth(w.t / WOLF.crouch);
      if (w.t >= WOLF.crouch) {
        L.locked = true;
        L.warn = 1;
        findPillar(b);
        b.chargeHit = false;
        setWolf(b, "charge");
        events.push({ type: "charge" });
      }
      break;
    }
    case "charge": {
      const before = (w.x - L.sx) * L.ux + (w.z - L.sz) * L.uz;
      const after = Math.min(L.stopAt, before + WOLF.chargeSpeed * dt);
      const px = w.x, pz = w.z;
      w.x = L.sx + L.ux * after; w.z = L.sz + L.uz * after;
      if (!b.chargeHit && Math.abs(feet.y - b.def.groundY) < WOLF.hitY) {
        const d = segDist(feet.x, feet.z, px, pz, w.x + L.ux * WOLF.noseReach, w.z + L.uz * WOLF.noseReach);
        if (d < WOLF.laneWidth / 2 + playerRadius) {
          b.chargeHit = true;
          events.push({ type: "hit", source: "charge" });
        }
      }
      if (after >= L.stopAt) {
        if (L.pillar) {
          const p = L.pillar;
          p.alive = false;
          events.push({ type: "crash", pillar: p });
          events.push({ type: "pillarBreak", pillar: p });
          clearLane(b);
          setWolf(b, "crash");
        } else {
          clearLane(b);
          setWolf(b, "slide");
          events.push({ type: "slide" });
        }
      }
      break;
    }
    case "crash":
      if (w.t >= WOLF.crashTime) { setWolf(b, "dizzy"); events.push({ type: "dizzy" }); }
      break;
    case "dizzy":
      if (w.t >= WOLF.dizzy) { setWolf(b, "recover"); events.push({ type: "wake" }); }
      break;
    case "slide":
      if (w.t >= WOLF.slideTime) { w.heading = wrapAngle(w.heading + Math.PI); setWolf(b, "recover"); }
      break;
    case "recover":
      if (w.t >= WOLF.recover) toWatch(b, events);
      break;
    default:
      setWolf(b, "watch");
  }
}

// ---------- lamps ----------

function lampsLit(b) { let n = 0; for (const l of b.lamps) if (l.lit) n++; return n; }

/** The moonbeams: one from each lit lamp of the round to the wolf (lamp + wolf points, for the visuals and the camera). */
function syncBeams(b) {
  b.beams.length = 0;
  if (b.phase !== "lamps") return;
  for (const l of b.lamps) if (l.lit) b.beams.push({ lamp: l, x0: l.x, z0: l.z, x1: b.wolf.x, z1: b.wolf.z });
}

function endRound(b, events) {
  clearLane(b);
  clearBreath(b);
  b.melting = false;
  if (b.round >= WOLF.rounds) {
    b.phase = "defeated";
    setWolf(b, "defeated");
    events.push({ type: "phaseDone", round: b.round });
    events.push({ type: "defeated" });
  } else {
    events.push({ type: "phaseDone", round: b.round });
    b.phase = "pause";
    b.time = 0;
    setWolf(b, "recover");
  }
  syncBeams(b);
  syncTargets(b);
}

function updateLamps(b, dt, feet, events) {
  const w = b.wolf, br = b.breath;
  w.t += dt;
  if (b.melting) { // every lamp is lit: the moonbeams melt the armour, then the round ends (no breath meanwhile)
    if (finite(feet.x) && finite(feet.z)) turnToward(w, feet.x, feet.z, WOLF.turnSpeed * dt);
    b.melt = Math.min(WOLF.meltTime, b.melt + dt);
    if (b.melt >= WOLF.meltTime) {
      events.push({ type: "armourMelt" });
      endRound(b, events);
    }
    return;
  }
  if (w.state === "armoured") {
    if (finite(feet.x) && finite(feet.z)) turnToward(w, feet.x, feet.z, WOLF.turnSpeed * dt);
    b.breathTimer -= dt;
    if (b.breathTimer <= 0) {
      const at = clampToArena(b, feet.x, feet.z);
      br.active = true; br.x = at.x; br.z = at.z; br.r = WOLF.breathRadius; br.warn = 0;
      setWolf(b, "breathWindup");
      events.push({ type: "breathWindup", x: br.x, z: br.z });
    }
  } else if (w.state === "breathWindup") {
    br.warn = 0.3 + 0.7 * smooth(w.t / WOLF.breathWindup);
    if (w.t >= WOLF.breathWindup) {
      events.push({ type: "breath", x: br.x, z: br.z });
      if (Math.hypot(feet.x - br.x, feet.z - br.z) < br.r && Math.abs(feet.y - b.def.groundY) < WOLF.breathHitY) {
        events.push({ type: "hit", source: "breath" });
      }
      br.warn = 1;
      setWolf(b, "breath"); // dodge only: the breath never touches the lamps
    }
  } else if (w.state === "breath") {
    if (w.t >= WOLF.breathTime) {
      clearBreath(b);
      b.breathTimer = WOLF.breathEvery[b.round - WOLF.matadorRounds - 1];
      setWolf(b, "armoured");
    }
  } else setWolf(b, "armoured");
}

// ---------- step ----------

/**
 * Advance the fight by dt seconds.
 * @param {object} b fight state
 * @param {number} dt seconds (NaN / negative = 0; cut to 0.1)
 * @param {{x:number,y:number,z:number}} feet Mikha's feet
 * @param {number} playerRadius
 * @returns {Array<object>} events: hit {source: "charge"|"breath"}, crouch, reaim, charge, crash {pillar}, pillarBreak {pillar},
 *   slide, dizzy, wake, pillarsBack, crack {cracks}, phaseDone {round}, phase {round}, breathWindup {x, z}, breath {x, z},
 *   lampLit {lamp, lit, total}, allLit {round}, armourMelt, defeated
 */
export function updateWolfBoss(b, dt, feet, playerRadius) {
  const events = b.pending.splice(0);
  if (b.phase === "idle" || b.phase === "defeated") return events;
  dt = finite(dt) && dt > 0 ? Math.min(dt, MAX_DT) : 0;
  if (dt === 0) return events;
  const ok = feet && finite(feet.x) && finite(feet.z);
  const f = { x: ok ? feet.x : Infinity, y: ok && finite(feet.y) ? feet.y : b.def.groundY + 100, z: ok ? feet.z : Infinity };
  const pr = finite(playerRadius) ? playerRadius : 0;
  b.time += dt;
  if (b.phase === "pause") {
    b.wolf.t += dt;
    if (b.time >= WOLF.phasePause) {
      beginRound(b, b.round + 1);
      events.push({ type: "phase", round: b.round });
    }
  } else if (b.phase === "matador") updateMatador(b, dt, f, pr, events);
  else if (b.phase === "lamps") updateLamps(b, dt, f, events);
  syncBeams(b);
  syncTargets(b);
  return events;
}

/**
 * One magic shot hit a wolf-fight target.
 * @returns {"hit"|"bounce"|"lit"|"ignored"} a crack (4th crystal hit) is "hit" plus a "crack" event at the next update; "lit" = a lamp lit
 *   (a "lampLit" event, and "allLit" when it was the last one, at the next update)
 */
export function damageWolfBoss(b, target) {
  if (!target || !target.alive || (b.phase !== "matador" && b.phase !== "lamps")) return "ignored";
  if (target === b.bodyTarget) return "bounce";
  if (target === b.crystalTarget && b.phase === "matador" && b.wolf.state === "dizzy") {
    b.crystalHits += 1;
    if (b.crystalHits >= WOLF.crackHits) {
      b.crystalHits = 0;
      b.cracks += 1;
      b.pending.push({ type: "crack", cracks: b.cracks });
      if (b.cracks >= WOLF.cracksPerRound) endRound(b, b.pending);
      else { setWolf(b, "recover"); b.pending.push({ type: "wake" }); syncTargets(b); }
    }
    return "hit";
  }
  if (target.wolf === "lamp" && b.phase === "lamps" && b.lamps.includes(target.lamp) && !target.lamp.lit && !b.melting) {
    target.lamp.lit = true;
    const lit = lampsLit(b), total = b.lamps.length;
    b.pending.push({ type: "lampLit", lamp: target.lamp, lit, total });
    if (lit >= total) { // the last lamp: the armour melts now (the breath stops)
      b.melting = true;
      b.melt = 0;
      clearBreath(b);
      if (b.wolf.state !== "armoured") setWolf(b, "armoured");
      b.pending.push({ type: "allLit", round: b.round });
    }
    syncBeams(b);
    syncTargets(b);
    return "lit";
  }
  return "ignored";
}

/** 0..1 overall progress over the 4 rounds (for a small bar over the wolf). */
export function wolfBar(b) {
  if (b.phase === "idle") return 0;
  if (b.phase === "defeated") return 1;
  if (b.phase === "pause") return b.round / WOLF.rounds;
  const n = b.lamps.length;
  const frac = b.phase === "matador" ? b.cracks / WOLF.cracksPerRound : n ? (lampsLit(b) + b.melt / WOLF.meltTime) / (n + 1) : 0;
  return Math.min(1, (b.round - 1 + frac) / WOLF.rounds);
}
