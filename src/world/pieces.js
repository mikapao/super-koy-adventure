import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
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
import { buildWoodTexture } from "./textures/wood.js";
import { buildFoliageTexture } from "./textures/foliage.js";
import { trailGeometry, stoneGeometry, blockGeometry } from "./decor/trail.js";
import { edgingGeometry, EDGING_COLORS } from "./decor/edging.js";
import { buildIceLane } from "./village/rockTex.js";
import { GATE } from "../logic/gate.js"; // T142b: the drawn gate fits its colliders
import { closestOnRail } from "../logic/rail.js"; // T142b: the checkpoint totem's spot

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
  // T143: what applyStageLight restores on a stage whose light block has no rim / shadow / natural keys
  LIGHT_DEFAULTS.set(scene.uid, { rimDir: { x: rim.direction.x, y: rim.direction.y, z: rim.direction.z }, rimColor: { r: rim.diffuse.r, g: rim.diffuse.g, b: rim.diffuse.b }, rimIntensity: rim.intensity });
  return l;
}

// ---- T143: ambient natural light (opt-in per stage file) ----
// A stage file may carry a "naturalLight" block next to its "light" block (the T42 light block of the Dessert Town files must stay equal to
// the dessert theme's: tests/dessert-spokes + dessert-s1..s4). main.js passes it here after applyTheme; every key is optional:
//   sunDir, sunColor, sunIntensity, sky, ground, hemiIntensity   the T42 keys again (they win over the light block): a warm key sun, the
//                           sky colour from above and the warm bounce from below of the hemispheric light;
//   rimDir: [x, y, z], rimColor, rimIntensity   the second directional light as a cool fill (default (0.2, -0.5, 1), white, 0.3);
//   selfLight: k            the self-light (emissive) of every material registered with naturalMaterial() is its own level x k (0 < k <= 1).
//                           Our flat look is mostly emissive, and the lighting sum is clamped at 1 before the vertex colour: with less
//                           self-light the sky / ground bounce and the sun show which way a face points (shapes read round, bump maps show);
//   shadow: { darkness, size, ahead, quality: "high" | "medium" | "low", decorCasters, bias, normalBias }   the near-shadow map's look
//                           (createNearShadows configure; the phone profile caps the quality and the decor casters);
//   dapple: false           no dappled leaf light on the receivers (a stage without trees; the forest's T45 effect).
// A stage without the block gets today's values back (the lights outlive a stage): the rim as buildLight made it unless its theme light
// sets one, self-light x 1, the T44 shadow numbers. Colours / intensities / uniforms only: no shader changes (but the shadow quality, which
// is set while the stage loads, before the shader warm-up).
const LIGHT_DEFAULTS = new Map(); // scene uid -> the rim light as buildLight made it
const naturalMats = new Map(); // material -> its own emissive (as made)
export const NATURAL = { selfLight: 1 };
/**
 * T143: registers a world material whose self-light a stage's naturalLight block may scale (selfLight). Applies the current level at once.
 * extra (0..1): a further factor under natural light only (a bump-mapped glossy glaze needs less self-light than the plain look for its
 * bumps to show; 1 = the same as every other material).
 */
