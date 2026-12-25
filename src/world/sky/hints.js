// T156b: the sky zone's flight-path guide and hazard triangles (they replace the T156 depth-hint rings; owner 2026-12-25: "hard to tell if
// I am above / under the gems / obstacles; the alert circle does not help much"). Pure: no Babylon, no DOM, tested in Node.
// What the balloon meets if she holds her place is logic/balloonFlight.js flightGuide(f); this file turns it into one CPU-filled mesh
// (course frame: x = u, y = v, z = s; camera-facing quads / fans from the camera's right / up), drawn by look.js on matSkyGlow (unlit vertex
// colours with vertex alpha, drawn over everything like a HUD: the envelope never hides them). In draw order:
//   1. the TRAIL: GUIDE_LOOK.sparks small soft 4-point sparkles straight ahead of the balloon's hit centre at its exact height and side
//      (GUIDE.secs = 3 s = 30 m, or up to the first obstacle part she would hit), drifting slowly forward, twinkling gently, fading with
//      distance; it moves with the balloon at once (the hit centre, not the visual bob);
//   2. HALOS: a soft gold ring round every gem on the guide (she collects it if she holds this line), easing in / out quickly;
//   3. HAZARD TRIANGLES: a rounded yellow-and-red warning triangle with "!" on each obstacle part she would hit (at most GUIDE.max, the
//      nearest drawn last = on top), riding on the moving part (balloonFlight.js partPoint), standing just over that spot (the object shows
//      under it), about the same size on screen at any distance (readable at 30 m). It blinks softly (a cosine fade, never a hard on / off) at balloonFlight.js blinkRate(eta): 1 blink/s ~3 s before
//      the crash up to 3/s under 0.8 s (never faster: the photosensitivity limit). It is gone the frame she steers out of the way.
//   guideBuffers()                                -> the one mesh's buffers (fixed slots; unused ones folded to a point, alpha 0)
//   fillGuide(f, guide, memo, view, out)          -> fills them; view { dt, clock, T (course clock), cam [s, u, v], right [3], up [3],
//                                                   gemBob(i) (the gem's drawn bob, m) }; returns what is shown (for ?stats and the tests)
//   triangleAlpha(phase)                          -> the soft blink wave 0..1 at blink phase `phase` (cycles)
import { GUIDE, blinkRate, partPoint } from "../../logic/balloonFlight.js";

