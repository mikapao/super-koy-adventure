import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent"; // side effect: the scene renders shadow maps
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { THEMES } from "./themes.js";
import { buildTrailTexture, buildStoneTexture } from "./textures/trail.js";
import { trailGeometry, stoneGeometry, blockGeometry } from "./decor/trail.js";
import { edgingGeometry } from "./decor/edging.js";

const matCache = new Map();
export function flatMaterial(scene, hex) {
  const key = scene.uid + hex;
  if (matCache.has(key)) return matCache.get(key);
  const c = Color3.FromHexString(hex);
  const m = new StandardMaterial("m" + hex, scene);
  m.diffuseColor = c;
  m.emissiveColor = c.scale(0.45); // soft, flat look
  m.specularColor = Color3.Black();
  seeThrough(m); // T49: the light plugin from the start (also for checkpoints and rolling logs: see-through)
  matCache.set(key, m);
  return m;
}

export function buildLight(scene, world) {
  const l = new DirectionalLight("sun", new Vector3(...world.lightDirection).normalize(), scene);
  l.diffuse = Color3.FromHexString(world.lightColor);
  l.specular = Color3.Black();
  l.intensity = 0.9;
  // Soft back/rim light from behind-above the game camera's view, so Mikoy's back is not dark. Low intensity keeps overall brightness.
  const rim = new DirectionalLight("rim", new Vector3(0.2, -0.5, 1).normalize(), scene);
  rim.diffuse = Color3.FromHexString("#ffffff");
  rim.specular = Color3.Black();
  rim.intensity = 0.3;
  // T42: sky light (replaces a flat ambient): pale colour from above, warm bounce from below. Colours per theme in applyTheme.
  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  sky.diffuse = Color3.FromHexString("#c9ffdc");
  sky.groundColor = Color3.FromHexString("#b8c27a");
  sky.specular = Color3.Black();
  sky.intensity = 0.3;
  return l;
}

// ---- Near real-time shadows (T44), dappled light (T45), see-through (T47): one shader plugin since T49 ----
// One small shadow map of the sun that follows Mikoy (a square of SHADOW.size metres). Casters and receivers register
// here when they are built (actors, decor tree casters, stage chunks, decor ground); each frame the near casters are
// picked. The flat look is mostly emissive, so the lighting sum alone would hide the shadow: the light plugin multiplies
// the final colour by the sun's shadow on receivers.
// T49 (no shader compiles during play): every shader variant is fixed at load and compiled before the first frame
// (warmShaders). Nothing that picks a variant changes afterwards: receivers receive for good, the sun's shadows stay on,
// the map's render list is never empty. Graphics Low only parks the shadow map far away (every lookup says "lit", the
// map is not redrawn) and turns the dapple off by a uniform, so High <-> Low never compiles anything.
export const SHADOW = { mapSize: 1024, size: 16, ahead: 3, casterRange: 13, receiverRange: 12, darkness: 0.6, back: 30, depth: 60, maxCasters: 40 };
export const HIDDEN_LAYER = 0x10000000; // shadow-only caster meshes: in no camera's layerMask (camera default 0x0fffffff)
const shadowCasters = new Set(), shadowReceivers = new Set();
const track = (set, mesh) => { if (!mesh || set.has(mesh)) return; set.add(mesh); mesh.onDisposeObservable.addOnce(() => set.delete(mesh)); };
export const shadowCaster = (mesh) => track(shadowCasters, mesh);
export const shadowReceiver = (mesh) => {
  if (!mesh) return;
  seeThrough(mesh.material); // the shadow / dapple code lives in the light plugin (already there on our materials)
  mesh.receiveShadows = true; // for good (T49): switching it per frame picked a new shader variant
  track(shadowReceivers, mesh);
};

// T45: shared state of the light effects (dappled leaf light, decor light shafts). on = Graphics High; x, z = Mikoy.
export const LIGHT_FX = { on: true, x: 0, z: 0 };
const fxTime = () => performance.now() / 1000;
// T47: main.js sets SEE_THROUGH each frame: c = camera, m = Mikoy's head, feetY.
export const SEE_THROUGH = { cx: 0, cy: 0, cz: 0, mx: 0, my: 0, mz: 0, feetY: 0, radius: 0.9 };

