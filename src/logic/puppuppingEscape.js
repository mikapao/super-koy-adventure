// T166 (owner 2026-12-30: "no friendship dialog with Magic Puppupping, as he is a villain. After the fight, the scene shows that he escapes
// and flies away outside."): the escape scene after the Magic Show, as a pure timeline (no Babylon, no DOM: tests/puppupping-escape.test.mjs
// runs it in Node). main.js plays it on the game clock right after the "defeated" event; puppuppingArena.js draws him from the views.
//
//   Part 1, in the theatre (ESCAPE.inside.end s): Koy's controls are locked and the fight camera eases to a view of him (over Koy's
//     shoulder, from the audience side); still wrapped in the strings he wriggles harder, then shakes them off with a puff of sparkles
//     ("shake"), laughs (the T160 "laugh" one-shot, a giggle), rises off the stage ("float", a second laugh) and zooms up out of the theatre:
//     a twirl, faster and faster, and a poof as he goes through the ceiling ("poof"; the cauldron turns pink then: his magic is gone).
//   A fade to black (ESCAPE.fade s each way, main.js).
//   Part 2, outside (ESCAPE.outside.end s): the castle's spire seen from the sky near it; he pops out over its tip ("pop"), hovers with a
//     laugh, then flies away across the sky on a curve, getting small ("away"), and vanishes in a last twinkle ("twinkle").
//   After it: main.js fades to the outro story. A tap / Enter may skip to the end, never before ESCAPE.skipAfter s.
//
//   escapeInsideAt(t, ctx)  -> view     ctx = { her: { x, z, heading }, koy: { x, z }, groundY, ceiling (y of the ceiling's underside),
//                                              bounds: { x0, x1, z0, z1 } (the camera stays inside), from: { position, lookAt, fov } | null
//                                              (the fight camera when the scene starts: it eases from there) }
//   escapeOutsideAt(t, ctx) -> view     ctx = { top: { x, y, z } } (the spire's tip, castlePlan.js castleSpireTop)
//     view = { her: { show, x, y, z, heading, pose, anim, scale, tangle (1 wrapped .. 0 free), trail (a sparkle trail behind him), trailSize },
//              twinkle: { on, x, y, z, k (0..1 its size) }, camera: { position, lookAt, fov (degrees) }, done }
//     (x, y, z = his feet; with the "float" pose the model's own bob is added by the poser)
//   escapeEvents(part, t0, t1, ctx)     the moments in (t0, t1]: [{ type, part, x, y, z }] (where he is then: the bursts and the sounds)
//     inside: shake, giggle, rise, giggle, zoom, poof, end;  outside: pop, giggle, away, twinkle, end
//   escapeLength()                      { inside, outside, fade, total } in seconds
//   canSkipEscape(elapsed)              a tap may skip only after ESCAPE.skipAfter s of the scene
import { PUPP } from "./puppuppingBoss.js";

