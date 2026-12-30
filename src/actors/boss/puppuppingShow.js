// T162: the pure half of the Magic Show fight visuals (no Babylon, no DOM: tests/puppupping-arena.test.mjs runs it in Node). The Babylon half
// is puppuppingArena.js; both only READ a T159 fight object (src/logic/puppuppingBoss.js) and make no rules.
//   figureViews(b, out)      the 4 Puppupping figures: { show, x, y, z, heading, shadow, real, mirror, pose, anim, bow } (figure 0 = her = the
//                            real one). T164 (owner 2026-12-27, replaces the shadow tell): every shown figure has the same floor shadow; the
//                            copies are drawn mirrored in the "mirror" rounds (f.mirror); in a "follow" round her bow (bow 0..1, her pose
//                            "bow", the copies stand "idle") shows who is real; nothing else differs
//   revealBow(b)             0..1: how far she is bowed now (the follow round's reveal)
//   starView(b)              T164 section 6: the posing figures' star bolt now: { on, phase "windup" | "fly", i (the shooter), k (0..1 of the
//                            phase), x, y, z (the rules' bolt point) } (the shooter "bats" it off its wand as it flies: figureViews anim)
//                            T167: also his Act 3 bolt (i = 0: him, at his string-pulling spot)
//   shadowViews(b, out)      the soft dark blobs on the floor: [her (smaller / lighter while she floats), puppet 0..2, copy 1..3 (T164)]
//   zoneViews(b, time)       every red warning zone: { source, x, z, r, warn, fill (radius of the growing inner disc), alpha (the pulse) }
//   stringViews(b)           the 6 puppet strings: { p, k, left, frac, bright, fray, attached, cut }
//   puppetShown(b, pu)       a puppet is drawn (Act 3, and after the fight while freed ones walk to / sit in their seats)
//   puppetMotion(pu, time, b)  the puppet-like bob / sway, the stomp lift + slam, the seated cheer: { lift, sx, sy, tiltX, tiltZ }
//   floorY(def, x, z, ring)  the floor height under a point (the raised stage, its step ring, the hall floor)
//   stringPath(A, B, n, sag, fray, time, seed, out)   n + 1 points of a glowing string from A (puppet top) to B (her hand)
//   crowdGeometry(kind)      a small low-poly sitting audience puppet (gummy | cupcake | candycorn), vertex coloured, ~50-90 triangles
//   createPuppDemoBot(b)     the ?puppdemo scripted player: { step(dt, feet) -> { feet, face, shots } }
import { PUPP } from "../../logic/puppuppingBoss.js";

export const SHOW_VIEW = {
  bow: { torso: 0.7, head: 0.35, armL: 0.6, armR: 0.95, down: [0.08, 0.38], up: [0.62, 0.88] }, // T164: her bow (rad at full weight: a deep
                                       //   bow, the wand raised high in a flourish so it reads from behind Koy; the reveal's fractions where
                                       //   it goes down / comes back up)
  shadowR: 1.05, shadowA: 0.62,        // her blob on the floor (standing); it shrinks / fades while she floats (Act 2)
  shadowFloatR: 0.8, shadowFloatA: 0.4,
  puppetShadowR: 1.35, puppetShadowA: 0.5,
  ring: 0.9,                           // the stage's step ring (m past stage.r, at half the stage height)
  pulse: [6, 16],                      // zone pulse rate (rad/s) at warn 0 .. 1
  snapTime: 0.45,                      // s a cut string takes to whip back up to her hand
  wrapTime: 0.6,                       // s the loose strings take to wrap her (tangled)
  stompLift: 0.9,                      // m a stomping puppet rises before the slam
  slamTime: 0.1,                       // s of the slam down
  bob: 0.2, bobRate: 4.2,              // walking puppet hop (m) and step rate (rad/s)
};
export const PUPPET_KINDS = ["gummy", "cupcake", "candycorn"]; // puppets[0..2] (the T149 dessert walker looks)

const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const inAct = (b) => b.phase === "act1" || b.phase === "act2" || b.phase === "act3";

/** T164: her bow in a follow round's reveal, 0..1 (0 outside it): down, held, back up before the split / reshuffle. */
export function revealBow(b) {
  if (b.phase !== "act1" || b.step !== "reveal") return 0;
  const u = b.t / PUPP.revealTime, B = SHOW_VIEW.bow;
  return smooth((u - B.down[0]) / (B.down[1] - B.down[0])) * (1 - smooth((u - B.up[0]) / (B.up[1] - B.up[0])));
}