export function naturalMaterial(m, extra = 1) {
  if (!m || naturalMats.has(m) || !m.emissiveColor) return m;
  naturalMats.set(m, new Color3(m.emissiveColor.r, m.emissiveColor.g, m.emissiveColor.b));
  if (extra !== 1) naturalExtra.set(m, extra);
  if (m.onDisposeObservable) m.onDisposeObservable.addOnce(() => naturalMats.delete(m));
  scaleEmissive(m);
  return m;
}
const naturalExtra = new WeakMap();
function scaleEmissive(m) {
  const e = naturalMats.get(m), k = NATURAL.selfLight * (NATURAL.selfLight < 1 && naturalExtra.has(m) ? naturalExtra.get(m) : 1);
  if (e) m.emissiveColor.set(e.r * k, e.g * k, e.b * k);
}
/** T143: a material's own (unscaled) self-light, or null (not registered). For pulses that set the emissive each frame. */
export const naturalBase = (m) => naturalMats.get(m) || null;
/** T143: the stage's natural light (after applyTheme): themeLight = the stage's merged light block, natural = its naturalLight block or null. */
export function applyStageLight(scene, themeLight = null, natural = null, shadows = null) {
  const T = themeLight || {}, N = natural || {}, d = LIGHT_DEFAULTS.get(scene.uid);
  const sun = scene.getLightByName("sun"), rim = scene.getLightByName("rim"), sky = scene.getLightByName("sky");
  if (sun) {
    if (Array.isArray(N.sunDir)) sun.direction = new Vector3(...N.sunDir).normalize();
    if (N.sunColor) sun.diffuse = Color3.FromHexString(N.sunColor);
    if (typeof N.sunIntensity === "number") sun.intensity = N.sunIntensity;
  }
  if (sky) {
    if (N.sky) sky.diffuse = Color3.FromHexString(N.sky);
    if (N.ground) sky.groundColor = Color3.FromHexString(N.ground);
    if (typeof N.hemiIntensity === "number") sky.intensity = N.hemiIntensity;
  }
  if (rim && d) {
    const dir = Array.isArray(N.rimDir) ? N.rimDir : null;
    rim.direction = dir ? new Vector3(...dir).normalize() : new Vector3(d.rimDir.x, d.rimDir.y, d.rimDir.z);
    const c = N.rimColor || T.rimColor;
    rim.diffuse = c ? Color3.FromHexString(c) : new Color3(d.rimColor.r, d.rimColor.g, d.rimColor.b);
    rim.intensity = typeof N.rimIntensity === "number" ? N.rimIntensity : typeof T.rimIntensity === "number" ? T.rimIntensity : d.rimIntensity;
  }
  if (N.dapple === false) LIGHT_FX.dapple = false; // (no leaf light without trees; main.js set it from the stage file just before)
  LIGHT_FX.face = natural ? 1 : 0; // the shadow follows the face's turn to the sun (see LIGHT_FX)
  if (sun) { const d = sun.direction, l = Math.hypot(d.x, d.y, d.z) || 1; LIGHT_FX.sun = [d.x / l, d.y / l, d.z / l]; }
  NATURAL.selfLight = typeof N.selfLight === "number" && N.selfLight > 0 ? Math.min(1, N.selfLight) : 1;
  for (const m of naturalMats.keys()) scaleEmissive(m);
  if (shadows && shadows.configure) shadows.configure(N.shadow || null);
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
// T143: decor casters (a look's props near the path, merged per area; usually shadow-only meshes on HIDDEN_LAYER). They fill the map after
// the regular casters, up to the stage's own cap (shadow.decorCasters; 0 = none: stages that do not opt in never draw them).
const decorCasters = new Set();
export const shadowDecorCaster = (mesh) => track(decorCasters, mesh);
export const shadowReceiver = (mesh) => {
  if (!mesh) return;
  seeThrough(mesh.material); // the shadow / dapple code lives in the light plugin (already there on our materials)
  mesh.receiveShadows = true; // for good (T49): switching it per frame picked a new shader variant
  track(shadowReceivers, mesh);
};

// T45: shared state of the light effects (dappled leaf light, decor light shafts). on = Graphics High; x, z = Mikoy.
export const LIGHT_FX = { on: true, dapple: true, x: 0, z: 0, face: 0, sun: [0, -1, 0] }; // T108 pass 2: dapple false = no leaf-light blotches (the snow stage)
// T143: face = 1 (a stage with a naturalLight block): the near shadow darkens a receiver only as much as the face looks toward the sun
// (sun = the sun's direction). A face turned away already misses the sun's light; the T44 multiply darkened it twice (grey, muddy backs).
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
//  - Wood map (T53, only where seeThrough(m, woodTexture) asked for it, i.e. the decor material): a second sampler. Decor
//    vertices that are wood carry uv.v + 1000 (decor/models.js WOOD_FLAG); there the wood texture replaces the diffuse
//    (forest-floor) sample, so trunks, branches and stumps share the floor's mesh and draw call. Other vertices are unchanged.
//  - Leaf map (T54, seeThrough(m, wood, leafTexture)): a third sampler, the shared foliage texture. Vertices of tree canopies
//    and hedges carry uv.v + 2000 (textures/foliage.js FOLIAGE_FLAG); there the leaf sample replaces the diffuse one.
class SeeThroughPlugin extends MaterialPluginBase {
  constructor(material, wood = null, leaf = null) {
    super(material, "SeeThrough", 210, { SEETHROUGH: false, WOODMAP: false, LEAFMAP: false });
    this._wood = wood; this._leaf = leaf;
    this._enable(true);
  }
  prepareDefines(defines) { defines.SEETHROUGH = true; defines.WOODMAP = !!this._wood; defines.LEAFMAP = !!this._leaf; }
  getSamplers(samplers) { if (this._wood) samplers.push("woodSampler"); if (this._leaf) samplers.push("leafSampler"); }
  isReadyForSubMesh() { return (!this._wood || this._wood.isReady()) && (!this._leaf || this._leaf.isReady()); }
  getClassName() { return "SeeThroughPlugin"; }
  getUniforms() {
    return {
      ubo: [{ name: "seeA", size: 4, type: "vec4" }, { name: "seeB", size: 4, type: "vec4" }, { name: "dapple", size: 4, type: "vec4" }, { name: "sunFace", size: 4, type: "vec4" }],
      fragment: "uniform vec4 seeA;uniform vec4 seeB;uniform vec4 dapple;uniform vec4 sunFace;",
    };
  }
  bindForSubMesh(ub) {
    const s = SEE_THROUGH;
    ub.updateFloat4("seeA", s.cx, s.cy, s.cz, s.feetY);
    ub.updateFloat4("seeB", s.mx, s.my, s.mz, s.radius);
    ub.updateFloat4("dapple", LIGHT_FX.x, LIGHT_FX.z, fxTime(), LIGHT_FX.on && LIGHT_FX.dapple ? 1 : 0);
    ub.updateFloat4("sunFace", LIGHT_FX.sun[0], LIGHT_FX.sun[1], LIGHT_FX.sun[2], LIGHT_FX.face); // T143
    if (this._wood) ub.setTexture("woodSampler", this._wood);
    if (this._leaf) ub.setTexture("leafSampler", this._leaf);
  }
  getCustomCode(shaderType) {
    return shaderType === "fragment" ? {
      CUSTOM_FRAGMENT_DEFINITIONS: ["#ifdef WOODMAP", "uniform sampler2D woodSampler;", "#endif", "#ifdef LEAFMAP", "uniform sampler2D leafSampler;", "#endif"].join("\n"),
      CUSTOM_FRAGMENT_UPDATE_ALPHA: [
        "#ifdef WOODMAP",
        "{float wf=step(500.,vDiffuseUV.y)*(1.0-step(1500.,vDiffuseUV.y));",
        "vec3 wc=texture2D(woodSampler,vDiffuseUV-vec2(0.,1000.)*wf).rgb;",
        "baseColor.rgb=mix(baseColor.rgb,wc,wf);}",
        "#endif",
        "#ifdef LEAFMAP",
        "{float lf=step(1500.,vDiffuseUV.y);",
        "vec3 lc=texture2D(leafSampler,vDiffuseUV-vec2(0.,2000.)*lf).rgb;",
        "baseColor.rgb=mix(baseColor.rgb,lc,lf);}",
        "#endif",
      ].join("\n"),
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
        "{float sh=clamp(1.0-(1.0-aggShadow)*numLights,0.0,1.0);",
        "float fl=clamp(dot(normalW,-sunFace.xyz)*3.0,0.0,1.0);", // T143: how much the face looks toward the sun (sunFace.w = 0: the T44 multiply)
        "color.rgb*=mix(1.0,sh,mix(1.0,fl,sunFace.w));}",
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
const leafFor = new WeakMap(); // edging / bridge material -> its foliage texture (T54): they are plugged later, by chunks.js
export function seeThrough(m, wood = null, leaf = null) {
  if (typeof window === "undefined" || !m || seePlugged.has(m) || !(m instanceof StandardMaterial)) return;
  seePlugged.add(m);
  new SeeThroughPlugin(m, wood, leaf || leafFor.get(m) || null);
}

// ---- The shared wood texture (T53) ----
// ONE texture per scene (textures/wood.js, 128 x 64, grain along u) for rolling logs, tree trunks, stumps, edging logs, the
// raft and the bridge planks. Returns { tex, mean } (mean 0..1: meshes divide their tint by it). Never cloned or re-made.
const woodCache = new Map();
export function woodTexture(scene) {
  if (woodCache.has(scene.uid)) return woodCache.get(scene.uid);
  const img = buildWoodTexture();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const out = { tex, mean: img.mean };
  woodCache.set(scene.uid, out);
  return out;
}

// ---- The shared foliage texture (T54) ----
// ONE texture per scene (textures/foliage.js, 64 x 64, chunky leaves) for tree canopies and hedges; the leaf sampler of the
// light plugin. Returns { tex, mean } (mean 0..1: meshes divide their tint by it). Never cloned or re-made.
const leafCache = new Map();
export function foliageTexture(scene) {
  if (leafCache.has(scene.uid)) return leafCache.get(scene.uid);
  const img = buildFoliageTexture();
  // magnified: hard pixels (chunky); minified: trilinear
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.NEAREST_LINEAR_MIPLINEAR);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  const out = { tex, mean: img.mean };
  leafCache.set(scene.uid, out);
  return out;
}

// createNearShadows(scene, sun, opts?) -> { update(x, y, z, fx, fz), setEnabled(on), enabled(), counts(), warmChecks(), configure(o), generator }
// (x, y, z) = Mikoy's feet; (fx, fz) = camera forward on the ground (the map is shifted SHADOW.ahead metres that way,
// where the player looks). opts (settings.js shadowProfile): { mapSize, quality: "low" | "medium", maxCasters }; T143: + natural
// (settings.js naturalShadowProfile: { quality, decorCasters }, the most a stage's light block may ask for on this device).
// T143 configure(o): a stage light block's `shadow` entry (null = the T44 defaults): darkness, size (the map square, m), ahead, bias,
// normalBias, quality ("high" | "medium" | "low", capped by opts.natural.quality), decorCasters (capped by opts.natural.decorCasters).
// It runs while a stage loads, before the shader warm-up: a new filter quality picks new receiver shaders there, never during play.
const QUALITY_RANK = { low: 0, medium: 1, high: 2 };
const qualityOf = (q) => (q === "low" ? ShadowGenerator.QUALITY_LOW : q === "high" ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM);
export function createNearShadows(scene, sun, { mapSize = SHADOW.mapSize, quality = "medium", maxCasters = SHADOW.maxCasters, natural = null } = {}) {
  const gen = new ShadowGenerator(mapSize, sun);
  gen.usePercentageCloserFiltering = true; // soft edges (falls back to Poisson sampling without WebGL2)
  gen.filteringQuality = qualityOf(quality);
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
  let on = true, nCasters = 0, nReceivers = 0, nDecor = 0;
  // T143: the numbers this stage uses (configure); the T44 ones unless a stage light block asks for others
  const S = { size: SHADOW.size, ahead: SHADOW.ahead, decor: 0 };
  let texel = S.size / mapSize;
  const near = [], nearDecor = [];
  const cap = natural || { quality, decorCasters: 0 };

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
    const cx = x + fx * S.ahead, cz = z + fz * S.ahead;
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
    // T143: then the stage's decor casters (the nearest S.decor of them that reach into the map square)
    nDecor = 0;
    if (S.decor > 0) {
      nearDecor.length = 0;
      const range = S.size * 0.75;
      for (const m of decorCasters) {
        if (!m.isEnabled(false)) continue;
        const dist = reach(m, cx, cz);
        if (dist < range) nearDecor.push({ m, dist });
      }
      if (nearDecor.length > S.decor) nearDecor.sort((a, b) => a.dist - b.dist);
      for (let i = 0; i < nearDecor.length && i < S.decor; i++) { list.push(nearDecor[i].m); nDecor++; }
    }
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
      nCasters = nReceivers = nDecor = 0;
      park();
    }
  }

  // T143: a stage's shadow look (its light block's `shadow` entry; null = the T44 defaults), capped by the device's natural profile
  function configure(o = null) {
    const q = o && o.quality && QUALITY_RANK[o.quality] !== undefined ? (QUALITY_RANK[o.quality] > QUALITY_RANK[cap.quality] ? cap.quality : o.quality) : quality;
    if (gen.filteringQuality !== qualityOf(q)) gen.filteringQuality = qualityOf(q);
    gen.darkness = o && typeof o.darkness === "number" ? Math.max(0, Math.min(1, o.darkness)) : SHADOW.darkness;
    gen.bias = o && typeof o.bias === "number" ? o.bias : 0.0015;
    gen.normalBias = o && typeof o.normalBias === "number" ? o.normalBias : 0.02;
    S.size = o && o.size > 0 ? o.size : SHADOW.size;
    S.ahead = o && typeof o.ahead === "number" ? o.ahead : SHADOW.ahead;
    S.decor = o && o.decorCasters > 0 ? Math.min(o.decorCasters | 0, cap.decorCasters | 0) : 0;
    sun.shadowFrustumSize = S.size;
    texel = S.size / mapSize;
    if (!on) park();
  }

  // One check per caster kind for warmShaders: true once the caster's shadow-map (depth) shader is compiled. Babylon
  // keeps that shader under the map's render pass id, so the check runs as if inside the map's pass.
  function warmChecks() {
    const checks = [], seen = new Set();
    const engine = scene.getEngine();
    for (const m of [...shadowCasters, ...decorCasters]) {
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

  return { update, setEnabled, enabled: () => on, counts: () => ({ casters: nCasters, decor: nDecor, receivers: nReceivers, mapSize }), warmChecks, configure, generator: gen };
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

// T109: the slippery ice lane (ribbons with surface "ice"): the painted ice texture on the trail UVs, a cool specular sheen (the stage lights it
// through the sun's specular, see decorSnow.js), pulled a little toward the camera (zOffset) so where an ice ribbon overlaps its snow
// neighbour (the assembler's 1 m join overlap) the ice wins. ONE shared material per scene, light plugin at creation; decorSnow.js warms it.
export function iceMaterial(scene) {
  const k = scene.uid + "ice-lane";
  if (matCache.has(k)) return matCache.get(k);
  const img = buildIceLane();
  const tex = RawTexture.CreateRGBATexture(img.data, img.w, img.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.WRAP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
  const m = new StandardMaterial("matIceLane", scene);
  m.diffuseTexture = tex;
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.44, 0.46, 0.5);
  m.specularColor = new Color3(0.9, 0.95, 1);
  m.specularPower = 24;
  m.zOffset = -2;
  seeThrough(m);
  matCache.set(k, m);
  return m;
}

// Vertex-coloured, flat-shaded material for the path edging (colours and shading come from the vertices, as decor).
// T53: they carry the shared wood texture too (logs, stumps, planks); everything else on them points at the texture's flat
// mean block (decor/edging.js), and buildRibbonPart divides the vertex colours by the mean, so colours stay as designed.
export function edgingMaterial(scene) {
  return vertexColorMaterial(scene, "edging");
}
function vertexColorMaterial(scene, name) {
  const k = scene.uid + name;
  if (matCache.has(k)) return matCache.get(k);
  const m = new StandardMaterial("m-" + name, scene);
  m.diffuseTexture = woodTexture(scene).tex;
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.72, 0.72, 0.72);
  m.specularColor = Color3.Black();
  leafFor.set(m, foliageTexture(scene).tex); // T54: hedges lie on the foliage texture: chunks.js's seeThrough(m) adds the leaf sampler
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
    const g = trailGeometry(part, { walkable, shade, softEnds: !!(theme && theme.noEdging) }); // T118: the snow theme (the only one with noEdging) draws its open ends as broken rock lips (decorSnowPlan.js), not the flat end face
    const ice = !!(part.rb && part.rb.def && part.rb.def.surface === "ice"); // T109: slippery ice lane
    if (g.indices.length) out.push(meshFrom(scene, `piece${index}`, g, ice ? iceMaterial(scene) : trailMaterial(scene, theme, part.color), true));
  }
  const saved = theme && theme.edging ? { ...EDGING_COLORS } : null; // T108: a theme may swap the edging palette while this part is built (synchronous)
  if (saved) Object.assign(EDGING_COLORS, theme.edging);
  let e = { p: [] };
  if (!(theme && theme.noEdging && !part.bridge)) { // T108 pass 2: the snow theme has no hedge / log edging (decorSnowPlan draws snow banks and edge stones); bridges keep their rails
    try { e = edgingGeometry(part, { walkable, shade }); } finally { if (saved) Object.assign(EDGING_COLORS, saved); }
  }
  if (e.p.length) {
    const indices = Array.from({ length: e.p.length / 3 }, (_, i) => i);
    const mat = part.bridge ? bridgeMaterial(scene) : edgingMaterial(scene);
    const wm = woodTexture(scene).mean, lm = foliageTexture(scene).mean, colors = e.c.slice();
    for (let i = 0; i < colors.length; i += 4) { // T54: hedge vertices (uv.v > 1500) are divided by the foliage mean, the rest by the wood mean
      const mean = e.uv[(i / 4) * 2 + 1] > 1500 ? lm : wm;
      colors[i] /= mean[0]; colors[i + 1] /= mean[1]; colors[i + 2] /= mean[2];
    }
    out.push(meshFrom(scene, `piece${index}e`, { positions: e.p, normals: e.n, colors, uvs: e.uv, indices }, mat, !!part.bridge));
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
  if (piece.type === "disc") return meshFrom(scene, name, stoneGeometry(piece, undefined, !!(theme && theme.noEdging)), stoneMaterial(scene, theme, piece.color), true);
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

// ---- Checkpoint: crystal totem (T52) ----
// Our own low-poly stone totem: a stepped base (sunk 1 m, so it still stands on something just off the path), a carved
// middle (core with four corner posts, so the panels read as recessed), a flaring cup on top, faint carved runes
// (zigzag band on the base, small glyphs on the step, chevrons on the panels, a frame on each cup face) and a crystal
// floating above the cup that slowly turns and bobs. Inactive: pale blue crystal, dull dark runes. Active (passed): the
// crystal glows bright blue and the runes glow softly, after one gentle swell (CP_LOOK.pulse seconds, no flashing).
// Three meshes per checkpoint (stone, runes, crystal; ~0.45k triangles). Materials: the stone one is shared per scene;
// runes and crystal get their own per checkpoint (same shader defines, so one compiled shader each) and only their
// colours change at play time, never their defines: nothing compiles when a checkpoint lights up (T49).
// Visual only (no collision, not pickable). Returns { x, y, z, radius, lit, setLit(on), placeBeside(nx, nz, dist), meshes }.
const CP_LOOK = {
  stone: [0.5, 0.48, 0.57], // cool lavender grey
  runeOff: ["#353d52", "#1c2538"], // [diffuse, emissive]: dark carved grooves
  runeOn: ["#3a4a66", "#58c4f4"], // soft blue glow
  crystalOff: ["#000000", "#9cc4e4"], // pale blue (the crystal is unlit: emissive only, facets from vertex colours)
  crystalOn: ["#000000", "#6fe8ff"], // bright blue
  crystalY: 2.52, bob: 0.07, spin: 0.6, pulse: 1.4, swell: 0.22,
};

// Adds a flat polygon (3 or 4 points, in order around it) facing the side of `hint`, with one normal and colour.
function cpFace(g, pts, hint, col) {
  const [A, B, C] = pts;
  const u = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], v = [C[0] - B[0], C[1] - B[1], C[2] - B[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const flip = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0;
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  n = n.map((k) => (flip ? -k : k) / len);
  const b = g.positions.length / 3;
  for (const p of pts) {
    g.positions.push(p[0], p[1], p[2]);
    g.normals.push(n[0], n[1], n[2]);
    if (g.colors) g.colors.push(col[0], col[1], col[2], 1);
  }
  const tri = (a, c, d) => (flip ? g.indices.push(b + a, b + d, b + c) : g.indices.push(b + a, b + c, b + d));
  tri(0, 1, 2);
  if (pts.length === 4) tri(0, 2, 3);
}
// Side k (0..3) of a square frustum: outward direction and the direction to its right.
const cpSide = (k) => { const a = k * Math.PI / 2; return { out: [Math.sin(a), 0, Math.cos(a)], right: [Math.cos(a), 0, -Math.sin(a)] }; };
// A point on side k of the layer { y0, y1, h0, h1 } (half widths at the bottom / top): s in -1..1 across, at height y,
// pushed `lift` metres out of the face.
function cpOnSide(L, k, s, y, lift = 0) {
  const { out, right } = cpSide(k);
  const h = L.h0 + (L.h1 - L.h0) * ((y - L.y0) / (L.y1 - L.y0));
  const cx = L.cx || 0, cz = L.cz || 0;
  return [cx + out[0] * (h + lift) + right[0] * s * h, y, cz + out[2] * (h + lift) + right[2] * s * h];
}
const cpShade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
// A square frustum layer: four sides (each a little differently shaded, baked into the vertex colours) and a top.
function cpLayer(g, L, col, { top = true } = {}) {
  const sides = [1, 0.9, 0.82, 0.94];
  for (let k = 0; k < 4; k++) {
    const pts = [cpOnSide(L, k, -1, L.y0), cpOnSide(L, k, 1, L.y0), cpOnSide(L, k, 1, L.y1), cpOnSide(L, k, -1, L.y1)];
    cpFace(g, pts, cpSide(k).out, cpShade(col, sides[k] * (0.97 + 0.06 * ((k * 7 + Math.round(L.y1 * 10)) % 3) / 2)));
  }
  if (top) {
    const cx = L.cx || 0, cz = L.cz || 0, h = L.h1;
    cpFace(g, [[cx - h, L.y1, cz - h], [cx + h, L.y1, cz - h], [cx + h, L.y1, cz + h], [cx - h, L.y1, cz + h]], [0, 1, 0], cpShade(col, 1.12));
  }
}
// A rune stroke from A to B (on a face with outward normal n), w metres wide, ends extended so joints overlap.
function cpStroke(g, A, B, n, w = 0.026) {
  let d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  d = d.map((k) => k / len);
  let p = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
  const pl = Math.hypot(p[0], p[1], p[2]) || 1;
  p = p.map((k) => k * w / 2 / pl);
  const e = d.map((k) => k * w / 2);
  const a = [A[0] - e[0], A[1] - e[1], A[2] - e[2]], b = [B[0] + e[0], B[1] + e[1], B[2] + e[2]];
  cpFace(g, [[a[0] - p[0], a[1] - p[1], a[2] - p[2]], [b[0] - p[0], b[1] - p[1], b[2] - p[2]],
    [b[0] + p[0], b[1] + p[1], b[2] + p[2]], [a[0] + p[0], a[1] + p[1], a[2] + p[2]]], n);
}

// Local geometry of the totem (feet at y = 0, centred on x = z = 0): { stone, runes, crystal } as plain arrays.
export function totemGeometry() {
  const stone = { positions: [], normals: [], colors: [], indices: [] };
  const runes = { positions: [], normals: [], indices: [] };
  const crystal = { positions: [], normals: [], colors: [], indices: [] };
  const S = CP_LOOK.stone, dark = cpShade(S, 0.86), light = cpShade(S, 1.1);
  const base = { y0: -1, y1: 0.34, h0: 0.7, h1: 0.66 };
  const step = { y0: 0.4, y1: 0.7, h0: 0.5, h1: 0.45 };
  const core = { y0: 0.76, y1: 1.44, h0: 0.2, h1: 0.18 };
  const cup = { y0: 1.52, y1: 1.88, h0: 0.3, h1: 0.46 };
  cpLayer(stone, base, dark);
  cpLayer(stone, { y0: 0.34, y1: 0.4, h0: 0.66, h1: 0.56 }, dark); // chamfer
  cpLayer(stone, step, S);
  cpLayer(stone, { y0: 0.7, y1: 0.76, h0: 0.45, h1: 0.36 }, S); // chamfer
  cpLayer(stone, core, cpShade(S, 0.8), { top: false });
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    cpLayer(stone, { y0: 0.76, y1: 1.44, h0: 0.07, h1: 0.065, cx: cx * 0.2, cz: cz * 0.2 }, light, { top: false });
  }
  cpLayer(stone, { y0: 1.44, y1: 1.52, h0: 0.3, h1: 0.3 }, S, { top: false }); // collar
  cpLayer(stone, cup, S, { top: false });
  // Cup rim (a square ring), inner walls and floor.
  const ri = 0.37, fy = 1.78, fh = 0.33;
  for (let k = 0; k < 4; k++) {
    const P = (s, h, y) => { const { out, right } = cpSide(k); return [out[0] * h + right[0] * s * h, y, out[2] * h + right[2] * s * h]; };
    cpFace(stone, [P(-1, ri, cup.y1), P(1, ri, cup.y1), P(1, cup.h1, cup.y1), P(-1, cup.h1, cup.y1)], [0, 1, 0], cpShade(S, 1.14));
    const inward = cpSide(k).out.map((v) => -v);
    cpFace(stone, [P(-1, fh, fy), P(1, fh, fy), P(1, ri, cup.y1), P(-1, ri, cup.y1)], inward, cpShade(S, 0.7));
  }
  cpFace(stone, [[-fh, fy, -fh], [fh, fy, -fh], [fh, fy, fh], [-fh, fy, fh]], [0, 1, 0], cpShade(S, 0.62));

  // Runes (faint carved lines; their own mesh so they can glow).
  const lift = 0.012;
  for (let k = 0; k < 4; k++) {
    const { out } = cpSide(k);
    const on = (L, s, y) => cpOnSide(L, k, s, y, lift);
    // Base: a zigzag band.
    const zy0 = 0.1, zy1 = 0.26, n = 7;
    for (let i = 0; i < n; i++) {
      const s0 = -0.82 + (1.64 * i) / n, s1 = -0.82 + (1.64 * (i + 1)) / n;
      cpStroke(runes, on(base, s0, i % 2 ? zy1 : zy0), on(base, s1, i % 2 ? zy0 : zy1), out);
    }
    // Step: four small glyphs (a V, a bar with a dot, a little square, a hook), turned per side.
    const gy = 0.49, gh = 0.13;
    for (let j = 0; j < 4; j++) {
      const s = -0.6 + j * 0.4, w = 0.12, kind = (j + k) % 4;
      const P = (ds, dy) => on(step, s + ds / step.h1, gy + dy);
      if (kind === 0) { cpStroke(runes, P(-w / 2, gh), P(0, 0), out, 0.02); cpStroke(runes, P(0, 0), P(w / 2, gh), out, 0.02); }
      else if (kind === 1) { cpStroke(runes, P(-w / 4, 0), P(-w / 4, gh), out, 0.02); cpStroke(runes, P(w / 4, gh * 0.4), P(w / 4, gh * 0.6), out, 0.02); }
      else if (kind === 2) {
        cpStroke(runes, P(-w / 2, 0), P(w / 2, 0), out, 0.02); cpStroke(runes, P(w / 2, 0), P(w / 2, gh), out, 0.02);
        cpStroke(runes, P(w / 2, gh), P(-w / 2, gh), out, 0.02); cpStroke(runes, P(-w / 2, gh), P(-w / 2, 0), out, 0.02);
      } else { cpStroke(runes, P(-w / 2, gh), P(w / 2, gh), out, 0.02); cpStroke(runes, P(w / 2, gh), P(w / 2, 0), out, 0.02); cpStroke(runes, P(w / 2, 0), P(0, 0), out, 0.02); }
    }
    // Carved middle: three chevrons down the recessed panel.
    for (let j = 0; j < 3; j++) {
      const y = 0.98 + j * 0.16;
      cpStroke(runes, on(core, -0.45, y + 0.06), on(core, 0, y), out, 0.022);
      cpStroke(runes, on(core, 0, y), on(core, 0.45, y + 0.06), out, 0.022);
    }
    // Cup: a frame with a short inner mark.
    const c0 = 1.6, c1 = 1.8, P = (s, y) => on(cup, s, y);
    cpStroke(runes, P(-0.55, c0), P(0.55, c0), out, 0.022); cpStroke(runes, P(0.55, c0), P(0.55, c1), out, 0.022);
    cpStroke(runes, P(0.55, c1), P(-0.55, c1), out, 0.022); cpStroke(runes, P(-0.55, c1), P(-0.55, c0), out, 0.022);
    cpStroke(runes, P(-0.22, (c0 + c1) / 2), P(0.22, (c0 + c1) / 2), out, 0.022);
  }
  // A small rune diamond on the cup floor, under the crystal.
  const fd = 0.15, up = [0, 1, 0], ry = fy + 0.008;
  const dia = [[0, ry, -fd], [fd, ry, 0], [0, ry, fd], [-fd, ry, 0]];
  for (let i = 0; i < 4; i++) cpStroke(runes, dia[i], dia[(i + 1) % 4], up, 0.024);

  // Crystal: a six-sided cut gem (short prism between two points), a little irregular, centred on y = 0.
  const ring = (y, r, j) => { const a = (j * Math.PI) / 3 + 0.12 * Math.sin(j * 2.3); const rr = r * (1 + 0.07 * Math.sin(j * 1.7)); return [Math.sin(a) * rr, y, Math.cos(a) * rr]; };
  const top = [0, 0.62, 0], bot = [0, -0.5, 0];
  const facet = (j) => [1, 0.84, 0.93, 0.78, 0.96, 0.86][j % 6];
  for (let j = 0; j < 6; j++) {
    const a0 = ring(-0.08, 0.25, j), a1 = ring(-0.08, 0.25, j + 1), b0 = ring(0.2, 0.235, j), b1 = ring(0.2, 0.235, j + 1);
    const mid = [(a0[0] + a1[0]) / 2, 0, (a0[2] + a1[2]) / 2];
    const c = (f) => [f, f, f];
    cpFace(crystal, [a0, a1, b1, b0], mid, c(facet(j)));
    cpFace(crystal, [b0, b1, top], [mid[0], 0.6, mid[2]], c(facet(j + 2) * 1.05));
    cpFace(crystal, [a0, bot, a1], [mid[0], -0.6, mid[2]], c(facet(j + 4) * 0.9));
  }
  return { stone, runes, crystal };
}

function cpMaterial(scene, name, [diffuse, emissive]) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(diffuse);
  m.emissiveColor = Color3.FromHexString(emissive);
  m.specularColor = Color3.Black();
  seeThrough(m); // T49: the light plugin from the start
  return m;
}
function cpStoneMaterial(scene) {
  const k = scene.uid + "cp-stone";
  if (matCache.has(k)) return matCache.get(k);
  const m = new StandardMaterial("m-cp-stone", scene);
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(0.5, 0.5, 0.5); // the soft, flat look (multiplied by the vertex colours)
  m.specularColor = Color3.Black();
  seeThrough(m);
  matCache.set(k, m);
  return m;
}

// T142b: where a checkpoint's totem stands and its collider. The totem stands TOTEM_DIST m beside the checkpoint point (on the side the point
// leans to off the rail, left of the rail when it is on the centre line: the old main.js rule), turned to face the path. It is solid now: a
// turned box round the stone (its widest part, the base, is 0.7 m from the middle at its buried foot, 0.67 m at the ground), from its buried
// foot up to the cup's rim, so she walks round it instead of through it (it stood on paths wider than 4 m with no collider).
//   totemSpot(c, rail) -> { x, y, z, nx, nz, yaw }   rail = [[x, y, z], ...] (logic/rail.js points); c = the checkpoint { x, y, z }
//   totemPiece(spot) -> an obox collision piece (barrier: never drawn by the chunks; wall: not a floor)
export const TOTEM_DIST = 2;
export const TOTEM_BOX = { half: 0.69, bottom: -1, top: 1.88 };
export function totemSpot(c, rail) {
  const r = closestOnRail(rail, c);
  let nx = c.x - r.point.x, nz = c.z - r.point.z;
  const len = Math.hypot(nx, nz);
  if (len > 0.3) { nx /= len; nz /= len; } else { nx = -r.tangent.z; nz = r.tangent.x; }
  return { x: c.x + nx * TOTEM_DIST, y: c.y, z: c.z + nz * TOTEM_DIST, nx, nz, yaw: Math.atan2(-nx, -nz) };
}
export function totemPiece(spot) {
  const B = TOTEM_BOX;
  return { type: "obox", x: spot.x, y: spot.y + (B.bottom + B.top) / 2, z: spot.z, w: 2 * B.half, h: B.top - B.bottom, d: 2 * B.half, yaw: spot.yaw, barrier: true, wall: true, totem: true };
}

// `theme` is kept for the call signature (stage.js); the totem looks the same in every theme.
export function buildCheckpoint(scene, c, theme = THEMES.forest) {
  const geo = totemGeometry();
  const stone = meshFrom(scene, "cp-stone", geo.stone, cpStoneMaterial(scene), false);
  const runeMat = cpMaterial(scene, "cp-runes", CP_LOOK.runeOff);
  const crystalMat = cpMaterial(scene, "cp-crystal", CP_LOOK.crystalOff);
  crystalMat.disableLighting = true; // a glowing gem: set once here, before the warm-up (it is a shader define)
  const runes = meshFrom(scene, "cp-runes", geo.runes, runeMat, false);
  const crystal = meshFrom(scene, "cp-crystal", geo.crystal, crystalMat, false);
  runes.parent = crystal.parent = stone;
  stone.position.set(c.x, c.y, c.z);
  crystal.position.y = CP_LOOK.crystalY;
  const cp = { x: c.x, y: c.y, z: c.z, radius: c.radius ?? 3, lit: false, meshes: [runes, crystal, stone] }; // children first (dispose order)
  // Moves the totem `dist` metres from the checkpoint point along the unit direction (nx, nz), so it stands beside
  // the path instead of on it, with a face turned to the path. The checkpoint point (x, z) used for the trigger does not move.
  cp.placeBeside = (nx, nz, dist = 2) => {
    stone.position.x = c.x + nx * dist;
    stone.position.z = c.z + nz * dist;
    stone.rotation.y = Math.atan2(-nx, -nz);
  };

  // Colours between off (0) and on (1); `boost` brightens on top during the one-time pulse.
  const set = (mat, off, on, f, boost = 0) => {
    const d0 = Color3.FromHexString(off[0]), d1 = Color3.FromHexString(on[0]);
    const e0 = Color3.FromHexString(off[1]), e1 = Color3.FromHexString(on[1]);
    Color3.LerpToRef(d0, d1, f, mat.diffuseColor);
    Color3.LerpToRef(e0, e1, f, mat.emissiveColor);
    if (boost) mat.emissiveColor.scaleToRef(1 + boost, mat.emissiveColor);
  };
  const look = (f, boost = 0) => {
    set(runeMat, CP_LOOK.runeOff, CP_LOOK.runeOn, f, boost * 0.5);
    set(crystalMat, CP_LOOK.crystalOff, CP_LOOK.crystalOn, f, boost);
  };
  let pulse = -1; // seconds into the lighting pulse (-1 = none)
  cp.setLit = (on) => {
    on = !!on;
    if (on === cp.lit) return; // main.js calls setLit(true) every frame inside the radius: only the change counts
    cp.lit = on;
    pulse = on ? 0 : -1;
    if (!on) { look(0); crystal.scaling.setAll(1); }
  };

  const phase = (c.x * 0.37 + c.z * 0.23) % (Math.PI * 2);
  let t = phase;
  const obs = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000 || 0, 0.1);
    t += dt;
    crystal.rotation.y += CP_LOOK.spin * dt;
    crystal.position.y = CP_LOOK.crystalY + CP_LOOK.bob * Math.sin(t * 1.5);
    if (pulse >= 0) {
      pulse += dt;
      const p = Math.min(pulse / CP_LOOK.pulse, 1);
      const ease = p < 0.6 ? (p / 0.6) * (p / 0.6) * (3 - 2 * (p / 0.6)) : 1; // smooth fade in to the lit colours
      const swell = Math.sin(Math.PI * p); // one smooth rise and fall
      look(ease, 0.35 * swell);
      crystal.scaling.setAll(1 + CP_LOOK.swell * swell);
      if (p >= 1) { pulse = -1; look(1); crystal.scaling.setAll(1); }
    }
  });
  stone.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(obs);
    runeMat.dispose();
    crystalMat.dispose();
  });
  look(0);
  return cp;
}

