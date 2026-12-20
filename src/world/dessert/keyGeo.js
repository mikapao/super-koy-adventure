// T135: the spoke key, a cute candy key built from the dessert kit (pure geometry, no Babylon: tests/dessert-spokes.test.mjs).
// Local frame: the key stands upright in the x/y plane, centred on its pivot (0, 0, 0), about 0.95 m tall; it spins about y (main.js / stage.js).
// Parts: a round bow (a 12-sided ring in the spoke's colour with a cream frosting rim), a cherry on top, a striped shaft and two teeth.
import { newGeo, quad, box, ball, col, shade } from "./kit.js";

export const KEY_LOOK = { bowY: 0.24, bowR: 0.27, holeR: 0.12, depth: 0.12, seg: 12, shaftW: 0.1, shaftTop: 0.03, shaftBot: -0.48, toothW: 0.15, toothH: 0.08 };

/** The key geometry for a palette colour name (kit.js PALETTE, e.g. "caramel"). Returns a kit geo ({ positions, normals, colors, indices, counts }). */
export function keyGeometry(colour = "caramel") {
  const K = KEY_LOOK, g = newGeo({});
  g.part = "key";
  const main = col(colour), dark = shade(main, 0.78), cream = col("frost"), cherry = col("cherry");
  // the bow: a ring (front, back, outer and inner faces)
  const hz = K.depth / 2;
  const P = (r, k, z) => { const a = (k / K.seg) * 2 * Math.PI; return [Math.cos(a) * r, K.bowY + Math.sin(a) * r, z]; };
  for (let k = 0; k < K.seg; k++) {
    const o0f = P(K.bowR, k, -hz), o1f = P(K.bowR, k + 1, -hz), i0f = P(K.holeR, k, -hz), i1f = P(K.holeR, k + 1, -hz);
    const o0b = P(K.bowR, k, hz), o1b = P(K.bowR, k + 1, hz), i0b = P(K.holeR, k, hz), i1b = P(K.holeR, k + 1, hz);
    const a = ((k + 0.5) / K.seg) * 2 * Math.PI, out = [Math.cos(a), Math.sin(a), 0];
    quad(g, i0f, o0f, o1f, i1f, k % 2 ? main : dark, [0, 0, -1]); // front: alternating facets (a sweet-wrapper look)
    quad(g, i0b, o0b, o1b, i1b, k % 2 ? main : dark, [0, 0, 1]);
    quad(g, o0f, o1f, o1b, o0b, cream, out); // the frosting rim
    quad(g, i0f, i1f, i1b, i0b, dark, [-out[0], -out[1], 0]);
  }
  ball(g, 0, K.bowY + K.bowR + 0.07, 0, 0.08, 6, cherry); // the cherry on top
  // the shaft: cream / colour stripes
  const n = 4, len = K.shaftTop - K.shaftBot;
  for (let i = 0; i < n; i++) {
    const y1 = K.bowY - K.bowR + 0.02 - (i * len) / n, y0 = y1 - len / n;
    box(g, 0, (y0 + y1) / 2, 0, K.shaftW, len / n, K.shaftW, 0, i % 2 ? cream : main);
  }
  // two teeth on the right side of the lower shaft
  const yb = K.bowY - K.bowR + 0.02 - len;
  box(g, K.shaftW / 2 + K.toothW / 2, yb + K.toothH / 2 + 0.02, 0, K.toothW, K.toothH, K.shaftW * 0.9, 0, main);
  box(g, K.shaftW / 2 + K.toothW * 0.35, yb + K.toothH * 2.1, 0, K.toothW * 0.7, K.toothH, K.shaftW * 0.9, 0, cream);
  return g;
}
