// Mikoy (src/actors/mikoy.js, T09): API, states, frozen pose, budgets, feet on ground, NaN safety.
// Runs in Node with a Babylon NullEngine scene (see tests/babylon-node.mjs). Motion feel is a browser check.
// Run: node --test tests/mikoy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeMikoy } from "./babylon-node.mjs";

const STATES = ["idle", "run", "sprint", "jump", "fall", "shoot", "hurt"];
const DT = 1 / 60;
// Node transforms that carry the pose (blink on the eyes is left out on purpose).
const JOINTS = ["mikoy-body", "mikoy-head", "mikoy-hairSway", "mikoy-cape", "mikoy-legL", "mikoy-legR", "mikoy-armL", "mikoy-armR", "mikoy-wand"];

function jointSig(scene) {
  const out = [];
  for (const name of JOINTS) {
    const n = scene.getTransformNodeByName(name);
    assert.ok(n, "missing joint node " + name);
    out.push(n.position.x, n.position.y, n.position.z, n.rotation.x, n.rotation.y, n.rotation.z, n.scaling.x, n.scaling.y, n.scaling.z);
  }
  return out;
}

function maxDiff(a, b) {
  assert.equal(a.length, b.length);
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  return d;
}

function worldSnapshot(meshes) {
  return meshes.map((m) => {
    m.computeWorldMatrix(true);
    return Array.from(m.getWorldMatrix().m);
  });
}

// Lowest world-space vertex y, relative to the root (feet), over every mesh.
function lowestRelativeToRoot(env, mikoy) {
  mikoy.root.computeWorldMatrix(true);
  const rootY = mikoy.root.getAbsolutePosition().y;
  let minY = Infinity, minMesh = "";
  for (const m of mikoy.meshes) {
    m.computeWorldMatrix(true);
    const pos = m.getVerticesData(env.VertexBuffer.PositionKind);
    const W = m.getWorldMatrix();
    for (let i = 0; i < pos.length; i += 3) {
      const v = env.Vector3.TransformCoordinates(new env.Vector3(pos[i], pos[i + 1], pos[i + 2]), W);
      if (v.y < minY) { minY = v.y; minMesh = m.name; }
    }
  }
  return { y: minY - rootY, mesh: minMesh };
}

// Seeded PRNG so the long random run is the same every time.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- API ----

test("createMikoy returns root (TransformNode), setState, update and meshes", async () => {
  const { mikoy } = await makeMikoy();
  assert.equal(mikoy.root.getClassName(), "TransformNode");
  assert.equal(mikoy.root.name, "mikoy");
  assert.equal(typeof mikoy.setState, "function");
  assert.equal(typeof mikoy.update, "function");
  assert.ok(Array.isArray(mikoy.meshes) && mikoy.meshes.length > 0);
});

test("MIKOY_STATES lists exactly the 7 states in order", async () => {
  const { MIKOY_STATES } = await makeMikoy();
  assert.deepEqual([...MIKOY_STATES], STATES);
});

// ---- States ----

async function signatureFor(state, speed = 0.8) {
  const m = await makeMikoy();
  if (state !== null) m.mikoy.setState(state);
  for (let i = 0; i < 60; i++) m.mikoy.update(DT, speed);
  return jointSig(m.scene);
}

test("all 7 states are accepted: each gives a pose that differs from every other", async () => {
  const sigs = {};
  for (const s of STATES) sigs[s] = await signatureFor(s);
  for (let i = 0; i < STATES.length; i++) {
    for (let j = i + 1; j < STATES.length; j++) {
      const d = maxDiff(sigs[STATES[i]], sigs[STATES[j]]);
      assert.ok(d > 1e-3, `states ${STATES[i]} and ${STATES[j]} look the same (diff ${d})`);
    }
  }
});

