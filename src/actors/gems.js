import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreatePolyhedron } from "@babylonjs/core/Meshes/Builders/polyhedronBuilder";
import "@babylonjs/core/Meshes/instancedMesh"; // side effect: mesh.createInstance()
import { createGemState, collectGems, gemsNear, gemMotion, GEM } from "../logic/gems.js";
import { ACTIVE_RANGE } from "../world/chunks.js";
import { shadowCaster } from "../world/pieces.js";

// Faceted crystal gems drawn from stage.gemDefs. One source mesh, one instance per gem; only gems within the
// chunk streaming range of Mikoy are enabled. Collected gems are hidden for the rest of the run.
// Returns { update(dt, feet) -> number of gems collected this frame, found(), total(), dispose() }.
export function createGems(scene, defs, theme, onCollect) {
  const state = createGemState(defs);
  const mat = new StandardMaterial("gem-mat", scene);
  const c = Color3.FromHexString(theme.gem);
  mat.diffuseColor = c;
  mat.emissiveColor = c.scale(0.55);
  mat.specularColor = new Color3(1, 1, 1);
  mat.specularPower = 32;
  const source = CreatePolyhedron("gem-src", { type: 1, size: 0.3 }, scene); // octahedron, flat-shaded facets
  source.scaling.y = 1.5;
  source.bakeCurrentTransformIntoVertices();
  source.material = mat;
  source.isPickable = false;
  source.setEnabled(false);
  const inst = defs.map((g, i) => {
    const m = source.createInstance(`gem-${i}`);
    m.isPickable = false;
    m.position.set(g.x, (g.y || 0) + GEM.lift, g.z);
    m.setEnabled(false);
    shadowCaster(m); // T44: casts a near shadow
    return m;
  });
  let t = 0;
  return {
    update(dt, feet) {
      t += dt;
      const near = new Set(gemsNear(state, feet.x, feet.z, ACTIVE_RANGE));
      for (let i = 0; i < inst.length; i++) {
        const on = near.has(i);
        if (inst[i].isEnabled() !== on) inst[i].setEnabled(on);
        if (on) {
          const mo = gemMotion(t, i);
          inst[i].position.y = (defs[i].y || 0) + GEM.lift + mo.bob;
          inst[i].rotation.y = mo.spin;
        }
      }
      const got = collectGems(state, feet);
      for (const i of got) {
        inst[i].setEnabled(false);
        onCollect(defs[i], (defs[i].y || 0) + GEM.lift);
      }
      return got.length;
    },
    found: () => state.found,
    total: () => state.defs.length,
    dispose() { inst.forEach((m) => m.dispose()); source.dispose(); mat.dispose(); },
  };
}