/** T164 section 6: the star bolt (drawn at the shooter's wand while it winds up, then on its arc). */
export function starView(b, out = { on: false, phase: "", i: -1, k: 0, x: 0, y: 0, z: 0 }) {
  const s = b.star;
  out.on = !!s && (b.phase === "act1" || b.phase === "act3") && s.active && (s.phase === "windup" || s.phase === "fly"); // (T167: his Act 3 bolt too)
  out.phase = out.on ? s.phase : ""; out.i = out.on ? s.i : -1;
  out.k = !out.on ? 0 : Math.min(1, s.t / (s.phase === "windup" ? PUPP.starWindup : PUPP.starFlight));
  out.x = s ? s.x : 0; out.y = s ? s.y : 0; out.z = s ? s.z : 0;
  return out;
}

/** The 4 figures. Figure 0 is her (b.her: her real place, height and heading in every act); figures 1-3 are the Act 1 copies. */
export function figureViews(b, out = []) {
  const g = b.def.groundY, h = b.her, reveal = b.phase === "act1" && b.step === "reveal", bow = revealBow(b);
  for (let i = 0; i < b.figures.length; i++) {
    const v = out[i] || (out[i] = { i, show: false, x: 0, y: 0, z: 0, heading: 0, shadow: false, real: false, mirror: false, pose: "idle", anim: "", bow: 0 });
    const f = b.figures[i];
    if (i === 0) {
      v.show = b.phase !== "idle"; v.x = h.x; v.y = h.y; v.z = h.z; v.heading = h.heading; v.real = true; v.mirror = false;
      v.pose = h.pose; v.anim = h.anim; v.bow = bow;
    } else {
      v.show = b.phase === "act1" && f.active && f.shown && !f.popped; v.x = f.x; v.y = g; v.z = f.z; v.heading = f.heading; v.real = false;
      v.mirror = v.show && !!f.mirror; // T164: the mirror rounds' tell (the wand in the other hand, the bangs on the other side)
      v.pose = reveal ? "idle" : h.pose; v.anim = reveal ? "" : h.anim; v.bow = 0; // (only she bows; else the copies move in step with her)
    }
    v.shadow = v.show; // T164: every shown figure casts the same floor shadow (no shadow tell)
    const st = b.star; // T164 section 6: the shooter flicks its wand as the bolt leaves (any figure may shoot: no tell)
    if (st && (b.phase === "act1" || (b.phase === "act3" && i === 0)) && st.active && st.phase === "fly" && st.i === i && st.t < PUPP.batTime && !v.anim) v.anim = "bat"; // (T167: he flicks it in Act 3, the strings stay on his paws)
  }
  return out;
}

/** A puppet is drawn in Act 3, and after the defeat (freed ones walk to / sit in their seats). */
export function puppetShown(b, pu) {
  if (b.phase === "act3") return true;
  if (b.phase === "defeated") return pu.freed;
  return false;
}

/** The floor blobs: [her, puppet 0, 1, 2, copy 1, 2, 3], each { on, x, z, r, a } (T164: a copy's blob = hers standing). */
export function shadowViews(b, out = []) {
  const g = b.def.groundY, h = b.her, V = SHOW_VIEW;
  const s0 = out[0] || (out[0] = { on: false, x: 0, z: 0, r: 0, a: 0 });
  const up = Math.max(0, Math.min(1, (h.y - g) / Math.max(0.5, b.def.float.y)));
  s0.on = b.phase !== "idle"; s0.x = h.x; s0.z = h.z;
  s0.r = V.shadowR + (V.shadowFloatR - V.shadowR) * up; s0.a = V.shadowA + (V.shadowFloatA - V.shadowA) * up;
  b.puppets.forEach((pu, p) => {
    const s = out[p + 1] || (out[p + 1] = { on: false, x: 0, z: 0, r: 0, a: 0 });
    s.on = puppetShown(b, pu); s.x = pu.x; s.z = pu.z; s.r = V.puppetShadowR; s.a = V.puppetShadowA;
  });
  const n0 = b.puppets.length + 1;
  for (let i = 1; i < b.figures.length; i++) {
    const f = b.figures[i], s = out[n0 + i - 1] || (out[n0 + i - 1] = { on: false, x: 0, z: 0, r: 0, a: 0 });
    s.on = b.phase === "act1" && f.active && f.shown && !f.popped; s.x = f.x; s.z = f.z; s.r = V.shadowR; s.a = V.shadowA;
  }
  return out;
}

