// T158c (copy of T158b-shots/tools/closeup.js): EVAL snippet (window.__closeup = { yaw, tilt, half, cy, cx } first) for shoot.mjs on ?model=puppupping&view=lit: a lit close-up of the face.
// yaw = the stand's turn (-PI/2 = her right profile), tilt = the look-down tilt (negative = from below), half = ortho half height (m), cy / cx = the centre.
(() => {
  const r = window.skaPuppuppingDebug.made[0], spin = r.root.parent, tilt = spin.parent, sc = r.root.getScene(), cam = sc.activeCamera;
  const P = window.__closeup || {};
  spin.rotation.y = P.yaw ?? -Math.PI / 2; tilt.rotation.x = P.tilt ?? 0.12;
  const h = P.half ?? 0.42, cy = P.cy ?? 1.36, cx = P.cx ?? 0, asp = sc.getEngine().getAspectRatio(cam);
  cam.position.set(cx, cy, 30); cam.setTarget(new cam.position.constructor(cx, cy, 0));
  cam.orthoTop = h; cam.orthoBottom = -h; cam.orthoLeft = -h * asp; cam.orthoRight = h * asp;
})();