export const ESCAPE = {
  skipAfter: 1.0,   // s: a tap / Enter before this never skips (the last shots' taps must not swallow the scene)
  fade: 0.45,       // s each way: the black between the theatre and the outside
  inside: {
    shake: 0.85,      // s still wrapped, wriggling; then the strings burst off
    shakeTime: 0.3,   // s the loose loops take to fly off
    laugh: 1.0,       // the first laugh (standing, facing Koy)
    turn: [0.9, 1.5], // he turns to face Koy
    rise: 2.4,        // he floats up off the stage ...
    riseEnd: 3.3,
    riseY: 2.4,       // ... this many m
    laugh2: 2.5,      // the second laugh (floating)
    zoom: 3.3,        // then he zooms up (faster and faster, a twirl) ...
    zoomEnd: 4.0,     // ... and poofs through the ceiling
    twirl: 2,         // turns while zooming
    ceilingGap: 0.6,  // m under the ceiling where the poof is
    end: 4.9,
    camEase: 1.0,     // s from the fight camera to the scene's view
    camDist: 6.5,     // m from him toward Koy (the audience side) at least ...
    camBehind: 3.0,   // ... and this far behind Koy (over her shoulder: she stays in the foreground, never against the lens) ...
    camMax: 11,       // ... at most
    camSide: 2.2,     // m to the side (over Koy's shoulder, not through her)
    camY: 2.2,        // m over the stage floor
    camRiseY: 2.4,    // m the camera rises as he goes up
    lookY: 1.3,       // m over his feet the camera looks at
    fov: 54,
  },
  outside: {
    pop: 0.6,         // he pops out over the spire's tip
    popTime: 0.35,    // s of the pop-in (scale 0.3 -> 1)
    laugh: 0.75,
    away: 1.8,        // he flies off ...
    twinkle: 4.6,     // ... and vanishes in a twinkle
    twinkleTime: 0.8,
    end: 5.4,
    above: 1.4,       // m over the tip where he appears
    hover: 1.0,       // m he rises while he laughs
    path: [[16, 12, 4], [100, 50, 50]], // the flight curve's control points from the hover point (quadratic Bezier: P1, P2 = where he vanishes):
                      //   off to the right across the sky and away (seen from the camera)
    cam: [0, -14, -39], // the camera from the tip (in the sky over the forecourt, south of the castle, lower than the tip: the keep's top,
                      //   the drum and the spire in view, the corner towers either side; well clear of the gate towers)
    lookDown: 12.5,   // m under the pop point the camera first looks (it tilts up 2.4 m as he pops out)
    follow: 0.45,     // how far the view turns after him as he flies off (0 = not at all, 1 = keeps him in the middle)
    fov: 54,
    scale: 2.0,       // he is drawn bigger out here (cartoon licence: readable at 40 m on a phone)
    trailSize: 3.5,   // the sparkle trail's bits that much bigger
  },
};

const clamp01 = (u) => Math.min(1, Math.max(0, u));
const smooth = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const finite = (v) => typeof v === "number" && Number.isFinite(v);

export function escapeLength() {
  const i = ESCAPE.inside.end, o = ESCAPE.outside.end, f = ESCAPE.fade;
  return { inside: i, outside: o, fade: f, total: i + 2 * f + o };
}
export const canSkipEscape = (elapsed) => finite(elapsed) && elapsed >= ESCAPE.skipAfter;

