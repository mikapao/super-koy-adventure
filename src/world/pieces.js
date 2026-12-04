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

// ---- Near real-time shadows (T44) ----
// One small shadow map of the sun that follows Mikoy (a square of SHADOW.size metres). Casters and receivers register
// here when they are built (actors, decor tree casters, stage chunks, decor ground); each frame the near ones are
// picked. Receivers' materials get a tiny plugin that multiplies the final colour by the sun's shadow: the flat look
// is mostly emissive, so the lighting sum alone would hide the shadow. Graphics Low: the light's shadows are off.
export const SHADOW = { mapSize: 1024, size: 16, ahead: 3, casterRange: 13, receiverRange: 12, darkness: 0.6, back: 30, depth: 60 };
export const HIDDEN_LAYER = 0x10000000; // shadow-only caster meshes: in no camera's layerMask (camera default 0x0fffffff)
const shadowCasters = new Set(), shadowReceivers = new Set();
const track = (set, mesh) => { if (!mesh || set.has(mesh)) return; set.add(mesh); mesh.onDisposeObservable.addOnce(() => set.delete(mesh)); };
export const shadowCaster = (mesh) => track(shadowCasters, mesh);
export const shadowReceiver = (mesh) => track(shadowReceivers, mesh);

// T45: shared state of the light effects (dappled leaf light, decor light shafts). on = Graphics High; x, z = Mikoy.
export const LIGHT_FX = { on: true, x: 0, z: 0 };
const fxTime = () => performance.now() / 1000;

class NearShadowPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, "NearShadow", 210, { NEARSHADOW: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.NEARSHADOW = true; }
  getClassName() { return "NearShadowPlugin"; }
  getUniforms() { return { ubo: [{ name: "dapple", size: 4, type: "vec4" }], fragment: "uniform vec4 dapple;" }; }
  bindForSubMesh(ub) { ub.updateFloat4("dapple", LIGHT_FX.x, LIGHT_FX.z, fxTime(), LIGHT_FX.on ? 1 : 0); }
  // aggShadow is the mean shadow of all lights; only the sun casts, so its own shadow is 1 - (1 - mean) * count.
  getCustomCode(shaderType) {
    return shaderType === "fragment" ? {
      CUSTOM_FRAGMENT_BEFORE_FOG: [
        "#if defined(NEARSHADOW) && defined(SHADOWS)",
        "color.rgb*=clamp(1.0-(1.0-aggShadow)*numLights,0.0,1.0);",
        // T45: dappled leaf light: two slow, soft sine waves drifting over the ground within ~12 m of Mikoy (top faces only).
        "{vec2 q=vPositionW.xz;float t=dapple.z;",
        "float v=sin(q.x*0.9+t*0.12+1.5*sin(q.y*0.6-t*0.07))*sin(q.y*1.0-t*0.1+1.5*sin(q.x*0.7+t*0.05));",
        "float l=smoothstep(-0.1,0.55,v);",
        "float f=(1.0-smoothstep(6.0,12.0,length(q-dapple.xy)))*smoothstep(0.5,0.9,normalW.y)*dapple.w;",
        "color.rgb*=mix(1.0,mix(0.78,1.05,l),f);}",
        "#endif",
      ].join("\n"),
    } : null;
  }
}
// ---- See-through (T47) ----
// Whatever stands between the camera and Mikoy (edging, stumps, logs, rocks, trunks, near decor) dithers away in the
// fragment shader: a fixed screen-space pattern (no flicker) whose strength follows the distance to the camera->Mikoy
// segment. Ground-level fragments (below feet + 0.35) stay, and so does everything beside or behind her. No raycasts.
// main.js sets SEE_THROUGH each frame: c = camera, m = Mikoy's head, feetY.
export const SEE_THROUGH = { cx: 0, cy: 0, cz: 0, mx: 0, my: 0, mz: 0, feetY: 0, radius: 0.9 };
class SeeThroughPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, "SeeThrough", 220, { SEETHROUGH: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.SEETHROUGH = true; }
  getClassName() { return "SeeThroughPlugin"; }
  getUniforms() { return { ubo: [{ name: "seeA", size: 4, type: "vec4" }, { name: "seeB", size: 4, type: "vec4" }], fragment: "uniform vec4 seeA;uniform vec4 seeB;" }; }
  bindForSubMesh(ub) {
    const s = SEE_THROUGH;
    ub.updateFloat4("seeA", s.cx, s.cy, s.cz, s.feetY);
    ub.updateFloat4("seeB", s.mx, s.my, s.mz, s.radius);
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
    } : null;
  }
}
const seePlugged = new WeakSet();
export function seeThrough(m) {
  // No window = Node tests (no shaders there). Never clone a plugged material: the plugin classes are not registered
  // with Babylon, so clone() throws (T48).
  if (typeof window === "undefined" || !m || seePlugged.has(m) || !(m instanceof StandardMaterial)) return;
  seePlugged.add(m);
  new SeeThroughPlugin(m);
}

const plugged = new WeakSet();
function plugMaterial(m) {
  if (!m || plugged.has(m) || !(m instanceof StandardMaterial)) return;
  plugged.add(m);
  new NearShadowPlugin(m);
}

// createNearShadows(scene, sun) -> { update(x, y, z, fx, fz), setEnabled(on), enabled(), counts() }
// (x, y, z) = Mikoy's feet; (fx, fz) = camera forward on the ground (the map is shifted SHADOW.ahead metres that way,
// where the player looks).
export function createNearShadows(scene, sun) {
  const gen = new ShadowGenerator(SHADOW.mapSize, sun);
  gen.usePercentageCloserFiltering = true; // soft edges (falls back to Poisson sampling without WebGL2)
  gen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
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
  const map = gen.getShadowMap();
  map.renderList = [];
  let on = true, nCasters = 0, nReceivers = 0;
  const texel = SHADOW.size / SHADOW.mapSize;

  // Bounding-box distance on the ground from (x, z) to a mesh (0 inside).
  const reach = (m, x, z) => {
    const b = m.getBoundingInfo().boundingBox;
    const dx = Math.max(b.minimumWorld.x - x, 0, x - b.maximumWorld.x), dz = Math.max(b.minimumWorld.z - z, 0, z - b.maximumWorld.z);
    return Math.hypot(dx, dz);
  };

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

    const list = map.renderList;
    list.length = 0;
    for (const m of shadowCasters) if (m.isEnabled() && reach(m, cx, cz) < SHADOW.casterRange) list.push(m);
    nCasters = list.length;
    nReceivers = 0;
    for (const m of shadowReceivers) {
      const near = m.isEnabled() && reach(m, cx, cz) < SHADOW.receiverRange;
      if (near) { plugMaterial(m.material); nReceivers++; }
      if (m.receiveShadows !== near) m.receiveShadows = near;
    }
  }

  function setEnabled(v) {
    on = !!v;
    LIGHT_FX.on = on;
    sun.shadowEnabled = on;
    if (!on) {
      map.renderList.length = 0;
      nCasters = nReceivers = 0;
      for (const m of shadowReceivers) if (m.receiveShadows) m.receiveShadows = false;
    }
  }

  return { update, setEnabled, enabled: () => on, counts: () => ({ casters: nCasters, receivers: nReceivers }), generator: gen };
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
