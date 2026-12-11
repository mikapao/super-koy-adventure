// T117: a bot that rides the Snow Mountain sled run: it steers onto the middle of every ramp and round the snowmen and rocks. Used by the
// stage-length bot (the walking bot cannot pass the barrier any more: at the pad it takes the sled) and the sled tests. Not a test file.
import { createRide, startRide, stepRide, ridePose, dismountPoint } from "../../src/logic/sled.js";

export function rideSled(def, { maxSecs = 300 } = {}) {
  const r = createRide(def);
  startRide(r);
  const pits = def.pits || [], events = [];
  let n = 0;
  while (r.phase === "riding" && n++ < 60 * maxSecs) {
    const pit = pits.find((q) => r.s > q.ramp.s0 - 22 && r.s < q.s1 + 4);
    const ob = r.obstacles.find((o) => !o.hit && o.s - r.s > 0 && o.s - r.s < 12 && Math.abs(o.lat - r.lat) < 1.6);
    let steer = 0;
    if (pit) steer = r.s < pit.s0 ? Math.max(-1, Math.min(1, ((pit.ramp.lat0 + pit.ramp.lat1) / 2 - r.lat) * 1.5)) : 0;
    else if (ob) steer = ob.lat > r.lat ? -1 : 1;
    events.push(...stepRide(r, { steer, jumpPressed: false }, 1 / 60));
  }
  return { ride: r, time: r.time, events, dismount: r.phase === "stopped" ? dismountPoint(r) : null, pose: ridePose(r) };
}
