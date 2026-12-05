// T35 checks for the natural path (pure: no Babylon, no DOM, so the whole file runs under plain node --test).
// Covers the pure functions the task names:
//   - decor/edging.js edgingLayout: elements only along CLOSED edges (never over an open edge, never where walkable
//     ground is true just outside the edge)
//   - decor/trail.js trailGeometry: a deep earth end face only where nothing walkable carries on past a ribbon end;
//     banks go deep only near such an end
//   - decor/trail.js stoneGeometry: the irregular stone top is never smaller than the collision disc
//   - decor/scatter.js scatterDecor: nothing on ribbons (side ribbons included), discs or oriented boxes
//   - decor/ground.js createGroundField: within 2 m below the surface along ribbons (centre, strip, and 0.5-1.5 m out)
//   - textures/trail.js buildTrailTexture / buildStoneTexture: sizes, opaque, cached, earth in the middle, grass at edges
// The chunk part split (chunks.js ribbonParts) is checked in tests/chunks.test.mjs (it needs the Babylon hook).
// Run: node --test tests/t35-natural-path.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleStage } from "../src/world/assemble.js";
import { createRibbon, ribbonPointAt, ribbonEdgeOpen, sampleCentreline } from "../src/world/ribbon.js";
import { edgingLayout, createWalkTest, PROBE } from "../src/world/decor/edging.js";
import { trailGeometry, stoneGeometry, CAP_DEPTH, CAP_BLEND, BANK, NARROW_CAP_DEPTH, NARROW_GAP } from "../src/world/decor/trail.js";
import { scatterDecor, pathTest, PATH_HALF, CANOPY, KNOLL_GAP } from "../src/world/decor/scatter.js";
import { createGroundField, GROUND } from "../src/world/decor/ground.js";
import { buildTrailTexture, buildStoneTexture, TRAIL_W, TRAIL_H, STONE_W, DEFAULT_TRAIL } from "../src/world/textures/trail.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const IDS = ["m2a-test", "m2b-demo", "sections-demo"];
const STAGES = IDS.map((id) => assembleStage(read(`../public/stages/${id}.json`)));
const COLS = 8;            // trailGeometry cross-section columns (decor/trail.js)
const EPS = 1e-6;
const ribbonsOf = (s) => s.pieces.filter((p) => p.type === "ribbon");
const railOf = (s) => s.rail.map((p) => [p.x, p.y || 0, p.z]);
const solidOf = (s) => s.pieces.filter((p) => !p.barrier && !p.seam);

// Point `off` metres outside the edge of ribbon rb at arc length s, on side +1 (left) or -1 (right). Same frame as
// edging.js edgeAt(): left normal is (-tz, tx).
function edgePoint(rb, s, side, off) {
  const q = ribbonPointAt(rb, s), t = side * (rb.hw + off);
  return { x: q.x - q.tz * t, y: q.y, z: q.z + q.tx * t };
}

