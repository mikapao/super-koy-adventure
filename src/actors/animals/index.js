import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { buildAnimal } from "./models.js";
import { shadowCaster } from "../../world/pieces.js";
import { placeAnimals, createWanderer, stepWander, flutterAt, fireflyAt, closestRail, activeRange, shouldDispose, ACTIVE_RANGE, KEEP_RANGE } from "../../logic/animals.js";

// Decorative forest animals (T30). No collision, never on the path (logic/animals.js decides). They stream like chunks:
// built when within 80 m of rail distance of Mikoy, hidden beyond, disposed beyond 120 m.
// createAnimals(scene, defs, { rail, pieces }) -> { list, update(dt, x, z), counts(), dispose() }
//   defs  = stage `animals` ({ kind, x, z, y?, area?, count?, yaw? }); rail = [[x, y, z], ...]; pieces = stage pieces
//   list  = the placed animals (invalid defs are dropped)  ;  counts() = { total, built, active, fireflies }

const toMesh = (scene, name, g, mat) => {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.p; vd.normals = g.n; vd.colors = g.c;
  vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i);
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.setEnabled(false);
  return m;
};

export function createAnimals(scene, defs, { rail = [], pieces = [] } = {}) {
  const list = placeAnimals(defs, { rail, pieces });

  const mat = new StandardMaterial("animal-mat", scene); // colours come from the vertices, like the enemies
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.72, 0.72, 0.72);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false; // thin butterfly wings
  const glowMat = new StandardMaterial("animal-glow", scene);
  glowMat.diffuseColor = Color3.Black();
  glowMat.emissiveColor = Color3.FromHexString("#fff6a8");
  glowMat.specularColor = Color3.Black();
  glowMat.fogEnabled = false;

  // One template per (kind, variant); every animal clones it (shared geometry).
  const templates = new Map();
  const templateFor = (kind, variant) => {
    const key = kind + variant;
    if (!templates.has(key)) {
      const a = buildAnimal(kind, variant);
      const parts = {};
      for (const [name, p] of Object.entries(a.parts)) parts[name] = { mesh: toMesh(scene, `animal-${key}-${name}`, p.g, kind === "firefly" ? glowMat : mat), at: p.at };
      templates.set(key, parts);
    }
    return templates.get(key);
  };

  function build(a) {
    const root = new TransformNode(`animal-${a.kind}-${a.id}`, scene);
    const parts = {};
    for (const [name, p] of Object.entries(templateFor(a.kind, a.id % 3 + (a.hole ? 3 : 0)))) { // T119: a seal's variant 3-5 also has its ice hole
      const m = p.mesh.clone(`animal-${a.kind}-${a.id}-${name}`);
      m.parent = root;
      m.position.set(p.at[0], p.at[1], p.at[2]);
      m.setEnabled(true);
      if (a.kind !== "firefly" && name !== "hole") shadowCaster(m); // T44: casts a near shadow (glowing fireflies do not)
      parts[name] = m;
    }
    const item = { a, root, parts, enabled: true, dots: null, wander: null, wing2: null, clock: 0 };
    if (a.kind === "butterfly") {
      // the mirrored left wing
      const w2 = templateFor("butterfly", a.id % 3).wing.mesh.clone(`animal-butterfly-${a.id}-wingL`);
      w2.parent = root; w2.scaling.x = -1; w2.position.set(-0.015, 0, 0); w2.setEnabled(true);
      shadowCaster(w2);
      item.wing2 = w2;
    } else if (a.kind === "firefly") {
      root.dispose(); // swarm: one free dot per firefly instead (no shared root)
      item.root = new TransformNode(`animal-firefly-${a.id}`, scene);
      item.dots = [];
      for (let k = 0; k < a.count; k++) {
        const m = templateFor("firefly", 0).body.mesh.clone(`animal-firefly-${a.id}-${k}`);
        m.parent = item.root; m.setEnabled(true);
        item.dots.push(m);
      }
      item.parts = {};
    } else {
      item.wander = createWanderer(a);
    }
    item.root.position.set(a.x, a.y + (a.kind === "bunny" || a.kind === "fawn" ? 0.06 : 0), a.z);
    item.root.rotation.y = a.yaw;
    return item;
  }

  const built = new Map(); // animal id -> item
  let lastT = null, lastX = Infinity, lastZ = Infinity, time = 0;

  const setEnabled = (item, on) => {
    if (item.enabled === on) return;
    item.enabled = on;
    item.root.setEnabled(on);
  };

  function pose(item, dt) {
    const a = item.a, p = item.parts, r = item.root;
    item.clock += dt;
    if (a.kind === "butterfly") {
      const f = flutterAt(a, time);
      r.position.set(f.x, f.y, f.z); r.rotation.y = f.yaw;
      p.wing.rotation.z = f.flap * 0.9; item.wing2.rotation.z = -f.flap * 0.9;
    } else if (a.kind === "firefly") {
      item.dots.forEach((m, k) => {
        const f = fireflyAt(a, k, time);
        m.position.set(f.x - a.x, f.y - a.y, f.z - a.z);
        m.scaling.setAll(0.45 + 0.75 * f.glow);
      });
    } else {
      const w = stepWander(item.wander, dt);
      if (a.kind === "bunny") {
        r.position.set(w.x, a.y + 0.06 + w.hop, w.z); r.rotation.y = w.yaw;
        p.body.scaling.y = 1 - w.squash * 0.25; p.head.rotation.x = w.squash * 0.4 - w.hop * 0.8;
        p.head.position.y = 0.3 - w.squash * 0.03;
      } else if (a.kind === "fawn") {
        p.head.rotation.x = w.headPitch; p.head.rotation.y = w.head;
        p.body.scaling.y = 1 + w.squash * 0.2;
      } else if (a.kind === "owl") {
        p.head.rotation.y = w.head;
        p.lids.rotation.y = w.head;
        p.lids.setEnabled(w.blink > 0.5);
        p.body.scaling.y = 1 + w.squash * 0.3;
      } else if (a.kind === "penguin") { // T119
        r.position.set(w.x, a.y + a.gx * (w.x - a.x) + a.gz * (w.z - a.z) + w.slide * 0.15 + Math.abs(Math.sin(w.walk)) * 0.015, w.z);
        r.rotation.set(w.slide * 1.4, w.yaw, w.rock);
        p.head.rotation.y = w.slide > 0.3 ? 0 : w.head;
        p.head.rotation.x = -w.slide * 0.9;
        const open = w.slide > 0.3 ? 1.2 : 0.16 + w.flap * (0.55 + 0.5 * Math.sin(item.clock * 24)) + Math.abs(Math.sin(w.walk)) * 0.18;
        p.flipR.rotation.z = open; p.flipL.rotation.z = -open;
      } else if (a.kind === "seal") { // T119: the parts roll round the belly line (y 0.12)
        const th = w.roll * 1.0, c = Math.cos(th), sn = Math.sin(th);
        const roll = (m, x, y) => { m.position.x = x * c - (y - 0.12) * sn; m.position.y = 0.12 + x * sn + (y - 0.12) * c; m.rotation.z = th; };
        roll(p.body, 0, 0);
        roll(p.head, 0, 0.2);
        roll(p.tail, 0, 0.1);
        p.head.rotation.x = -w.lift * 0.5; p.head.rotation.y = w.head * w.lift;
        p.head.position.y += w.lift * 0.05;
        p.tail.rotation.x = w.tail * 0.5;
        p.body.scaling.y = 1 + w.squash;
      }
    }
  }

  // Call each frame with Mikoy's feet (x, z).
  function update(dt, x, z) {
    time += dt;
    if (lastT === null || Math.hypot(x - lastX, z - lastZ) > 1.5) {
      lastT = closestRail(rail, x, z).t; lastX = x; lastZ = z;
      for (const a of list) {
        let item = built.get(a.id);
        if (activeRange(lastT, a.t, ACTIVE_RANGE)) {
          if (!item) { item = build(a); built.set(a.id, item); pose(item, 0); }
          else setEnabled(item, true);
        } else if (item) {
          if (shouldDispose(lastT, a.t, KEEP_RANGE)) { disposeItem(item); built.delete(a.id); }
          else setEnabled(item, false);
        }
      }
    }
    for (const item of built.values()) if (item.enabled) pose(item, dt);
  }

  function disposeItem(item) { item.root.dispose(false, false); } // clones only; the shared geometry stays in the templates

  function counts() {
    let on = 0, dots = 0;
    for (const it of built.values()) if (it.enabled) { on++; if (it.dots) dots += it.dots.length; }
    return { total: list.length, built: built.size, active: on, fireflies: dots };
  }

  function dispose() {
    for (const item of built.values()) disposeItem(item);
    built.clear();
    for (const parts of templates.values()) for (const p of Object.values(parts)) p.mesh.dispose();
    templates.clear();
    mat.dispose(); glowMat.dispose();
  }

  return { list, update, counts, dispose };
}