// ---- T76: the ancient stone gate (replaces the T-goal portal ring) ----
// Pure geometry (flat-shaded, vertex-coloured, chunky bevelled stones): plain arrays { positions, normals, colors, indices }.
// Local frame: x right, y up from the goal's ground, z forward (along the path, away from Mikoy); see logic/gate.js.
const HEX_FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]]; // corner i = (i&1, i>>1&1, i>>2&1)

function gateRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gateMesh() { return { positions: [], normals: [], colors: [], indices: [] }; }
// One flat triangle (own vertices, own normal) facing away from `centre`.
function gateTri(m, a, b, c, centre, col) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(n[0], n[1], n[2]);
  if (l < 1e-9) return;
  n = [n[0] / l, n[1] / l, n[2] / l];
  if (centre) {
    const gx = (a[0] + b[0] + c[0]) / 3 - centre[0], gy = (a[1] + b[1] + c[1]) / 3 - centre[1], gz = (a[2] + b[2] + c[2]) / 3 - centre[2];
    if (n[0] * gx + n[1] * gy + n[2] * gz < 0) { const t = b; b = c; c = t; n = [-n[0], -n[1], -n[2]]; }
  }
  const k = m.positions.length / 3;
  for (const q of [a, b, c]) { m.positions.push(q[0], q[1], q[2]); m.normals.push(n[0], n[1], n[2]); m.colors.push(col[0], col[1], col[2], 1); }
  m.indices.push(k, k + 1, k + 2);
}
// A bevelled stone from 8 corners (corner i = (i&1, i>>1&1, i>>2&1)): faces shrunk by `bev` metres, edges and corners chamfered.
function gateStone(m, c, bev, col, rng) {
  const mid = [0, 1, 2].map((k) => c.reduce((s, q) => s + q[k], 0) / 8);
  const inset = (fi, vi) => {
    const f = HEX_FACES[fi], cen = [0, 1, 2].map((k) => f.reduce((s, q) => s + c[q][k], 0) / 4);
    const v = c[vi], d = [cen[0] - v[0], cen[1] - v[1], cen[2] - v[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    const t = Math.min(bev, 0.42 * l) / l;
    return [v[0] + d[0] * t, v[1] + d[1] * t, v[2] + d[2] * t];
  };
  const shade = (f) => { const k = 0.94 + 0.1 * rng(); return [col[0] * k * f, col[1] * k * f, col[2] * k * f]; };
  const ins = HEX_FACES.map((f, fi) => f.map((vi) => inset(fi, vi)));
  HEX_FACES.forEach((f, fi) => { const cc = shade(1); gateTri(m, ins[fi][0], ins[fi][1], ins[fi][2], mid, cc); gateTri(m, ins[fi][0], ins[fi][2], ins[fi][3], mid, cc); });
  const edges = new Map();
  HEX_FACES.forEach((f, fi) => f.forEach((a, k) => { const b = f[(k + 1) % 4], key = Math.min(a, b) + "-" + Math.max(a, b); (edges.get(key) || edges.set(key, []).get(key)).push([fi, a, b]); }));
  for (const [, [A, B]] of edges) {
    if (!B) continue;
    const ia = (fi, v) => ins[fi][HEX_FACES[fi].indexOf(v)];
    const cc = shade(1.06);
    gateTri(m, ia(A[0], A[1]), ia(A[0], A[2]), ia(B[0], A[2]), mid, cc);
    gateTri(m, ia(A[0], A[1]), ia(B[0], A[2]), ia(B[0], A[1]), mid, cc);
  }
  for (let v = 0; v < 8; v++) {
    const fs = HEX_FACES.map((f, fi) => (f.includes(v) ? fi : -1)).filter((x) => x >= 0);
    gateTri(m, ...fs.map((fi) => ins[fi][HEX_FACES[fi].indexOf(v)]), mid, shade(1.08));
  }
}
// A box (centre cx, cy, cz; size w, h, d; turned about y) with jittered corners.
function gateBox(m, cx, cy, cz, w, h, d, o, rng) {
  const { jit = 0.05, bev = 0.07, yaw = 0, tilt = 0, col } = o;
  const cs = Math.cos(yaw), sn = Math.sin(yaw), tc = Math.cos(tilt), ts = Math.sin(tilt);
  const corners = [];
  for (let i = 0; i < 8; i++) {
    let x = ((i & 1) - 0.5) * w + (rng() - 0.5) * 2 * jit * Math.min(w, 1), y = (((i >> 1) & 1) - 0.5) * h + (rng() - 0.5) * 2 * jit * Math.min(h, 1), z = (((i >> 2) & 1) - 0.5) * d + (rng() - 0.5) * 2 * jit * Math.min(d, 1);
    const y2 = y * tc - z * ts, z2 = y * ts + z * tc; // tilt about x
    corners.push([cx + x * cs + z2 * sn, cy + y2, cz - x * sn + z2 * cs]);
  }
  gateStone(m, corners, bev, col, rng);
}
function gateLeaf(m, b, dir, len, wid, col, rng) {
  const cx = Math.cos(dir.yaw), sz = Math.sin(dir.yaw), ce = Math.cos(dir.up), se = Math.sin(dir.up);
  const d = [cx * ce, se, sz * ce], perp = [-sz, 0, cx];
  const at = (t, side, lift) => [b[0] + d[0] * len * t + perp[0] * side, b[1] + d[1] * len * t + lift, b[2] + d[2] * len * t + perp[2] * side];
  const M = at(0.5, 0, 0.05), L = at(0.5, wid / 2, -0.02), R = at(0.5, -wid / 2, -0.02), T = at(1, 0, -0.07 - 0.05 * rng()), B = at(0.04, 0, 0);
  const c2 = [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85];
  for (const [p, q, r] of [[B, L, M], [B, M, R], [M, L, T], [M, T, R]]) { gateTri(m, p, q, r, null, col); gateTri(m, p, r, q, null, c2); }
}
function gatePlant(m, x, y, z, scale, rng) {
  const n = 6 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const g = 0.78 + 0.22 * rng();
    gateLeaf(m, [x, y, z], { yaw: (i / n) * Math.PI * 2 + rng() * 0.5, up: 0.5 + rng() * 0.6 }, (0.5 + 0.25 * rng()) * scale, 0.5 * scale, [0.24 * g, 0.64 * g, 0.36 * g], rng);
  }
}

// T142b: a stone that stays inside the box x0..x1, y0..y1, z0..z1 (a collider's footprint and height): every corner is pulled in by up to
// `jit` m (never pushed out), the top corners sink by up to `sink` m (the top stays within the T138b 0.03 m of the collider top).
function gateInBox(m, x0, x1, y0, y1, z0, z1, { jit = 0.03, sink = 0.012, bev = 0.06, col }, rng) {
  const corners = [];
  for (let i = 0; i < 8; i++) {
    const sx = i & 1 ? -1 : 1, top = (i >> 1) & 1, sz = (i >> 2) & 1 ? -1 : 1;
    corners.push([(i & 1 ? x1 : x0) + sx * jit * rng(), top ? y1 - sink * rng() : y0, ((i >> 2) & 1 ? z1 : z0) + sz * jit * rng()]);
  }
  gateStone(m, corners, bev, col, rng);
}

// T142b: the drawn gate fits its colliders (logic/gate.js GATE): the two slabs and the pillar stones stand inside their boxes (corners only
// pulled in, tops within 0.03 m of the collider tops), so nothing drawn reaches past a collider into her walking room; the lower slab's
// foundation reaches GATE_FOOT m under the goal's ground (where the path ends or slopes away under the 5 x 3.4 m base it still meets the
// ground; on a sky-bridge deck it stays inside the 0.45 m deck); the paving is inlaid (at most 0.02 m proud) on the upper slab and the front
// step; the leaf tufts grow from the arch's shoulders and keystone, above her head (no plants on the slabs she walks on, no loose tiles round
// the base on the ground).
export const GATE_FOOT = 0.42;

/** The gate's geometry in its local frame: { positions, normals, colors, indices }. Under ~3,000 triangles. */
export function gateGeometry() {
  const rng = gateRng(76), m = gateMesh();
  const sand = [0.8, 0.68, 0.53], tan = [0.88, 0.72, 0.5], pale = [0.8, 0.77, 0.72];
  const tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const G = GATE, L = G.lower, U = G.upper, PL = G.pillar;
  // base: two slabs, a little irregular, inside their colliders (the lower one with its foundation)
  gateInBox(m, -L.w / 2, L.w / 2, -GATE_FOOT, L.h, L.cz - L.d / 2, L.cz + L.d / 2, { jit: 0.035, col: sand }, rng);
  gateInBox(m, -U.w / 2, U.w / 2, L.h - 0.05, L.h + U.h, U.cz - U.d / 2, U.cz + U.d / 2, { jit: 0.03, col: tint(sand, 1.03) }, rng);
  // paler paving tiles inlaid in the upper top (two rows in front of the pillars) and in the front step of the lower slab
  const top = L.h + U.h;
  [[-1.32, -0.76], [-0.5, -0.78], [0.4, -0.74], [1.22, -0.77], [-1.0, -0.2], [-0.15, -0.28], [0.8, -0.2], [1.45, -0.25]].forEach(([x, z], i) => {
    gateBox(m, x, top + 0.003, z, 0.7 + 0.1 * rng(), 0.03, 0.45 + 0.06 * rng(), { jit: 0.01, bev: 0.012, col: tint(pale, 0.97 + 0.06 * (i % 3)), yaw: (rng() - 0.5) * 0.2 }, rng);
  });
  [[-1.75, -1.55, 0.3], [-0.55, -1.6, -0.2], [0.7, -1.52, 0.15], [1.85, -1.6, -0.25]].forEach(([x, z, yw]) => {
    gateBox(m, x, L.h + 0.003, z, 0.62, 0.03, 0.42, { jit: 0.01, bev: 0.012, col: tint(pale, 0.95 + 0.08 * rng()), yaw: yw }, rng);
  });
  // pillars: three stacked chunky blocks each (some lighter, a little offset), every block inside the pillar's collider
  const P = [{ h: 0.7, w: 0.55, d: 0.85, ox: 0, c: sand }, { h: 0.66, w: 0.49, d: 0.79, ox: -0.02, c: tan }, { h: 0.74, w: 0.53, d: 0.84, ox: 0.01, c: sand }];
  const P2 = [{ h: 0.68, w: 0.51, d: 0.82, ox: -0.015, c: tan }, { h: 0.72, w: 0.55, d: 0.85, ox: 0, c: sand }, { h: 0.7, w: 0.48, d: 0.8, ox: 0.02, c: sand }];
  [[-1, P], [1, P2]].forEach(([side, blocks]) => {
    let y = top;
    blocks.forEach((b) => {
      const cx = side * (PL.cx + b.ox), cz = PL.cz + (rng() - 0.5) * (PL.d - b.d), y1 = y + b.h;
      gateInBox(m, cx - b.w / 2, cx + b.w / 2, y - 0.02, y1, cz - b.d / 2, cz + b.d / 2, { jit: 0.02, sink: y1 >= top + PL.h - 1e-6 ? 0.01 : 0.03, bev: 0.07, col: b.c }, rng);
      y = y1;
    });
  });
  // arch: seven wedges around the opening (centre at the pillar tops), keystone at the top
  const cy = 0.7 + 0.7 + 0.66 + 0.74, N = 7, cz = 0.65;
  for (let i = 0; i < N; i++) {
    const key = i === 3;
    const a0 = (i / N) * Math.PI + 0.012, a1 = ((i + 1) / N) * Math.PI - 0.012;
    const r0 = 1.0 + (rng() - 0.5) * 0.06, r1 = key ? 1.62 : 1.48 + rng() * 0.14, hd = key ? 0.47 : 0.4 + rng() * 0.06;
    const col = i === 1 || i === 4 ? tan : sand;
    const c = [];
    for (let k = 0; k < 8; k++) {
      const a = k & 1 ? a1 : a0, r = (k >> 1) & 1 ? r1 : r0, z = (k >> 2) & 1 ? hd : -hd;
      const j = () => (rng() - 0.5) * 0.1;
      c.push([-Math.cos(a) * r + j(), cy + Math.sin(a) * r + j(), cz + z + j()]);
    }
    gateStone(m, c, 0.06, col, rng);
  }
  // leaf tufts in the joints of the arch's shoulders (outside the pillars) and on the keystone: green over her head, never on a slab she
  // walks (T142b: the fans at the pillar feet and the base corners stood in her walking room)
  gatePlant(m, -1.62, cy - 0.06, 0.45, 0.75, rng);
  gatePlant(m, 1.6, cy + 0.02, 0.9, 0.7, rng);
  gatePlant(m, -1.58, cy - 0.62, 0.62, 0.55, rng);
  gatePlant(m, 0.12, cy + 1.6, 0.62, 0.6, rng);
  return m;
}

// The gate: one vertex-coloured mesh (one material, made here, before warmShaders) on a root node at the goal point, turned
// by `goal.yaw` (radians around y; the arch's opening faces back along the path). The touch / button logic is in main.js,
// the collision (slabs and pillars) in logic/gate.js -> world/stage.js.
export function buildGoal(scene, goal) {
  const mat = new StandardMaterial("goal-gate", scene);
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = new Color3(0.36, 0.34, 0.32);
  mat.specularColor = Color3.Black();
  seeThrough(mat); // the light plugin at creation (never cloned)
  const root = new TransformNode("goal", scene);
  root.position.set(goal.x, goal.y, goal.z);
  root.rotation.y = goal.yaw || 0;
  const g = gateGeometry();
  const mesh = new Mesh("goal-gate", scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices;
  vd.applyToMesh(mesh);
  mesh.material = mat;
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  shadowReceiver(mesh);
  shadowCaster(mesh);
  return { root, meshes: [mesh], materials: [mat], tris: g.indices.length / 3 };
}