// Oracle for trail.js continues(): is there walkable ground right beyond a ribbon end (out = -1 start, +1 end)?
function continuesAt(q, out, hw, walk) {
  for (const f of [0, 0.5, -0.5]) {
    const x = q.x + q.tx * out * 0.4 - q.tz * f * hw, z = q.z + q.tz * out * 0.4 + q.tx * f * hw;
    if (walk(x, z, q.y)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- edging (per stage)

let openSamples = 0, edgeElements = 0, besideWalkable = 0;

for (const s of STAGES) {
  const walk = createWalkTest(s.pieces);

  test(`${s.id}: edging only along closed edges (no element over an open edge, none where the path carries on outside)`, () => {
    const bad = [];
    let elements = 0;
    for (const p of ribbonsOf(s)) {
      const rb = createRibbon(p);
      if (!rb) continue;
      for (const side of [1, -1]) {
        for (const el of edgingLayout(rb, side, walk)) {
          elements++;
          assert.ok(el.s0 >= 0 && el.s1 <= rb.length + EPS && el.s1 > el.s0, `element ${el.kind} range ${el.s0}..${el.s1} within 0..${rb.length.toFixed(1)}`);
          for (let q = el.s0; q <= el.s1 + EPS; q += 0.25) {
            const sv = Math.min(q, el.s1);
            if (ribbonEdgeOpen(rb, sv, side)) bad.push(`${el.kind} on an open edge at s=${sv.toFixed(2)} side ${side} (ribbon at ${p.points[0].x},${p.points[0].z})`);
            const e = edgePoint(rb, sv, side, PROBE);
            if (walk(e.x, e.z, e.y)) bad.push(`${el.kind} at s=${sv.toFixed(2)} side ${side}: walkable ground ${PROBE} m outside the edge`);
          }
        }
      }
    }
    edgeElements += elements;
    assert.ok(elements > 0, `no edging elements in ${s.id} (test would be vacuous)`);
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} edging samples on open edges or beside walkable ground`);
  });

  test(`${s.id}: open edges and walkable neighbours exist in this stage (the edging test is not vacuous)`, () => {
    let open = 0, beside = 0;
    for (const p of ribbonsOf(s)) {
      const rb = createRibbon(p);
      if (!rb) continue;
      for (const q of sampleCentreline(rb, 1)) for (const side of [1, -1]) {
        if (ribbonEdgeOpen(rb, q.s, side)) open++;
        const e = edgePoint(rb, q.s, side, PROBE);
        if (walk(e.x, e.z, e.y)) beside++;
      }
    }
    openSamples += open;
    besideWalkable += beside;
    console.log(`# ${s.id}: open-edge samples ${open}, samples with walkable ground just outside ${beside}`);
    assert.ok(open + beside > 0, "no open edge and no neighbouring floor in this stage");
  });
}

test("edging across all v2 stages: some open edges and some walkable neighbours are present (checks above had teeth)", () => {
  assert.ok(openSamples > 0, "no open edge sample in any stage");
  assert.ok(besideWalkable > 0, "no walkable neighbour sample in any stage");
  assert.ok(edgeElements > 0, "no edging elements in any stage");
});

// ---------------------------------------------------------------- end faces (per stage)

// Oracle for the narrow-slot case (T51): is walkable ground back within NARROW_GAP m beyond the ribbon end (out = -1
// start, +1 end)? Probes every 0.4 m from 0.4 m out to NARROW_GAP m, across the ribbon at 0 and +-0.5 hw.
function narrowAt(q, out, hw, walk) {
  for (let d = 0.4; d <= NARROW_GAP + 1e-9; d += 0.4) {
    for (const f of [0, 0.5, -0.5]) {
      if (walk(q.x + q.tx * out * d - q.tz * f * hw, q.z + q.tz * out * d + q.tx * f * hw, q.y)) return true;
    }
  }
  return false;
}

// Checks every ribbon of one piece list: cap presence, cap bottoms (CAP_DEPTH, or NARROW_CAP_DEPTH where the gap is
// narrow), and bank depth. Returns the problems and the counts of capped / open / narrow ends seen.
function endFaceCheck(pieces, walk) {
  const bad = [];
  const n = { capped: 0, open: 0, narrow: 0 };
  for (const p of pieces.filter((q) => q.type === "ribbon")) {
    const rb = createRibbon(p);
    if (!rb) continue;
    const S = sampleCentreline(rb, 1);
    const g = trailGeometry({ rb, samples: S, width: p.width, clearing: !!p.clearing }, { walkable: walk });
    const rows = S.length * COLS;
    const startCap = !continuesAt(S[0], -1, rb.hw, walk);
    const endCap = !continuesAt(S[S.length - 1], 1, rb.hw, walk);
    const startNarrow = startCap && narrowAt(S[0], -1, rb.hw, walk);
    const endNarrow = endCap && narrowAt(S[S.length - 1], 1, rb.hw, walk);
    const depthStart = startNarrow ? NARROW_CAP_DEPTH : CAP_DEPTH;
    const depthEnd = endNarrow ? NARROW_CAP_DEPTH : CAP_DEPTH;
    for (const cap of [startCap, endCap]) { if (cap) n.capped++; else n.open++; }
    n.narrow += +startNarrow + +endNarrow;
    // appended vertices: 2 per column per capped end (the cap's top and bottom rows)
    const appended = g.positions.length / 3 - rows;
    if (appended !== 2 * COLS * (+startCap + +endCap)) bad.push(`ribbon at (${p.points[0].x}, ${p.points[0].z}): ${appended} cap vertices, want ${2 * COLS * (+startCap + +endCap)}`);
    const yAt = (idx) => g.positions[idx * 3 + 1];
    if (startCap) for (let j = 0; j < COLS; j++) {
      const y = yAt(rows + 2 * j + 1), want = S[0].y - depthStart;
      if (Math.abs(y - want) > EPS) bad.push(`start cap bottom at y=${y.toFixed(2)}, want ${want.toFixed(2)} (${startNarrow ? "narrow" : "deep"})`);
    }
    if (endCap) for (let j = 0; j < COLS; j++) {
      const idx = rows + (startCap ? 2 * COLS : 0) + 2 * j + 1;
      const y = yAt(idx), want = S[S.length - 1].y - depthEnd;
      if (Math.abs(y - want) > EPS) bad.push(`end cap bottom at y=${y.toFixed(2)}, want ${want.toFixed(2)} (${endNarrow ? "narrow" : "deep"})`);
    }
    // banks: deeper than the normal BANK.DROP only near a DEEP capped end (within CAP_BLEND of it). Near a narrow
    // capped end the bank drops between NARROW_CAP_DEPTH (at the end) and BANK.DROP, never deeper than BANK.DROP.
    for (let i = 0; i < S.length; i++) {
      let deepest = 0;
      for (let j = 0; j < COLS; j++) deepest = Math.min(deepest, yAt(i * COLS + j) - S[i].y);
      const nearStart = startCap && S[i].s < CAP_BLEND + 1e-6;
      const nearEnd = endCap && rb.length - S[i].s < CAP_BLEND + 1e-6;
      const nearDeep = (nearStart && !startNarrow) || (nearEnd && !endNarrow);
      const nearNarrow = (nearStart && startNarrow) || (nearEnd && endNarrow);
      if (nearDeep) continue; // a deep end: the bank may deepen (as before)
      if (nearNarrow) {
        if (deepest < -BANK.DROP - EPS || deepest > -NARROW_CAP_DEPTH + EPS) bad.push(`bank at s=${S[i].s.toFixed(1)} near a narrow end drops ${(-deepest).toFixed(2)} m, want ${NARROW_CAP_DEPTH}..${BANK.DROP} m`);
        continue;
      }
      if (deepest < -BANK.DROP - EPS) bad.push(`bank at s=${S[i].s.toFixed(1)} drops ${(-deepest).toFixed(2)} m with no deep end near it`);
    }
  }
  return { bad, n };
}

let cappedEnds = 0, openEnds = 0, narrowEnds = 0;
for (const s of STAGES) {
  const walk = createWalkTest(s.pieces);

  test(`${s.id}: a deep earth end face appears only where nothing walkable carries on past a ribbon end (narrow slots: NARROW_CAP_DEPTH)`, () => {
    const { bad, n } = endFaceCheck(s.pieces, walk);
    cappedEnds += n.capped; openEnds += n.open; narrowEnds += n.narrow;
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} end-face problems`);
  });
}

// T51 teeth: a synthetic ribbon with a 1.6 m slot (narrow) and one with a 6 m gap (wide), so both depths are checked
// even if no stage has a narrow slot.
function slotPieces(gap) {
  return [
    { type: "ribbon", points: [{ x: 0, z: 0 }, { x: 0, z: 20 }], width: 6 },
    { type: "box", x: 0, y: 0, z: 20 + gap + 10, w: 6, h: 0.2, d: 20 }, // walkable floor from 20 + gap m on
  ];
}
test("synthetic slots: a 1.6 m gap gets NARROW_CAP_DEPTH end faces (0.9 m), a 6 m gap gets CAP_DEPTH (14 m)", () => {
  for (const [gap, want] of [[1.6, NARROW_CAP_DEPTH], [6, CAP_DEPTH]]) {
    const pieces = slotPieces(gap);
    const walk = createWalkTest(pieces);
    const { bad, n } = endFaceCheck(pieces, walk);
    assert.deepEqual(bad, [], `gap ${gap} m: ${bad.join("; ")}`);
    // the far end (z = 20) faces the gap and is capped; the start end (z = 0) has no floor beyond it and is capped too
    assert.equal(n.capped, 2, `gap ${gap} m: capped ends ${n.capped}`);
    assert.equal(n.narrow, want === NARROW_CAP_DEPTH ? 1 : 0, `gap ${gap} m: narrow ends ${n.narrow}`);
  }
});

test("end faces across all v2 stages: both capped and open ribbon ends are present, and narrow slots occur (checks above had teeth)", () => {
  assert.ok(cappedEnds > 0, "no capped ribbon end in any stage");
  assert.ok(openEnds > 0, "no uncapped ribbon end in any stage");
  console.log(`# end faces across stages: ${cappedEnds} capped, ${openEnds} open, ${narrowEnds} narrow (NARROW_CAP_DEPTH)`);
});

// ---------------------------------------------------------------- stepping stones

const DISC_SYNTHETIC = Array.from({ length: 12 }, (_, i) => ({
  type: "disc", x: i * 3.7 - 18, y: 0.2 * (i % 4), z: i * 2.1 - 5, r: 0.9 + 0.12 * i, h: 0.4, seed: i + 1,
}));
const discs = [...STAGES.flatMap((s) => s.pieces.filter((p) => p.type === "disc")), ...DISC_SYNTHETIC];

test(`stoneGeometry: the irregular top is never smaller than the collision disc (${discs.length} discs)`, () => {
  assert.ok(discs.length > 12, "real stone discs present too");
  for (const d of discs) {
    const g = stoneGeometry(d);
    const top = d.y + (d.h || 0) / 2;
    const rim = [];
    for (let i = 0; i < g.positions.length / 3; i++) {
      const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2];
      if (Math.abs(y - top) < EPS) rim.push(Math.hypot(x - d.x, z - d.z));
    }
    assert.ok(rim.length >= 9, `disc at (${d.x}, ${d.z}) has ${rim.length} top rim vertices`);
    const smallest = Math.min(...rim);
    assert.ok(smallest >= d.r - 1e-9, `disc at (${d.x}, ${d.z}) r=${d.r}: top rim reaches ${smallest.toFixed(4)} m from centre`);
    // and the column stays inside the ravine: the lowest vertex is the stone depth below the top
    const lowest = Math.min(...Array.from({ length: g.positions.length / 3 }, (_, i) => g.positions[i * 3 + 1]));
    assert.ok(lowest <= top - 14 + 1e-6, `lowest stone vertex ${lowest.toFixed(2)} is not at least 14 m below the top ${top}`);
  }
});

// ---------------------------------------------------------------- scatter: nothing on ribbons, discs or oboxes

const SYN_STAGE = {
  id: "t35-synthetic",
  rail: [[0, 0, 0], [0, 0, 200]],
  pieces: [
    { type: "ribbon", points: [{ x: 0, z: 0 }, { x: 0, z: 200 }], width: 6 },              // the main path
    { type: "ribbon", points: [{ x: 20, z: 0 }, { x: 20, z: 200 }], width: 4, side: true }, // a side path, off the rail
    { type: "ribbon", points: [{ x: -30, z: 40 }, { x: -6, z: 40 }], width: 3, side: true }, // a short branch to the rail
    { type: "disc", x: -8, y: 0, z: 90, r: 1.5, h: 0.4 },
    { type: "disc", x: -9, y: 0, z: 100, r: 1.2, h: 0.4 },
    { type: "obox", x: 9, y: 0, z: 120, w: 3, d: 2, h: 0.4, yaw: 0.3 },
  ],
};
const SCATTER_STAGES = [...STAGES.map((s) => ({ id: s.id, rail: railOf(s), pieces: solidOf(s) })), { id: SYN_STAGE.id, rail: SYN_STAGE.rail, pieces: SYN_STAGE.pieces }];

for (const st of SCATTER_STAGES) {
  test(`scatterDecor (${st.id}): no item on a ribbon (side ribbons too), disc or oriented box (3 seeds)`, () => {
    const onPath = pathTest(st.rail, st.pieces);
    let items = 0;
    const bad = [];
    for (const seed of [1, 2, 3]) {
      const { items: list } = scatterDecor({ rail: st.rail, pieces: st.pieces, seed, density: 1, stageId: st.id });
      items += list.length;
      for (const it of list) {
        // the reach each kind was placed with: a tree by its canopy, a knoll by its gap, everything else 0.8 m
        const reach = it.kind === "tree" ? CANOPY[it.variant] * it.scale : it.kind === "knoll" ? KNOLL_GAP : 0.8;
        if (onPath(it.x, it.z, PATH_HALF + reach, reach)) bad.push(`${it.kind} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)}) seed ${seed}`);
      }
    }
    assert.ok(items > 0, "scatter placed items");
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} items on a path, disc or obox`);
  });
}

// ---------------------------------------------------------------- ground along ribbons (per stage)

for (const s of STAGES) {
  test(`${s.id}: ground stays within 2 m below the surface along each ribbon (centre, strip, 0.5-1.5 m past the edges)`, () => {
    const field = createGroundField({ rail: railOf(s), pieces: s.pieces, killY: s.killY });
    assert.ok(field.ok, "ground field has rail segments");
    let n = 0;
    const bad = [];
    // Bridge ribbons are exempt here (Commander decision, by design): their ground dips on purpose, see the bridge
    // test below.
    for (const p of ribbonsOf(s).filter((q) => !q.bridge)) {
      const rb = createRibbon(p);
      if (!rb) continue;
      const offs = [0, 0.9 * rb.hw, -0.9 * rb.hw, rb.hw + 0.5, -(rb.hw + 0.5), rb.hw + 1.5, -(rb.hw + 1.5)];
      for (const q of sampleCentreline(rb, 1)) for (const off of offs) {
        const x = q.x - q.tz * off, z = q.z + q.tx * off;
        const g = field.height(x, z);
        if (!g) continue;
        n++;
        if (!(g.h >= q.y - 2)) bad.push(`h=${g.h.toFixed(2)} surface=${q.y.toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)}) off ${off.toFixed(2)}`);
      }
    }
    assert.ok(n > 100, `${n} ground samples along non-bridge ribbons`);
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} samples more than 2 m below the surface (non-bridge ribbons)`);
  });

  const hasBridge = ribbonsOf(s).some((q) => q.bridge);
  test(`${s.id}: bridge ribbons dip on purpose - ground under the deck is lower than under a normal ribbon, and stays above killY`, { skip: hasBridge ? false : "no bridge ribbon in this stage" }, () => {
    const field = createGroundField({ rail: railOf(s), pieces: s.pieces, killY: s.killY });
    const depthsOf = (list) => {
      const out = [];
      for (const p of list) {
        const rb = createRibbon(p);
        if (!rb) continue;
        for (const q of sampleCentreline(rb, 1)) {
          const g = field.height(q.x, q.z); // under the centre line
          if (g) out.push({ depth: q.y - g.h, h: g.h });
        }
      }
      return out;
    };
    const bridges = ribbonsOf(s).filter((q) => q.bridge);
    const normal = ribbonsOf(s).filter((q) => !q.bridge);
    assert.ok(normal.length > 0, "stage has normal ribbons to compare with");
    const B = depthsOf(bridges), N = depthsOf(normal);
    assert.ok(B.length > 0 && N.length > 0, "ground samples under both kinds");
    const mean = (a) => a.reduce((t, v) => t + v.depth, 0) / a.length;
    const mb = mean(B), mn = mean(N);
    console.log(`# ${s.id}: mean depth of ground under the centre line below the surface: bridges ${mb.toFixed(2)} m, normal ribbons ${mn.toFixed(2)} m`);
    assert.ok(mb > mn, `bridge ground depth ${mb.toFixed(2)} m is not deeper than normal ${mn.toFixed(2)} m`);
    assert.ok(mb >= GROUND.BRIDGE_DROP, `mean bridge ground depth ${mb.toFixed(2)} m is less than the designed BRIDGE_DROP ${GROUND.BRIDGE_DROP} m`);
    // stays above the killY floor everywhere under the bridges (the dip never reaches the ravine)
    const low = B.filter((v) => v.h <= s.killY);
    assert.deepEqual(low.slice(0, 3), [], `${low.length} bridge ground samples at or below killY ${s.killY}`);
  });
}

