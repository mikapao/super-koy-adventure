// Billboard sprites (T31b): many flat, upright quads that turn about the y axis to face the camera on the GPU, so a
// whole chunk of mid/far forest is one mesh and one draw call with a handful of triangles per tree.
//
//   createBillboardMaterial(scene, texture, name) -> ShaderMaterial
//     Alpha-tested sprites from the atlas, with the scene's linear fog applied (read every frame, so applyTheme
//     may change it after the stage is built).
//   billboardGeometry(list, cells) -> { positions, uvs, uvs2, indices, min, max }   (pure)
//     list = [{ key, x, y, z, scale }]; cells = atlas cells (sprites/atlas.js). Each quad stores its base point in
//     `position` and its corner offset (sideways, up; metres) in uv2; the shader turns the sideways offset to face
//     the camera.
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 viewProjection;
uniform mat4 view;
uniform vec3 camPos;
uniform vec3 fogInfo;
varying vec2 vUV;
varying float vFog;
void main(void) {
  vec2 toCam = camPos.xz - position.xz;
  float l = length(toCam);
  vec2 dir = l > 1e-4 ? toCam / l : vec2(0.0, -1.0);
  vec3 right = vec3(-dir.y, 0.0, dir.x);
  vec3 p = position + right * uv2.x + vec3(0.0, uv2.y, 0.0);
  gl_Position = viewProjection * vec4(p, 1.0);
  float z = (view * vec4(p, 1.0)).z;
  vFog = fogInfo.z > 0.5 ? clamp((fogInfo.y - z) / (fogInfo.y - fogInfo.x), 0.0, 1.0) : 1.0;
  vUV = uv;
}`;

const FRAGMENT = `precision highp float;
uniform sampler2D atlas;
uniform vec3 fogColor;
varying vec2 vUV;
varying float vFog;
void main(void) {
  vec4 c = texture2D(atlas, vUV);
  if (c.a < 0.5) discard;
  gl_FragColor = vec4(mix(fogColor, c.rgb, vFog), 1.0);
}`;

export function createBillboardMaterial(scene, texture, name = "billboards") {
  const mat = new ShaderMaterial(name, scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ["position", "uv", "uv2"],
    uniforms: ["viewProjection", "view", "camPos", "fogInfo", "fogColor"],
    samplers: ["atlas"],
  });
  mat.setTexture("atlas", texture);
  mat.backFaceCulling = false;
  const fogInfo = new Vector3(40, 110, 0), camPos = new Vector3();
  let fogColor = new Color3(1, 1, 1);
  mat.onBindObservable.add(() => {
    const cam = scene.activeCamera;
    if (cam) camPos.copyFrom(cam.globalPosition || cam.position);
    fogInfo.set(scene.fogStart, scene.fogEnd, scene.fogMode === 3 ? 1 : 0); // 3 = Scene.FOGMODE_LINEAR
    fogColor = scene.fogColor || fogColor;
    const fx = mat.getEffect();
    if (!fx) return;
    fx.setVector3("camPos", camPos);
    fx.setVector3("fogInfo", fogInfo);
    fx.setColor3("fogColor", fogColor);
  });
  return mat;
}

export function billboardGeometry(list, cells) {
  const positions = [], uvs = [], uvs2 = [], indices = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of list) {
    const c = cells[b.key];
    if (!c) continue;
    const s = b.scale || 1, hw = (c.w * s) / 2, y0 = c.y0 * s, y1 = (c.y0 + c.h) * s;
    const base = positions.length / 3;
    for (const [ox, oy, u, v] of [[-hw, y0, c.u0, c.v0], [hw, y0, c.u1, c.v0], [hw, y1, c.u1, c.v1], [-hw, y1, c.u0, c.v1]]) {
      positions.push(b.x, b.y, b.z); uvs.push(u, v); uvs2.push(ox, oy);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    // bounds of everything the quad can sweep while it turns
    min[0] = Math.min(min[0], b.x - hw); min[1] = Math.min(min[1], b.y + y0); min[2] = Math.min(min[2], b.z - hw);
    max[0] = Math.max(max[0], b.x + hw); max[1] = Math.max(max[1], b.y + y1); max[2] = Math.max(max[2], b.z + hw);
  }
  return { positions, uvs, uvs2, indices, min, max, quads: indices.length / 6 };
}
