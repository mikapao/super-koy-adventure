// T156: the depth hints of the sky zone (design team/plans/balloon-sky-zone.md 2.4). Pure: no Babylon, no DOM, tested in Node.
// The balloon's flight plane is the window's "glass": the u-v plane through the balloon's centre (HINTS.ahead = 0; look.js draws the rings
// over everything, so the envelope never hides them). For every obstacle within HINTS.secs s (balloonFlight.js depthHints) a soft glow
// ring shows on that plane where the obstacle will cross it (its part nearest to the balloon when the balloon gets there), and a small ring
// under the basket marks the balloon's own place on the same plane. When the obstacle would touch the balloon if it stays where it is
// (hint.overlap) both turn warm. No flashing: every ring fades in over about a second as its obstacle comes near, its warmth eases toward
// warm / cool over HINTS.warmSecs, and it fades out as the obstacle passes.
//   hintRings(f, hints, memo, dt) -> [{ s, u, v, r, a, warm, kind: "obstacle" | "balloon", id }]   (memo keeps each ring's warmth / alpha)
//   ringBuffers(n), fillRings(rings, out) -> the one ring mesh's buffers (course frame: x = u, y = v, z = s), n ring slots
import { BODY } from "../../logic/balloonCourse.js";

export const HINTS = {
  secs: 3,            // s ahead (depthHints)
  ahead: 0,           // m: the plane's place along s from the balloon's centre
  max: 4,             // obstacle rings at once (the nearest ones)
  r: 2.6, rBalloon: 1.9, width: 0.55, // m: ring radii, the glow band's half width
  under: 1.4,         // m: the balloon ring's centre under the basket's floor
  alpha: 0.72, alphaBalloon: 0.6,
  fadeIn: 1.0,        // s: a ring fades in over the last ... of its 3 s (eta 3 -> 2)
  warmSecs: 0.45,     // s: warmth eases this fast (no flash)
  seg: 28,
  cool: [0.78, 0.96, 1.0], warmCol: [1.0, 0.66, 0.36],
};
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** The rings to draw this frame. f = the flight (balloonFlight.js), hints = depthHints(f, HINTS.secs). */
export function hintRings(f, hints, memo = new Map(), dt = 1 / 60) {
  const H = HINTS, out = [], seen = new Set(), plane = f.s + H.ahead, k = 1 - Math.exp(-dt / H.warmSecs);
  const list = hints.filter((h) => h.ds > -1).sort((a, b) => a.eta - b.eta).slice(0, H.max);
  let anyWarm = 0;
  for (const h of list) {
    const m = memo.get(h.id) || { warm: h.overlap ? 1 : 0, a: 0 };
    m.warm += ((h.overlap ? 1 : 0) - m.warm) * k;
    const want = clamp01((H.secs - h.eta) / H.fadeIn) * (h.ds > 0 ? 1 : clamp01(1 + h.ds)); // fades in as it comes, out as it passes
    m.a += (want - m.a) * Math.min(1, dt * 6);
    memo.set(h.id, m); seen.add(h.id);
    const p = h.near || { u: h.u, v: h.v };
    out.push({ kind: "obstacle", id: h.id, s: plane, u: p.u, v: p.v, r: H.r, a: m.a * H.alpha, warm: m.warm });
    anyWarm = Math.max(anyWarm, m.warm * m.a);
  }
  for (const id of [...memo.keys()]) if (!seen.has(id) && id !== "@balloon") memo.delete(id);
  const b = memo.get("@balloon") || { a: 0, warm: 0 };
  b.a += ((list.length ? 1 : 0) - b.a) * Math.min(1, dt * 3);
  b.warm += (anyWarm - b.warm) * k;
  memo.set("@balloon", b);
  out.push({ kind: "balloon", id: "@balloon", s: plane, u: f.u, v: f.v - BODY.footBelow - H.under, r: H.rBalloon, a: b.a * H.alphaBalloon, warm: b.warm });
  return out;
}

export function ringBuffers(n = HINTS.max + 1) {
  const S = HINTS.seg, nv = n * S * 3, indices = [];
  for (let r = 0; r < n; r++) {
    const o = r * S * 3;
    for (let k = 0; k < S; k++) {
      const k1 = (k + 1) % S;
      for (const band of [0, 1]) { // inner -> middle, middle -> outer
        const a0 = o + band * S + k, a1 = o + band * S + k1, b0 = o + (band + 1) * S + k, b1 = o + (band + 1) * S + k1;
        indices.push(a0, b0, b1, a0, b1, a1);
      }
    }
  }
  return { n, positions: new Float32Array(nv * 3), colors: new Float32Array(nv * 4), normals: new Float32Array(nv * 3).map((_, i) => (i % 3 === 2 ? -1 : 0)), indices, tris: indices.length / 3 };
}
/** Fills the ring buffers (unused slots: folded, alpha 0). Course frame: x = u, y = v, z = s. */
export function fillRings(rings, out) {
  const H = HINTS, S = H.seg, P = out.positions, C = out.colors;
  for (let r = 0; r < out.n; r++) {
    const ring = rings[r] || null, o = r * S * 3;
    const col = ring ? [0, 1, 2].map((i) => H.cool[i] + (H.warmCol[i] - H.cool[i]) * ring.warm) : [1, 1, 1];
    for (let band = 0; band < 3; band++) for (let k = 0; k < S; k++) {
      const v = o + band * S + k, ang = (k / S) * Math.PI * 2;
      const rad = ring ? ring.r + (band - 1) * H.width : 0, alpha = ring && band === 1 ? ring.a : 0;
      P[v * 3] = ring ? ring.u + Math.cos(ang) * rad : 0; P[v * 3 + 1] = ring ? ring.v + Math.sin(ang) * rad : 0; P[v * 3 + 2] = ring ? ring.s : 0;
      C[v * 4] = col[0]; C[v * 4 + 1] = col[1]; C[v * 4 + 2] = col[2]; C[v * 4 + 3] = alpha;
    }
  }
  return out;
}