// The light plugin (T49: T44 NearShadow + T45 dapple + T47 SeeThrough in one, so a material has one plugin and one set
// of shader variants). It keeps the T47 class and plugin name (SeeThroughPlugin / "SeeThrough"), which
// tests/t48-no-clone.test.mjs looks for.
//  - See-through (all plugged materials, High and Low): whatever stands between the camera and Mikoy dithers away (a
//    fixed screen-space pattern, no flicker) by its distance to the camera->Mikoy segment; fragments below feet + 0.35
//    and everything beside or behind her stay. No raycasts.
//  - Near shadow + dapple (receivers only, i.e. where Babylon defines SHADOWS): the colour times the sun's own shadow
//    (aggShadow is the mean over all lights; only the sun casts, so its shadow is 1 - (1 - mean) * count), and two slow
//    sine waves of leaf light within ~12 m of Mikoy on top faces, scaled by dapple.w (0 on Low).
class SeeThroughPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, "SeeThrough", 210, { SEETHROUGH: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.SEETHROUGH = true; }
  getClassName() { return "SeeThroughPlugin"; }
  getUniforms() {
    return {
      ubo: [{ name: "seeA", size: 4, type: "vec4" }, { name: "seeB", size: 4, type: "vec4" }, { name: "dapple", size: 4, type: "vec4" }],
      fragment: "uniform vec4 seeA;uniform vec4 seeB;uniform vec4 dapple;",
    };
  }
  bindForSubMesh(ub) {
    const s = SEE_THROUGH;
    ub.updateFloat4("seeA", s.cx, s.cy, s.cz, s.feetY);
    ub.updateFloat4("seeB", s.mx, s.my, s.mz, s.radius);
    ub.updateFloat4("dapple", LIGHT_FX.x, LIGHT_FX.z, fxTime(), LIGHT_FX.on ? 1 : 0);
  }
  getCustomCode(shaderType) {
    return shaderType === "fragment" ? {
      CUSTOM_FRAGMENT_MAIN_BEGIN: [
        "#ifdef SEETHROUGH",
        "{vec3 sa=seeA.xyz;vec3 sd=seeB.xyz-sa;float sl=max(dot(sd,sd),0.0001);",
        "float st=dot(vPositionW-sa,sd)/sl;",
        "if(st>0.0&&st<0.95&&vPositionW.y>seeA.w+0.35){",
        "float dd=length(vPositionW-(sa+sd*st));",
        "float a=(1.0-smoothstep(seeB.w*0.5,seeB.w,dd))*(1.0-smoothstep(0.75,0.95,st))*0.92;",
        "if(a>fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584)))))discard;}}",
        "#endif",
      ].join("\n"),
      CUSTOM_FRAGMENT_BEFORE_FOG: [
        "#if defined(SEETHROUGH) && defined(SHADOWS)",
        "color.rgb*=clamp(1.0-(1.0-aggShadow)*numLights,0.0,1.0);",
        "if(dapple.w>0.0){vec2 q=vPositionW.xz;float t=dapple.z;",
        "float v=sin(q.x*0.9+t*0.12+1.5*sin(q.y*0.6-t*0.07))*sin(q.y*1.0-t*0.1+1.5*sin(q.x*0.7+t*0.05));",
        "float l=smoothstep(-0.1,0.55,v);",
        "float f=(1.0-smoothstep(6.0,12.0,length(q-dapple.xy)))*smoothstep(0.5,0.9,normalW.y)*dapple.w;",
        "color.rgb*=mix(1.0,mix(0.78,1.05,l),f);}",
        "#endif",
      ].join("\n"),
    } : null;
  }
}
const seePlugged = new WeakSet();
// Puts the light plugin on a material (once). Our material factories call it when they make a material (flat,
// textured, decor); chunks.js calls it for the edging / bridge materials before their first chunk mesh is drawn.
// No window = Node tests (no shaders there). Never clone a plugged material: the plugin class is not registered with
// Babylon, so clone() throws (T48).
export function seeThrough(m) {
  if (typeof window === "undefined" || !m || seePlugged.has(m) || !(m instanceof StandardMaterial)) return;
  seePlugged.add(m);
  new SeeThroughPlugin(m);
}

