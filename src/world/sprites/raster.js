// Tiny software rasteriser (T31b): draws our own flat-shaded decor geometry ({ p, n, c } triangle lists from
// decor/models.js) into an RGBA pixel buffer, seen from the front (camera at -z looking +z, orthographic), with a
// z-buffer and the same lighting the decor material gets in the game. Used to render the 2D billboard sprites and
// the silhouette bands from the 3D models at load time, so the sprites match the low-poly look exactly.
// Pure (no Babylon, no DOM). Pixel rows go bottom-up (row 0 = bottom), matching texture v = 0 at the bottom.
//
//   createImage(w, h) -> { w, h, data: Uint8Array(w*h*4), z: Float32Array }
//   drawGeometry(img, geom, { x0, y0, ppm, lit = true }) -> img
//     ppm = pixels per metre; world (x, y) maps to pixel (x0 + x * ppm, y0 + y * ppm)
//     T54: geom.uv (2 per vertex) + opts.tex ({ w, h, data, mean }, textures/foliage.js) texture the triangles whose uv.v is
//     above FOLIAGE_FLAG - 500 (the leaf pattern, nearest texel, colour times texel / mean), as the game's light plugin does
//   bleed(img, passes) -> img   copies colours into the transparent pixels next to opaque ones (no dark fringes when
//                                the texture is filtered or mipmapped; alpha stays 0 there)
//   geometryBounds(geom) -> { minX, maxX, minY, maxY }

// Lights as in src/config.json world + pieces.js buildLight (sun 0.9, rim 0.3) and the decor material
// (diffuse white, emissive 0.72): colour = vertexColour * clamp(0.72 + sum(light * max(0, n . -dir))).
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const SUN = norm([-0.4, -1, -0.3]), SUN_RGB = [1 * 0.9, (0xf4 / 255) * 0.9, (0xe0 / 255) * 0.9];
const RIM = norm([0.2, -0.5, 1]), RIM_K = 0.3;
// The sprite is the model seen from -z, which is how the game camera (looking along the rail) mostly sees the 3D decor.
function light(n, c) {
  const s = Math.max(0, -(n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]));
  const r = Math.max(0, -(n[0] * RIM[0] + n[1] * RIM[1] + n[2] * RIM[2])) * RIM_K;
  return [0, 1, 2].map((k) => Math.min(1, c[k] * Math.min(1, 0.72 + s * SUN_RGB[k] + r)));
}

const FLAG = 2000, FLAG_MIN = 1500; // textures/foliage.js FOLIAGE_FLAG

export function createImage(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4), z: new Float32Array(w * h).fill(Infinity) };
}

export function geometryBounds(geom) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < geom.p.length; i += 3) {
    minX = Math.min(minX, geom.p[i]); maxX = Math.max(maxX, geom.p[i]);
    minY = Math.min(minY, geom.p[i + 1]); maxY = Math.max(maxY, geom.p[i + 1]);
  }
  return { minX, maxX, minY, maxY };
}

export function drawGeometry(img, geom, { x0 = 0, y0 = 0, ppm = 32, lit = true, clip = null, tex = null } = {}) {
  const { w, h, data, z } = img, P = geom.p, N = geom.n, Cc = geom.c, UV = tex && geom.uv ? geom.uv : null;
  const cx0 = clip ? clip[0] : 0, cy0 = clip ? clip[1] : 0, cx1 = clip ? clip[2] : w - 1, cy1 = clip ? clip[3] : h - 1;
  for (let t = 0; t < P.length; t += 9) {
    const nx = N[t], ny = N[t + 1], nz = N[t + 2];
    if (nz > 0.02) continue; // faces turned away from the viewer (at -z)
    const col = [Cc[(t / 3) * 4], Cc[(t / 3) * 4 + 1], Cc[(t / 3) * 4 + 2]];
    const tv = UV ? (t / 3) * 2 : 0, textured = UV && UV[tv + 1] > FLAG_MIN;
    let R, G, B;
    if (!textured) {
      const rgb = lit ? light([nx, ny, nz], col) : col.map((v) => Math.min(1, v));
      R = Math.round(rgb[0] * 255); G = Math.round(rgb[1] * 255); B = Math.round(rgb[2] * 255);
    }
    const ax = x0 + P[t] * ppm, ay = y0 + P[t + 1] * ppm, az = P[t + 2];
    const bx = x0 + P[t + 3] * ppm, by = y0 + P[t + 4] * ppm, bz = P[t + 5];
    const qx = x0 + P[t + 6] * ppm, qy = y0 + P[t + 7] * ppm, qz = P[t + 8];
    const area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const minx = Math.max(cx0, Math.floor(Math.min(ax, bx, qx))), maxx = Math.min(cx1, Math.ceil(Math.max(ax, bx, qx)));
    const miny = Math.max(cy0, Math.floor(Math.min(ay, by, qy))), maxy = Math.min(cy1, Math.ceil(Math.max(ay, by, qy)));
    for (let py = miny; py <= maxy; py++) {
      for (let px = minx; px <= maxx; px++) {
        const sx = px + 0.5, sy = py + 0.5;
        let w0 = ((bx - sx) * (qy - sy) - (by - sy) * (qx - sx)) / area;
        let w1 = ((qx - sx) * (ay - sy) - (qy - sy) * (ax - sx)) / area;
        let w2 = 1 - w0 - w1;
        const e = -0.02; // a hair of overlap so neighbouring triangles leave no cracks
        if (w0 < e || w1 < e || w2 < e) continue;
        const depth = w0 * az + w1 * bz + w2 * qz, k = py * w + px;
        if (depth >= z[k]) continue;
        z[k] = depth;
        if (textured) { // leaf pattern: the vertex colour times texel / mean
          const u = w0 * UV[tv] + w1 * UV[tv + 2] + w2 * UV[tv + 4], v = w0 * UV[tv + 1] + w1 * UV[tv + 3] + w2 * UV[tv + 5] - FLAG;
          const tx = Math.floor((u - Math.floor(u)) * tex.w), ty = Math.floor((v - Math.floor(v)) * tex.h), q = (ty * tex.w + tx) * 4;
          const c3 = [0, 1, 2].map((m) => col[m] * (tex.data[q + m] / 255 / tex.mean[m]));
          const rgb = lit ? light([nx, ny, nz], c3) : c3.map((x) => Math.min(1, x));
          R = Math.round(rgb[0] * 255); G = Math.round(rgb[1] * 255); B = Math.round(rgb[2] * 255);
        }
        data[k * 4] = R; data[k * 4 + 1] = G; data[k * 4 + 2] = B; data[k * 4 + 3] = 255;
      }
    }
  }
  return img;
}

export function bleed(img, passes = 4) {
  const { w, h, data } = img;
  for (let pass = 0; pass < passes; pass++) {
    const src = data.slice();
    const has = (k) => src[k * 4 + 3] > 0 || src[k * 4] + src[k * 4 + 1] + src[k * 4 + 2] > 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (has(k)) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X;
        if (!has(q)) continue;
        r += src[q * 4]; g += src[q * 4 + 1]; b += src[q * 4 + 2]; n++;
      }
      if (n) { data[k * 4] = Math.round(r / n); data[k * 4 + 1] = Math.round(g / n); data[k * 4 + 2] = Math.round(b / n) || 1; }
    }
  }
  return img;
}
