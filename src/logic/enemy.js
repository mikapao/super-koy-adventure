// Pure walker enemy rules. No Babylon, no DOM.
// States: idle -> wobble (0.6 s telegraph) -> hop toward the player (1.5 m/s) -> idle; patrols between its
// patrol points while the player is far away. 4 HP for every kind (4 magic shots); at 0 HP it goes to "poof" (alive = false) and is
// flagged `removed` once the poof has played.

export const ENEMY = {
  hp: 4,
  radius: 0.6,
  aggroRange: 6,
  idleTime: 1.0,
  wobbleTime: 0.6,
  hopTime: 0.5,
  hopSpeed: 1.5,
  patrolSpeed: 0.8,
  poofTime: 0.5,
  flashTime: 0.2,
};

// Forest looks (T29). All kinds take 4 hits (T61); only the look differs; size and pace are visual details in actors/enemies/.
// An unknown or missing kind is a mushroom.
export const ENEMY_KINDS = {
  mushroom: { hp: 4 },
  sprout: { hp: 4 },
  stump: { hp: 4 },
};

// T119: the Snow Mountain looks (kept apart from the forest kinds above). Also 4 shots each.
export const SNOW_ENEMY_KINDS = {
  puff: { hp: 4 },
  frost: { hp: 4 },
};

// def: { id?, kind?: "mushroom" | "sprout" | "stump" | "puff" | "frost", x, y?, z, patrol?: [{x, z}, ...] }
export function createEnemy(def) {
  const kinds = Object.hasOwn(SNOW_ENEMY_KINDS, def.kind) ? SNOW_ENEMY_KINDS : ENEMY_KINDS;
  const kind = Object.hasOwn(kinds, def.kind) ? def.kind : "mushroom";
  const patrol = Array.isArray(def.patrol) && def.patrol.length > 1 ? def.patrol.map((p) => ({ x: p.x, z: p.z })) : null;
  return {
    id: def.id,
    type: def.type || "blob",
    kind,
    x: def.x, y: def.y || 0, z: def.z,
    hp: kinds[kind].hp,
    alive: true,
    removed: false,
    state: "idle",
    t: 0,            // seconds in the current state
    yaw: 0,
    patrol,
    patrolIdx: 1,
    hopX: 0, hopZ: 0,
    hitFlash: 0,
    poofT: 0,
  };
}

const near = (e, p) => !!p && Math.hypot(p.x - e.x, p.z - e.z) <= ENEMY.aggroRange;

function moveToward(e, tx, tz, speed, dt) {
  const dx = tx - e.x, dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return true;
  const step = Math.min(d, speed * dt);
  e.x += (dx / d) * step;
  e.z += (dz / d) * step;
  e.yaw = Math.atan2(dx, dz);
  return d - step < 0.05;
}

export function updateEnemy(e, dt, playerPos) {
  e.hitFlash = Math.max(0, e.hitFlash - dt);
  if (e.state === "poof") {
    e.poofT += dt;
    if (e.poofT >= ENEMY.poofTime) e.removed = true;
    return e;
  }
  e.t += dt;
  if (e.state === "idle") {
    if (near(e, playerPos)) {
      if (e.t >= ENEMY.idleTime) { e.state = "wobble"; e.t = 0; }
    } else {
      // Patrolling does not count as waiting: the idle time starts when the player comes near.
      if (e.patrol) {
        const target = e.patrol[e.patrolIdx];
        if (moveToward(e, target.x, target.z, ENEMY.patrolSpeed, dt)) e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
      }
      e.t = 0;
    }
  } else if (e.state === "wobble") {
    if (e.t >= ENEMY.wobbleTime) {
      if (near(e, playerPos)) {
        const dx = playerPos.x - e.x, dz = playerPos.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        e.hopX = dx / d; e.hopZ = dz / d;
        e.yaw = Math.atan2(dx, dz);
        e.state = "hop";
      } else {
        e.state = "idle";
      }
      e.t = 0;
    }
  } else if (e.state === "hop") {
    e.x += e.hopX * ENEMY.hopSpeed * dt;
    e.z += e.hopZ * ENEMY.hopSpeed * dt;
    if (e.t >= ENEMY.hopTime) { e.state = "idle"; e.t = 0; }
  }
  return e;
}

// Returns "hit" (still alive) or "defeated" (0 HP, now in "poof").
export function damageEnemy(e, n = 1) {
  if (!e.alive) return "defeated";
  e.hp = Math.max(0, e.hp - n);
  if (e.hp === 0) {
    e.alive = false;
    e.state = "poof";
    e.poofT = 0;
    return "defeated";
  }
  e.hitFlash = ENEMY.flashTime;
  return "hit";
}

// Touching the enemy hurts only in idle / wobble / hop.
export function canHurt(e) {
  return e.alive && (e.state === "idle" || e.state === "wobble" || e.state === "hop");
}