// createNearShadows(scene, sun, opts?) -> { update(x, y, z, fx, fz), setEnabled(on), enabled(), counts(), warmChecks(), generator }
// (x, y, z) = Mikoy's feet; (fx, fz) = camera forward on the ground (the map is shifted SHADOW.ahead metres that way,
// where the player looks). opts (settings.js shadowProfile): { mapSize, quality: "low" | "medium", maxCasters }.
export function createNearShadows(scene, sun, { mapSize = SHADOW.mapSize, quality = "medium", maxCasters = SHADOW.maxCasters } = {}) {
  const gen = new ShadowGenerator(mapSize, sun);
  gen.usePercentageCloserFiltering = true; // soft edges (falls back to Poisson sampling without WebGL2)
  gen.filteringQuality = quality === "low" ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
  gen.darkness = SHADOW.darkness;
  gen.bias = 0.0015;
  gen.normalBias = 0.02;
  gen.frustumEdgeFalloff = 0.3; // shadows fade out towards the edge of the map square (no hard cut-off line)
  gen.transparencyShadow = false;
  sun.autoUpdateExtends = false;
  sun.autoCalcShadowZBounds = false;
  sun.shadowFrustumSize = SHADOW.size;
  sun.shadowMinZ = 0;
  sun.shadowMaxZ = SHADOW.depth;
  sun.shadowEnabled = true; // never switched off again (that would change every receiver's shader)
  const map = gen.getShadowMap();
  // Babylon gives a receiver its shadow code only while the map's render list is not empty, and only re-checks that
  // when the mesh changes: a disabled, empty mesh keeps the list non-empty for good (it is never drawn).
  const keep = new Mesh("near-shadow-keep", scene);
  keep.isPickable = false;
  keep.setEnabled(false);
  map.renderList = [keep];
  let on = true, nCasters = 0, nReceivers = 0;
  const texel = SHADOW.size / mapSize;
  const near = [];

  // Bounding-box distance on the ground from (x, z) to a mesh (0 inside).
  const reach = (m, x, z) => {
    const b = m.getBoundingInfo().boundingBox;
    const dx = Math.max(b.minimumWorld.x - x, 0, x - b.maximumWorld.x), dz = Math.max(b.minimumWorld.z - z, 0, z - b.maximumWorld.z);
    return Math.hypot(dx, dz);
  };

  // Graphics Low: the sun's shadow camera sits 10 km back along the sun ray, so every receiver is beyond the map's
  // depth range and Babylon's shadow lookup returns "lit" at once (no texture reads); the light's direction (lighting)
  // is unchanged.
  function park() {
    sun.position.copyFrom(sun.direction.clone().normalize().scaleInPlace(-10000));
  }

  function update(x, y, z, fx = 0, fz = 0) {
    if (!on) return;
    LIGHT_FX.x = x; LIGHT_FX.z = z;
    const cx = x + fx * SHADOW.ahead, cz = z + fz * SHADOW.ahead;
    // Light position: back along the sun ray from the centre, snapped to whole shadow-map texels in the light's view
    // plane so the shadow edges do not shimmer as Mikoy moves.
    const d = sun.direction.clone().normalize();
    const right = Vector3.Cross(Vector3.Up(), d).normalize();
    const up = Vector3.Cross(d, right);
    const c = new Vector3(cx, y, cz);
    const r = Math.round(Vector3.Dot(c, right) / texel) * texel, u = Math.round(Vector3.Dot(c, up) / texel) * texel;
    const along = Vector3.Dot(c, d) - SHADOW.back;
    sun.position.copyFrom(right.scale(r).addInPlace(up.scale(u)).addInPlace(d.scale(along)));

    // Casters within range, the nearest maxCasters of them (list[0] is the keep-alive mesh).
    near.length = 0;
    for (const m of shadowCasters) {
      if (!m.isEnabled()) continue;
      const dist = reach(m, cx, cz);
      if (dist < SHADOW.casterRange) near.push({ m, dist });
    }
    if (near.length > maxCasters) near.sort((a, b) => a.dist - b.dist);
    const list = map.renderList;
    list.length = 1;
    for (let i = 0; i < near.length && i < maxCasters; i++) list.push(near[i].m);
    nCasters = list.length - 1;
    nReceivers = 0; // for ?stats: receivers whose box is near the map square
    for (const m of shadowReceivers) if (m.isEnabled() && reach(m, cx, cz) < SHADOW.receiverRange) nReceivers++;
  }

  function setEnabled(v) {
    on = !!v;
    LIGHT_FX.on = on;
    map.refreshRate = on ? 1 : 0; // 0 = RENDER_ONCE: on Low the map is drawn once (empty) and then never again
    if (!on) {
      map.renderList.length = 1;
      nCasters = nReceivers = 0;
      park();
    }
  }

  // One check per caster kind for warmShaders: true once the caster's shadow-map (depth) shader is compiled. Babylon
  // keeps that shader under the map's render pass id, so the check runs as if inside the map's pass.
  function warmChecks() {
    const checks = [], seen = new Set();
    const engine = scene.getEngine();
    for (const m of shadowCasters) {
      const src = m.sourceMesh || m; // instances (gems) are drawn through their source mesh, instanced
      const inst = src !== m;
      const key = src.uniqueId + (inst ? "i" : "");
      if (seen.has(key)) continue;
      seen.add(key);
      for (const flip of scalingVariants(src)) {
        for (const sm of src.subMeshes || []) {
          checks.push(() => withScaling(src, flip, () => {
            const pass = engine.currentRenderPassId;
            engine.currentRenderPassId = map.renderPassId;
            try { return gen.isReady(sm, inst, false); } finally { engine.currentRenderPassId = pass; }
          }));
        }
      }
    }
    return checks;
  }

  return { update, setEnabled, enabled: () => on, counts: () => ({ casters: nCasters, receivers: nReceivers, mapSize }), warmChecks, generator: gen };
}

