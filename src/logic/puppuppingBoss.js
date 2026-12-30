// Castle boss fight rules: "Magic Puppupping's Magic Show" (T159). Pure logic: no Babylon, no DOM. Stepped per frame, testable in Node.
// Design: team/plans/castle-boss.md section 2 (owner answers in section 5 win). Pattern: src/logic/wolfBoss.js.
//
// Acts and rounds (b.act, b.round):
//   Act 1 "Which one is real?"  3 rounds (3, 3, 4 figures). split -> shuffle (calm swaps along arcs) -> pose (shots count; no timer)
//                               -> the real one shot: dizzy -> 5 body hits -> round done. No attacks. T164 (owner 2026-12-27, replaces the
//                               shadow tell): every figure looks the same but for the round's tell (b.tell, PUPP.tells):
//                                 "mirror" (rounds 1-2): the copies are drawn as mirror images of her (f.mirror: the wand in the other
//                                   hand, the bangs on the other side); the real one is never mirrored;
//                                 "follow" (round 3): exact copies; she bows ("reveal", her.pose "bow") before the split and before every
//                                   reshuffle, then the eyes must follow her (at that split she glides out, the copies pop in at their slots).
//                               A shot copy pops (confetti + giggle, no heart) -> "wrong" (a calm pause) -> "regroup" (the popped copies
//                               come back where they stood) -> [follow: "reveal"] -> a new shuffle from the slots (PUPP.reswaps) -> pose.
//   Act 2 "Send it back"        3 rallies. She floats at def.float and throws a slow moon ball (a floor ring follows Mikoy gently).
//                               A shot sends it back; she bats it back PUPP.bats[rally - 1] times; the last return hits her: dizzy.
//                               From rally 2 a sour ball now and then (lobbed onto a fixed red zone; shots bounce off). One ball at a time.
//   Act 3 "The puppet show"     1 round. 3 puppets walk round the stage, one stomps near Mikoy now and then (red zone first). Each puppet
//                               has 2 strings x 3 shots; both cut = freed (it walks to its audience seat). All 3 freed: tangled -> dizzy
//                               -> 5 body hits -> defeated. T167 (owner 2026-12-30): it ramps up as puppets are freed (walk speed and stomp
//                               gap per count still walking: PUPP.puppetSpeed / stompEvery are lists [3 walking, 2, 1]), and he shoots the
//                               Act 1 star bolt (the same b.star: wind-up glow, fixed zone, quick flight, landing; source "star") from his
//                               home spot now and then (PUPP.boltFirst, boltEvery per count). Fair: one attack at a time (a stomp never
//                               starts while a bolt runs and back; the one that is due waits until the other ends + PUPP.attackGap), so one
//                               red zone at a time; a calm of PUPP.freeCalm after a freed puppet; nothing while tangled / dizzy.
//   b.phase: "idle" | "act1" | "act2" | "act3" | "pause" | "defeated"
//   b.step (inside an act): act1 "reveal" | "split" | "shuffle" | "pose" | "wrong" | "regroup" | "dizzy"; act2 "wait" | "windup" | "ball" | "sour" | "dizzy";
//     act3 "show" | "tangled" | "dizzy". In "pause" b.act / b.round are the round just finished, b.next the one to come.
// Only telegraphed attacks hurt Mikoy (a red zone always shows first: b.zones); the module reports "hit" events, hearts live outside.
// All hearts lost: restartPuppBoss -> Act 1 round 1, everything reset (owner 2026-12-26).
// T165 (owner 2026-12-30) the clue hold: with setPuppIntro(b, true) (the wiring: on unless dev Skip story) every act begins with a clue box:
//   startPuppBoss / restartPuppBoss (Act 1, or the dev start act) and the pause after an act's last round (after PUPP.introWait s) open it:
//   b.phase "pause" with b.intro = { act, open: true }, the event actIntro {act}. While it is open updatePuppBoss holds: nothing moves, the
//   fight's clock stands still, no shot counts (nothing is a target in a pause). closePuppIntro(b) (the player tapped the box shut; event
//   actIntroDone {act}) -> PUPP.introLead s -> the act's first round. At the fight's start the pause has b.round 0 (no round finished yet).
// Directions: heading 0 = +z, PI/2 = +x (as everywhere in the game).
//
// The arena def (the stage file's arena entry, T161; DEFAULT_PUPP_ARENA is a 16 m round stage). All points are world x / z:
//   stage:    { x, z, r }            the round stage floor (Mikoy fights on it); attacks are clamped inside it
//   groundY:  number                 the stage floor height
//   home:     { x, z }               her spot by the curtain: before the fight, the Act 1 split start, her Act 3 string-pulling spot
//   slots3:   [{ x, z } x 3]         Act 1 copy slots for the 3-figure rounds
//   slots4:   [{ x, z } x 4]         Act 1 copy slots for the 4-figure round
//   float:    { x, z, y }            her Act 2 float spot (y = height of her feet above groundY)
//   puppets:  [{ x, z } x 3]         Act 3 puppet start spots (each walks a circle round stage.x/z through its start spot)
//   seats:    [{ x, z } x 3]         the audience seat each puppet walks to when freed (off the stage)
//   entrance: { x, z, heading }      the theatre entrance: where Mikoy goes back to after a restart (used by the wiring)

