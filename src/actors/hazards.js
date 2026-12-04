import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { flatMaterial } from "../world/pieces.js";
import { platformAt, createRoller, stepRoller, hitRoller, rollerTouches, ROLL } from "../logic/movers.js";

// Visuals for the moving set pieces (T28). The motion rules live in logic/movers.js and collision.js; this
// file only draws them.
//
// createMovingPlatforms(scene, defs, theme) -> { update(t), dispose() }
//   A leaf platform: a slab in the theme's platform colour with a lighter leaf top and low rims along the two
//   sides that never open. Call update(gameTime) each frame (same time as world.update()).
// createRollers(scene, defs, theme, sparkles) -> { list, update(dt, feet), touching(feet, player), damage(r), dispose() }
//   One log per rolling lane. list = logic logs (shot targets: { x, y, z, alive, radius }).

function glowMaterial(scene, name, hex, glow) {
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(glow);
  m.specularColor = Color3.Black();
  return m;
}

export function createMovingPlatforms(scene, defs, theme) {
  const items = defs.map((def, i) => {
    const root = new TransformNode(`mover-${i}`, scene);
    root.rotation.y = def.yaw || 0; // turned platforms (T32a): drawn like their rotated collision box
    const h = def.h || 0.4;
    const slab = CreateBox(`mover-${i}-slab`, { width: def.w, height: h, depth: def.d }, scene);
    slab.parent = root;
    slab.position.y = -h / 2;
    slab.material = flatMaterial(scene, def.color || theme.platform);
    slab.metadata = { track: true }; // the blob shadow lands on it
    const leaf = CreateBox(`mover-${i}-leaf`, { width: def.w - 0.3, height: 0.04, depth: def.d - 0.3 }, scene);
    leaf.parent = root;
    leaf.position.y = 0.02;
    leaf.material = flatMaterial(scene, theme.ground);
    leaf.isPickable = false;
    // Rims along the sides parallel to the slide (the sides Mikoy can never step off).
    const alongX = Math.abs(def.to.x - def.from.x) >= Math.abs(def.to.z - def.from.z);
    const meshes = [slab, leaf];
    for (const sgn of [-1, 1]) {
      const rim = CreateBox(`mover-${i}-rim`, alongX
        ? { width: def.w, height: 0.14, depth: 0.12 }
        : { width: 0.12, height: 0.14, depth: def.d }, scene);
      rim.parent = root;
      rim.position.y = 0.07;
      if (alongX) rim.position.z = sgn * (def.d / 2 - 0.06);
      else rim.position.x = sgn * (def.w / 2 - 0.06);
      rim.material = flatMaterial(scene, theme.wall);
      rim.isPickable = false;
      meshes.push(rim);
    }
    return { def, root, meshes };
  });

  function update(t) {
    for (const it of items) {
      const p = platformAt(it.def, t);
      it.root.position.set(p.x, p.y, p.z);
    }
  }
  update(0);

  return {
    update,
    dispose() {
      for (const it of items) { it.meshes.forEach((m) => m.dispose()); it.root.dispose(); }
    },
  };
}

export function createRollers(scene, defs, theme, sparkles) {
  const glow = Color3.FromHexString(theme.hazard).scale(0.45);
  const bright = Color3.FromHexString(theme.hazard).scale(0.9);
  const items = defs.map((def, i) => {
    const r = createRoller(def);
    // root: on the lane at the log's position, local +z pointing the way it rolls; spin: turns about the log axis.
    const root = new TransformNode(`roller-${i}`, scene);
    root.rotation.y = Math.atan2(def.to.x - def.from.x, def.to.z - def.from.z);
    const spin = new TransformNode(`roller-${i}-spin`, scene);
    spin.parent = root;
    spin.position.y = def.radius;
    const mat = glowMaterial(scene, `roller-${i}-bark`, theme.hazard, 0.45);
    const log = CreateCylinder(`roller-${i}-log`, { diameter: def.radius * 2, height: def.length, tessellation: 14 }, scene);
    log.parent = spin;
    log.rotation.z = Math.PI / 2; // axis across the lane (local x)
    log.material = mat;
    const meshes = [log];
    // Light cut faces at both ends, and a stripe along the bark so the rolling shows.
    for (const sgn of [-1, 1]) {
      const face = CreateCylinder(`roller-${i}-face`, { diameter: def.radius * 1.7, height: 0.04, tessellation: 14 }, scene);
      face.parent = spin;
      face.rotation.z = Math.PI / 2;
      face.position.x = sgn * (def.length / 2 + 0.01);
      face.material = flatMaterial(scene, theme.platform);
      meshes.push(face);
    }
    const stripe = CreateBox(`roller-${i}-stripe`, { width: def.length - 0.2, height: 0.08, depth: 0.16 }, scene);
    stripe.parent = spin;
    stripe.position.y = def.radius - 0.02;
    stripe.material = flatMaterial(scene, theme.platform);
    meshes.push(stripe);
    meshes.forEach((m) => { m.isPickable = false; });
    root.setEnabled(false);
    return { def, r, root, spin, mat, meshes, popT: 0 };
  });

  function draw(it) {
    const { def, r, root, spin, mat } = it;
    if (r.phase === "rest") { root.setEnabled(false); return; }
    root.setEnabled(true);
    root.position.set(r.x, r.y, r.z);
    spin.position.x = 0;
    spin.position.y = def.radius;
    root.scaling.setAll(1);
    mat.emissiveColor = glow;
    if (r.phase === "warn") {
      // Shake side to side, rock back and forth and glow brighter in pulses: "here it comes".
      spin.position.x = Math.sin(r.t * 38) * 0.06;
      spin.position.y = def.radius + Math.abs(Math.sin(r.t * 9)) * 0.08;
      spin.rotation.x = Math.sin(r.t * 14) * 0.25;
      mat.emissiveColor = Color3.Lerp(glow, bright, 0.5 + 0.5 * Math.sin(r.t * 12));
    } else if (r.phase === "roll") {
      spin.rotation.x = r.s / def.radius; // rolling toward local +z: the top moves forward
    } else if (r.phase === "pop") {
      root.scaling.setAll(Math.max(0.01, 1 - r.t / ROLL.pop));
    }
  }

  return {
    list: items.map((it) => it.r),
    update(dt, feet) {
      for (const it of items) {
        const before = it.r.phase;
        stepRoller(it.r, it.def, dt, feet);
        if (before === "roll" && it.r.phase === "pop") sparkles.burst(it.r.x, it.r.y + it.def.radius, it.r.z, 6);
        draw(it);
      }
    },
    // True when a rolling log touches the player (feet = { x, y, z }, player = config.player).
    touching(feet, player) {
      for (const it of items) if (rollerTouches(it.r, it.def, feet, player)) return true;
      return false;
    },
    // A magic shot hit log r: it pops. Returns "defeated" | "ignored".
    damage(r) {
      const res = hitRoller(r);
      if (res === "defeated") sparkles.burst(r.x, r.y + 0.4, r.z, 10);
      return res;
    },
    dispose() {
      for (const it of items) {
        it.meshes.forEach((m) => m.dispose());
        it.spin.dispose(); it.root.dispose(); it.mat.dispose();
      }
    },
  };
}