// ---- Shader warm-up (T49) ----
// Meshes made only so warmShaders can compile their material's shader (e.g. decor light shafts that may not be built
// yet); warmShaders disposes them when it is done.
const warmSamples = new Set();
// Babylon picks another shader when a mesh's scaling turns non-uniform (squash and stretch of Mikoy, the enemies, the
// animals) or back. Meshes that can move get both variants compiled; frozen ones (chunks, decor) only their own.
const scalingVariants = (mesh) => (mesh.isWorldMatrixFrozen ? [false] : [false, true]);
function withScaling(mesh, flip, fn) {
  if (!flip) return fn();
  const was = mesh.nonUniformScaling;
  mesh._updateNonUniformScalingState(!was);
  try { return fn(); } finally { mesh._updateNonUniformScalingState(was); }
}
export const warmSample = (mesh) => { if (mesh) warmSamples.add(mesh); };

// Compiles, before play, the shader of every mesh in the scene (enabled or not, visible or not; instanced where it has
// instances), of `samples` (extra meshes, disposed afterwards) and of every shadow caster (shadows.warmChecks), so
// streaming chunks, actors coming into view, gems, shafts and bolts never compile during play. Babylon caches shaders
// by their defines, so later chunk meshes of the same kinds reuse them. Resolves with { checks, ms } (or after
// `timeout` ms at the latest; loading never hangs on it).
export function warmShaders(scene, { shadows = null, samples = [], timeout = 20000 } = {}) {
  const t0 = performance.now();
  const cam = scene.activeCamera, engine = scene.getEngine();
  const camMask = cam ? cam.layerMask : 0x0fffffff;
  const camPass = cam && cam.renderPassId !== undefined ? cam.renderPassId : engine.currentRenderPassId;
  const checks = [];
  for (const mesh of scene.meshes) {
    if (mesh.sourceMesh || mesh.isDisposed() || !mesh.subMeshes || !mesh.subMeshes.length || !mesh.getTotalIndices()) continue;
    if (!(mesh.layerMask & camMask)) continue; // shadow-only casters: never drawn by the camera
    if (!mesh.isWorldMatrixFrozen) mesh.computeWorldMatrix(true); // current scaling state
    const variants = mesh.instances && mesh.instances.length ? (mesh.isEnabled(false) ? [false, true] : [true]) : [false];
    for (const sm of mesh.subMeshes) {
      for (const inst of variants) {
        for (const flip of scalingVariants(mesh)) {
          checks.push(() => withScaling(mesh, flip, () => {
            const mat = sm.getMaterial();
            if (!mat) return true;
            const pass = engine.currentRenderPassId;
            engine.currentRenderPassId = camPass; // the camera's pass, where the frame will look for the shader
            try { return mat._storeEffectOnSubMeshes ? mat.isReadyForSubMesh(mesh, sm, inst) : mat.isReady(mesh, inst); }
            finally { engine.currentRenderPassId = pass; }
          }));
        }
      }
    }
  }
  // The hit tint of the enemies (mesh.renderOverlay) draws with Babylon's outline shader: compile it for the meshes
  // that move (actors) when that renderer is in the build.
  const outline = typeof scene.getOutlineRenderer === "function" ? scene.getOutlineRenderer() : null;
  if (outline) {
    for (const mesh of scene.meshes) {
      if (mesh.sourceMesh || mesh.isWorldMatrixFrozen || !mesh.material || !mesh.subMeshes || !mesh.getTotalIndices()) continue;
      if (!(mesh.layerMask & camMask)) continue;
      for (const sm of mesh.subMeshes) checks.push(() => outline.isReady(sm, false));
    }
  }
  if (shadows) checks.push(...shadows.warmChecks());
  const total = checks.length;
  return new Promise((resolve) => {
    const finish = () => {
      for (const m of samples) m.dispose();
      for (const m of warmSamples) m.dispose();
      warmSamples.clear();
      resolve({ checks: total, pending: checks.length, ms: Math.round(performance.now() - t0) });
    };
    const tick = () => {
      for (let i = checks.length - 1; i >= 0; i--) {
        let ok = true;
        try { ok = checks[i](); } catch (e) { ok = true; console.warn("[Super Koy] shader warm-up check failed", e); }
        if (ok) checks.splice(i, 1);
      }
      if (!checks.length || performance.now() - t0 > timeout) finish();
      else setTimeout(tick, 16);
    };
    tick();
  });
}