/** Fight constants (all tunable here). */
export const PUPP = {
  acts: 3,
  roundsPerAct: [3, 3, 1],  // Act 3 is one long round
  roundPause: 3.0,          // s between rounds
  actPause: 5.0,            // s between acts (without the T165 clue hold)
  introWait: 2.0,           // T165: s of calm after an act's last round before the next act's clue box opens (with the clue hold)
  introLead: 1.5,           // T165: s from the clue box closing to the act's first round
  dizzyHits: 5,             // body hits while dizzy (no time limit)
  turnSpeed: 3.0,           // rad/s her / the figures turn to face Mikoy
  bodyRadius: 0.55,         // m, her body shot target
  bodyHeight: 2.15,         // m (T158: 2.15 m)
  laughTime: 1.4,           // s of "Hihihi!" (her.anim "laugh")
  hitY: 1.0,                // feet higher than this over the floor are not hit by a floor zone (a jump dodges a landing)
  // Act 1
  figures: [3, 3, 4],       // figures per round (1 real + copies)
  tells: ["mirror", "mirror", "follow"], // T164: the round's tell (mirror copies / follow her after her bow)
  swaps: [5, 8, 6],         // swaps per round (round 2: the longer shuffle; T164: round 3, follow her, 8 -> 6 to stay readable)
  reswaps: [3, 4, 4],       // T164: swaps of a reshuffle after a wrong pick (a new shuffle, shorter: the tell is still there)
  revealTime: 1.8,          // T164: s of her bow (follow rounds) before the split and before each reshuffle
  wrongPause: 1.0,          // T164: s of calm after a copy pops (the giggle), before the popped copies come back
  regroupTime: 0.7,         // T164: s the popped copies take to come back (pop in) before the reshuffle
  // T164 section 6 (owner 2026-12-27): while they pose, two figures (any two: the real one may be one) shoot a star bolt at Mikoy, one
  // after the other; each: a wand glow wind-up, a fixed red zone where she stood at its start, a slow bolt, the landing (feet in + low = hit)
  starFirst: 1.6,           // s after the pose before the first wind-up
  starWindup: 1.0,          // s of wand glow (the red zone shows from its start)
  starFlight: 0.5,          // s the star bolt flies (the zone's warning grows on); T165 (owner 2026-12-30): 1.3 -> 0.5, a quick zap
  starArc: 0.6,             // m arc height over the straight line (T165: 1.4 -> 0.6, lower and flatter)
  starRadius: 1.7,          // m, the red zone (sour-ball size)
  starLinger: 0.4,          // s the zone stays after the landing (no more hits)
  starGap: 0.8,             // s between the two shots of a pair (after the first landed)
  starPairGap: 3.5,         // s of calm between pairs
  starPerPair: 2,           // shooters per pair
  splitTime: 1.8,           // s the figures glide from her home spot to their slots
  swapSpeed: 3.0,           // m/s along the arc on average (a smooth start / stop: about 1.5x at the middle)
  swapTime: 1.3,            // s per swap at least (both figures move along opposite arcs)
  swapPause: 0.5,           // s between swaps
  arcK: 0.6,                // the arcs bulge sideways by this x half the swap distance
  figureRadius: 0.5,        // m, a figure's shot target
  // Act 2
  bats: [0, 1, 2],          // times she bats a returned ball back, per rally
  floatY: 2.4,              // m, her feet above the floor while floating
  dizzyY: 0.4,              // m, she sinks to this while dizzy in Act 2
  riseSpeed: 1.5,           // m/s she rises / sinks
  handY: 1.3,               // m over her feet where a ball leaves / meets her
  firstThrow: 2.2,          // s before the first throw of a rally
  rethrow: 2.5,             // s before the next throw after a ball landed / popped / a sour ball
  throwWindup: 1.0,         // s of throw wind-up (her.pose "throw")
  ballSpeed: 3.2,           // m/s, the moon ball coming at Mikoy
  batSpeedUp: 1.2,          // each bat x this
  batSpeedMax: 4.6,         // m/s cap (still fair to shoot)
  returnSpeed: 8.0,         // m/s, a returned ball flying back to her
  ringRadius: 1.3,          // m, the moon ball's floor ring (red zone)
  ringFollow: 1.4,          // m/s the ring follows Mikoy (she walks 4 m/s)
  ringLock: 0.7,            // s: in the last part of the flight the ring stays put
  ballLandY: 0.5,           // m over the floor where the ball lands
  ballArc: 1.2,             // m arc top over the straight line
  ballRadius: 0.45,         // m, the ball's shot target
  batTime: 0.4,             // s of her.anim "bat"
  sourFrom: 2,              // sour balls from this rally on
  sourChance: 0.45,         // chance a fresh moon throw is a sour ball first (never two sour balls in a row; the first throw of a
                            //   sour rally is always one, to show the trick)
  sourFlight: 2.0,          // s the sour ball is in the air (its zone's wind-up)
  sourArc: 3.0,             // m lob height
  sourRadius: 1.7,          // m, the sour ball's red zone
  sourLinger: 0.6,          // s the zone stays after landing (no more hits)
  // Act 3
  // T167 (owner 2026-12-30): the pace ramps up as puppets are freed: [3 still walking, 2, 1] (the start is as before)
  puppetSpeed: [0.8, 1.0, 1.2], // m/s walking round the stage, per count still walking
  puppetRadius: 1.0,        // m (for the wiring: solid / push)
  puppetHeight: 2.6,        // m, the strings start here
  strings: 2,               // per puppet
  stringShots: 3,           // shots per string
  stringSide: 0.45,         // m sideways from the puppet centre
  stringLen: 1.6,           // m of string that is a shot target (from the puppet's top up)
  stringRadius: 0.35,       // m
  stompFirst: 3.5,          // s before the first stomp
  stompEvery: [4.5, 3.5, 2.6], // s between stomps (after one ends), per count still walking (T167)
  stompWindup: 1.6,         // s of red zone warning (T167: kept for every count: the warning is never shorter)
  stompRecover: 0.7,        // s after the stomp before it walks on
  stompReach: 3.5,          // m from the puppet: the zone is at Mikoy if she is this close, else this far toward her
  stompRadius: 1.8,         // m
  seatSpeed: 2.0,           // m/s a freed puppet walks to its seat
  tangleTime: 1.6,          // s tangled before dizzy
  // T167: his star bolt in Act 3 (the Act 1 bolt: starWindup, starFlight, starArc, starRadius, starLinger), shot from his home spot
  boltFirst: 5.0,           // s into the act before the first bolt is due
  boltEvery: [7.0, 5.5, 4.5], // s between bolts (after one ends), per count still walking
  attackGap: 0.6,           // s: an attack that is due while the other runs waits until that one ends + this
  freeCalm: 1.5,            // s of calm (no new stomp or bolt) after a puppet is freed
};

const MAX_DT = 0.1; // a long frame is cut to this (s)

/** A round stage 16 m across, the curtain at +z, the audience and the entrance at -z. */
export const DEFAULT_PUPP_ARENA = {
  stage: { x: 0, z: 0, r: 8 },
  groundY: 0,
  home: { x: 0, z: 5.5 },
  slots3: [{ x: -4, z: 2 }, { x: 0, z: 3 }, { x: 4, z: 2 }],
  slots4: [{ x: -5, z: 1.2 }, { x: -1.8, z: 3 }, { x: 1.8, z: 3 }, { x: 5, z: 1.2 }],
  float: { x: 0, z: 4, y: 2.4 },
  puppets: [{ x: -5, z: 0 }, { x: 2.5, z: 4.33 }, { x: 2.5, z: -4.33 }],
  seats: [{ x: -6, z: -12 }, { x: 0, z: -12.5 }, { x: 6, z: -12 }],
  entrance: { x: 0, z: -16, heading: 0 },
};

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const smooth = (k) => { const u = Math.min(1, Math.max(0, k)); return u * u * (3 - 2 * u); };
const wrapAngle = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const maxFigures = () => Math.max(...PUPP.figures);

function turnToward(o, x, z, maxTurn) {
  if (!finite(x) || !finite(z) || (x === o.x && z === o.z)) return;
  const want = Math.atan2(x - o.x, z - o.z);
  const d = wrapAngle(want - o.heading);
  o.heading = wrapAngle(o.heading + Math.max(-maxTurn, Math.min(maxTurn, d)));
}

function clampToStage(b, x, z, margin = 0.5) {
  const S = b.def.stage, lim = Math.max(0, S.r - margin);
  if (!finite(x) || !finite(z)) return { x: S.x, z: S.z };
  const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz);
  if (d <= lim || d === 0) return { x, z };
  return { x: S.x + (dx / d) * lim, z: S.z + (dz / d) * lim };
}

/**
 * Create a fight in the "idle" phase.
 * @param {object} [def] the arena (see the top of this file); DEFAULT_PUPP_ARENA when left out
 * @param {() => number} [rng] returns [0,1): the real figure's first slot, the swaps, the sour balls
 */