/** b.zones -> what the floor discs draw: the full radius, the inner disc growing with the warning, the pulsing strength. */
export function zoneViews(b, time = 0) {
  const [r0, r1] = SHOW_VIEW.pulse;
  return b.zones.map((z) => {
    const w = Math.min(1, Math.max(0, z.warn)), k = smooth((w - 0.3) / 0.7), wave = 0.5 + 0.5 * Math.sin(time * (r0 + (r1 - r0) * w));
    return { source: z.source, x: z.x, z: z.z, r: z.r, warn: w, fill: z.r * (0.2 + 0.8 * k), alpha: Math.min(1, 0.55 + 0.25 * w + 0.2 * w * wave) };
  });
}

/** The 6 strings (puppet p, string k): shots left, how bright / frayed, still attached (a target), cut. */
export function stringViews(b) {
  const out = [];
  for (const pu of b.puppets) pu.strings.forEach((st, k) => {
    const frac = Math.max(0, st.left) / PUPP.stringShots, cut = st.left <= 0;
    out.push({ p: pu.p, k, left: st.left, frac, bright: cut ? 0 : 0.35 + 0.65 * frac, fray: cut ? 1 : 1 - frac,
      attached: b.phase === "act3" && b.step === "show" && !pu.freed && !cut, cut });
  });
  return out;
}

/** The floor height at (x, z): the raised stage (def.groundY), its step ring (half), the hall floor (0). */
export function floorY(def, x, z, ring = SHOW_VIEW.ring) {
  const S = def.stage, d = Math.hypot(x - S.x, z - S.z);
  return d <= S.r ? def.groundY : d <= S.r + ring ? def.groundY / 2 : 0;
}

/** A puppet's body motion now: lift (m), squash (sx = x / z, sy = y), lean (tiltX forward, tiltZ sideways). */
export function puppetMotion(pu, time, b) {
  const V = SHOW_VIEW, ph = time * V.bobRate + pu.p * 2.1, out = { lift: 0, sx: 1, sy: 1, tiltX: 0, tiltZ: 0 };
  if (pu.state === "walk" || pu.state === "toSeat") { // a marionette's hop: up on each step, swaying side to side, dangling a little
    const s = Math.abs(Math.sin(ph));
    out.lift = V.bob * s; out.sy = 0.94 + 0.08 * s; out.sx = 1.03 - 0.04 * s; out.tiltZ = 0.12 * Math.sin(ph); out.tiltX = 0.06 + 0.03 * Math.sin(ph * 2);
    if (pu.state === "toSeat") { out.lift *= 1.4; out.tiltZ *= 1.3; }
  } else if (pu.state === "stompWindup") { // pulled up by its strings, trembling at the top
    const k = smooth(pu.t / (PUPP.stompWindup * 0.75));
    out.lift = V.stompLift * k + 0.03 * k * Math.sin(pu.t * 40); out.sy = 1 + 0.08 * k; out.sx = 1 - 0.04 * k; out.tiltX = -0.12 * k;
  } else if (pu.state === "stompRecover") { // the slam: down fast, a squash, then back
    if (pu.t < V.slamTime) { const k = pu.t / V.slamTime; out.lift = V.stompLift * (1 - k * k); out.sy = 1.08 - 0.1 * k; }
    else { const k = smooth((pu.t - V.slamTime) / 0.45); out.sy = 0.78 + 0.22 * k; out.sx = 1.15 - 0.15 * k; out.tiltX = 0.1 * (1 - k); }
  } else if (pu.state === "seated") { // sitting in its seat, cheering (a little bounce)
    const c = Math.abs(Math.sin(time * 5.2 + pu.p * 1.7));
    out.sy = 0.84 + 0.05 * c; out.sx = 1.06; out.lift = 0.16 * c; out.tiltZ = 0.08 * Math.sin(time * 2.6 + pu.p);
  }
  return out;
}