export const GUIDE_LOOK = {
  sparks: 26,          // trail sparkles
  start: 2,          // m ahead of the hit centre where the trail begins (fading in over `fadeIn`)
  fadeIn: 2, fadeOut: 2.5, // m: the trail fades in at its start, out at its end (softly up to the obstacle)
  flow: 2.4,           // m/s: the sparkles drift forward along the trail
  alpha: 1,            // the nearest sparkle's alpha (fades to farAlpha at the trail's full length)
  farAlpha: 0.45,
  sparkK: 0.017, sparkMin: 0.4, sparkMax: 2, // a sparkle's half size = sparkK x its distance from the camera (about 6 px on the phone)
  sparkCore: [1, 1, 0.92], sparkEdge: [1, 0.74, 0.18],
  halos: 6, haloSeg: 20,
  haloK: 0.035, haloMin: 1.5, haloBand: 0.32, haloAlpha: 0.75, haloRate: 9, // ring radius = haloK x distance (>= haloMin m); rate: ease 1/s
  haloCol: [1, 0.84, 0.3], haloInner: [1, 0.96, 0.72],
  triK: 0.055, triMin: 1.3, triMax: 6, // a triangle's height (m) = triK x its distance from the camera: ~5.5% of the phone screen's height (owner 2026-12-25: half the T156b size, it hid the balloon)
  triLift: 0.42,       // T156b follow-up: it stands just over the spot (its bottom edge ~0.07 of its size over it), so the object shows under it
  triNear: 0.15,       // it grows this much more as the crash comes (eta 3 -> 0)
  triPulse: 0.05,      // and swells this much with each blink
  bodyLow: 0.5, glowLow: 0.12, // the triangle body's / glow's alpha at the blink's low point (1 at its top)
  red: [0.9, 0.16, 0.12], yellow: [1, 0.86, 0.2], mark: [0.55, 0.07, 0.05], glow: [1, 0.86, 0.32], glowAlpha: 0.6,
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;

/** The blink wave 0..1 at blink phase p (cycles): a soft cosine (no hard edge), 0 at p = 0 (a new triangle fades in). */
export const triangleAlpha = (p) => 0.5 - 0.5 * Math.cos(TAU * p);

// ---- the warning triangle template (unit: about 0.88 tall, x right, y up; vertices [x, y, r, g, b, alphaFactor, role]) ----
const TRI = { R0: 0.36, rr: 0.17, ry: 0.06, rg: 0.36, arc: 5 };
function roundedOutline(off) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const th = Math.PI / 2 + (TAU * i) / 3, cx = Math.cos(th) * TRI.R0, cy = Math.sin(th) * TRI.R0;
    for (let k = 0; k < TRI.arc; k++) { const a = th - Math.PI / 3 + ((2 * Math.PI) / 3) * (k / (TRI.arc - 1)); out.push([cx + Math.cos(a) * off, cy + Math.sin(a) * off]); }
  }
  return out;
}
export function warningTemplate(L = GUIDE_LOOK) {
  const V = [], I = [];
  const vert = (x, y, c, a, role) => { V.push([x, y, c[0], c[1], c[2], a, role]); return V.length - 1; };
  const fan = (pts, c, role) => { const o = vert(0, 0.02, c, 1, role), n = pts.length, b = V.length; for (const [x, y] of pts) vert(x, y, c, 1, role); for (let k = 0; k < n; k++) I.push(o, b + k, b + ((k + 1) % n)); };
  // the soft glow round it (alpha glowAlpha at the red edge -> 0 outside)
  const inG = roundedOutline(TRI.rr), outG = roundedOutline(TRI.rg), n = inG.length, g0 = V.length;
  for (const [x, y] of inG) vert(x, y, L.glow, L.glowAlpha, "glow");
  for (const [x, y] of outG) vert(x, y, L.glow, 0, "glow");
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; I.push(g0 + k, g0 + n + k, g0 + n + k1, g0 + k, g0 + n + k1, g0 + k1); }
  fan(roundedOutline(TRI.rr), L.red, "body");
  fan(roundedOutline(TRI.ry), L.yellow, "body");
  // the "!": a tapered bar and a round dot
  const b = V.length;
  vert(-0.052, 0.27, L.mark, 1, "body"); vert(0.052, 0.27, L.mark, 1, "body"); vert(0.036, -0.02, L.mark, 1, "body"); vert(-0.036, -0.02, L.mark, 1, "body");
  I.push(b, b + 2, b + 1, b, b + 3, b + 2);
  const d = V.length; vert(0, -0.125, L.mark, 1, "body");
  for (let k = 0; k < 8; k++) { const a = (TAU * k) / 8; vert(Math.cos(a) * 0.056, -0.125 + Math.sin(a) * 0.056, L.mark, 1, "body"); }
  for (let k = 0; k < 8; k++) I.push(d, d + 1 + k, d + 1 + ((k + 1) % 8));
  return { verts: V, indices: I, height: TRI.R0 * 1.5 + 2 * TRI.rr };
}
const TEMPLATE = warningTemplate();

// per sparkle: centre + 4 tips + 4 inner corners (a soft 4-point star), 8 triangles
const SPARK_V = 9;
const HALO_V = (L) => L.haloSeg * 3;