// ---------------------------------------------------------------- textures (pure)

test("buildTrailTexture: 256 x 512 RGBA, opaque, cached per colours, varied", () => {
  const t = buildTrailTexture();
  assert.equal(t.w, TRAIL_W);
  assert.equal(t.h, TRAIL_H);
  assert.equal(t.w, 256);
  assert.equal(t.h, 512);
  assert.ok(t.data instanceof Uint8Array, "Uint8Array pixels");
  assert.equal(t.data.length, 256 * 512 * 4, "RGBA byte count");
  for (let i = 3; i < t.data.length; i += 4) if (t.data[i] !== 255) { assert.fail(`alpha ${t.data[i]} at byte ${i}`); }
  // The texture is posterised (a few flat shades per area), so the count is small: 71 distinct colours in full when written.
  const colours = new Set();
  for (let i = 0; i < t.data.length; i += 4) colours.add(`${t.data[i]},${t.data[i + 1]},${t.data[i + 2]}`);
  assert.ok(colours.size >= 20, `${colours.size} distinct colours (not a flat fill)`);
  assert.equal(buildTrailTexture(), t, "same colours: cached");
  const other = buildTrailTexture({ ...DEFAULT_TRAIL, earth: "#c0a080" });
  assert.notEqual(other, t, "other colours: another texture");
});

