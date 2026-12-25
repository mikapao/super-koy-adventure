// T155: writes public/stages/candy-sky.json, the balloon sky zone (kind "flight") from Dessert Town to Magic Puppupping's castle.
// Design: team/plans/balloon-sky-zone.md (4 sections, 3 checkpoint arches, gem trails on the safe line, 3-4 minutes).
// Every number to tune is at the top. The obstacle groups are placed by hand per section (the design's teaching order); the SAFE LINE
// through each group is found by a solver: the point (u, v) nearest the last one where the balloon's hit body scaled 1.6x stays clear of
// everything for the whole passage (the course clock t = s / speed makes the obstacles' phase on arrival fixed), with a little extra
// real clearance preferred. Gems mark that line: one at the entry and one at the exit of every group, one in the middle of longer
// moves, one just before and one just after every checkpoint arch (the centre: a restart starts there), a few on the long calm stretches.
// Then the course is checked with src/logic/balloonCourse.js validateCourse and flown by the auto-pilot bot (src/logic/balloonFlight.js)
// from the start and from every checkpoint: 0 bumps or the file is not written.
// Run from the repo root: node team/reports/T155-shots/tools/make-sky.mjs   (--dry: check and print only)
import { writeFileSync } from "node:fs";
import { prepareCourse, validateCourse, contact, balloonCaps, obstaclesNear, toWorld, BODY, RULES, COURSE_DEFAULTS } from "../../../../src/logic/balloonCourse.js";
import { createFlight, startFlight, stepFlight, autopilot, FLIGHT } from "../../../../src/logic/balloonFlight.js";

// ---------------------------------------------------------------- numbers to tune ----------------------------------------------------------------
const SEED = 155;
const SPEED = 10;                                        // m/s forward (the course is ~2,120 m + the glide: ~3.6 min)
const WINDOW = { ...COURSE_DEFAULTS.window };            // 28 x 25 m for the balloon's centre, 3 m soft band
const LINE = { x: 0, y: 70, z: 0, yaw: 0 };             // the course line: 70 m over the cloud floor (y 0), heading +z
const SECTIONS = [
  { id: 1, name: "Candy Breeze", s0: 0, s1: 560 },
  { id: 2, name: "Lollipop Mill", s0: 560, s1: 1100 },
  { id: 3, name: "Rock-Candy Clouds", s0: 1100, s1: 1640 },
  { id: 4, name: "Puppupping's Sky", s0: 1640, s1: 2145 },
];
const ARCH_R = 18;                                       // the checkpoint cloud arches' ring radius (the whole window flies through)
const END = { glideS: 2120, stopS: 2145 };              // the glide-in: controls let go at glideS, the balloon stops at the dock (stopS)
const DOCK = { u: 0, v: -2 };                            // where the balloon's centre stops (the pier under it)
const CASTLE = { s: 2265, u: 0, v: 42, size: 110, far: 520 }; // Magic Puppupping's flying castle, over and past the dock
const LEAD = 2;                                          // m of extra hold before / after each group (on top of the 1.6x body's reach)
const MID_MOVE = 7;                                      // m: a move at least this long gets a gem in its middle
const LONG_GAP = 50;                                     // m: a stretch at least this long gets a gem in its middle anyway
const ARCH_HOLD = 8;                                     // m before and after each arch the gem line holds the centre (one gem each side)
const CLEAR_PULL = 0.5;                                  // solver: metres of move traded per metre of extra real clearance (up to 3 m)
const DRAW = 170;                                        // m: the draw distance (fog); 4 s ahead = 40 m

// ---------------------------------------------------------------- seeded random ----------------------------------------------------------------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(SEED);
const rr = (a, b) => a + (b - a) * rnd();
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- obstacle builders ----------------------------------------------------------------
const groups = [];
let current = null;
// lock "v": the safe line keeps its height (a left / right lesson); lock "u": it keeps its side (an up / down lesson)
function group(sec, s, name, lock = null) { current = { sec, s, name, lock, obs: [] }; groups.push(current); return current; }
const add = (o) => { current.obs.push(o); return o; };
const candy = (s, u, v, { len = 14, r = 2.6, angle = 0, bob = 0 } = {}) =>
  add({ type: "candy", s, u, v, size: { len, r, angle }, motion: bob ? { kind: "bob", amp: bob, period: 9, phase: r2(rnd()) } : { kind: "static" }, spin: r2(rr(0.3, 0.6) * (rnd() < 0.5 ? -1 : 1)) });