export function guideBuffers(L = GUIDE_LOOK, maxTri = GUIDE.max) {
  const nv = L.sparks * SPARK_V + L.halos * HALO_V(L) + maxTri * TEMPLATE.verts.length, indices = [];
  let o = 0;
  for (let k = 0; k < L.sparks; k++, o += SPARK_V) for (let j = 0; j < 8; j++) indices.push(o, o + 1 + j, o + 1 + ((j + 1) % 8)); // a fan round the star
  const S = L.haloSeg;
  for (let h = 0; h < L.halos; h++, o += HALO_V(L)) for (let k = 0; k < S; k++) {
    const k1 = (k + 1) % S;
    for (const band of [0, 1]) { const a0 = o + band * S + k, a1 = o + band * S + k1, b0 = o + (band + 1) * S + k, b1 = o + (band + 1) * S + k1; indices.push(a0, b0, b1, a0, b1, a1); }
  }
  for (let t = 0; t < maxTri; t++, o += TEMPLATE.verts.length) for (const i of TEMPLATE.indices) indices.push(o + i);
  return {
    sparks: L.sparks, halos: L.halos, triangles: maxTri, nv,
    positions: new Float32Array(nv * 3), colors: new Float32Array(nv * 4), normals: new Float32Array(nv * 3).map((_, i) => (i % 3 === 2 ? -1 : 0)),
    indices, tris: indices.length / 3,
  };
}

/** Fills the guide mesh for this frame (see the header). guide = balloonFlight.js flightGuide(f) or null (nothing shown). memo keeps the
 *  triangles' blink phases and the halos' fade between frames. Returns { trail: { len, shown }, halos: [gem index], triangles: [{ id, part,
 *  eta, rate, wave, at, size }] }. */