test("setState with an unknown name is ignored (pose and hurt timer unchanged)", async () => {
  const bad = ["dance", "", "IDLE", "Run", "__proto__", "toString", "constructor", undefined, null, 42, {}];
  for (const name of bad) {
    const a = await makeMikoy();
    const b = await makeMikoy();
    a.mikoy.setState("hurt");
    b.mikoy.setState("hurt");
    for (let i = 0; i < 12; i++) { a.mikoy.update(DT, 0.5); b.mikoy.update(DT, 0.5); }
    b.mikoy.setState(name);                     // the call under test
    for (let i = 0; i < 48; i++) { a.mikoy.update(DT, 0.5); b.mikoy.update(DT, 0.5); }
    assert.equal(maxDiff(jointSig(a.scene), jointSig(b.scene)), 0, `unknown name ${String(name)} changed the pose`);
  }
});

test("setState to the current state does not restart its timer", async () => {
  const a = await makeMikoy();
  const b = await makeMikoy();
  a.mikoy.setState("hurt");
  b.mikoy.setState("hurt");
  for (let i = 0; i < 30; i++) { a.mikoy.update(DT, 0); b.mikoy.update(DT, 0); }
  b.mikoy.setState("hurt");                     // same state again: should be a no-op
  for (let i = 0; i < 30; i++) { a.mikoy.update(DT, 0); b.mikoy.update(DT, 0); }
  assert.equal(maxDiff(jointSig(a.scene), jointSig(b.scene)), 0);
});

test("mikoy-cape moves between idle and run (it is part of the animation)", async () => {
  const idle = await makeMikoy();
  const run = await makeMikoy();
  idle.mikoy.setState("idle");
  run.mikoy.setState("run");
  for (let i = 0; i < 60; i++) { idle.mikoy.update(DT, 0.8); run.mikoy.update(DT, 0.8); }
  const capeIdle = idle.scene.getTransformNodeByName("mikoy-cape");
  const capeRun = run.scene.getTransformNodeByName("mikoy-cape");
  assert.ok(capeIdle && capeRun, "missing mikoy-cape node");
  const d = Math.abs(capeIdle.rotation.x - capeRun.rotation.x);
  console.log(`  mikoy-cape rotation.x idle=${capeIdle.rotation.x.toFixed(4)} run=${capeRun.rotation.x.toFixed(4)}`);
  assert.ok(d > 1e-3, `cape rotation barely changes between idle and run (diff ${d})`);
});

// ---- Frozen pose (?pose=<state>) ----

for (const frozen of STATES) {
  test(`pose "${frozen}" freezes: later setState calls and speed do not change it`, async () => {
    const a = await makeMikoy({ pose: frozen });
    a.mikoy.update(0.016, 0.9);
    const snap1 = worldSnapshot(a.mikoy.meshes);
    for (const other of STATES) {
      a.mikoy.setState(other);
      a.mikoy.update(0.1, 0.3);
    }
    a.mikoy.update(0.5, 1);
    const snap2 = worldSnapshot(a.mikoy.meshes);
    assert.deepEqual(snap2, snap1);
    for (const mtx of snap2) for (const v of mtx) assert.ok(Number.isFinite(v));
  });
}

test("unknown pose name is ignored: the character is not frozen", async () => {
  const frozenLike = await makeMikoy({ pose: "dance" });
  const plain = await makeMikoy();
  for (const m of [frozenLike, plain]) {
    m.mikoy.setState("jump");
    for (let i = 0; i < 30; i++) m.mikoy.update(DT, 0.2);
  }
  assert.equal(maxDiff(jointSig(frozenLike.scene), jointSig(plain.scene)), 0);
});

// ---- Budgets and build ----

// T123 note: `meshes` now lists both outfits (dress + winter jacket, only one is enabled), so the 6000 budget is
// checked per outfit on the enabled meshes (was: all meshes). The jacket must stay within +1500 of the dress.
const enabledTris = (mikoy) => mikoy.meshes.filter((m) => m.isEnabled()).reduce((t, m) => t + m.getTotalIndices() / 3, 0);
test("triangle count is at most 6000 (T12/T13 budget), per outfit (T123)", async () => {
  const { mikoy } = await makeMikoy();
  const dress = enabledTris(mikoy);
  mikoy.setOutfit("winter");
  const winter = enabledTris(mikoy);
  console.log(`  Mikoy: ${mikoy.meshes.length} meshes; dress ${dress} triangles, winter ${winter} triangles`);
  assert.ok(dress > 0 && winter > 0);
  assert.ok(dress <= 6000, `dress: ${dress} triangles is over 6000`);
  assert.ok(winter <= 6000, `winter: ${winter} triangles is over 6000`);
  assert.ok(winter <= dress + 1500, `winter ${winter} is more than dress ${dress} + 1500`);
});