export function createPuppBoss(def = DEFAULT_PUPP_ARENA, rng = Math.random) {
  const g = def.groundY;
  const b = {
    def,
    rng,
    phase: "idle",
    act: 1,
    round: 1,
    step: "",
    t: 0,               // s in the current step
    time: 0,            // s in the current phase (act / pause)
    next: null,         // in "pause": { act, round } to begin
    dizzyHits: 0,
    pending: [],        // events made by damagePuppBoss, handed out by the next updatePuppBoss
    hand: null,         // T163: setPuppHand (the drawn wand point) or null
    introOn: false,     // T165: the clue hold (setPuppIntro)
    intro: null,        // T165: { act, open, t } while an act's clue box is open (open) or its lead-in runs (!open, t s since it closed)
    // her: pose = the base pose ("idle" | "bow" (T164: the Act 1 reveal) | "shuffle" | "pose" | "float" | "throw" | "pullStrings" | "tangled" |
    //   "dizzy"; T166: at the defeat he stays "tangled": the escape scene, logic/puppuppingEscape.js, shakes the strings off; no "friendly"),
    //   anim = a short extra ("" | "laugh" | "bat") for animT s
    her: { x: def.home.x, y: g, z: def.home.z, heading: Math.PI, pose: "idle", anim: "", animT: 0 },
    // Act 1
    figures: [],        // maxFigures() objects; only the first nFigures are in the round
    nFigures: 0,
    tell: "mirror",     // T164: the round's tell, "mirror" | "follow" (PUPP.tells)
    revealThen: "",     // T164: in "reveal": what comes after the bow, "split" | "shuffle"
    reshuffles: 0,      // T164: reshuffles after wrong picks in this round
    // T164 section 6: a posing figure's star bolt at Mikoy: phase "windup" (at the shooter's wand) | "fly" | "linger" (landed, the zone stays);
    //   i = the shooter (a figure index), zone = its fixed red zone; queue = the pair's shooters still to come; timer = s to the next wind-up
    star: { active: false, phase: "", i: -1, t: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, zone: { x: 0, z: 0, r: PUPP.starRadius, warn: 0 } },
    starQueue: [],
    starTimer: 0,
    slots: [],          // the round's slot points
    swapsLeft: 0,
    swap: { active: false, fa: -1, fb: -1, sa: -1, sb: -1, t: 0, time: PUPP.swapTime, lastA: -1, lastB: -1 },
    // Act 2
    throwTimer: 0,
    throws: 0,          // fresh throws in this rally
    lastSour: false,
    // the moon ball: dir "in" (at Mikoy, shootable) / "out" (back to her); ring = its floor red zone
    ball: { active: false, dir: "in", x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, s: 0, len: 1, speed: PUPP.ballSpeed, batsLeft: 0, bats: 0,
      ring: { x: 0, z: 0, r: PUPP.ringRadius, warn: 0 } },
    // the sour ball: lobbed at a fixed zone; landed = on the floor (no more a target), the zone lingers
    sour: { active: false, landed: false, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, t: 0, zone: { x: 0, z: 0, r: PUPP.sourRadius, warn: 0 } },
    // Act 3
    puppets: [],
    stomp: { active: false, p: -1, x: 0, z: 0, r: PUPP.stompRadius, warn: 0, t: 0, state: "" },
    stompTimer: 0,
    quiet: 0,           // T167: s before a new Act 3 attack may start (attackGap after one ends, freeCalm after a freed puppet)
    stringShots: 0,     // string shots landed this act (for the bar)
    zones: [],          // every red warning zone now: { source: "ball"|"sour"|"stomp"|"star" (T164), x, z, r, warn } (never more than one)
    // Shot targets: created once, identity kept for the whole fight. Each has x, y (bottom), z, radius, height, alive.
    bodyTarget: { kind: "body", x: def.home.x, y: g, z: def.home.z, radius: PUPP.bodyRadius, height: PUPP.bodyHeight, alive: false },
    ballTarget: { kind: "ball", x: 0, y: g, z: 0, radius: PUPP.ballRadius, height: PUPP.ballRadius * 2, alive: false },
    sourTarget: { kind: "sour", x: 0, y: g, z: 0, radius: PUPP.ballRadius, height: PUPP.ballRadius * 2, alive: false },
    targets: [],
  };
  for (let i = 0; i < maxFigures(); i++) {
    const f = { i, real: false, slot: i, x: def.home.x, z: def.home.z, heading: Math.PI, active: false, shown: false, popped: false, mirror: false };
    f.target = { kind: "figure", i, x: f.x, y: g, z: f.z, radius: PUPP.figureRadius, height: PUPP.bodyHeight, alive: false };
    b.figures.push(f);
  }
  def.puppets.forEach((s, p) => {
    const pu = { p, x: s.x, z: s.z, heading: 0, angle: 0, ringR: 0, strings: [], freed: false, state: "walk", t: 0 };
    for (let k = 0; k < PUPP.strings; k++) {
      pu.strings.push({ left: PUPP.stringShots, x: s.x, y: g + PUPP.puppetHeight, z: s.z,
        target: { kind: "puppet", p, string: k, x: s.x, y: g + PUPP.puppetHeight, z: s.z, radius: PUPP.stringRadius, height: PUPP.stringLen, alive: false } });
    }
    b.puppets.push(pu);
  });
  b.targets = [b.bodyTarget, b.ballTarget, b.sourTarget, ...b.figures.map((f) => f.target),
    ...b.puppets.flatMap((pu) => pu.strings.map((s) => s.target))];
  resetAll(b);
  sync(b);
  return b;
}

// ---------- reset / begin ----------

function clearBall(b) { b.ball.active = false; b.ball.ring.warn = 0; }
function clearSour(b) { b.sour.active = false; b.sour.landed = false; b.sour.zone.warn = 0; }
function clearStar(b) { const s = b.star; s.active = false; s.phase = ""; s.i = -1; s.zone.warn = 0; b.starQueue.length = 0; b.starTimer = 0; }
function clearStomp(b) {
  const s = b.stomp;
  if (s.active && b.puppets[s.p] && !b.puppets[s.p].freed) { b.puppets[s.p].state = "walk"; b.puppets[s.p].t = 0; }
  s.active = false; s.warn = 0; s.state = ""; s.p = -1;
}

function resetPuppets(b) {
  const S = b.def.stage;
  b.puppets.forEach((pu, p) => {
    const s = b.def.puppets[p];
    pu.x = s.x; pu.z = s.z;
    pu.angle = Math.atan2(s.x - S.x, s.z - S.z);
    pu.ringR = Math.hypot(s.x - S.x, s.z - S.z);
    pu.heading = wrapAngle(pu.angle + Math.PI / 2); // walks counter-clockwise seen from above (angle grows)
    pu.freed = false; pu.state = "walk"; pu.t = 0;
    for (const st of pu.strings) st.left = PUPP.stringShots;
  });
  b.stringShots = 0;
}

function resetFigures(b) {
  for (const f of b.figures) {
    f.real = false; f.active = false; f.shown = false; f.popped = false; f.mirror = false; f.slot = f.i;
    f.x = b.def.home.x; f.z = b.def.home.z;
  }
  b.nFigures = 0;
  b.slots = [];
  b.swap.active = false; b.swap.lastA = -1; b.swap.lastB = -1;
  b.swapsLeft = 0;
  b.tell = "mirror"; b.revealThen = ""; b.reshuffles = 0;
}

function resetAll(b) {
  b.pending.length = 0;
  clearBall(b);
  clearSour(b);
  clearStomp(b);
  clearStar(b);
  resetFigures(b);
  resetPuppets(b);
  b.dizzyHits = 0;
  b.next = null;
  b.throws = 0;
  b.lastSour = false;
  b.throwTimer = 0;
  b.stompTimer = 0;
  b.quiet = 0;
  b.intro = null;
  const h = b.her;
  h.x = b.def.home.x; h.z = b.def.home.z; h.y = b.def.groundY; h.heading = Math.PI; h.pose = "idle"; h.anim = ""; h.animT = 0;
}

function setStep(b, step) { b.step = step; b.t = 0; }

function beginRound(b, act, round, events) {
  const { def } = b, g = def.groundY, h = b.her;
  b.phase = `act${act}`;
  b.act = act;
  b.round = round;
  b.time = 0;
  b.next = null;
  b.intro = null;
  b.dizzyHits = 0;
  clearBall(b);
  clearSour(b);
  clearStomp(b);
  clearStar(b);
  h.anim = ""; h.animT = 0;
  if (round === 1) events.push({ type: "actStart", act });
  events.push({ type: "roundStart", act, round });
  if (act === 1) {
    resetFigures(b); // the popped copies come back
    const n = PUPP.figures[round - 1];
    b.nFigures = n;
    b.slots = (n >= 4 ? def.slots4 : def.slots3).slice(0, n);
    const realSlot = Math.min(n - 1, Math.floor(b.rng() * n));
    const tell = PUPP.tells[round - 1] === "follow" ? "follow" : "mirror";
    b.tell = tell;
    // figure 0 is the real one; it starts at a random slot, the copies fill the rest in order. T164: mirror rounds draw the copies mirrored;
    // in a follow round the copies are hidden until the split (she bows alone first)
    const order = [realSlot];
    for (let s = 0; s < n; s++) if (s !== realSlot) order.push(s);
    for (let i = 0; i < n; i++) {
      const f = b.figures[i];
      f.active = true; f.shown = i === 0 || tell !== "follow"; f.popped = false; f.real = i === 0; f.slot = order[i];
      f.mirror = tell === "mirror" && i !== 0;
      f.x = def.home.x; f.z = def.home.z; f.heading = Math.PI;
    }
    b.swapsLeft = PUPP.swaps[round - 1];
    h.x = def.home.x; h.z = def.home.z; h.y = g;
    if (tell === "follow") startReveal(b, "split", events);
    else startSplit(b, events);
  } else if (act === 2) {
    resetFigures(b);
    h.x = def.float.x; h.z = def.float.z; h.pose = "float";
    if (round === 1) h.y = g + def.float.y;
    b.throws = 0;
    b.lastSour = false;
    b.throwTimer = PUPP.firstThrow;
    setStep(b, "wait");
  } else {
    resetFigures(b);
    resetPuppets(b);
    h.x = def.home.x; h.z = def.home.z; h.y = g; h.pose = "pullStrings";
    b.stompTimer = PUPP.stompFirst;
    b.starTimer = PUPP.boltFirst; // T167: his first star bolt
    b.quiet = 0;
    setStep(b, "show");
  }
}