// ---------- part 1: the theatre ----------
function insideHer(t, ctx) {
  const I = ESCAPE.inside, g = ctx.groundY, h = ctx.her, ceilY = ctx.ceiling - I.ceilingGap;
  const k = ctx.koy && finite(ctx.koy.x) ? ctx.koy : { x: h.x, z: h.z - 5 };
  const h0 = finite(h.heading) ? h.heading : Math.PI;
  const face = Math.hypot(k.x - h.x, k.z - h.z) > 0.3 ? Math.atan2(k.x - h.x, k.z - h.z) : h0;
  let heading = h0 + wrap(face - h0) * smooth((t - I.turn[0]) / (I.turn[1] - I.turn[0]));
  let y = g, pose = "tangled", anim = "";
  if (t >= I.shake) pose = t < I.rise ? "idle" : "float";
  if (t >= I.laugh && t < I.laugh + PUPP.laughTime) anim = "laugh";
  if (t >= I.laugh2 && t < I.laugh2 + PUPP.laughTime) anim = "laugh";
  if (t >= I.rise) y = g + I.riseY * smooth((t - I.rise) / (I.riseEnd - I.rise));
  if (t >= I.zoom) { // faster and faster up to the ceiling, twirling
    const u = clamp01((t - I.zoom) / (I.zoomEnd - I.zoom));
    y = g + I.riseY + (ceilY - g - I.riseY) * u * u;
    heading += I.twirl * 2 * Math.PI * u * u;
  }
  const tangle = t < I.shake ? 1 : 1 - smooth((t - I.shake) / I.shakeTime);
  return { show: t < I.zoomEnd, x: h.x, y, z: h.z, heading: wrap(heading), pose, anim, scale: 1, tangle, trail: t >= I.zoom && t < I.zoomEnd, trailSize: 1 };
}
// The scene's camera in the theatre (before the ease from the fight camera): over Koy's shoulder from the audience side, rising with him.
function insideCamera(t, ctx, her) {
  const I = ESCAPE.inside, g = ctx.groundY, h = ctx.her, B = ctx.bounds;
  const k = ctx.koy && finite(ctx.koy.x) ? ctx.koy : { x: h.x, z: h.z - 5 };
  let ux = k.x - h.x, uz = k.z - h.z, d = Math.hypot(ux, uz);
  const D = Math.min(I.camMax, Math.max(I.camDist, d + I.camBehind));
  if (d < 1.5) { ux = 0; uz = -1; d = 1; }
  ux /= d; uz /= d;
  uz = Math.min(uz, -0.5); // always from the audience side (never from behind the curtain)
  d = Math.hypot(ux, uz); ux /= d; uz /= d;
  const sx = -uz, sz = ux; // to the side
  const up = smooth((t - I.rise) / (I.zoomEnd - I.rise));
  const position = { x: h.x + ux * D + sx * I.camSide, y: g + I.camY + I.camRiseY * up, z: h.z + uz * D + sz * I.camSide };
  if (B) { position.x = Math.min(B.x1 - 0.5, Math.max(B.x0 + 0.5, position.x)); position.z = Math.min(B.z1 - 0.5, Math.max(B.z0 + 0.5, position.z)); }
  position.y = Math.min(position.y, ctx.ceiling - 1.2);
  const lookAt = { x: h.x, y: Math.min(her.y + I.lookY, ctx.ceiling - 0.8), z: h.z };
  return { position, lookAt, fov: I.fov };
}
export function escapeInsideAt(t, ctx) {
  t = finite(t) ? Math.max(0, t) : 0;
  const I = ESCAPE.inside;
  const her = insideHer(Math.min(t, I.end), ctx);
  if (!her.show) { const last = insideHer(I.zoomEnd - 1e-6, ctx); her.y = last.y; } // (the camera keeps looking where he went through)
  let camera = insideCamera(t, ctx, her);
  const F = ctx.from;
  if (F && F.position && F.lookAt) {
    const k = smooth(t / I.camEase);
    camera = { position: lerp3(F.position, camera.position, k), lookAt: lerp3(F.lookAt, camera.lookAt, k), fov: lerp(finite(F.fov) ? F.fov : camera.fov, camera.fov, k) };
  }
  return { her, twinkle: { on: false, x: 0, y: 0, z: 0, k: 0 }, camera, done: t >= I.end };
}