// ---- Natural path v2 look (T35): textured earth & grass trail, stone stepping stones / blocks, natural edging ----
// Materials are cached per scene (like flatMaterial), so every chunk's parts merge into one mesh per material.
function texMaterial(scene, key, make, tint) {
  const k = scene.uid + key + (tint || "");
  if (matCache.has(k)) return matCache.get(k);
  const img = make();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = key.startsWith("trail") ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const m = new StandardMaterial("m-" + key.slice(0, 5), scene);
  m.diffuseTexture = tex;
  m.diffuseColor = tint ? Color3.FromHexString(tint) : Color3.White();
  m.emissiveColor = new Color3(0.45, 0.45, 0.45); // the soft, flat look of flatMaterial (emissive is multiplied by the texture)
  m.specularColor = Color3.Black();
  seeThrough(m); // T49: the light plugin from the start
  matCache.set(k, m);
  return m;
}
export const trailMaterial = (scene, theme, tint) => texMaterial(scene, "trail" + JSON.stringify(theme.trail || null), () => buildTrailTexture(theme.trail), tint);
export const stoneMaterial = (scene, theme, tint) => texMaterial(scene, "stone" + JSON.stringify(theme.trail || null), () => buildStoneTexture(theme.trail), tint);

// Vertex-coloured, flat-shaded material for the path edging (colours and shading come from the vertices, as decor).
export function edgingMaterial(scene) {
  return vertexColorMaterial(scene, "edging");
}
function vertexColorMaterial(scene, name) {
  const k = scene.uid + name;
  if (matCache.has(k)) return matCache.get(k);
  const m = new StandardMaterial("m-" + name, scene);
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.72, 0.72, 0.72);
  m.specularColor = Color3.Black();
  matCache.set(k, m);
  return m;
}

