// Pure rail-camera maths. No Babylon imports. Points are [x, y, z]; the rail runs along x/z and
// closestOnRail interpolates y along the segment.
// Positions are plain objects { x, y, z }.

function segments(points) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-9) continue;
    segs.push({ a, b, dx: dx / len, dz: dz / len, len, start: acc });
    acc += len;
  }
  return segs;
}

// Point on the rail at arc length t (extrapolated straight beyond both ends).
function railPointAt(segs, t, points) {
  if (!segs.length) { // degenerate rail (fewer than 2 distinct points): stay at the first point
    const a = points[0] || [0, 0, 0];
    return { x: a[0], y: a[1], z: a[2], tx: 0, tz: 1 };
  }
  const last = segs[segs.length - 1];
  let s = segs[0];
  if (t >= last.start) s = last;
  else if (t > 0) s = segs.find((q) => t < q.start + q.len) || last;
  const u = t - s.start;
  const f = Math.max(0, Math.min(1, u / s.len)); // y is clamped at the rail ends
  return { x: s.a[0] + s.dx * u, y: s.a[1] + (s.b[1] - s.a[1]) * f, z: s.a[2] + s.dz * u, tx: s.dx, tz: s.dz };
}

export function closestOnRail(points, pos) {
  const segs = segments(points);
  if (!segs.length) { // fewer than 2 distinct points: nothing to project onto
    const a = points[0] || [0, 0, 0];
    return { t: 0, point: { x: a[0], y: a[1], z: a[2] }, tangent: { x: 0, y: 0, z: 1 } };
  }
  let best = null;
  for (const s of segs) {
    const px = pos.x - s.a[0], pz = pos.z - s.a[2];
    let u = px * s.dx + pz * s.dz;
    u = Math.max(0, Math.min(s.len, u));
    const cx = s.a[0] + s.dx * u, cz = s.a[2] + s.dz * u;
    const d2 = (pos.x - cx) ** 2 + (pos.z - cz) ** 2;
    if (!best || d2 < best.d2) best = { d2, t: s.start + u, x: cx, z: cz, y: s.a[1] + (s.b[1] - s.a[1]) * (u / s.len), tx: s.dx, tz: s.dz };
  }
  return {
    t: best.t,
    point: { x: best.x, y: best.y, z: best.z },
    tangent: { x: best.tx, y: 0, z: best.tz },
  };
}

// Camera sits `distance` metres back along the rail from the player's closest rail point,
// `height` above the player, shifted sideways by lateralFollow of the player's offset from the rail.
// It always looks forward along the rail, so walking backwards never spins it round.
export function cameraTarget(points, playerPos, fullOrCamSpec) {
  const spec = fullOrCamSpec.camera || fullOrCamSpec;
  const segs = segments(points);
  const c = closestOnRail(points, playerPos);
  const back = railPointAt(segs, c.t - spec.distance, points);
  const ahead = railPointAt(segs, c.t + spec.lookAhead, points);
  const lx = (playerPos.x - c.point.x) * spec.lateralFollow;
  const lz = (playerPos.z - c.point.z) * spec.lateralFollow;
  return {
    position: { x: back.x + lx, y: playerPos.y + spec.height, z: back.z + lz },
    lookAt: { x: ahead.x + lx, y: playerPos.y + spec.lookHeight, z: ahead.z + lz },
  };
}
