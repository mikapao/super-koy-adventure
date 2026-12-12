// Snow Mountain boss fight rules: the Ice Wolf Guardian trial (T125). Pure logic: no Babylon, no DOM. Stepped per frame,
// testable in Node. Design: team/01_plan.md "Snow Mountain boss: Ice Wolf Guardian trial".
// Rounds (b.round): 1 matador, 2 matador, 3 mirrors, 4 mirrors -> defeated. A short pause between rounds.
//   b.phase: "idle" | "matador" | "mirrors" | "pause" | "defeated"
//   Matador: watch (turn to Mikha) -> crouch (the lane locks on her; moving early re-aims; the last part is fixed) -> charge along
//     the lane -> crash into the first pillar on it (pillar gone, dizzy: shoot the forehead crystal, 4 hits = a crack) or slide to
//     the edge -> recover -> watch. 3 cracks end the round.
//   Mirrors: the wolf stands armoured on wolfSpot1/2; a moonbeam from the moonstone runs mirror to mirror (8 steps, a shot turns one);
//     the beam on the wolf melts the armour (kept when it leaves). A telegraphed frost breath now and then (-1 heart in its zone,
//     frosts the first mirror on the beam; one shot defrosts).
// Directions: heading 0 = +z, PI/2 = +x (as everywhere in the game); a mirror step s points at heading s * 45 degrees.