test("at most 8 materials (T12/T13 budget), every mesh has one", async () => {
  const { mikoy } = await makeMikoy();
  const mats = new Set();
  for (const m of mikoy.meshes) {
    assert.ok(m.material, `mesh ${m.name} has no material`);
    mats.add(m.material);
  }
  const names = [...mats].map((x) => x.name).sort();
  console.log(`  Mikoy materials (${mats.size}): ${names.join(", ")}`);
  assert.ok(mats.size <= 8, `${mats.size} materials`);
});

test("flat shading: every mesh still carries vertex normals (needed for lighting)", async () => {
  const env = await makeMikoy();
  for (const m of env.mikoy.meshes) {
    assert.ok(m.isVerticesDataPresent(env.VertexBuffer.NormalKind), `mesh ${m.name} has no normals`);
  }
});

// ---- Feet on the ground, facing ----

test("lowest vertex sits at about y = 0 relative to the root (feet on the ground)", async () => {
  const env = await makeMikoy();
  const low = lowestRelativeToRoot(env, env.mikoy);
  console.log(`  lowest vertex: y=${low.y.toFixed(4)} on ${low.mesh}`);
  assert.ok(Math.abs(low.y) <= 0.02, `lowest vertex at y=${low.y}`);
});

test("no state pushes any vertex below the ground by more than 1 cm", async () => {
  const results = [];
  for (const s of STATES) {
    for (const speed of [0, 0.8]) {
      const m = await makeMikoy();
      m.mikoy.setState(s);
      let worst = Infinity;
      for (let i = 0; i < 120; i++) {
        m.mikoy.update(DT, speed);
        if (i % 10 === 9) worst = Math.min(worst, lowestRelativeToRoot(m, m.mikoy).y);
      }
      results.push(`${s}@${speed}=${worst.toFixed(4)}`);
      assert.ok(worst >= -0.01, `${s} at speed ${speed} goes to y=${worst}`);
    }
  }
  console.log("  lowest y per state: " + results.join(" "));
});

test("faces +Z: eyes are in front of the root", async () => {
  const env = await makeMikoy();
  env.mikoy.root.computeWorldMatrix(true);
  const rootZ = env.mikoy.root.getAbsolutePosition().z;
  const eyes = env.scene.meshes.filter((m) => m.name === "mikoy-eye");
  assert.equal(eyes.length, 2);
  for (const e of eyes) {
    e.computeWorldMatrix(true);
    assert.ok(e.getAbsolutePosition().z > rootZ + 0.1, "eye not in front");
  }
});

// ---- Long run: no NaN ----

test("update(dt) for 36000 random frames (10 min) never gives a NaN or infinite transform", async () => {
  const m = await makeMikoy();
  const rnd = mulberry32(20261202);
  const names = [...STATES, "dance", ""];
  let frames = 0;
  for (let f = 0; f < 36000; f++) {
    if (f % 30 === 0) m.mikoy.setState(names[Math.floor(rnd() * names.length)]);
    const r = rnd();
    const dt = r < 0.02 ? 0 : r < 0.03 ? 1e9 : rnd() * 0.1; // includes 0 and a huge frame
    const speed = rnd() < 0.05 ? 1.5 : rnd();               // includes out-of-range speed
    m.mikoy.update(dt, speed);
    frames++;
    if (f % 5 === 0 || f > 35990) {
      for (const mesh of m.mikoy.meshes) {
        mesh.computeWorldMatrix(true);
        for (const v of mesh.getWorldMatrix().m) {
          if (!Number.isFinite(v)) assert.fail(`non-finite world matrix on ${mesh.name} at frame ${f}`);
        }
      }
      for (const v of jointSig(m.scene)) {
        if (!Number.isFinite(v)) assert.fail(`non-finite joint value at frame ${f}`);
      }
    }
  }
  assert.equal(frames, 36000);
});
