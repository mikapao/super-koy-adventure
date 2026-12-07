// Forest boss fight rules (T69). Pure logic: no Babylon, no DOM. Stepped per frame, testable in Node.
// Fence phase (bear safe, throws rocks) -> open phase (hit the bear) -> rebuild -> next round; 3 rounds.

/** Fight constants. */
export const BOSS = {
  rounds: 3,
  fenceHp: 25,
  bearHp: 20,
  startDelay: 2.0,
  throwEvery: [3.0, 2.6, 2.2],
  windup: 0.5,
  flight: 1.6,
  zoneRadius: 1.4,
  rebuild: 2.0,
  maxRocks: 2,
};

const THROW_SPREAD = 1.0; // random offset of the landing spot around Mikoy (m)
const ROCK_HEIGHT = 3.2; // rock start height above the ground (over the bear's head)
const ARC_TOP = 3.0; // arc top above the higher end (m)
const HIT_Y = 1.0; // feet must be within this of the ground for a rock to hit

/**
 * Create a fight in the "idle" phase.
 * @param {{bear:{x:number,z:number}, fence:{x:number,z:number}, groundY:number, arena:{x:number,z:number,r:number},
 *   line?:{x:number,z:number,dx:number,dz:number}}} def `line` (optional, T70): a point at the fence and the unit direction
 *   from Mikoy's side towards the bear; see keepBack.
 * @param {() => number} [rng] returns [0,1)
 */
export function createBoss(def, rng = Math.random) {
  const g = def.groundY;
  return {
    def,
    rng,
    phase: "idle",
    round: 1,
    time: 0,
    fenceHp: BOSS.fenceHp,
    bearHp: BOSS.bearHp,
    rocks: [],
    nextId: 1,
    throwTimer: BOSS.startDelay,
    // Shot targets: created once, identity kept for the whole fight.
    fenceTarget: { boss: "fence", x: def.fence.x, y: g, z: def.fence.z, radius: 1.6, height: 1.6, alive: false },
    bearTarget: { boss: "bear", x: def.bear.x, y: g + 1.0, z: def.bear.z, radius: 1.2, height: 2.4, alive: false },
  };
}

function syncTargets(b) {
  b.fenceTarget.alive = b.phase === "fence";
  b.bearTarget.alive = b.phase === "open";
}

function beginRound(b, round) {
  b.round = round;
  b.phase = "fence";
  b.time = 0;
  b.fenceHp = BOSS.fenceHp;
  b.bearHp = BOSS.bearHp;
  b.throwTimer = BOSS.startDelay;
  syncTargets(b);
}

/** Start the fight: idle -> fence, round 1. */
export function startBoss(b) {
  if (b.phase !== "idle") return;
  b.rocks.length = 0;
  beginRound(b, 1);
}

/** Restart from round 1 (after losing all hearts). Idle and defeated stay as they are. */
export function restartBoss(b) {
  if (b.phase === "idle" || b.phase === "defeated") return;
  b.rocks.length = 0;
  beginRound(b, 1);
}

/** Back to "idle" (T70, after losing all hearts): round 1, full hp, no rocks; the fight starts again at startBoss. Defeated stays. */
export function resetBoss(b) {
  if (b.phase === "defeated") return;
  b.rocks.length = 0;
  b.phase = "idle";
  b.round = 1;
  b.time = 0;
  b.fenceHp = BOSS.fenceHp;
  b.bearHp = BOSS.bearHp;
  b.throwTimer = BOSS.startDelay;
  syncTargets(b);
}

function makeRock(b, feet) {
  const { def, rng } = b;
  const ang = rng() * Math.PI * 2;
  const r = rng() * THROW_SPREAD;
  let x = feet.x + Math.cos(ang) * r;
  let z = feet.z + Math.sin(ang) * r;
  // clamp into the arena circle
  const dx = x - def.arena.x, dz = z - def.arena.z;
  const d = Math.hypot(dx, dz);
  if (d > def.arena.r) {
    x = def.arena.x + (dx / d) * def.arena.r;
    z = def.arena.z + (dz / d) * def.arena.r;
  }
  return {
    id: b.nextId++,
    state: "windup",
    t: 0,
    from: { x: def.bear.x, y: def.groundY + ROCK_HEIGHT, z: def.bear.z },
    to: { x, z },
  };
}

/**
 * Advance the fight by dt seconds.
 * @param {object} b boss state
 * @param {number} dt seconds
 * @param {{x:number,y:number,z:number}} feet Mikoy's feet
 * @param {number} playerRadius
 * @returns {Array<object>} events: throw, launch, land {hitPlayer}, rebuilt {round}
 */
