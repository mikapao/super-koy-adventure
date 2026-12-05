// T52 checks: the crystal totem checkpoint (src/world/pieces.js: totemGeometry, buildCheckpoint).
// Geometry is pure arrays. buildCheckpoint runs on a NullEngine scene (tests/babylon-node.mjs), and the frame loop is
// driven by hand: scene.onBeforeRenderObservable is notified with a fixed engine delta time (100 ms).
// Run: node --test tests/t52-totem.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadMikoyEnv } from "./babylon-node.mjs";

const pieces = async () => { await loadMikoyEnv(); return import("../src/world/pieces.js"); };
const materialClasses = async () => {
  await loadMikoyEnv();
  const { Material } = await import("@babylonjs/core/Materials/material.js");
  const { StandardMaterial } = await import("@babylonjs/core/Materials/standardMaterial.js");
  return [Material, StandardMaterial];
};

// Builds a checkpoint on a fresh NullEngine scene, with a fixed 100 ms frame time.
async function makeCheckpoint(c = { x: 4, y: 0, z: -6, radius: 3 }) {
  const env = await loadMikoyEnv();
  const { buildCheckpoint } = await pieces();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  engine.getDeltaTime = () => 100; // ms per frame, for the pulse and the spin
  const cp = buildCheckpoint(scene, c);
  const frame = (n = 1) => { for (let i = 0; i < n; i++) scene.onBeforeRenderObservable.notifyObservers(scene); };
  return { cp, scene, engine, frame, dispose: () => engine.dispose() };
}

// Counts calls to .clone( on any Babylon material class while fn runs (spies restored afterwards).
function countMaterialClones(classes, fn) {
  let n = 0;
  const saved = classes.map((C) => [C, Object.prototype.hasOwnProperty.call(C.prototype, "clone") ? C.prototype.clone : null]);
  for (const [C, orig] of saved) {
    const base = orig || C.prototype.clone;
    C.prototype.clone = function (...a) { n++; return base.apply(this, a); };
  }
  try { fn(); } finally { for (const [C, orig] of saved) { if (orig) C.prototype.clone = orig; else delete C.prototype.clone; } }
  return n;
}

// ---- totemGeometry ----

test("totemGeometry: returns stone, runes and crystal arrays with the agreed triangle counts (114 / 240 / 24)", async () => {
  const { totemGeometry } = await pieces();
  const g = totemGeometry();
  assert.ok(g.stone && g.runes && g.crystal, "stone, runes and crystal parts present");
  assert.equal(g.stone.indices.length / 3, 114, "stone triangles");
  assert.equal(g.runes.indices.length / 3, 240, "rune triangles");
  assert.equal(g.crystal.indices.length / 3, 24, "crystal triangles");
});

test("totemGeometry: total triangles stay within the 1500 budget", async () => {
  const { totemGeometry } = await pieces();
  const g = totemGeometry();
  const total = (g.stone.indices.length + g.runes.indices.length + g.crystal.indices.length) / 3;
  assert.equal(total, 378);
  assert.ok(total <= 1500, `total ${total} triangles`);
});

test("totemGeometry: every vertex position and normal is finite", async () => {
  const { totemGeometry } = await pieces();
  const g = totemGeometry();
  for (const part of ["stone", "runes", "crystal"]) {
    const { positions, normals } = g[part];
    assert.equal(positions.length % 3, 0, `${part} positions come in triples`);
    assert.equal(positions.length / 3, normals.length / 3, `${part} has one normal per vertex`);
    for (const v of [...positions, ...normals]) assert.ok(Number.isFinite(v), `${part} has a non-finite value`);
  }
});

test("totemGeometry: every index points at a real vertex, and colours (stone, crystal) match vertex count", async () => {
  const { totemGeometry } = await pieces();
  const g = totemGeometry();
  for (const part of ["stone", "runes", "crystal"]) {
    const n = g[part].positions.length / 3;
    for (const i of g[part].indices) assert.ok(Number.isInteger(i) && i >= 0 && i < n, `${part} index ${i} out of range`);
  }
  for (const part of ["stone", "crystal"]) {
    assert.equal(g[part].colors.length / 4, g[part].positions.length / 3, `${part} colours: one RGBA per vertex`);
  }
});

test("totemGeometry: returns fresh arrays on each call (no shared state)", async () => {
  const { totemGeometry } = await pieces();
  const a = totemGeometry(), b = totemGeometry();
  assert.notEqual(a.stone.positions, b.stone.positions);
  assert.deepEqual(a.crystal.positions, b.crystal.positions);
});

// ---- buildCheckpoint shape ----

test("buildCheckpoint: returns { x, y, z, radius, lit, setLit, placeBeside, meshes } with the given position", async () => {
  const { cp, dispose } = await makeCheckpoint({ x: 4, y: 0, z: -6, radius: 3 });
  try {
    assert.deepEqual(Object.keys(cp).sort(), ["lit", "meshes", "placeBeside", "radius", "setLit", "x", "y", "z"].sort());
    assert.equal(cp.x, 4);
    assert.equal(cp.y, 0);
    assert.equal(cp.z, -6);
    assert.equal(cp.radius, 3);
    assert.equal(cp.lit, false, "starts inactive");
    assert.equal(typeof cp.setLit, "function");
    assert.equal(typeof cp.placeBeside, "function");
    assert.ok(Array.isArray(cp.meshes) && cp.meshes.length === 3, "three meshes (runes, crystal, stone)");
  } finally { dispose(); }
});