// Mesh from plain arrays { positions, indices, uvs?, colors?, normals? } (normals computed when missing).
function meshFrom(scene, name, g, material, track) {
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.indices = g.indices;
  if (g.uvs) vd.uvs = g.uvs;
  if (g.colors) vd.colors = g.colors;
  let normals = g.normals;
  if (!normals) { normals = []; VertexData.ComputeNormals(g.positions, g.indices, normals); }
  vd.normals = normals;
  vd.applyToMesh(mesh);
  mesh.material = material;
  mesh.metadata = { track };
  if (!track) mesh.isPickable = false;
  mesh.computeWorldMatrix(true);
  return mesh;
}

// A ribbon part (chunks.js ribbonParts): the trail surface with its banks (track: rays hit it), plus the natural
// edging along its closed edges (not track: the camera does not pull in for a hedge). A bridge part has a plank
// deck and rope rails instead of the earth trail (track, so Mikoy's shadow lands on the planks).
// ctx.walkable = decor/edging.js createWalkTest(stage pieces); ctx.shade (optional, T43) = the decor's canopy shade
// (decor/index.js createDecor(...).shade), baked into the trail and edging vertex colours together with their AO.
// Returns an array of meshes (chunks.js merges them per material).
export function buildRibbonPart(scene, part, theme, index = 0, ctx = {}) {
  const out = [];
  const walkable = ctx.walkable || null, shade = ctx.shade || null;
  if (!part.bridge) {
    const g = trailGeometry(part, { walkable, shade });
    if (g.indices.length) out.push(meshFrom(scene, `piece${index}`, g, trailMaterial(scene, theme, part.color), true));
  }
  const e = edgingGeometry(part, { walkable, shade });
  if (e.p.length) {
    const indices = Array.from({ length: e.p.length / 3 }, (_, i) => i);
    const mat = part.bridge ? bridgeMaterial(scene) : edgingMaterial(scene);
    out.push(meshFrom(scene, `piece${index}e`, { positions: e.p, normals: e.n, colors: e.c, indices }, mat, !!part.bridge));
  }
  return out;
}
// Bridges use their own material (same settings as the edging) so their merged mesh stays apart from (non-track)
// edging. T48: built fresh, never cloned: by the time the first bridge chunk streams in, the edging material already
// carries the NearShadow / SeeThrough plugins, and StandardMaterial.clone() of a material with an unregistered plugin
// class throws inside the render loop, which stopped the whole game (frozen screen at the first gapRun / bridge).
function bridgeMaterial(scene) {
  return vertexColorMaterial(scene, "bridge");
}

// Builds one stage piece as a mesh: { type: "box" | "ramp" } grey-box pieces, and the v2 pieces (T35) "ribbonPart"
// (see buildRibbonPart; returns an array), "disc" (a stone stepping stone reaching down into the ravine) and "obox"
// (a turned stone block: stairs and their side walls).
// Rays (camera, shadow) pick only meshes with metadata.track.
export function buildPiece(scene, piece, theme, index = 0, ctx = {}) {
  const name = `piece${index}`;
  if (piece.type === "ribbonPart") return buildRibbonPart(scene, piece, theme, index, ctx);
  if (piece.type === "disc") return meshFrom(scene, name, stoneGeometry(piece), stoneMaterial(scene, theme, piece.color), true);
  if (piece.type === "obox") {
    const mesh = meshFrom(scene, name, blockGeometry(piece), stoneMaterial(scene, theme, piece.color), true);
    mesh.metadata.wall = !!piece.wall;
    return mesh;
  }
  let mesh;
  if (piece.type === "ramp") {
    const { from, to } = piece;
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan(dy / dx); // slope angle; the box is symmetric so the sign of dx is fine
    mesh = CreateBox(name, { width: len, height: piece.h, depth: piece.w }, scene);
    mesh.rotation.z = angle;
    const nx = -Math.sin(angle), ny = Math.cos(angle); // surface normal (up side)
    mesh.position.set(
      (from.x + to.x) / 2 - nx * piece.h / 2,
      (from.y + to.y) / 2 - ny * piece.h / 2,
      (from.z + to.z) / 2
    );
  } else {
    mesh = CreateBox(name, { width: piece.w, height: piece.h, depth: piece.d }, scene);
    mesh.position.set(piece.x, piece.y, piece.z);
  }
  mesh.material = flatMaterial(scene, piece.color || (piece.wall ? theme.wall : theme.ground));
  mesh.metadata = { track: true, wall: !!piece.wall };
  mesh.computeWorldMatrix(true); // so rays work before the first render
  return mesh;
}