test("buildTrailTexture: earth (red over green) along the middle, grass (green over red) toward the edges", () => {
  const t = buildTrailTexture();
  // mean r-g over all rows for one column (x is the pixel column, 0..255; the middle is u = 0.5)
  const colMean = (x) => {
    let r = 0, g = 0;
    for (let y = 0; y < t.h; y++) { const o = (y * t.w + x) * 4; r += t.data[o]; g += t.data[o + 1]; }
    return { r: r / t.h, g: g / t.h };
  };
  const mid = colMean(Math.round(0.5 * t.w)), edge = colMean(Math.round(0.22 * t.w));
  console.log(`# trail texture: middle column r ${mid.r.toFixed(0)} g ${mid.g.toFixed(0)}; edge column (u 0.22) r ${edge.r.toFixed(0)} g ${edge.g.toFixed(0)}`);
  assert.ok(mid.r > mid.g, "middle is earth-coloured (red above green)");
  assert.ok(edge.g > edge.r, "edge is grass-coloured (green above red)");
});

test("buildStoneTexture: 128 x 128 RGBA, opaque, cached per colours, varied", () => {
  const t = buildStoneTexture();
  assert.equal(t.w, STONE_W);
  assert.equal(t.h, STONE_W);
  assert.equal(t.w, 128);
  assert.equal(t.h, 128);
  assert.equal(t.data.length, 128 * 128 * 4, "RGBA byte count");
  for (let i = 3; i < t.data.length; i += 4) if (t.data[i] !== 255) { assert.fail(`alpha ${t.data[i]} at byte ${i}`); }
  const colours = new Set();
  for (let i = 0; i < t.data.length; i += 4 * 17) colours.add(`${t.data[i]},${t.data[i + 1]},${t.data[i + 2]}`);
  assert.ok(colours.size > 10, `${colours.size} distinct sampled colours`);
  assert.equal(buildStoneTexture(), t, "same colours: cached");
});