// T165: a pause before act `act` with its clue box open (the fight's start, a restart; the pause after an act opens it in updatePuppBoss).
function openIntro(b, act, events) { b.intro = { act, open: true, t: 0 }; events.push({ type: "actIntro", act }); }
function introPause(b, act, events) {
  b.phase = "pause"; b.act = act; b.round = 0; b.next = { act, round: 1 }; b.time = 0;
  setStep(b, "");
  openIntro(b, act, events);
}

/** T165: the clue hold on / off (off by default: the tests, ?puppdemo; the wiring turns it on unless dev Skip story). */
export function setPuppIntro(b, on) { b.introOn = on === true; }
/** T165: the player closed the act's clue box: the act begins after PUPP.introLead s. False when no box is open. */
export function closePuppIntro(b) {
  if (!b.intro || !b.intro.open) return false;
  b.intro.open = false; b.intro.t = 0;
  b.pending.push({ type: "actIntroDone", act: b.intro.act });
  return true;
}
/** T165: is an act's clue box open (the fight holds)? */
export function puppIntroOpen(b) { return !!(b.intro && b.intro.open); }

/** Start the fight: idle -> Act 1 round 1. `act` (2 | 3, dev only: the T163 `&act=`) starts at that act's first round. T165: with the clue
 *  hold, a pause with that act's clue box open first. */
export function startPuppBoss(b, act = 1) {
  if (b.phase !== "idle") return;
  resetAll(b);
  const a = act === 2 || act === 3 ? act : 1;
  if (b.introOn) introPause(b, a, b.pending);
  else beginRound(b, a, 1, b.pending);
  sync(b);
}

/** All hearts lost: back to Act 1 round 1 with everything reset (owner 2026-12-26). Idle and defeated stay as they are. */
export function restartPuppBoss(b) {
  if (b.phase === "idle" || b.phase === "defeated") return;
  resetAll(b);
  b.pending.push({ type: "restart" });
  if (b.introOn) introPause(b, 1, b.pending); // T165: the Act 1 clue box again
  else beginRound(b, 1, 1, b.pending);
  sync(b);
}

/** Back to "idle": everything reset; the fight starts again at startPuppBoss. Defeated stays. */
export function resetPuppBoss(b) {
  if (b.phase === "defeated") return;
  resetAll(b);
  b.phase = "idle";
  b.act = 1;
  b.round = 1;
  b.time = 0;
  setStep(b, "");
  sync(b);
}

// ---------- round / act ends ----------

function endRound(b, events) {
  clearBall(b);
  clearSour(b);
  clearStomp(b);
  clearStar(b);
  events.push({ type: "roundDone", act: b.act, round: b.round });
  const last = b.round >= PUPP.roundsPerAct[b.act - 1];
  if (last) events.push({ type: "actDone", act: b.act });
  if (last && b.act >= PUPP.acts) {
    b.phase = "defeated";
    setStep(b, "");
    b.her.pose = "tangled"; b.her.anim = ""; b.her.animT = 0; // (T166: still wrapped in the strings; he escapes next: no friend)
    events.push({ type: "defeated" });
    return;
  }
  b.next = last ? { act: b.act + 1, round: 1 } : { act: b.act, round: b.round + 1 };
  b.phase = "pause";
  b.time = 0;
  setStep(b, "");
  if (b.act === 1) for (const f of b.figures) if (!f.real) f.shown = false;
  b.her.pose = b.act === 2 && !last ? "float" : "idle";
}

function makeDizzy(b, events) {
  b.dizzyHits = 0;
  clearBall(b);
  clearSour(b);
  clearStomp(b);
  clearStar(b);
  setStep(b, "dizzy");
  b.her.pose = "dizzy";
  b.her.anim = ""; b.her.animT = 0;
  events.push({ type: "dizzy", act: b.act, round: b.round });
}

function laugh(b) { b.her.anim = "laugh"; b.her.animT = PUPP.laughTime; }

// ---------- Act 1 ----------

function slotPoint(b, s) { return b.slots[s]; }

// T164: the round's steps. The split: from her home spot to the slots (mirror: all figures glide out of her; follow: she glides to her slot
// while the copies pop in at theirs, so the eyes can follow her from her bow).
function startSplit(b, events) {
  const n = b.nFigures;
  if (b.tell === "follow") for (let i = 1; i < n; i++) { const f = b.figures[i], s = slotPoint(b, f.slot); f.shown = true; f.x = s.x; f.z = s.z; }
  b.her.pose = "shuffle";
  setStep(b, "split");
  events.push({ type: "split", figures: n });
}
// her bow over the real one (follow rounds): before the split, and before every reshuffle; `then` = "split" | "shuffle"
function startReveal(b, then, events) {
  b.revealThen = then;
  b.her.pose = "bow"; b.her.anim = ""; b.her.animT = 0;
  setStep(b, "reveal");
  const real = b.figures[0];
  events.push({ type: "reveal", i: real.i, x: real.x, z: real.z, again: then === "shuffle" });
}
function startShuffle(b, events, again) {
  setStep(b, "shuffle");
  b.her.pose = "shuffle";
  b.swap.active = false;
  b.swap.t = 0; // the first swap starts after swapPause
  events.push({ type: "shuffle", swaps: b.swapsLeft, again });
}
// a wrong pick, after the calm pause: the popped copies come back where they stood (a reshuffle follows)
function startRegroup(b, events) {
  const back = [];
  for (let i = 0; i < b.nFigures; i++) { const f = b.figures[i]; if (f.popped) back.push(i); f.popped = false; f.shown = true; }
  b.her.pose = "idle";
  setStep(b, "regroup");
  events.push({ type: "regroup", figures: back });
}

function startSwap(b, events) {
  const n = b.nFigures, sw = b.swap;
  // two different slots; not the same pair twice in a row
  let sa = 0, sb = 1;
  for (let tries = 0; tries < 8; tries++) {
    sa = Math.min(n - 1, Math.floor(b.rng() * n));
    sb = Math.min(n - 2, Math.floor(b.rng() * (n - 1)));
    if (sb >= sa) sb++;
    const same = (sa === sw.lastA && sb === sw.lastB) || (sa === sw.lastB && sb === sw.lastA);
    if (!same) break;
  }
  const fa = b.figures.findIndex((f) => f.active && f.slot === sa);
  const fb = b.figures.findIndex((f) => f.active && f.slot === sb);
  sw.active = true; sw.sa = sa; sw.sb = sb; sw.fa = fa; sw.fb = fb; sw.t = 0;
  // the arc is half an ellipse (half the swap distance x arcK sideways): its length sets the time at a calm speed
  const A = slotPoint(b, sa), B = slotPoint(b, sb), a = Math.hypot(B.x - A.x, B.z - A.z) / 2, c = a * PUPP.arcK;
  sw.time = Math.max(PUPP.swapTime, (Math.PI * Math.sqrt((a * a + c * c) / 2)) / PUPP.swapSpeed);
  sw.lastA = sa; sw.lastB = sb;
  events.push({ type: "swap", fa, fb, sa, sb });
}

function moveSwap(b) {
  const sw = b.swap, A = slotPoint(b, sw.sa), B = slotPoint(b, sw.sb);
  const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, hx = (B.x - A.x) / 2, hz = (B.z - A.z) / 2, hl = Math.hypot(hx, hz) || 1;
  const nx = hz / hl, nz = -hx / hl; // perpendicular
  const th = Math.PI * smooth(sw.t / sw.time), c = Math.cos(th), s = Math.sin(th) * hl * PUPP.arcK;
  const fa = b.figures[sw.fa], fb = b.figures[sw.fb];
  fa.x = mx - hx * c + nx * s; fa.z = mz - hz * c + nz * s;
  fb.x = mx + hx * c - nx * s; fb.z = mz + hz * c - nz * s;
}