/** n + 1 points of a string from A to B: a slight sag, and (frayed) a wavy wobble growing toward the middle. */
export function stringPath(A, B, n = 10, sag = 0.35, fray = 0, time = 0, seed = 0, out = []) {
  const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l;
  for (let i = 0; i <= n; i++) {
    const u = i / n, bell = 4 * u * (1 - u), w = fray * 0.16 * bell * Math.sin(u * 9 + time * 11 + seed * 1.9);
    const p = out[i] || (out[i] = { x: 0, y: 0, z: 0 });
    p.x = A.x + dx * u + px * w; p.y = A.y + (B.y - A.y) * u - sag * bell + fray * 0.05 * bell * Math.sin(time * 7 + seed); p.z = A.z + dz * u + pz * w;
  }
  out.length = n + 1;
  return out;
}

// ---- the audience: small low-poly sitting candy puppets (one geometry per look, instanced by the arena) ----
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SUN = (() => { const l = Math.hypot(-0.3, 0.8, -0.5); return [-0.3 / l, 0.8 / l, -0.5 / l]; })();
function face(g, a, b, c, rgb, inside) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-10) return;
  n = n.map((v) => v / l);
  const m = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]];
  if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { n = n.map((v) => -v); const t = b; b = c; c = t; }
  const k = 0.7 + 0.3 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
  const base = g.positions.length / 3;
  for (const p of [a, c, b]) { g.positions.push(p[0], p[1], p[2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(rgb[0] * k, rgb[1] * k, rgb[2] * k, 1); }
  g.indices.push(base, base + 1, base + 2);
}
// rings [[y, r, colour], ...] round (cx, cz), `sides` sides; the last ring may have r 0 (a point)
function lathe(g, rings, sides, cx = 0, cz = 0, rot = 0.2) {
  const P = rings.map(([y, r]) => Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2 + rot; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; }));
  const mid = [cx, (rings[0][0] + rings[rings.length - 1][0]) / 2, cz];
  for (let k = 0; k + 1 < P.length; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, c = hex(rings[k][2]);
    face(g, P[k][i], P[k][j], P[k + 1][j], c, mid);
    if (rings[k + 1][1] > 1e-6) face(g, P[k][i], P[k + 1][j], P[k + 1][i], c, mid);
  }
}
function eyes(g, y, z, dx, s, rgb = hex("#3b2440")) {
  for (const sx of [-1, 1]) {
    const x = sx * dx, a = [x - s, y - s, z], b = [x + s, y - s, z], c = [x + s, y + s, z], d = [x - s, y + s, z], inside = [x, y, z - 1];
    face(g, a, b, c, rgb, inside); face(g, a, c, d, rgb, inside);
  }
}
/** One sitting audience puppet (local, sitting on y = 0, facing +z). */
export function crowdGeometry(kind) {
  const g = { positions: [], normals: [], colors: [], indices: [] }, S = 7;
  if (kind === "cupcake") {
    lathe(g, [[0, 0.17, "#8fdcc6"], [0.26, 0.22, "#e9fbf5"], [0.28, 0.26, "#ff9fcf"], [0.42, 0.21, "#ff9fcf"], [0.55, 0.08, "#ffc2e0"], [0.6, 0, "#ffc2e0"]], S);
    lathe(g, [[0.58, 0.06, "#e5304f"], [0.66, 0.07, "#e5304f"], [0.72, 0, "#e5304f"]], 5, 0, 0.0);
    eyes(g, 0.16, 0.205, 0.07, 0.028);
  } else if (kind === "candycorn") {
    lathe(g, [[0, 0.2, "#ffd44f"], [0.2, 0.19, "#ff9a3c"], [0.42, 0.12, "#fff8ec"], [0.62, 0, "#fff8ec"]], S);
    eyes(g, 0.3, 0.165, 0.06, 0.026);
  } else { // gummy
    lathe(g, [[0, 0.2, "#f75f84"], [0.2, 0.26, "#f75f84"], [0.4, 0.17, "#ff7f9f"], [0.53, 0.24, "#ff7f9f"], [0.68, 0.15, "#ff7f9f"], [0.74, 0, "#ff7f9f"]], S);
    for (const sx of [-1, 1]) lathe(g, [[0.62, 0.07, "#e2456b"], [0.72, 0.06, "#e2456b"], [0.78, 0, "#e2456b"]], 5, sx * 0.17, -0.02);
    eyes(g, 0.56, 0.235, 0.075, 0.03);
  }
  g.tris = g.indices.length / 3;
  return g;
}