/** Fight constants (all tunable here). */
export const WOLF = {
  rounds: 4,
  matadorRounds: 2,       // rounds 1..2 are matador, 3..4 mirrors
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
  // mirrors
  mirrorSteps: 8,
  mirrorRadius: 0.9,      // m, a beam within this of a mirror's centre is redirected
  wolfBeamRadius: 1.12,   // m, a beam within this of the wolf melts the armour (T125: 1.6)
  maxBeamSegments: 12,
  meltTime: 4.0,          // s of beam on the wolf in total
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

/** Heading (radians, 0 = +z, PI/2 = +x) of mirror step s. */
export function stepHeading(step) {
  return (((step % WOLF.mirrorSteps) + WOLF.mirrorSteps) % WOLF.mirrorSteps) * (2 * Math.PI / WOLF.mirrorSteps);
}

function makeMirrors(list, groundY) {
  return (list || []).map((m, i) => ({
    index: i, x: m.x, z: m.z, r: m.r || WOLF.mirrorRadius, startStep: m.step || 0, step: m.step || 0, frosted: false,
    target: { wolf: "mirror", index: i, mirror: null, x: m.x, y: groundY, z: m.z, radius: 0.8, height: 2.0, alive: false },
  })).map((m) => { m.target.mirror = m; return m; });
}

/**
 * Create a fight in the "idle" phase.
 * @param {{arena:{x:number,z:number,r:number}, groundY:number, wolfHome:{x:number,z:number}, pillars:Array<{x:number,z:number,r:number}>,
 *   moon:{x:number,z:number,dir:number}, mirrors1:Array<{x:number,z:number,step?:number,r?:number}>, mirrors2:Array<object>,
 *   wolfSpot1:{x:number,z:number}, wolfSpot2:{x:number,z:number}}} def `moon.dir` is a heading in radians.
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
    melt: 0,            // s of beam on the wolf this round
    breathTimer: 0,
    chargeHit: false,
    pending: [],        // events made by damageWolfBoss, handed out by the next updateWolfBoss
    wolf: { x: def.wolfHome.x, z: def.wolfHome.z, heading: 0, state: "idle", t: 0 },
    lane: { active: false, sx: 0, sz: 0, ex: 0, ez: 0, ux: 0, uz: 1, len: 0, width: WOLF.laneWidth, warn: 0, locked: false,
      aimX: 0, aimZ: 0, stopAt: 0, pillar: null },
    pillars: (def.pillars || []).map((p, i) => ({ index: i, x: p.x, z: p.z, r: p.r, alive: false })),
    mirrorSets: [makeMirrors(def.mirrors1, g), makeMirrors(def.mirrors2, g)],
    mirrors: [],
    beam: { points: [], hitsWolf: false, used: [], blockedBy: null },
    breath: { active: false, x: 0, z: 0, r: WOLF.breathRadius, warn: 0 },
    // Shot targets: created once, identity kept for the whole fight.
    bodyTarget: { wolf: "body", x: def.wolfHome.x, y: g, z: def.wolfHome.z, radius: WOLF.bodyRadius, height: WOLF.bodyHeight, alive: false },
    crystalTarget: { wolf: "crystal", x: def.wolfHome.x, y: g + WOLF.crystalY, z: def.wolfHome.z, radius: WOLF.crystalRadius, height: WOLF.crystalHeight, alive: false },
    targets: [],
  };
  b.targets = [b.bodyTarget, b.crystalTarget, ...b.mirrorSets[0].map((m) => m.target), ...b.mirrorSets[1].map((m) => m.target)];
  b.wolf.heading = Math.atan2(def.arena.x - def.wolfHome.x, def.arena.z - def.wolfHome.z) || 0;
  syncTargets(b);
  return b;
}

function syncTargets(b) {
  const w = b.wolf, fighting = b.phase === "matador" || b.phase === "mirrors";
  b.bodyTarget.x = w.x; b.bodyTarget.z = w.z;
  b.crystalTarget.x = w.x + Math.sin(w.heading) * WOLF.crystalAhead;
  b.crystalTarget.z = w.z + Math.cos(w.heading) * WOLF.crystalAhead;
  b.crystalTarget.alive = fighting && w.state === "dizzy";
  b.bodyTarget.alive = fighting && w.state !== "dizzy";
  for (const set of b.mirrorSets) for (const m of set) m.target.alive = b.phase === "mirrors" && b.mirrors === set;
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

function clearBeam(b) {
  b.beam.points = []; b.beam.hitsWolf = false; b.beam.used = []; b.beam.blockedBy = null;
}

function beginRound(b, round) {
  const { def } = b;
  b.round = round;
  b.time = 0;
  b.cracks = 0;
  b.crystalHits = 0;
  b.melt = 0;
  b.chargeHit = false;
  clearLane(b);
  clearBreath(b);
  clearBeam(b);
  if (round <= WOLF.matadorRounds) {
    b.phase = "matador";
    for (const p of b.pillars) p.alive = true; // they grow back between the matador rounds
    b.mirrors = [];
    b.wolf.x = def.wolfHome.x; b.wolf.z = def.wolfHome.z;
    setWolf(b, "watch");
  } else {
    b.phase = "mirrors";
    for (const p of b.pillars) p.alive = false;
    const set = b.mirrorSets[round - WOLF.matadorRounds - 1];
    for (const m of set) { m.step = m.startStep; m.frosted = false; }
    b.mirrors = set;
    const spot = round === WOLF.matadorRounds + 1 ? def.wolfSpot1 : def.wolfSpot2;
    b.wolf.x = spot.x; b.wolf.z = spot.z;
    b.breathTimer = WOLF.breathEvery[round - WOLF.matadorRounds - 1];
    setWolf(b, "armoured");
    traceBeam(b);
  }
  syncTargets(b);
}

function resetAll(b) {
  b.pending.length = 0;
  for (const set of b.mirrorSets) for (const m of set) { m.step = m.startStep; m.frosted = false; }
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
  b.chargeHit = false;
  clearLane(b);
  clearBreath(b);
  clearBeam(b);
  b.mirrors = [];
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

/** Entry distance along a unit ray into a circle, or Infinity when the ray misses it (or the circle is behind). */
function rayEnter(px, pz, ux, uz, cx, cz, r) {
  const ox = cx - px, oz = cz - pz;
  const along = ox * ux + oz * uz;
  if (along <= 0) return Infinity;
  const perp2 = ox * ox + oz * oz - along * along;
  if (perp2 > r * r) return Infinity;
  return Math.max(0, along - Math.sqrt(r * r - perp2));
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let k = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  k = Math.min(1, Math.max(0, k));
  return Math.hypot(px - (ax + dx * k), pz - (az + dz * k));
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

// ---------- mirrors ----------

/**
 * Trace the moonbeam in 2D on the lake: from the moonstone in moon.dir; a mirror redirects it (leaves from its centre in its
 * step's heading, each mirror at most once); it stops at a frosted mirror, the wolf or the arena edge.
 * @returns {{points:Array<{x:number,z:number}>, hitsWolf:boolean, used:Array<object>, blockedBy:object|null}}
 */
export function traceBeamPath(moon, mirrors, wolf, arena) {
  const out = { points: [{ x: moon.x, z: moon.z }], hitsWolf: false, used: [], blockedBy: null };
  let px = moon.x, pz = moon.z, ux = Math.sin(moon.dir), uz = Math.cos(moon.dir);
  let from = null;
  for (let seg = 0; seg < WOLF.maxBeamSegments; seg++) {
    let best = rayExit(px, pz, ux, uz, arena.x, arena.z, arena.r), hit = null;
    if (wolf) {
      const t = rayEnter(px, pz, ux, uz, wolf.x, wolf.z, WOLF.wolfBeamRadius);
      if (t < best) { best = t; hit = "wolf"; }
    }
    for (const m of mirrors) {
      if (m === from || out.used.includes(m)) continue;
      const t = rayEnter(px, pz, ux, uz, m.x, m.z, m.r);
      if (t < best) { best = t; hit = m; }
    }
    if (hit === null) { out.points.push({ x: px + ux * best, z: pz + uz * best }); return out; }
    if (hit === "wolf") { out.points.push({ x: wolf.x, z: wolf.z }); out.hitsWolf = true; return out; }
    out.points.push({ x: hit.x, z: hit.z });
    if (hit.frosted) { out.blockedBy = hit; return out; }
    out.used.push(hit);
    from = hit;
    px = hit.x; pz = hit.z;
    const h = stepHeading(hit.step);
    ux = Math.sin(h); uz = Math.cos(h);
  }
  return out;
}

function traceBeam(b) {
  if (b.phase !== "mirrors") { clearBeam(b); return b.beam; }
  b.beam = traceBeamPath(b.def.moon, b.mirrors, b.wolf, b.def.arena);
  return b.beam;
}

function endRound(b, events) {
  clearLane(b);
  clearBreath(b);
  if (b.round >= WOLF.rounds) {
    b.phase = "defeated";
    clearBeam(b);
    setWolf(b, "defeated");
    events.push({ type: "phaseDone", round: b.round });
    events.push({ type: "defeated" });
  } else {
    events.push({ type: "phaseDone", round: b.round });
    b.phase = "pause";
    b.time = 0;
    clearBeam(b);
    setWolf(b, "recover");
  }
  syncTargets(b);
}

function updateMirrors(b, dt, feet, events) {
  const w = b.wolf, br = b.breath;
  w.t += dt;
  traceBeam(b);
  if (b.beam.hitsWolf) {
    b.melt += dt;
    if (b.melt >= WOLF.meltTime) {
      b.melt = WOLF.meltTime;
      events.push({ type: "armourMelt" });
      endRound(b, events);
      return;
    }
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
      const first = b.beam.used[0];
      if (first && !first.frosted) {
        first.frosted = true;
        events.push({ type: "frost", mirror: first });
        traceBeam(b);
      }
      br.warn = 1;
      setWolf(b, "breath");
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
 *   frost {mirror}, armourMelt, defeated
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
  else if (b.phase === "mirrors") updateMirrors(b, dt, f, events);
  syncTargets(b);
  return events;
}

/**
 * One magic shot hit a wolf-fight target.
 * @returns {"hit"|"bounce"|"turn"|"defrost"|"ignored"} a crack (4th crystal hit) is "hit" plus a "crack" event at the next update
 */
export function damageWolfBoss(b, target) {
  if (!target || !target.alive || (b.phase !== "matador" && b.phase !== "mirrors")) return "ignored";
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
  if (target.wolf === "mirror" && b.phase === "mirrors" && b.mirrors.includes(target.mirror)) {
    const m = target.mirror;
    if (m.frosted) { m.frosted = false; traceBeam(b); return "defrost"; }
    m.step = (m.step + 1) % WOLF.mirrorSteps;
    traceBeam(b);
    return "turn";
  }
  return "ignored";
}

/** 0..1 overall progress over the 4 rounds (for a small bar over the wolf). */
export function wolfBar(b) {
  if (b.phase === "idle") return 0;
  if (b.phase === "defeated") return 1;
  if (b.phase === "pause") return b.round / WOLF.rounds;
  const frac = b.phase === "matador" ? b.cracks / WOLF.cracksPerRound : b.melt / WOLF.meltTime;
  return Math.min(1, (b.round - 1 + frac) / WOLF.rounds);
}