function endSwap(b) {
  const sw = b.swap, fa = b.figures[sw.fa], fb = b.figures[sw.fb];
  fa.slot = sw.sb; fb.slot = sw.sa;
  const A = slotPoint(b, fa.slot), B = slotPoint(b, fb.slot);
  fa.x = A.x; fa.z = A.z; fb.x = B.x; fb.z = B.z;
  sw.active = false;
}

function updateAct1(b, dt, f, events) {
  b.t += dt;
  const n = b.nFigures, home = b.def.home;
  if (b.step === "reveal") {
    if (b.t >= PUPP.revealTime) { if (b.revealThen === "split") startSplit(b, events); else startShuffle(b, events, true); }
  } else if (b.step === "split") {
    const k = smooth(b.t / PUPP.splitTime), glideAll = b.tell !== "follow"; // (follow: only she glides; the copies already stand on their slots)
    for (let i = 0; i < n; i++) {
      if (i > 0 && !glideAll) continue;
      const fg = b.figures[i], s = slotPoint(b, fg.slot);
      fg.x = home.x + (s.x - home.x) * k; fg.z = home.z + (s.z - home.z) * k;
    }
    if (b.t >= PUPP.splitTime) {
      for (let i = 0; i < n; i++) { const fg = b.figures[i], s = slotPoint(b, fg.slot); fg.x = s.x; fg.z = s.z; }
      startShuffle(b, events, false);
    }
  } else if (b.step === "wrong") {
    if (b.t >= PUPP.wrongPause) startRegroup(b, events);
  } else if (b.step === "regroup") {
    if (b.t >= PUPP.regroupTime) {
      b.swapsLeft = PUPP.reswaps[b.round - 1];
      b.reshuffles += 1;
      if (b.tell === "follow") startReveal(b, "shuffle", events);
      else startShuffle(b, events, true);
    }
  } else if (b.step === "shuffle") {
    const sw = b.swap;
    if (sw.active) {
      sw.t += dt;
      if (sw.t >= sw.time) { endSwap(b); b.swapsLeft -= 1; sw.t = 0; }
      else moveSwap(b);
    } else {
      sw.t += dt;
      if (b.swapsLeft <= 0) {
        if (sw.t >= PUPP.swapPause) {
          setStep(b, "pose"); b.her.pose = "pose"; events.push({ type: "pose", again: b.reshuffles > 0 });
          clearStar(b); b.starTimer = PUPP.starFirst; // T164 section 6: the star bolts start after a moment
        }
      } else if (sw.t >= PUPP.swapPause) startSwap(b, events);
    }
  }
  else if (b.step === "pose") updateStar(b, dt, f, events);
  // the figures (and the real one = her) turn to face Mikoy
  for (let i = 0; i < n; i++) turnToward(b.figures[i], f.x, f.z, PUPP.turnSpeed * dt);
  const real = b.figures[0];
  b.her.x = real.x; b.her.z = real.z; b.her.heading = real.heading;
}

// T164 section 6: the posing figures' star bolts. Pairs of shooters picked at random from every posing figure (the real one too, so who
// shoots tells nothing), one shot at a time: wind-up (the zone fixed where Mikoy stands then) -> flight -> landing (hit check) -> linger.
function pickShooters(b) {
  const pool = [];
  for (let i = 0; i < b.nFigures; i++) { const f = b.figures[i]; if (f.active && f.shown && !f.popped) pool.push(i); }
  const out = [];
  while (out.length < Math.min(PUPP.starPerPair, pool.length)) out.push(pool.splice(Math.min(pool.length - 1, Math.floor(b.rng() * pool.length)), 1)[0]);
  return out;
}
// (T167: in Act 3 the shooter is him, figure 0, at his string-pulling spot)
function starFrom(b, i) { const fg = b.phase === "act3" ? b.her : b.figures[i]; return { x: fg.x, y: b.def.groundY + PUPP.handY, z: fg.z }; }
function updateStar(b, dt, f, events) {
  if (!b.star.active) {
    b.starTimer -= dt;
    if (b.starTimer > 0) return;
    if (!b.starQueue.length) b.starQueue = pickShooters(b);
    const i = b.starQueue.shift();
    if (i === undefined) { b.starTimer = PUPP.starPairGap; return; }
    beginBolt(b, i, f, events);
    return;
  }
  if (stepBolt(b, dt, f, events)) b.starTimer = b.starQueue.length ? PUPP.starGap : PUPP.starPairGap;
}
// one star bolt (Act 1 and T167 Act 3): the wind-up at shooter i, the red zone fixed where Mikoy stands now
function beginBolt(b, i, f, events) {
  const s = b.star, z = s.zone, at = clampToStage(b, f.x, f.z, 1.0), from = starFrom(b, i);
  s.active = true; s.phase = "windup"; s.i = i; s.t = 0;
  s.fx = from.x; s.fy = from.y; s.fz = from.z; s.x = from.x; s.y = from.y; s.z = from.z;
  z.x = at.x; z.z = at.z; z.r = PUPP.starRadius; z.warn = 0.3;
  events.push({ type: "starWindup", i, x: at.x, z: at.z });
}
// wind-up -> flight -> landing (the hit check) -> linger; true when the bolt is over (its zone gone)
function stepBolt(b, dt, f, events) {
  const s = b.star, z = s.zone, g = b.def.groundY;
  s.t += dt;
  if (s.phase === "windup") {
    const from = starFrom(b, s.i); // (she turns while winding up: the bolt leaves her as she stands)
    s.fx = s.x = from.x; s.fy = s.y = from.y; s.fz = s.z = from.z;
    z.warn = 0.3 + 0.3 * smooth(s.t / PUPP.starWindup);
    if (s.t >= PUPP.starWindup) { s.phase = "fly"; s.t = 0; events.push({ type: "star", i: s.i, x: z.x, z: z.z }); }
  } else if (s.phase === "fly") {
    const k = Math.min(1, s.t / PUPP.starFlight);
    s.x = s.fx + (z.x - s.fx) * k; s.z = s.fz + (z.z - s.fz) * k;
    s.y = s.fy + (g + 0.2 - s.fy) * k + PUPP.starArc * 4 * k * (1 - k);
    z.warn = 0.6 + 0.4 * smooth(k);
    if (s.t >= PUPP.starFlight) {
      s.phase = "linger"; s.t = 0;
      events.push({ type: "starLand", i: s.i, x: z.x, z: z.z });
      if (Math.hypot(f.x - z.x, f.z - z.z) < z.r && lowFeet(b, f)) { events.push({ type: "hit", source: "star" }); laugh(b); }
    }
  } else if (s.t >= PUPP.starLinger) {
    s.active = false; s.phase = ""; s.i = -1; z.warn = 0;
    return true;
  }
  return false;
}

// ---------- Act 2 ----------

function hand(b) { return b.hand ? { x: b.hand.x, y: b.hand.y, z: b.hand.z } : { x: b.her.x, y: b.her.y + PUPP.handY, z: b.her.z }; }

/** T163 hook: where the balls leave her / come back to (world { x, y, z }: the drawn wand's orb, T160 wandPoint), or null (the default: over
 *  her centre at PUPP.handY). The wiring sets it every frame; the rules then throw, bat and catch at that point. */
export function setPuppHand(b, p) {
  if (p && finite(p.x) && finite(p.y) && finite(p.z)) { if (!b.hand) b.hand = { x: 0, y: 0, z: 0 }; b.hand.x = p.x; b.hand.y = p.y; b.hand.z = p.z; }
  else b.hand = null;
}

