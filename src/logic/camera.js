// T81: the fixed 3/4 adventure camera for area stages (the snow village). Pure: no Babylon, no DOM, testable in Node.
// (T82: it orbits Mikoy horizontally, see stepAreaYaw; pitch and height stay fixed.) It looks along `yaw` (0 = north, +z; 90 deg = east) from `distance` metres behind and `height` metres
// above a focus point. The focus trails Mikoy: inside a soft dead zone (`deadzone` m round the focus) she can move without
// the camera following; past it the focus is pulled to keep her on the zone's rim, and it eases there with exponential
// damping (`damping` per second). Movement stays screen-relative: stick up = along `yaw` = away from the camera.
export const AREA_CAMERA = { yaw: 0, distance: 7.2, height: 3.4, fov: 55, deadzone: 1.2, damping: 6, lookHeight: 1.7, turnDamping: 8 };

// playerPos = Mikoy's feet { x, y, z }. prev = the focus returned last time ({ x, y, z }) or null (first frame / after a
// respawn: the camera snaps). spec = AREA_CAMERA values (missing keys use the defaults). dt = seconds since the last call.
// Returns { focus, position, lookAt } (plain { x, y, z } objects); pass `focus` back in as `prev`.
export function areaCameraTarget(playerPos, prev, spec = {}, dt = 1 / 60) {
  const s = { ...AREA_CAMERA, ...spec };
  let focus;
  if (!prev) {
    focus = { x: playerPos.x, y: playerPos.y, z: playerPos.z };
  } else {
    // Where the focus has to be at least so that she is inside the dead zone.
    let dx = playerPos.x - prev.x, dz = playerPos.z - prev.z;
    const d = Math.hypot(dx, dz);
    let tx = prev.x, tz = prev.z;
    if (d > s.deadzone) { tx = playerPos.x - (dx / d) * s.deadzone; tz = playerPos.z - (dz / d) * s.deadzone; }
    const k = 1 - Math.exp(-s.damping * Math.max(0, dt));
    focus = { x: prev.x + (tx - prev.x) * k, y: prev.y + (playerPos.y - prev.y) * k, z: prev.z + (tz - prev.z) * k };
  }
  const yaw = (s.yaw * Math.PI) / 180;
  const fx = Math.sin(yaw), fz = Math.cos(yaw); // looking direction on the ground
  return {
    focus,
    position: { x: focus.x - fx * s.distance, y: focus.y + s.height, z: focus.z - fz * s.distance },
    lookAt: { x: focus.x, y: focus.y + s.lookHeight, z: focus.z },
  };
}

// T82: the horizontal orbit. state = { yaw, target } in degrees (yaw 0 = north; turning right is positive). `turnDeg` is the
// input this frame (degrees). The target takes the input at once; the shown yaw eases to it with exponential damping, so
// turning is smooth and never snaps. Any angle is allowed. Returns a new state ({ yaw, target }).
export function stepAreaYaw(state, turnDeg, dt, damping = AREA_CAMERA.turnDamping) {
  const target = state.target + (turnDeg || 0);
  const k = 1 - Math.exp(-damping * Math.max(0, dt));
  return { yaw: state.yaw + (target - state.yaw) * k, target };
}