// ---- the ?puppdemo preview bot (pure) ----
/**
 * A scripted player for the ?puppdemo preview (like the T159 test bots, plus a few things worth seeing): stands at the stage front, walks out
 * of the sour / stomp zones, Act 1 shoots one copy first in the rounds listed in `wrong` (a popped copy; T164: they reshuffle), then the real
 * one (the rules' real figure: figure 0); Act 2 shoots the moon ball after `think` s (and the sour ball once, to show the bonk); Act 3 the nearest string; her body while
 * dizzy; it walks out of the T164 star bolt zones too (poseWait: s it watches each Act 1 pose first). Rules stay in puppuppingBoss.js; the caller hands each shot to damagePuppBoss.
 * @returns {{step:(dt:number, feet:{x:number,y:number,z:number})=>{feet:{x:number,y:number,z:number}, face:{x:number,z:number}|null, shots:object[]}}}
 */
export function createPuppDemoBot(b, { speed = 4, shotEvery = 0.6, think = 0.8, wrong = [true, false, true], sourShots = 1, stand = null, poseWait = null } = {}) {
  const def = b.def, S = def.stage, g = def.groundY, home = stand || { x: S.x, z: S.z - 3.5 };
  let shotCd = 0, seen = 0, key = "", lastS = 0, wrongDone = "", sourLeft = sourShots, sourKey = "";
  const clamp = (x, z, m = 1.2) => { const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz), lim = S.r - m; return d <= lim ? { x, z } : { x: S.x + (dx / d) * lim, z: S.z + (dz / d) * lim }; };
  return {
    step(dt, feet) {
      const f = { x: feet.x, y: g, z: feet.z }, shots = [];
      const k = `${b.phase}/${b.act}/${b.round}/${b.step}/${b.ball.active ? b.ball.dir : "-"}`;
      if (k !== key || (b.ball.active && b.ball.s < lastS)) { key = k; seen = 0; }
      lastS = b.ball.active ? b.ball.s : 0;
      seen += dt; shotCd -= dt;
      let goal = null;
      const danger = b.zones.find((z) => z.source !== "ball" && Math.hypot(f.x - z.x, f.z - z.z) < z.r + 0.6);
      if (danger) {
        let dx = f.x - danger.x, dz = f.z - danger.z, d = Math.hypot(dx, dz);
        if (d < 0.05) { dx = S.x + 1 - danger.x; dz = S.z - danger.z; d = Math.hypot(dx, dz) || 1; }
        goal = clamp(danger.x + (dx / d) * (danger.r + 1.3), danger.z + (dz / d) * (danger.r + 1.3));
      } else if (!b.zones.some((z) => z.source !== "ball")) goal = home;
      let face = { x: b.her.x, z: b.her.z }, t = null;
      if (b.bodyTarget.alive) t = b.bodyTarget;
      else if (b.phase === "act1" && b.step === "pose") {
        const rk = `${b.act}/${b.round}`;
        const copy = b.figures.find((x) => !x.real && x.target.alive);
        if (wrong[b.round - 1] && wrongDone !== rk && copy) { t = copy.target; if (shotCd <= 0 && seen >= (poseWait !== null ? poseWait : think)) wrongDone = rk; }
        else t = (b.figures.find((x) => x.real && x.target.alive) || {}).target || null;
      } else if (b.phase === "act2") {
        const sk = `${b.round}/${b.throws}`;
        if (b.sourTarget.alive && sourLeft > 0 && sourKey !== sk) { t = b.sourTarget; if (shotCd <= 0 && seen >= think * 0.5) { sourLeft--; sourKey = sk; } }
        else if (b.ballTarget.alive) t = b.ballTarget;
      } else if (b.phase === "act3" && b.step === "show") {
        let best = null, bd = Infinity;
        for (const x of b.targets) if (x.kind === "puppet" && x.alive) { const d = Math.hypot(x.x - f.x, x.z - f.z); if (d < bd) { bd = d; best = x; } }
        t = best;
      }
      if (t) face = { x: t.x, z: t.z };
      const wait = t && t.kind === "sour" ? think * 0.5 : t && t.kind === "figure" && poseWait !== null ? poseWait : think; // (T164: poseWait = s it watches an Act 1 pose: the star bolts)
      if (t && shotCd <= 0 && seen >= wait) { shots.push(t); shotCd = shotEvery; }
      if (goal) {
        const dx = goal.x - f.x, dz = goal.z - f.z, d = Math.hypot(dx, dz), m = Math.min(d, speed * dt);
        if (d > 1e-3) { f.x += (dx / d) * m; f.z += (dz / d) * m; }
      }
      return { feet: f, face, shots };
    },
  };
}
export { inAct };