function launchMoon(b, from, feet, speed) {
  const ball = b.ball, g = b.def.groundY;
  const at = clampToStage(b, feet.x, feet.z, 1.0);
  ball.active = true; ball.dir = "in";
  ball.fx = from.x; ball.fy = from.y; ball.fz = from.z;
  ball.x = from.x; ball.y = from.y; ball.z = from.z;
  ball.ring.x = at.x; ball.ring.z = at.z; ball.ring.r = PUPP.ringRadius; ball.ring.warn = 0.3;
  ball.len = Math.max(2, Math.hypot(at.x - from.x, g + PUPP.ballLandY - from.y, at.z - from.z));
  ball.speed = speed;
  ball.s = 0;
}

function freshThrow(b, feet, events) {
  const sourOk = b.round >= PUPP.sourFrom && !b.lastSour;
  const sour = sourOk && (b.throws === 0 || b.rng() < PUPP.sourChance);
  b.throws += 1;
  const from = hand(b);
  if (sour) {
    const s = b.sour, at = clampToStage(b, feet.x, feet.z, 1.0);
    s.active = true; s.landed = false; s.t = 0;
    s.fx = from.x; s.fy = from.y; s.fz = from.z; s.x = from.x; s.y = from.y; s.z = from.z;
    s.zone.x = at.x; s.zone.z = at.z; s.zone.r = PUPP.sourRadius; s.zone.warn = 0.3;
    b.lastSour = true;
    setStep(b, "sour");
    events.push({ type: "throw", kind: "sour", x: at.x, z: at.z });
  } else {
    b.lastSour = false;
    b.ball.batsLeft = PUPP.bats[b.round - 1];
    b.ball.bats = 0;
    launchMoon(b, from, feet, PUPP.ballSpeed);
    setStep(b, "ball");
    events.push({ type: "throw", kind: "moon", x: b.ball.ring.x, z: b.ball.ring.z });
  }
  b.her.pose = "float";
}

function lowFeet(b, f) { return f.y - b.def.groundY < PUPP.hitY; }

function updateBall(b, dt, f, events) {
  const ball = b.ball, g = b.def.groundY;
  if (ball.dir === "in") {
    ball.s = Math.min(1, ball.s + (dt * ball.speed) / ball.len);
    const left = ((1 - ball.s) * ball.len) / ball.speed;
    if (left > PUPP.ringLock && finite(f.x) && finite(f.z)) { // the ring follows her gently, then stays put
      const at = clampToStage(b, f.x, f.z, 1.0), r = ball.ring;
      const dx = at.x - r.x, dz = at.z - r.z, d = Math.hypot(dx, dz), m = Math.min(d, PUPP.ringFollow * dt);
      if (d > 1e-9) { r.x += (dx / d) * m; r.z += (dz / d) * m; }
    }
    ball.ring.warn = 0.3 + 0.7 * smooth(ball.s);
    const s = ball.s, ty = g + PUPP.ballLandY;
    ball.x = ball.fx + (ball.ring.x - ball.fx) * s;
    ball.z = ball.fz + (ball.ring.z - ball.fz) * s;
    ball.y = ball.fy + (ty - ball.fy) * s + PUPP.ballArc * 4 * s * (1 - s);
    if (ball.s >= 1) {
      const r = ball.ring, inside = Math.hypot(f.x - r.x, f.z - r.z) < r.r && lowFeet(b, f);
      if (inside) {
        events.push({ type: "hit", source: "ball" });
        events.push({ type: "ballPop", x: ball.x, z: ball.z });
        laugh(b);
      } else events.push({ type: "ballLand", x: ball.x, z: ball.z });
      clearBall(b);
      b.throwTimer = PUPP.rethrow;
      setStep(b, "wait");
    }
  } else {
    const h = hand(b);
    ball.s = Math.min(1, ball.s + (dt * PUPP.returnSpeed) / ball.len);
    const s = ball.s;
    ball.x = ball.fx + (h.x - ball.fx) * s;
    ball.y = ball.fy + (h.y - ball.fy) * s;
    ball.z = ball.fz + (h.z - ball.fz) * s;
    if (ball.s >= 1) {
      if (ball.batsLeft > 0) {
        ball.batsLeft -= 1;
        ball.bats += 1;
        const speed = Math.min(PUPP.batSpeedMax, ball.speed * PUPP.batSpeedUp);
        const bats = ball.bats, batsLeft = ball.batsLeft;
        launchMoon(b, h, f, speed);
        ball.bats = bats; ball.batsLeft = batsLeft;
        b.her.anim = "bat"; b.her.animT = PUPP.batTime;
        events.push({ type: "bat", bats, speed, x: ball.ring.x, z: ball.ring.z });
      } else {
        events.push({ type: "ballHitsHer" });
        makeDizzy(b, events);
      }
    }
  }
}

function updateSour(b, dt, f, events) {
  const s = b.sour, z = s.zone, g = b.def.groundY;
  s.t += dt;
  if (!s.landed) {
    const k = Math.min(1, s.t / PUPP.sourFlight);
    s.x = s.fx + (z.x - s.fx) * k;
    s.z = s.fz + (z.z - s.fz) * k;
    s.y = s.fy + (g + PUPP.ballRadius - s.fy) * k + PUPP.sourArc * 4 * k * (1 - k);
    z.warn = 0.3 + 0.7 * smooth(k);
    if (s.t >= PUPP.sourFlight) {
      s.landed = true;
      s.t = 0;
      z.warn = 1;
      events.push({ type: "sourLand", x: z.x, z: z.z });
      if (Math.hypot(f.x - z.x, f.z - z.z) < z.r && lowFeet(b, f)) {
        events.push({ type: "hit", source: "sour" });
        laugh(b);
      }
    }
  } else if (s.t >= PUPP.sourLinger) {
    clearSour(b);
    b.throwTimer = PUPP.rethrow;
    setStep(b, "wait");
  }
}

function updateAct2(b, dt, f, events) {
  b.t += dt;
  const h = b.her, g = b.def.groundY;
  const wantY = g + (b.step === "dizzy" ? PUPP.dizzyY : b.def.float.y);
  const dy = wantY - h.y, m = PUPP.riseSpeed * dt;
  h.y = Math.abs(dy) <= m ? wantY : h.y + Math.sign(dy) * m;
  if (b.step !== "dizzy") turnToward(h, f.x, f.z, PUPP.turnSpeed * dt);
  if (b.step === "wait") {
    b.throwTimer -= dt;
    if (b.throwTimer <= 0) {
      setStep(b, "windup");
      h.pose = "throw";
      events.push({ type: "throwWindup" });
    }
  } else if (b.step === "windup") {
    if (b.t >= PUPP.throwWindup) freshThrow(b, f, events);
  } else if (b.step === "ball") updateBall(b, dt, f, events);
  else if (b.step === "sour") updateSour(b, dt, f, events);
}

// ---------- Act 3 ----------

function stompZone(b, pu, f) {
  const dx = f.x - pu.x, dz = f.z - pu.z, d = Math.hypot(dx, dz);
  const k = d <= PUPP.stompReach || d < 1e-9 ? 1 : PUPP.stompReach / d;
  return clampToStage(b, pu.x + dx * k, pu.z + dz * k, 1.0);
}

function walkPuppets(b, dt, events) {
  const S = b.def.stage, speed = puppPace(b, PUPP.puppetSpeed); // (T167: faster as puppets are freed)
  for (const pu of b.puppets) {
    pu.t += dt;
    if (pu.state === "walk") {
      pu.angle = wrapAngle(pu.angle + (speed * dt) / Math.max(1, pu.ringR));
      pu.x = S.x + Math.sin(pu.angle) * pu.ringR;
      pu.z = S.z + Math.cos(pu.angle) * pu.ringR;
      pu.heading = wrapAngle(pu.angle + Math.PI / 2);
    } else if (pu.state === "toSeat") {
      const seat = b.def.seats[pu.p], dx = seat.x - pu.x, dz = seat.z - pu.z, d = Math.hypot(dx, dz), m = PUPP.seatSpeed * dt;
      if (d <= m) {
        pu.x = seat.x; pu.z = seat.z; pu.state = "seated"; pu.t = 0;
        pu.heading = Math.atan2(S.x - seat.x, S.z - seat.z);
        events.push({ type: "puppetSeated", p: pu.p });
      } else { pu.x += (dx / d) * m; pu.z += (dz / d) * m; pu.heading = Math.atan2(dx, dz); }
    }
  }
}

