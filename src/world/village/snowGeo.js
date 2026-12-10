// T93: pure code (no Babylon, no DOM) for the gentle snowfall of the village.
// The flakes are single small triangles (1 tri each), laid out on a jittered grid in a box SNOW.size (x, y, z) and tiled TWICE
// vertically, so one static mesh can scroll down by `d` in [0, size.y) and then jump back by size.y without a visible change.
// Two meshes share the flakes (a checkerboard split): both are drawn on Graphics High, only the first on Low (half the flakes).
// Nothing is moved per flake on the CPU: snowOffset(t, cam) gives the one position of the mesh.
export const SNOW = {
  size: [30, 14, 30],   // metres (x, y, z) of the volume
  grid: [12, 5, 10],    // T101: 600 flakes per copy (was 12 x 5 x 12 = 720); one flake per cell, jittered
  fall: 0.8,            // m/s, straight down
  swayX: 0.7, swayZ: 0.45, // metres of gentle sideways drift (sine), periods ~20 s and ~30 s
  ahead: 6,             // the volume's centre is this far in front of the camera (along its heading), so the near field is not crowded
  below: 8,             // the volume's bottom is this far below the camera (about the snow ground; flakes end in it)
  flake: [0.07, 0.13],  // flake edge length (m)
  seed: 9393,
};

function rng32(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The flakes of one copy: [{ x, y, z, yaw, size, part }] with x, z in [-size/2, size/2) and y in [0, size.y); part 0 / 1 = checkerboard half.
export function snowLayout(opts = SNOW) {
  const { size, grid, flake, seed } = { ...SNOW, ...opts }, rnd = rng32(seed), out = [];
  for (let iy = 0; iy < grid[1]; iy++) for (let iz = 0; iz < grid[2]; iz++) for (let ix = 0; ix < grid[0]; ix++) {
    out.push({
      x: ((ix + rnd()) / grid[0] - 0.5) * size[0], y: ((iy + rnd()) / grid[1]) * size[1], z: ((iz + rnd()) / grid[2] - 0.5) * size[2],
      yaw: rnd() * Math.PI * 2, size: flake[0] + (flake[1] - flake[0]) * rnd(), part: (ix + iy + iz) % 2,
    });
  }
  return out;
}

// One mesh's buffers: `part` 0 or 1, two copies stacked (the second one size.y higher). Each flake is a triangle whose normal leans
// 55 degrees up from the horizontal (so the fixed 3/4 camera looks at its face), pointing along its own yaw. Colours: a dusk blue-white.
export function snowMeshData(part, opts = SNOW) {
  const { size } = { ...SNOW, ...opts }, flakes = snowLayout(opts).filter((f) => f.part === part);
  const positions = [], normals = [], colors = [], indices = [];
  const tilt = (55 * Math.PI) / 180, nUp = Math.sin(tilt), nH = Math.cos(tilt);
  for (let copy = 0; copy < 2; copy++) {
    for (const f of flakes) {
      const n = [Math.sin(f.yaw) * nH, nUp, Math.cos(f.yaw) * nH]; // unit
      let a = [n[1], -n[0], 0]; // n x (0, 0, 1): a tangent of the flake's plane
      let l = Math.hypot(a[0], a[1], a[2]);
      if (l < 1e-6) { a = [1, 0, 0]; l = 1; }
      a = [a[0] / l, a[1] / l, a[2] / l];
      const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]; // n x a
      const r = f.size * 0.62, y0 = f.y + copy * size[1], k = positions.length / 3;
      // an equilateral triangle of circumradius r in the (a, b) plane, centred on the flake
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2, ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
        positions.push(f.x + a[0] * ca + b[0] * sa, y0 + a[1] * ca + b[1] * sa, f.z + a[2] * ca + b[2] * sa);
        normals.push(n[0], n[1], n[2]);
        const c = 0.9 + 0.1 * Math.abs((f.x * 7.3 + f.z * 3.1) % 1); // a little brightness variety
        colors.push(0.78 * c, 0.86 * c, 1.0, 1);
      }
      indices.push(k, k + 1, k + 2);
    }
  }
  return { positions, normals, colors, indices, tris: indices.length / 3 };
}

// Where the mesh sits. `t` = seconds since the village loaded; cam = { x, y, z, heading } (heading = the camera's horizontal look direction
// in radians, 0 = +z). The volume is [pos.x - size/2, ...]; the mesh is `copies * size.y` tall and starts at pos.y, so the box
// [vb, vb + size.y] with vb = cam.y - below is always full. The fall offset d is in [0, size.y): the pattern repeats every size.y.
export function snowOffset(t, cam, opts = SNOW) {
  const o = { ...SNOW, ...opts }, H = o.size[1];
  const d = (((t * o.fall) % H) + H) % H;
  const vb = cam.y - o.below;
  return {
    x: cam.x + Math.sin(cam.heading) * o.ahead + o.swayX * Math.sin(t * 0.31),
    y: vb - d,
    z: cam.z + Math.cos(cam.heading) * o.ahead + o.swayZ * Math.sin(t * 0.21 + 1.3),
    d,
  };
}