export function fillGuide(f, guide, memo, view, out, L = GUIDE_LOOK) {
  const P = out.positions, C = out.colors, R = view.right || [1, 0, 0], U = view.up || [0, 1, 0], cam = view.cam || [f.s - 40, f.u, f.v + 8];
  const dt = Math.max(0, view.dt || 0), clock = view.clock || 0;
  const dist = (s, u, v) => Math.max(1, Math.hypot(s - cam[0], u - cam[1], v - cam[2]));
  let vi = 0;
  const put = (s, u, v, c, a) => { P[vi * 3] = u; P[vi * 3 + 1] = v; P[vi * 3 + 2] = s; C[vi * 4] = c[0]; C[vi * 4 + 1] = c[1]; C[vi * 4 + 2] = c[2]; C[vi * 4 + 3] = a; vi++; };
  const fold = (n) => { for (let k = 0; k < n; k++) { P[vi * 3] = 0; P[vi * 3 + 1] = 0; P[vi * 3 + 2] = 0; C[vi * 4 + 3] = 0; vi++; } };
  // billboard point: centre (s, u, v) + x right + y up (course frame: [s, u, v] = z, x, y)
  const bb = (s, u, v, x, y) => [s + R[2] * x + U[2] * y, u + R[0] * x + U[0] * y, v + R[1] * x + U[1] * y];
  const info = { trail: { len: guide ? guide.len : 0, shown: 0 }, halos: [], triangles: [] };
  // ---- 1. the trail ----
  const full = GUIDE.secs * f.course.speed, len = guide ? guide.len : 0, span = full - L.start, gap = span / L.sparks;
  const flowed = clock * L.flow, wraps = Math.floor(flowed / gap), off = flowed - wraps * gap;
  for (let k = 0; k < L.sparks; k++) {
    const d = L.start + k * gap + off, id = k - wraps;
    let a = 0;
    if (guide && d < len) {
      a = L.alpha + (L.farAlpha - L.alpha) * clamp(d / full, 0, 1);
      a *= clamp((d - L.start) / L.fadeIn, 0, 1) * clamp((len - d) / L.fadeOut, 0, 1);
      a *= 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(clock * 5.3 + id * 2.1));
    }
    if (a <= 0.003) { fold(SPARK_V); continue; }
    const s = f.s + d, h = clamp(L.sparkK * dist(s, f.u, f.v), L.sparkMin, L.sparkMax) * (0.85 + 0.15 * Math.sin(clock * 4.1 + id * 1.3));
    put(s, f.u, f.v, L.sparkCore, a);
    for (let j = 0; j < 8; j++) {
      const ang = (j * Math.PI) / 4, r = j % 2 === 0 ? h : h * 0.32, p = bb(s, f.u, f.v, Math.cos(ang) * r, Math.sin(ang) * r);
      put(p[0], p[1], p[2], L.sparkEdge, j % 2 === 0 ? 0 : a * 0.55);
    }
    info.trail.shown++;
  }
  // ---- 2. halos round the gems on the guide ----
  const want = new Set(guide ? guide.gems : []), G = f.gems;
  for (const i of want) { const m = memo.get(`gem:${i}`) || { a: 0 }; memo.set(`gem:${i}`, m); }
  const halos = [];
  for (const [key, m] of memo) {
    if (!key.startsWith("gem:")) continue;
    const i = +key.slice(4);
    if (G.collected[i]) { memo.delete(key); continue; }
    m.a = clamp(m.a + (want.has(i) ? 1 : -1) * L.haloRate * dt, 0, 1);
    if (!want.has(i) && m.a <= 0) { memo.delete(key); continue; }
    halos.push({ i, a: m.a, g: G.defs[i] });
  }
  halos.sort((x, y) => x.g.s - y.g.s);
  const S = L.haloSeg;
  for (let h = 0; h < L.halos; h++) {
    const H = halos[h];
    if (!H || H.a <= 0) { fold(HALO_V(L)); continue; }
    const g = H.g, v0 = g.v + (view.gemBob ? view.gemBob(H.i) : 0), r = Math.max(L.haloMin, L.haloK * dist(g.s, g.u, v0));
    const a = H.a * L.haloAlpha * (0.85 + 0.15 * Math.sin(clock * 2.5 + H.i));
    for (let band = 0; band < 3; band++) for (let k = 0; k < S; k++) {
      const ang = (k / S) * TAU, rad = r * (1 + (band - 1) * L.haloBand), p = bb(g.s, g.u, v0, Math.cos(ang) * rad, Math.sin(ang) * rad);
      put(p[0], p[1], p[2], band === 0 ? L.haloInner : L.haloCol, band === 1 ? a : 0);
    }
    info.halos.push(H.i);
  }
  // ---- 3. the hazard triangles (blink phases kept per obstacle part; gone at once when she is out of the way) ----
  const T = view.T ?? f.s / f.course.speed, live = new Set(), tris = [];
  for (const hz of guide ? guide.hazards : []) {
    const key = `hz:${hz.id}:${hz.part}`, m = memo.get(key) || { phase: 0 };
    const rate = blinkRate(hz.eta);
    m.phase += rate * dt;
    memo.set(key, m); live.add(key);
    const at = partPoint(hz.o, hz.part, hz.local, T);
    tris.push({ hz, at, rate, wave: triangleAlpha(m.phase), d: dist(at[0], at[1], at[2]) });
  }
  for (const key of [...memo.keys()]) if (key.startsWith("hz:") && !live.has(key)) memo.delete(key);
  tris.sort((x, y) => y.d - x.d); // far first: the nearest on top
  const TV = TEMPLATE.verts;
  for (let t = 0; t < out.triangles; t++) {
    const X = tris[t];
    if (!X) { fold(TV.length); continue; }
    const close = clamp(1 - X.hz.eta / GUIDE.secs, 0, 1);
    const size = clamp(L.triK * X.d, L.triMin, L.triMax) * (1 + L.triNear * close) * (1 + L.triPulse * X.wave) / TEMPLATE.height;
    const aBody = L.bodyLow + (1 - L.bodyLow) * X.wave, aGlow = L.glowLow + (1 - L.glowLow) * X.wave;
    for (const [x, y, r, g, b, af, role] of TV) {
      const p = bb(X.at[0], X.at[1], X.at[2], x * size, (y + L.triLift) * size);
      put(p[0], p[1], p[2], [r, g, b], af * (role === "glow" ? aGlow : aBody));
    }
    info.triangles.push({ id: X.hz.id, part: X.hz.part, eta: X.hz.eta, rate: X.rate, wave: X.wave, at: X.at, size: size * TEMPLATE.height });
  }
  return info;
}