/** T167: an Act 3 pace value from a per-count list [3 still walking, 2, 1] (by the puppets freed so far). */
export function puppPace(b, list) {
  if (!Array.isArray(list)) return list;
  const freed = b.puppets.reduce((n, pu) => n + (pu.freed ? 1 : 0), 0);
  return list[Math.max(0, Math.min(list.length - 1, freed))];
}

function startStomp(b, f, events) {
  // the walking puppet nearest Mikoy stomps near her
  const st = b.stomp;
  let best = null, bd = Infinity;
  if (finite(f.x) && finite(f.z)) {
    for (const pu of b.puppets) {
      if (pu.state !== "walk") continue;
      const d = Math.hypot(f.x - pu.x, f.z - pu.z);
      if (d < bd) { bd = d; best = pu; }
    }
  }
  if (best) {
    const at = stompZone(b, best, f);
    st.active = true; st.p = best.p; st.x = at.x; st.z = at.z; st.r = PUPP.stompRadius; st.warn = 0.3; st.t = 0; st.state = "windup";
    best.state = "stompWindup"; best.t = 0;
    if (at.x !== best.x || at.z !== best.z) best.heading = Math.atan2(at.x - best.x, at.z - best.z);
    events.push({ type: "stompWindup", p: best.p, x: at.x, z: at.z });
  } else b.stompTimer = puppPace(b, PUPP.stompEvery);
}

function updateAct3(b, dt, f, events) {
  b.t += dt;
  const st = b.stomp, h = b.her;
  turnToward(h, f.x, f.z, PUPP.turnSpeed * dt);
  walkPuppets(b, dt, events);
  if (b.step === "show") {
    // T167: the timers run on while the other attack runs (a due one waits); b.quiet = the calm before any new attack
    b.quiet = Math.max(0, b.quiet - dt);
    if (!st.active) b.stompTimer -= dt;
    if (!b.star.active) b.starTimer -= dt;
    if (b.star.active && stepBolt(b, dt, f, events)) { // his star bolt (T167)
      b.starTimer = puppPace(b, PUPP.boltEvery);
      b.quiet = Math.max(b.quiet, PUPP.attackGap);
    }
    if (st.active) {
      st.t += dt;
      const pu = b.puppets[st.p];
      if (st.state === "windup") {
        st.warn = 0.3 + 0.7 * smooth(st.t / PUPP.stompWindup);
        if (st.t >= PUPP.stompWindup) {
          st.state = "recover"; st.t = 0; st.warn = 1;
          pu.state = "stompRecover"; pu.t = 0;
          events.push({ type: "stomp", p: st.p, x: st.x, z: st.z });
          if (Math.hypot(f.x - st.x, f.z - st.z) < st.r && lowFeet(b, f)) {
            events.push({ type: "hit", source: "stomp", p: st.p });
            laugh(b);
          }
        }
      } else if (st.t >= PUPP.stompRecover) {
        clearStomp(b);
        b.stompTimer = puppPace(b, PUPP.stompEvery);
        b.quiet = Math.max(b.quiet, PUPP.attackGap);
      }
    }
    // a new attack only when none runs and the calm is over (so one red zone at a time); the more overdue goes first (a tie: the stomp)
    if (!st.active && !b.star.active && b.quiet <= 0) {
      const stompDue = b.stompTimer <= 0, boltDue = b.starTimer <= 0;
      if (stompDue && (!boltDue || b.stompTimer <= b.starTimer)) startStomp(b, f, events);
      else if (boltDue) {
        if (finite(f.x) && finite(f.z)) beginBolt(b, 0, f, events);
        else b.starTimer = puppPace(b, PUPP.boltEvery);
      }
    }
  } else if (b.step === "tangled") {
    if (b.t >= PUPP.tangleTime) makeDizzy(b, events);
  }
}

// ---------- sync ----------

function sync(b) {
  const g = b.def.groundY, inAct = b.phase === "act1" || b.phase === "act2" || b.phase === "act3";
  const h = b.her, body = b.bodyTarget;
  body.x = h.x; body.y = h.y; body.z = h.z;
  body.alive = inAct && b.step === "dizzy";
  for (const f of b.figures) {
    f.target.x = f.x; f.target.z = f.z; f.target.y = g;
    f.target.alive = b.phase === "act1" && b.step === "pose" && f.active && f.shown && !f.popped;
  }
  const ball = b.ball;
  b.ballTarget.x = ball.x; b.ballTarget.y = ball.y - PUPP.ballRadius; b.ballTarget.z = ball.z;
  b.ballTarget.alive = b.phase === "act2" && b.step === "ball" && ball.active && ball.dir === "in";
  const s = b.sour;
  b.sourTarget.x = s.x; b.sourTarget.y = s.y - PUPP.ballRadius; b.sourTarget.z = s.z;
  b.sourTarget.alive = b.phase === "act2" && b.step === "sour" && s.active && !s.landed;
  for (const pu of b.puppets) {
    const cx = Math.cos(pu.heading), sx = -Math.sin(pu.heading); // sideways (right-hand) unit vector: (cos h, -sin h)
    pu.strings.forEach((st, k) => {
      const side = k === 0 ? -PUPP.stringSide : PUPP.stringSide;
      st.x = pu.x + cx * side; st.z = pu.z + sx * side; st.y = g + PUPP.puppetHeight;
      st.target.x = st.x; st.target.y = st.y; st.target.z = st.z;
      st.target.alive = b.phase === "act3" && b.step === "show" && !pu.freed && st.left > 0;
    });
  }
  b.zones.length = 0;
  if (ball.active && ball.dir === "in") b.zones.push({ source: "ball", x: ball.ring.x, z: ball.ring.z, r: ball.ring.r, warn: ball.ring.warn });
  if (s.active) b.zones.push({ source: "sour", x: s.zone.x, z: s.zone.z, r: s.zone.r, warn: s.zone.warn });
  if (b.stomp.active) b.zones.push({ source: "stomp", x: b.stomp.x, z: b.stomp.z, r: b.stomp.r, warn: b.stomp.warn });
  if (b.star.active) b.zones.push({ source: "star", x: b.star.zone.x, z: b.star.zone.z, r: b.star.zone.r, warn: b.star.zone.warn }); // T164
}

// ---------- step ----------

/**
 * Advance the fight by dt seconds.
 * @param {object} b fight state
 * @param {number} dt seconds (NaN / negative = 0; cut to 0.1)
 * @param {{x:number,y:number,z:number}} feet Mikoy's feet
 * @param {number} playerRadius (kept for the API shape: zones hit when her feet centre is inside, as the wolf breath)
 * @returns {Array<object>} events:
 *   fight: actStart {act}, roundStart {act, round}, roundDone {act, round}, actDone {act}, restart, dizzy {act, round},
 *     T165 (the clue hold): actIntro {act} (open the act's clue box; the fight holds until closePuppIntro), actIntroDone {act},
 *     bodyHit {hits, need}, defeated, hit {source: "ball"|"sour"|"stomp"|"star"} (-1 heart, hearts live outside)
 *   Act 1: split {figures}, shuffle {swaps, again}, swap {fa, fb, sa, sb} (figure / slot indices), pose {again}, pop {i, x, z} (confetti),
 *     giggle {i}, copiesVanish; T164: reveal {i, x, z, again} (her bow in a follow round: before the split, again = before a reshuffle),
 *     regroup {figures: [i]} (after a wrong pick the popped copies come back; a new shuffle follows: shuffle {again: true});
 *     section 6: starWindup {i, x, z} (figure i's wand glows, the red zone at x, z), star {i, x, z} (the bolt flies), starLand {i, x, z}
 *   Act 2: throwWindup, throw {kind: "moon"|"sour", x, z}, return {bats}, bat {bats, speed, x, z}, ballHitsHer, ballPop {x, z}
 *     (it reached Mikoy), ballLand {x, z} (missed), sourLand {x, z}, bounce
 *   Act 3: stompWindup {p, x, z}, stomp {p, x, z}, stompCancel {p}, stringHit {p, string, left}, stringCut {p, string},
 *     puppetFreed {p}, puppetSeated {p} (also after "defeated", while a freed puppet still walks to its seat), tangled
 *     T167: his star bolt: starWindup {i: 0, x, z}, star {i: 0, x, z}, starLand {i: 0, x, z} (the Act 1 events; hit {source: "star"})
 */
