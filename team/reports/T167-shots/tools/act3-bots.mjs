// T167: Act 3 bot times / hits in plain Node (the rules only; Act 3 started directly, no clue box; hits counted with the 1.5 s invulnerability).
// node team/reports/T167-shots/tools/act3-bots.mjs           (the working tree)
// OLD=<path to a copy of the old puppuppingBoss.js> node ...  (before: git show a43f0e9:src/logic/puppuppingBoss.js > /tmp/old.js)
// SET='{"boltEvery":[8,6.5,5.5]}' node ...                   (try other numbers)
// Bots: shotEvery / think as the unit-test bots; * = busy (no aiming while it steps out of a red zone); react = s before it starts to dodge;
// nododge = never dodges; careless25/50 = ignores 25% / 50% of the red zones. lose3 = runs with 3+ hits in Act 3 alone.
const { PUPP, DEFAULT_PUPP_ARENA: DEF, createPuppBoss, startPuppBoss, updatePuppBoss, damagePuppBoss } = await import(process.env.OLD ? new URL(process.env.OLD, "file://" + process.cwd() + "/").href : "../../../../src/logic/puppuppingBoss.js");
const DT = 1 / 60, WALK = 4, STAND = { x: 0, z: -3.5 };
if (process.env.SET) Object.assign(PUPP, JSON.parse(process.env.SET));
function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function clampStage(x, z, m = 0.6) { const S = DEF.stage, lim = S.r - m, dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz); return d <= lim ? { x, z } : { x: S.x + (dx / d) * lim, z: S.z + (dz / d) * lim }; }
function run(seed, { shotEvery, think, react = 0, dodge = true, busy = false, ignore = 0 }) {
  const coin = mulberry32(seed * 977 + 13); let ignoring = false;
  const b = createPuppBoss(DEF, mulberry32(seed)); startPuppBoss(b, 3);
  const feet = { x: STAND.x, y: 0, z: STAND.z };
  let t = 0, shotCd = 0, seen = 0, key = "", hits = 0, raw = 0, invUntil = -1, zoneKey = "", zoneAge = 0, stomps = 0, stars = 0, maxZ = 0;
  const moveTo = (x, z) => { const dx = x - feet.x, dz = z - feet.z, d = Math.hypot(dx, dz), s = Math.min(d, WALK * DT); if (d > 1e-9) { feet.x += (dx / d) * s; feet.z += (dz / d) * s; } };
  while (b.phase !== "defeated" && t < 900) {
    const k = `${b.phase}/${b.step}`; if (k !== key) { key = k; seen = 0; } seen += DT; shotCd -= DT;
    const zk = b.zones.map((z) => `${z.source}${z.x.toFixed(2)}${z.z.toFixed(2)}`).join(); if (zk !== zoneKey) { zoneKey = zk; zoneAge = 0; ignoring = zk !== '' && coin() < ignore; } zoneAge += DT;
    const danger = dodge && !ignoring && zoneAge >= react && b.zones.find((z) => z.source !== "ball" && Math.hypot(feet.x - z.x, feet.z - z.z) < z.r + 0.6);
    if (danger) {
      let dx = feet.x - danger.x, dz = feet.z - danger.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { dx = DEF.stage.x + 1 - danger.x; dz = DEF.stage.z - danger.z; d = Math.hypot(dx, dz) || 1; }
      const to = clampStage(danger.x + (dx / d) * (danger.r + 1.3), danger.z + (dz / d) * (danger.r + 1.3)); moveTo(to.x, to.z);
    } else if (!b.zones.some((z) => z.source !== "ball")) moveTo(STAND.x, STAND.z);
    if (busy && danger) seen = 0; // a child cannot aim while running out of a red zone (aims again after `think`)
    if (shotCd <= 0 && seen >= think) {
      const tg = b.bodyTarget.alive ? b.bodyTarget : b.targets.find((x) => x.kind === "puppet" && x.alive);
      if (tg) { damagePuppBoss(b, tg); shotCd = shotEvery; }
    }
    for (const e of updatePuppBoss(b, DT, feet, 0.35)) {
      if (e.type === "hit") { raw++; if (t >= invUntil) { hits++; invUntil = t + 1.5; } }
      if (e.type === "stompWindup") stomps++;
      if (e.type === "starWindup") stars++;
    }
    maxZ = Math.max(maxZ, b.zones.length);
    t += DT;
  }
  return { t, hits, raw, stomps, stars, maxZ, won: b.phase === "defeated" };
}
const BOTS = { good: { shotEvery: 0.5, think: 0.6 }, calm: { shotEvery: 1.0, think: 1.2 }, slow: { shotEvery: 1.5, think: 1.5 },
  late: { shotEvery: 0.6, think: 0.6, react: 0.9 }, nododge: { shotEvery: 0.6, think: 0.6, dodge: false }, slownodge: { shotEvery: 1.5, think: 1.5, dodge: false },
  "good*": { shotEvery: 0.5, think: 0.6, busy: true }, "calm*": { shotEvery: 1.0, think: 1.2, busy: true }, "slow*": { shotEvery: 1.5, think: 1.5, busy: true }, "late*": { shotEvery: 1.0, think: 1.2, react: 0.9, busy: true }, "child*": { shotEvery: 2.0, think: 1.5, busy: true }, "child-late*": { shotEvery: 2.0, think: 1.5, react: 0.9, busy: true }, "child-nododge": { shotEvery: 2.0, think: 1.5, dodge: false }, "careless50": { shotEvery: 0.6, think: 0.6, busy: true, ignore: 0.5 }, "child-careless50": { shotEvery: 2.0, think: 1.5, busy: true, ignore: 0.5 }, "child-careless25": { shotEvery: 2.0, think: 1.5, busy: true, ignore: 0.25 } };
const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
const res = {};
for (const [name, o] of Object.entries(BOTS)) {
  const rs = seeds.map((s) => run(s, o));
  const mean = (f) => rs.reduce((n, r) => n + f(r), 0) / rs.length;
  res[name] = { time: +mean((r) => r.t).toFixed(1), tmin: +Math.min(...rs.map((r) => r.t)).toFixed(1), tmax: +Math.max(...rs.map((r) => r.t)).toFixed(1), hits: +mean((r) => r.hits).toFixed(2), hitsMax: Math.max(...rs.map((r) => r.hits)), lose3: rs.filter((r) => r.hits >= 3).length + "/" + rs.length, stomps: +mean((r) => r.stomps).toFixed(1), stars: +mean((r) => r.stars).toFixed(1), maxZ: Math.max(...rs.map((r) => r.maxZ)), won: rs.every((r) => r.won) };
}
for (const [k, v] of Object.entries(res)) console.log(k.padEnd(10), JSON.stringify(v));