export function updateBoss(b, dt, feet, playerRadius) {
  const events = [];
  if (b.phase === "idle" || b.phase === "defeated") return events;
  b.time += dt;

  // Rocks (keep flying even after the fence breaks).
  for (let i = 0; i < b.rocks.length; i++) {
    const rock = b.rocks[i];
    rock.t += dt;
    if (rock.state === "windup" && rock.t >= BOSS.windup) {
      rock.t -= BOSS.windup;
      rock.state = "flying";
      events.push({ type: "launch", rock });
    }
    if (rock.state === "flying" && rock.t >= BOSS.flight) {
      const d = Math.hypot(feet.x - rock.to.x, feet.z - rock.to.z);
      const hitPlayer = d < BOSS.zoneRadius + playerRadius && Math.abs(feet.y - b.def.groundY) <= HIT_Y;
      events.push({ type: "land", rock, hitPlayer });
      b.rocks.splice(i, 1);
      i--;
    }
  }

  if (b.phase === "fence") {
    b.throwTimer -= dt;
    if (b.throwTimer <= 0 && b.rocks.length < BOSS.maxRocks) {
      const rock = makeRock(b, feet);
      b.rocks.push(rock);
      b.throwTimer = BOSS.throwEvery[b.round - 1];
      events.push({ type: "throw", rock });
    }
  } else if (b.phase === "rebuild" && b.time >= BOSS.rebuild) {
    beginRound(b, b.round + 1);
    events.push({ type: "rebuilt", round: b.round });
  }
  return events;
}

/**
 * One magic shot hit a boss target.
 * @returns {"hit"|"broken"|"stunned-over"|"defeated"|"ignored"}
 */
export function damageBoss(b, target) {
  if (!target || !target.alive) return "ignored";
  if (target === b.fenceTarget && b.phase === "fence") {
    b.fenceHp -= 1;
    if (b.fenceHp > 0) return "hit";
    b.fenceHp = 0;
    b.phase = "open";
    b.time = 0;
    b.bearHp = BOSS.bearHp;
    syncTargets(b);
    return "broken";
  }
  if (target === b.bearTarget && b.phase === "open") {
    b.bearHp -= 1;
    if (b.bearHp > 0) return "hit";
    b.bearHp = 0;
    b.time = 0;
    b.phase = b.round < BOSS.rounds ? "rebuild" : "defeated";
    syncTargets(b);
    return b.phase === "rebuild" ? "stunned-over" : "defeated";
  }
  return "ignored";
}

/**
 * Where to draw a rock. Windup: at `from`. Flight: parabola to the ground target.
 * @param {object} rock
 * @param {number} groundY
 * @param {{x:number,y:number,z:number}} [out] reused if given
 */
export function rockPos(rock, groundY, out = { x: 0, y: 0, z: 0 }) {
  if (rock.state === "windup") {
    out.x = rock.from.x; out.y = rock.from.y; out.z = rock.from.z;
    return out;
  }
  const s = Math.min(1, Math.max(0, rock.t / BOSS.flight));
  const dy = rock.from.y - groundY;
  const h = ARC_TOP + Math.abs(dy) / 2; // arc top = higher end + ARC_TOP
  out.x = rock.from.x + (rock.to.x - rock.from.x) * s;
  out.z = rock.from.z + (rock.to.z - rock.from.z) * s;
  out.y = rock.from.y + (groundY - rock.from.y) * s + 4 * h * s * (1 - s);
  return out;
}

const KEEP_BACK = 0.8; // Mikoy may not come closer than this to the fence line (m)

/**
 * Keeps Mikoy on her side of the fence until the bear is defeated (T70). Mutates `pos` (x, z only) and returns true when
 * it pushed her back. Does nothing without `def.line` or when the fight is "defeated". `radius` is accepted for the
 * caller's convenience; the limit is the line KEEP_BACK metres in front of the fence.
 * @param {object} b boss state
 * @param {{x:number,z:number}} pos Mikoy's feet
 * @param {number} [radius]
 */
export function keepBack(b, pos, radius = 0) { // eslint-disable-line no-unused-vars
  const L = b.def.line;
  if (!L || b.phase === "defeated") return false;
  const d = (pos.x - L.x) * L.dx + (pos.z - L.z) * L.dz; // metres past the fence (negative = Mikoy's side)
  if (d <= -KEEP_BACK) return false;
  const k = d + KEEP_BACK;
  pos.x -= L.dx * k;
  pos.z -= L.dz * k;
  return true;
}

/** Health bar info, or null when no bar is shown. */
export function bossBar(b) {
  if (b.phase === "fence") return { label: "fence", frac: b.fenceHp / BOSS.fenceHp };
  if (b.phase === "open") return { label: "bear", frac: b.bearHp / BOSS.bearHp };
  return null;
}

/** 0 at the throw, 1 at the landing (for the red zone pulse). */
export function zonePulse(rock) {
  const total = BOSS.windup + BOSS.flight;
  const el = rock.state === "windup" ? rock.t : BOSS.windup + rock.t;
  return Math.min(1, Math.max(0, el / total));
}