export function updatePuppBoss(b, dt, feet, playerRadius) {
  const events = b.pending.splice(0);
  if (b.phase === "idle") return events;
  dt = finite(dt) && dt > 0 ? Math.min(dt, MAX_DT) : 0;
  if (dt === 0) return events;
  if (b.intro && b.intro.open) return events; // T165: an act's clue box is open: the fight holds (nothing moves, the clock stands still)
  if (b.phase === "defeated") { // freed puppets still walk on to their seats (puppetSeated), nothing else happens
    if (b.puppets.some((pu) => pu.state === "toSeat")) { walkPuppets(b, dt, events); sync(b); }
    return events;
  }
  const ok = feet && finite(feet.x) && finite(feet.z);
  const f = { x: ok ? feet.x : Infinity, y: ok && finite(feet.y) ? feet.y : b.def.groundY + 100, z: ok ? feet.z : Infinity };
  b.time += dt;
  const h = b.her;
  if (h.animT > 0) { h.animT = Math.max(0, h.animT - dt); if (h.animT === 0) h.anim = ""; }
  if (b.phase === "pause") {
    if (b.act === 2 && b.next && b.next.act === 2) { // she floats back up between rallies
      const wantY = b.def.groundY + b.def.float.y, dy = wantY - h.y, m = PUPP.riseSpeed * dt;
      h.y = Math.abs(dy) <= m ? wantY : h.y + Math.sign(dy) * m;
    }
    if (b.introOn && b.next && b.next.round === 1) { // T165: before an act: a short calm pause, the clue box (held above), the lead-in
      if (b.intro) { b.intro.t += dt; if (b.intro.t >= PUPP.introLead) beginRound(b, b.next.act, 1, events); }
      else if (b.time >= PUPP.introWait) openIntro(b, b.next.act, events);
    } else {
      const wait = b.next && b.next.round === 1 ? PUPP.actPause : PUPP.roundPause;
      if (b.time >= wait) beginRound(b, b.next.act, b.next.round, events);
    }
  } else if (b.phase === "act1") updateAct1(b, dt, f, events);
  else if (b.phase === "act2") updateAct2(b, dt, f, events);
  else if (b.phase === "act3") updateAct3(b, dt, f, events);
  sync(b);
  return events;
}

/**
 * One star shot reached a fight target: `{ kind: "figure", i }`, `{ kind: "ball" }`, `{ kind: "sour" }`, `{ kind: "puppet", p, string }`,
 * `{ kind: "body" }` (one of b.targets, or a plain object of that shape). Its events come with the next updatePuppBoss.
 * @returns {"popped"|"dizzy"|"returned"|"bounced"|"cut"|"hit"|"ignored"} "cut" = that string is cut (its 3rd shot); "hit" = a string shot
 *   that did not cut it yet, or a body hit while dizzy
 */
export function damagePuppBoss(b, target) {
  if (!target || target.alive === false) return "ignored";
  const ev = b.pending;
  let out = "ignored";
  switch (target.kind) {
    case "figure": {
      const fg = b.figures[target.i];
      if (b.phase !== "act1" || b.step !== "pose" || !fg || !fg.active || !fg.shown || fg.popped) break;
      if (fg.real) {
        for (const c of b.figures) if (c.active && !c.real && c.shown) c.shown = false;
        ev.push({ type: "copiesVanish" });
        makeDizzy(b, ev);
        out = "dizzy";
      } else {
        fg.popped = true; fg.shown = false;
        ev.push({ type: "pop", i: fg.i, x: fg.x, z: fg.z });
        ev.push({ type: "giggle", i: fg.i });
        laugh(b);
        clearStar(b); // (T164 section 6: the shooting stops at once)
        setStep(b, "wrong"); // T164: a wrong pick reshuffles (after a calm pause; no heart)
        out = "popped";
      }
      break;
    }
    case "ball": {
      const ball = b.ball;
      if (b.phase !== "act2" || b.step !== "ball" || !ball.active || ball.dir !== "in") break;
      ball.dir = "out";
      ball.fx = ball.x; ball.fy = ball.y; ball.fz = ball.z;
      const h = hand(b);
      ball.len = Math.max(1, Math.hypot(h.x - ball.x, h.y - ball.y, h.z - ball.z));
      ball.s = 0;
      ball.ring.warn = 0;
      ev.push({ type: "return", bats: ball.bats });
      out = "returned";
      break;
    }
    case "sour":
      if (b.phase !== "act2" || b.step !== "sour" || !b.sour.active || b.sour.landed) break;
      ev.push({ type: "bounce" });
      out = "bounced";
      break;
    case "puppet": {
      const pu = b.puppets[target.p], st = pu && pu.strings[target.string];
      if (b.phase !== "act3" || b.step !== "show" || !st || pu.freed || st.left <= 0) break;
      st.left -= 1;
      b.stringShots += 1;
      if (st.left > 0) { ev.push({ type: "stringHit", p: pu.p, string: target.string, left: st.left }); out = "hit"; break; }
      ev.push({ type: "stringCut", p: pu.p, string: target.string });
      out = "cut";
      if (pu.strings.every((s) => s.left <= 0)) {
        const cancel = b.stomp.active && b.stomp.p === pu.p;
        if (cancel) { ev.push({ type: "stompCancel", p: pu.p }); clearStomp(b); }
        pu.freed = true; pu.state = "toSeat"; pu.t = 0;
        ev.push({ type: "puppetFreed", p: pu.p });
        // T167: the pace steps up (the waits never get longer than the new gap), after a short calm
        const se = puppPace(b, PUPP.stompEvery), be = puppPace(b, PUPP.boltEvery);
        b.stompTimer = cancel ? se : Math.min(b.stompTimer, se);
        b.starTimer = Math.min(b.starTimer, be);
        b.quiet = Math.max(b.quiet, PUPP.freeCalm);
        if (b.puppets.every((q) => q.freed)) {
          if (b.stomp.active) { ev.push({ type: "stompCancel", p: b.stomp.p }); clearStomp(b); }
          clearStar(b); // (T167: his bolt stops too)
          setStep(b, "tangled");
          b.her.pose = "tangled";
          ev.push({ type: "tangled" });
        }
      }
      break;
    }
    case "body":
      if ((b.phase !== "act1" && b.phase !== "act2" && b.phase !== "act3") || b.step !== "dizzy") break;
      b.dizzyHits += 1;
      ev.push({ type: "bodyHit", hits: b.dizzyHits, need: PUPP.dizzyHits });
      out = "hit";
      if (b.dizzyHits >= PUPP.dizzyHits) endRound(b, ev);
      break;
    default:
      break;
  }
  sync(b);
  return out;
}

/** 0..1 over the whole fight (a small bar over her): each act a third; inside it rounds, dizzy hits and (Act 3) string shots. */
export function puppBar(b) {
  if (b.phase === "idle") return 0;
  if (b.phase === "defeated") return 1;
  const n = PUPP.roundsPerAct[b.act - 1];
  let actFrac;
  if (b.phase === "pause") actFrac = b.round / n;
  else if (b.act < 3) {
    const rf = b.step === "dizzy" ? 0.5 + 0.5 * (b.dizzyHits / PUPP.dizzyHits) : 0;
    actFrac = (b.round - 1 + rf) / n;
  } else {
    const total = b.puppets.length * PUPP.strings * PUPP.stringShots || 1;
    actFrac = (2 / 3) * (b.stringShots / total) + (b.step === "dizzy" ? (1 / 3) * (b.dizzyHits / PUPP.dizzyHits) : 0);
  }
  return Math.min(1, Math.max(0, (b.act - 1 + actFrac) / PUPP.acts));
}

/** The real figure's index in b.figures (Act 1; -1 when no round is on). */
export function puppRealFigure(b) {
  return b.figures.findIndex((f) => f.active && f.real);
}