test("buildCheckpoint: radius defaults to 3 when not given", async () => {
  const { cp, dispose } = await makeCheckpoint({ x: 0, y: 0, z: 0 });
  try { assert.equal(cp.radius, 3); } finally { dispose(); }
});

test("buildCheckpoint: the meshes carry the 114 / 240 / 24 triangles and are not pickable", async () => {
  const { cp, dispose } = await makeCheckpoint();
  try {
    const tris = cp.meshes.map((m) => m.getTotalIndices() / 3).sort((a, b) => a - b);
    assert.deepEqual(tris, [24, 114, 240]);
    for (const m of cp.meshes) assert.equal(m.isPickable, false, `${m.name} is not pickable`);
  } finally { dispose(); }
});

test("buildCheckpoint: setLit(true) changes lit to true; setLit(false) changes it back", async () => {
  const { cp, dispose } = await makeCheckpoint();
  try {
    cp.setLit(true);
    assert.equal(cp.lit, true);
    cp.setLit(false);
    assert.equal(cp.lit, false);
  } finally { dispose(); }
});

// ---- one pulse, no clones ----

test("setLit(true) twice: lit stays true and the second call does not start a second pulse", async () => {
  const once = await makeCheckpoint();
  const twice = await makeCheckpoint();
  try {
    once.cp.setLit(true);
    twice.cp.setLit(true);
    twice.cp.setLit(true);
    assert.equal(twice.cp.lit, true, "lit stays true after the second call");
    // Same position, so same phase: the two crystals must follow the same scale trace frame by frame.
    const trace = (h) => {
      const out = [];
      for (let i = 0; i < 20; i++) { h.frame(1); out.push(h.cp.meshes[1].scaling.x); }
      return out;
    };
    const a = trace(once), b = trace(twice);
    assert.deepEqual(b, a, "second setLit(true) left the pulse alone");
  } finally { once.dispose(); twice.dispose(); }
});

test("setLit(true) pulse: swells above 1 once and settles back to 1 within the pulse time (no flashing)", async () => {
  const h = await makeCheckpoint();
  try {
    h.cp.setLit(true);
    const s = [];
    for (let i = 0; i < 25; i++) { h.frame(1); s.push(h.cp.meshes[1].scaling.x); }
    const max = Math.max(...s);
    assert.ok(max > 1.05 && max <= 1.25, `peak scale ${max.toFixed(3)} (expected about 1.22)`);
    // One rise and fall: non-decreasing up to the peak, non-increasing after it (no second swell).
    const peakAt = s.indexOf(max);
    const rises = s.slice(0, peakAt + 1).every((v, i, arr) => i === 0 || v >= arr[i - 1] - 1e-9);
    const falls = s.slice(peakAt).every((v, i, arr) => i === 0 || v <= arr[i - 1] + 1e-9);
    assert.ok(rises, "rises up to the peak");
    assert.ok(falls, "falls after the peak, no second swell");
    // After the pulse window (1.4 s = 14 frames at 100 ms) the scale stays at 1.
    assert.equal(s[s.length - 1], 1, "scale is 1 after the pulse ends");
    assert.equal(s.slice(16).every((v) => v === 1), true, "no more swelling after the pulse");
  } finally { h.dispose(); }
});

test("setLit(false) then setLit(true) starts a new pulse (lit toggles are honoured)", async () => {
  const h = await makeCheckpoint();
  try {
    h.cp.setLit(true); h.frame(20);
    h.cp.setLit(false);
    assert.equal(h.cp.meshes[1].scaling.x, 1, "crystal back to normal size when unlit");
    h.cp.setLit(true);
    h.frame(5);
    assert.ok(h.cp.meshes[1].scaling.x > 1.02, "new pulse swells again");
  } finally { h.dispose(); }
});

test("setLit: no material is cloned (build and light/unlight)", async () => {
  const env = await loadMikoyEnv();
  const { buildCheckpoint } = await pieces();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  engine.getDeltaTime = () => 100;
  const classes = await materialClasses();
  let cp;
  const cloneCount = countMaterialClones(classes, () => {
    cp = buildCheckpoint(scene, { x: 0, y: 0, z: 0, radius: 3 });
    cp.setLit(true);
    for (let i = 0; i < 20; i++) scene.onBeforeRenderObservable.notifyObservers(scene);
    cp.setLit(false);
    cp.setLit(true);
  });
  try {
    assert.equal(cloneCount, 0, `material clone calls: ${cloneCount}`);
    // Names are the ones given at creation; a clone would carry another name.
    // meshes order: [runes, crystal, stone].
    assert.equal(cp.meshes[2].material.name, "m-cp-stone");
    assert.equal(cp.meshes[1].material.name, "cp-crystal");
    assert.equal(cp.meshes[0].material.name, "cp-runes");
  } finally { engine.dispose(); }
});

test("setLit: the stone material is shared by all totems of one scene; runes and crystal are per totem", async () => {
  const env = await loadMikoyEnv();
  const { buildCheckpoint } = await pieces();
  const engine = new env.NullEngine();
  const scene = new env.Scene(engine);
  const a = buildCheckpoint(scene, { x: 0, y: 0, z: 0 });
  const b = buildCheckpoint(scene, { x: 20, y: 0, z: 0 });
  try {
    assert.equal(a.meshes[2].material, b.meshes[2].material, "shared stone material");
    assert.notEqual(a.meshes[1].material, b.meshes[1].material, "crystal material per totem");
    assert.notEqual(a.meshes[0].material, b.meshes[0].material, "rune material per totem");
  } finally { engine.dispose(); }
});