const candyColumn = (s, u, vs = [-12, -4, 4, 12], o = {}) => vs.forEach((v) => candy(s + rr(-0.6, 0.6), u + rr(-0.4, 0.4), v, o));
const mallowRow = (s, v, us = [-15, -5, 5, 15], h = 5) => add({ type: "marshmallow", s, u: 0, v, size: { blocks: us.map((du) => [r2(rr(-0.8, 0.8)), du, r2(rr(-0.5, 0.5)), h]) }, motion: { kind: "static" } });
// gapAt (degrees): where the gap between blade 0 and blade 1 points when the balloon reaches the hub (0 = right, 180 = left)
function windmill(s, u, v, { blades = 3, len = 16, rate = 0.2, bladeR = 1.6, hubR = 2.8, post = 40, gapAt = 0 } = {}) {
  const T = s / SPEED, phase = (((gapAt * Math.PI) / 180 - Math.PI / blades - rate * T) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return add({ type: "windmill", s, u, v, size: { blades, len, bladeR, hubR, post, postR: 1.2 }, motion: { kind: "spin", rate, phase: r3(phase) } });
}
const gumball = (s, u, v, { r = 3.6, amp = 5, period = 11, phase = rnd() } = {}) =>
  add({ type: "gumball", s, u, v, size: { r }, motion: { kind: "bob", amp, period, phase: r2(phase) }, spin: r2(rr(0.2, 0.5)) });
const cane = (s, u, v, { axis = "v", len = 50, r = 1.6, amp = 7, period = 15, phase = rnd() } = {}) =>
  add({ type: "cane", s, u, v, size: { len, r, axis }, motion: { kind: "slide", axis: axis === "v" ? "u" : "v", amp, period, phase: r2(phase) } });
const wall = (s, hu, hv, { hw = 12, hh = 22 } = {}) =>
  add({ type: "wall", s, u: 0, v: 0, size: { w: 48, h: 56, depth: 3, hole: { u: hu, v: hv, w: hw, h: hh } }, motion: { kind: "static" } });
function gate(s, u, { open = 13, closed = 3, period = 16, move = 0.17, openShare = 0.62 } = {}) {
  const T = s / SPEED, phase = ((openShare / 2 - T / period) % 1 + 1) % 1; // arrival in the middle of the open stretch
  return add({ type: "gate", s, u, v: 0, size: { barW: 24, h: 56, depth: 3, open, closed }, motion: { kind: "gate", period, open: openShare, move, phase: r3(phase) } });
}
const swarm = (s, u, v, { R = 13, n = 9, rate = 0.18 } = {}) =>
  add({ type: "swarm", s, u, v, size: { R, n, beanLen: 4, beanR: 1.4 }, motion: { kind: "swarm", rate, phase: r2(rr(0, 6.28)) } });

// ---------------------------------------------------------------- the course ----------------------------------------------------------------
// 1 Candy Breeze: left / right only, then up / down only, then both. Wide gaps, few obstacles.
group(1, 75, "candies left", "v");          candyColumn(75, -6);
group(1, 135, "candies right", "v");        candyColumn(135, 6);
group(1, 195, "candies left", "v");         candyColumn(195, -6);
group(1, 260, "marshmallows high", "u");    mallowRow(260, 7); mallowRow(260.5, 17);
group(1, 320, "marshmallows low", "u");     mallowRow(320, -7); mallowRow(320.5, -17);
group(1, 385, "right + high");         candyColumn(385, 7, [-12, -4]); mallowRow(385.5, 9, [-15, -5, 5, 15]);
group(1, 450, "left + low");           candyColumn(450, -7, [4, 12]); mallowRow(450.5, -9, [-15, -5, 5, 15]);
group(1, 510, "one big candy");        candy(510, -5, 5, { len: 14, r: 3 });
// 2 Lollipop Mill: windmills, bobbing gumballs, sliding candy-cane bars
group(2, 625, "windmill");             windmill(625, -2, 2, { gapAt: 0 });
group(2, 690, "gumballs");             gumball(690, -9, 0, { phase: 0 }); gumball(690, 0, 0, { phase: 0.33 }); gumball(690, 9, 0, { phase: 0.67 });
group(2, 755, "upright cane");         cane(755, 0, 0, { axis: "v" });
group(2, 820, "windmill 4");           windmill(820, 6, 0, { blades: 4, len: 22, rate: -0.12, gapAt: 180 });
group(2, 885, "flat cane");            cane(885, 0, 0, { axis: "u", amp: 6, period: 13 });
group(2, 945, "gumballs + cane");      gumball(945, -8, 6, { phase: 0.1 }); gumball(945, -8, -6, { phase: 0.6 }); cane(946, 8, 0, { axis: "v", amp: 4, period: 12 });
group(2, 1010, "windmill + gumball");  windmill(1010, 3, -1, { rate: 0.18, gapAt: 180 }); gumball(1011, 12, 10, { amp: 3, period: 10 });
group(2, 1060, "two canes");           cane(1060, -7, 0, { axis: "v", amp: 4, period: 12, phase: 0 }); cane(1061, 7, 0, { axis: "v", amp: 4, period: 12, phase: 0.5 });
// 3 Rock-Candy Clouds: cloud walls with one hole (its place changes), chocolate-bar gates, a windmill mix
group(3, 1170, "wall hole left");      wall(1170, -6, 3);
group(3, 1230, "gate");                gate(1230, 0);
group(3, 1290, "wall hole right low"); wall(1290, 7, -4);
group(3, 1350, "windmill");            windmill(1350, -2, 3, { rate: 0.2, gapAt: 0 });
group(3, 1410, "gate right");          gate(1410, 5);
group(3, 1470, "wall hole low left");  wall(1470, -4, -4);
group(3, 1530, "windmill 4 + gumball"); windmill(1530, -6, -1, { blades: 4, len: 22, rate: -0.12, gapAt: 0 }); gumball(1531, -13, 11, { amp: 3, period: 10 });
group(3, 1590, "wall hole high");      wall(1590, 2, 4);
// 4 Puppupping's Sky: jelly-bean swarms, a last mix, then the calm stretch to the dock
group(4, 1710, "swarm");               swarm(1710, 0, 0);
group(4, 1770, "swarm right");         swarm(1770, 6, 2, { R: 12, n: 8 });
group(4, 1830, "candies + gumball");   candyColumn(1830, 6); gumball(1831, -9, -8, { amp: 3, period: 10 });
group(4, 1890, "swarm left");          swarm(1890, -5, -2, { R: 12, n: 8, rate: -0.18 });
group(4, 1950, "last wall");           wall(1950, 0, 0, { hw: 13, hh: 22 });
group(4, 2010, "last windmill");       windmill(2010, 2, 2, { rate: 0.15, gapAt: 180 });

const CHECKPOINTS = SECTIONS.slice(0, 3).map((sec) => sec.s1);

// ---------------------------------------------------------------- the solver ----------------------------------------------------------------
const obstacles = [];
groups.forEach((g, gi) => g.obs.forEach((o, k) => { o.id = `s${g.sec}-g${gi + 1}-${o.type}${k + 1}`; o.group = gi + 1; o.section = g.sec; obstacles.push(o); }));
const probe = prepareCourse({ flight: { speed: SPEED, window: WINDOW, line: LINE }, obstacles, gems: [], look: { drawDistance: DRAW } });
const SCALE = RULES.gapScale, REACH = BODY.halfW * SCALE; // the 1.6x body's reach along s (its widest capsule)
const limU = WINDOW.halfW - WINDOW.soft, limV = WINDOW.halfH - WINDOW.soft;

function solve(range, prev, lock) {
  let best = null;
  for (let u = -limU; u <= limU + 1e-9; u += 0.5) {
    if (lock === "u" && Math.abs(u - prev.u) > 1e-9) continue;
    for (let v = -limV; v <= limV + 1e-9; v += 0.5) {
      if (lock === "v" && Math.abs(v - prev.v) > 1e-9) continue;
      const move = Math.hypot(u - prev.u, v - prev.v);
      const t = (range.s0 - prev.s) / SPEED;
      if (move / Math.max(0.1, t) > RULES.reachShare * FLIGHT.steerMax * 0.9) continue;
      let ok = true, real = Infinity;
      for (let s = range.s0; s <= range.s1 + 1e-9 && ok; s += 0.5) {
        const near = obstaclesNear(probe, s);
        if (!near.length) continue;
        if (contact(balloonCaps(s, u, v, 0, SCALE), near, s / SPEED).clear < 0.05) ok = false;
        else real = Math.min(real, contact(balloonCaps(s, u, v), near, s / SPEED).clear);
      }
      if (!ok) continue;
      const cost = move - CLEAR_PULL * Math.min(real, 3);
      if (!best || cost < best.cost) best = { u: r2(u), v: r2(v), cost, real };
    }
  }
  return best;
}

const gems = [];
const gem = (s, u, v, why) => gems.push({ s: r2(s), u: r2(u), v: r2(v), why });
let prev = { s: 0, u: 0, v: 0 };
gem(40, 0, 0, "lead-in");
prev = { s: 40, u: 0, v: 0 };
const passes = [];
let cpi = 0;
function moveTo(s, u, v) { // the gems of the stretch from prev to (s, u, v): a middle gem on longer moves / stretches
  const d = Math.hypot(u - prev.u, v - prev.v), L = s - prev.s;
  if (d >= MID_MOVE || L >= LONG_GAP) gem((prev.s + s) / 2, (prev.u + u) / 2, (prev.v + v) / 2, "move");
}
for (const g of groups) {
  while (cpi < CHECKPOINTS.length && CHECKPOINTS[cpi] < g.s) { // the arch before this group: centred
    const cs = CHECKPOINTS[cpi];
    moveTo(cs - ARCH_HOLD, 0, 0); gem(cs - ARCH_HOLD, 0, 0, `arch ${cpi + 1} in`); gem(cs + ARCH_HOLD, 0, 0, `arch ${cpi + 1} out`); prev = { s: cs + ARCH_HOLD, u: 0, v: 0 }; cpi++;
  }
  const mine = probe.obstacles.filter((o) => o.group === groups.indexOf(g) + 1);
  const range = { s0: Math.min(...mine.map((o) => o.s0)) - REACH - LEAD, s1: Math.max(...mine.map((o) => o.s1)) + REACH + LEAD };
  const p = solve(range, prev, g.lock);
  if (!p) throw new Error(`no safe line through group "${g.name}" at s ${g.s}`);
  passes.push({ name: g.name, s: g.s, ...p });
  moveTo(range.s0, p.u, p.v);
  gem(range.s0, p.u, p.v, `${g.name} in`); gem(range.s1, p.u, p.v, `${g.name} out`);
  prev = { s: range.s1, u: p.u, v: p.v };
}
// the calm last stretch: towards the dock
const lastS = END.glideS - 12;
moveTo(lastS, DOCK.u, DOCK.v * 0.5);
gem(lastS, DOCK.u, DOCK.v * 0.5, "to the dock");

// ---------------------------------------------------------------- decoration ----------------------------------------------------------------
const boxU = WINDOW.halfW + BODY.drawn.halfW + RULES.decorClear, boxV0 = -WINDOW.halfH - BODY.drawn.down - RULES.decorClear;
const clouds = [], smoke = [];
for (let s = 10; s < END.stopS + 60; s += 32) {
  for (const side of [-1, 1]) { const r = rr(4, 8); clouds.push({ s: r2(s + rr(-8, 8)), u: r2(side * (boxU + r + rr(2, 16))), v: r2(rr(-14, 18)), r: r2(r) }); }
  const r = rr(6, 10); clouds.push({ s: r2(s + rr(0, 16)), u: r2(rr(-30, 30)), v: r2(boxV0 - r - rr(4, 20)), r: r2(r) });
}
for (let s = SECTIONS[3].s0 + 10; s < END.stopS; s += 26) {
  const side = rnd() < 0.5 ? -1 : 1, r = rr(3, 5);
  smoke.push({ s: r2(s), u: r2(side * (boxU + r + rr(1, 10))), v: r2(rr(-10, 22)), r: r2(r) });
}

// ---------------------------------------------------------------- the json ----------------------------------------------------------------
const W = (s, u, v) => { const p = toWorld({ line: LINE }, s, u, v); return { x: r3(p.x), y: r3(p.y), z: r3(p.z) }; };
const json = {
  id: "candy-sky", name: "Sky flight", version: 1, kind: "flight", theme: "dessert",
  note: "T155: the balloon sky zone from Dessert Town (Tier 3) to Magic Puppupping's castle (team/plans/balloon-sky-zone.md). Generated by team/reports/T155-shots/tools/make-sky.mjs; logic src/logic/balloonFlight.js + balloonCourse.js. Course frame: s along the line, u right, v up; obstacles / gems carry both (s, u, v) and world x / y / z. Obstacle sizes are the drawn sizes; the hit shapes are OBSTACLE.give smaller. Obstacles move with the course clock t = s / speed.",
  returnTo: { stage: "candy", spawn: "t3" },
  music: { id: "candy-sky", fallback: "candy" },
  flight: { speed: SPEED, window: WINDOW, line: LINE, hearts: FLIGHT.hearts },
  look: {
    drawDistance: DRAW, cloudFloorY: 0,
    sky: ["#F7B8D2", "#FFE6C6"],
    fog: { color: "#F8DCD6", density: 0.0048 },
    light: { sunDir: [-0.4, -0.75, 0.5], sunColor: "#FFE6CC", sunIntensity: 0.72, sky: "#FFE8F2", ground: "#F2C9C0", hemiIntensity: 0.5, rimColor: "#D9DEFF", rimIntensity: 0.3 },
    naturalLight: { sunColor: "#FFE4C8", sunIntensity: 0.52, sky: "#F5ECFF", ground: "#FAD3B6", hemiIntensity: 0.45, rimDir: [0.35, -0.45, 0.82], rimColor: "#DCE3FF", rimIntensity: 0.16, selfLight: 0.8, dapple: false, shadow: false },
    smokeFrom: SECTIONS[3].s0,
  },
  start: { s: 0, u: 0, v: 0 },
  sections: SECTIONS,
  checkpoints: CHECKPOINTS.map((s, i) => ({ index: i, s, u: 0, v: 0, r: ARCH_R, ...W(s, 0, 0), restart: { s: s + FLIGHT.restartAfter, u: 0, v: 0 } })),
  obstacles: obstacles.map((o) => ({ id: o.id, type: o.type, group: o.group, section: o.section, s: r2(o.s), u: r2(o.u), v: r2(o.v), ...W(r2(o.s), r2(o.u), r2(o.v)), size: o.size, motion: o.motion, ...(o.spin ? { spin: o.spin } : {}) })),
  gems: gems.map((g) => ({ s: g.s, u: g.u, v: g.v, ...W(g.s, g.u, g.v) })),
  end: END,
  dock: { s: END.stopS, u: DOCK.u, v: DOCK.v, ...W(END.stopS, DOCK.u, DOCK.v - BODY.footBelow) },
  castle: { ...CASTLE, ...W(CASTLE.s, CASTLE.u, CASTLE.v) },
  decor: {
    clouds: clouds.map((c) => ({ ...c, ...W(c.s, c.u, c.v) })),
    smoke: smoke.map((c) => ({ ...c, ...W(c.s, c.u, c.v) })),
  },
};

// ---------------------------------------------------------------- check, fly, write ----------------------------------------------------------------
const course = prepareCourse(json);
const val = validateCourse(course, { steerMax: FLIGHT.steerMax });
for (const p of passes) console.log(`  ${String(p.s).padStart(5)}  ${p.name.padEnd(22)} pass (${String(p.u).padStart(5)}, ${String(p.v).padStart(5)})  real clearance ${p.real.toFixed(2)} m`);
const perSec = SECTIONS.map((sec) => ({ name: sec.name, obstacles: json.obstacles.filter((o) => o.section === sec.id).length, groups: groups.filter((g) => g.sec === sec.id).length, gems: json.gems.filter((g) => g.s >= sec.s0 && g.s < sec.s1).length }));
console.table(perSec);
console.log(`gems ${json.gems.length}, obstacles ${json.obstacles.length}, clouds ${clouds.length}, smoke ${smoke.length}`);
if (!val.ok) { for (const e of val.errors) console.log(`  [${e.rule}] ${e.msg}`); throw new Error(`validator: ${val.errors.length} errors`); }
console.log("validator: ok");

function fly(cp) {
  const f = createFlight(course, { cp }), memo = { dt: 1 / 60 };
  startFlight(f);
  let bumps = 0, t = 0;
  while (f.phase !== "done" && t < 400) {
    const ev = stepFlight(f, autopilot(f, memo), 1 / 60);
    for (const e of ev) if (e.type === "bump") { bumps++; console.log(`  bump at s ${e.at.s.toFixed(1)} (${e.at.u.toFixed(1)}, ${e.at.v.toFixed(1)}) ${e.obstacle}`); }
    t += 1 / 60;
  }
  return { cp, bumps, secs: t, gems: f.gems.found, done: f.phase === "done" };
}
const runs = [-1, 0, 1, 2].map(fly);
console.table(runs.map((r) => ({ from: r.cp < 0 ? "start" : `cp ${r.cp + 1}`, bumps: r.bumps, secs: r.secs.toFixed(1), gems: r.gems, done: r.done })));
if (runs.some((r) => r.bumps || !r.done)) throw new Error("the bot bumped or did not finish");
if (!process.argv.includes("--dry")) {
  writeFileSync("public/stages/candy-sky.json", JSON.stringify(json, null, 1) + "\n");
  console.log("wrote public/stages/candy-sky.json");
}