// ---------- part 2: outside, the castle's spire ----------
const popPoint = (top) => ({ x: top.x, y: top.y + ESCAPE.outside.above, z: top.z });
const hoverPoint = (top, t) => { const O = ESCAPE.outside, p = popPoint(top); p.y += O.hover * smooth((t - O.pop) / (O.away - O.pop)); return p; };
function flightAt(top, u) { // the quadratic Bezier from the hover's end point
  const O = ESCAPE.outside, P0 = hoverPoint(top, O.away), P1 = { x: P0.x + O.path[0][0], y: P0.y + O.path[0][1], z: P0.z + O.path[0][2] }, P2 = { x: P0.x + O.path[1][0], y: P0.y + O.path[1][1], z: P0.z + O.path[1][2] };
  const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
  const p = { x: a * P0.x + b * P1.x + c * P2.x, y: a * P0.y + b * P1.y + c * P2.y, z: a * P0.z + b * P1.z + c * P2.z };
  const tx = 2 * (1 - u) * (P1.x - P0.x) + 2 * u * (P2.x - P1.x), tz = 2 * (1 - u) * (P1.z - P0.z) + 2 * u * (P2.z - P1.z);
  return { p, heading: Math.atan2(tx, tz) };
}
/** Where he vanishes (the twinkle). */
export const escapeVanishPoint = (top) => flightAt(top, 1).p;
export function escapeCameraOutside(t, top) {
  const O = ESCAPE.outside, p0 = popPoint(top);
  const position = { x: top.x + O.cam[0], y: top.y + O.cam[1], z: top.z + O.cam[2] };
  position.x += 0.25 * t; position.z += 0.35 * t; // a slow push in
  let look = { x: p0.x, y: p0.y - O.lookDown + 2.4 * smooth((t - O.pop) / 0.8), z: p0.z };
  if (t > O.away) { const f = flightAt(top, smooth(clamp01((t - O.away) / (O.twinkle - O.away)))).p; look = lerp3(look, f, O.follow * smooth((t - O.away) / (O.twinkle - O.away))); }
  return { position, lookAt: look, fov: O.fov };
}
function outsideHer(t, ctx) {
  const O = ESCAPE.outside, top = ctx.top;
  const cam = escapeCameraOutside(t, top);
  const pop = smooth((t - O.pop) / O.popTime);
  let p, heading, pose = "float", anim = "";
  if (t < O.away) { p = hoverPoint(top, t); heading = Math.atan2(cam.position.x - p.x, cam.position.z - p.z); } // facing the camera, laughing
  else { const f = flightAt(top, smooth((t - O.away) / (O.twinkle - O.away))); p = f.p; heading = f.heading; }
  if (t >= O.laugh && t < O.laugh + PUPP.laughTime) anim = "laugh";
  return { show: t >= O.pop && t < O.twinkle, x: p.x, y: p.y, z: p.z, heading: wrap(heading), pose, anim, scale: O.scale * (0.3 + 0.7 * pop), tangle: 0, trail: t >= O.away && t < O.twinkle, trailSize: O.trailSize };
}
export function escapeOutsideAt(t, ctx) {
  t = finite(t) ? Math.max(0, t) : 0;
  const O = ESCAPE.outside, her = outsideHer(Math.min(t, O.end), ctx);
  const v = escapeVanishPoint(ctx.top), u = (t - O.twinkle) / O.twinkleTime;
  const on = u > 0 && u < 1; // a quick flash up (the first 30%), then fading away
  const twinkle = { on, x: v.x, y: v.y + 1, z: v.z, k: on ? smooth(u / 0.3) * (1 - smooth((u - 0.3) / 0.7)) : 0 };
  return { her, twinkle, camera: escapeCameraOutside(Math.min(t, O.end), ctx.top), done: t >= O.end };
}

// ---------- the moments (sounds, bursts) ----------
export function escapeEvents(part, t0, t1, ctx) {
  const out = [], hit = (t) => t > t0 && t <= t1;
  const at = (type, t) => {
    if (!hit(t)) return;
    const h = part === "inside" ? insideHer(t, ctx) : outsideHer(t, ctx);
    const e = { type, part, x: h.x, y: h.y, z: h.z };
    if (type === "twinkle") { const v = escapeVanishPoint(ctx.top); Object.assign(e, { x: v.x, y: v.y + 1, z: v.z }); }
    if (type === "poof" && part === "inside") e.y = ctx.ceiling - ESCAPE.inside.ceilingGap;
    out.push(e);
  };
  if (part === "inside") {
    const I = ESCAPE.inside;
    at("shake", I.shake); at("giggle", I.laugh); at("rise", I.rise); at("giggle", I.laugh2); at("zoom", I.zoom); at("poof", I.zoomEnd); at("end", I.end);
  } else {
    const O = ESCAPE.outside;
    at("pop", O.pop); at("giggle", O.laugh); at("away", O.away); at("twinkle", O.twinkle); at("end", O.end);
  }
  return out;
}