// Checkpoint: a small stone pillar in the theme's checkpoint colour until the player passes it, then its lit colour.
// Visual only (no collision, not pickable). Returns { x, y, z, radius, lit, setLit(on), meshes }.
export function buildCheckpoint(scene, c, theme = THEMES.forest) {
  const unlit = flatMaterial(scene, theme.checkpoint);
  const lit = flatMaterial(scene, theme.checkpointLit);
  const pillar = CreateBox("cp-pillar", { width: 0.5, height: 1.6, depth: 0.5 }, scene);
  pillar.position.set(c.x, c.y + 0.8, c.z);
  const cap = CreateBox("cp-cap", { width: 0.75, height: 0.2, depth: 0.75 }, scene);
  cap.parent = pillar;
  cap.position.y = 0.9;
  // A small stone slab under the pillar, so it still stands on something when it sits just off the path.
  const base = CreateBox("cp-base", { width: 1.3, height: 1, depth: 1.3 }, scene);
  base.position.set(c.x, c.y - 0.5, c.z);
  base.material = flatMaterial(scene, theme.groundSide);
  const cp = { x: c.x, y: c.y, z: c.z, radius: c.radius ?? 3, lit: false, meshes: [pillar, cap, base] };
  // Moves the pillar `dist` metres from the checkpoint point along the unit direction (nx, nz), so it stands
  // beside the path instead of on it. The checkpoint point (x, z) used for the trigger does not move.
  cp.placeBeside = (nx, nz, dist = 2) => {
    pillar.position.x = c.x + nx * dist;
    pillar.position.z = c.z + nz * dist;
    base.position.x = pillar.position.x;
    base.position.z = pillar.position.z;
  };
  cp.setLit = (on) => {
    cp.lit = !!on;
    pillar.material = cap.material = on ? lit : unlit;
  };
  pillar.isPickable = cap.isPickable = base.isPickable = false;
  cp.setLit(false);
  return cp;
}

// Goal portal: a glowing ring (with a faint inner disc) standing on the goal point, facing along
// `goal.yaw` (radians around y; 0 = ring plane faces +z). Visual only; the touch check is in main.js.
export function buildGoal(scene, goal, theme = THEMES.forest) {
  const glow = new StandardMaterial("goal-glow", scene);
  glow.diffuseColor = Color3.Black();
  glow.emissiveColor = Color3.FromHexString(theme.portal);
  glow.specularColor = Color3.Black();
  const veil = new StandardMaterial("goal-veil", scene);
  veil.diffuseColor = Color3.Black();
  veil.emissiveColor = Color3.FromHexString(theme.portal);
  veil.specularColor = Color3.Black();
  veil.alpha = 0.3;
  veil.backFaceCulling = false;
  const root = new TransformNode("goal", scene);
  root.position.set(goal.x, goal.y + 1.3, goal.z);
  root.rotation.y = goal.yaw || 0;
  const ring = CreateTorus("goal-ring", { diameter: 2.4, thickness: 0.28, tessellation: 28 }, scene);
  ring.parent = root;
  ring.rotation.x = Math.PI / 2;
  ring.material = glow;
  const disc = CreateDisc("goal-disc", { radius: 1.1, tessellation: 28 }, scene);
  disc.parent = root;
  disc.material = veil;
  ring.isPickable = disc.isPickable = false;
  return { root, meshes: [ring, disc], materials: [glow, veil] };
}
