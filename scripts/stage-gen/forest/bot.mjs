// Scratch bots for T32b: "length" = tests/stage-length.test.mjs bot (sprint, no movers);
// "walk"/"sprint" = tests/v2-demo-bots.test.mjs rules (movers + platform/gap rules).
import { readFileSync } from "node:fs";
const P = "file:///E:/Dev/project-hq/super-koy-adventure/";
const { createWorld } = await import(P + "src/world/collision.js");
const { createController, step } = await import(P + "src/logic/controller.js");
const { createLoop } = await import(P + "src/core/loop.js");
const { closestOnRail } = await import(P + "src/logic/rail.js");
const { platformAt, platformProgress } = await import(P + "src/logic/movers.js");
const { assembleStage } = await import(P + "src/world/assemble.js");
const cfg = JSON.parse(readFileSync(new URL("src/config.json", P), "utf8"));
const FRAME = 1 / 60, LOOK_AHEAD = 1.2, PROBE = 0.4, WAIT_PROBE = 1.5, STUCK_S = 8, MAX_SIM_S = 3000;

export function runBot(json, mode) {
  const stage = assembleStage(json);
  const RAIL = stage.rail.map((p) => [p.x, p.y || 0, p.z]);
  const cum = [0];
  for (let i = 1; i < RAIL.length; i++) cum.push(cum[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][2] - RAIL[i - 1][2]));
  const RAIL_LEN = cum[cum.length - 1];
  const length = mode === "length", sprint = mode !== "walk", full = mode === "lengthm";
  const movers = length ? [] : stage.movers || [];
  function railAhead(pos, dist) {
    const c = closestOnRail(RAIL, pos);
    const t = Math.min(RAIL_LEN, c.t + dist);
    let i = 1;
    while (i < RAIL.length - 1 && cum[i] < t) i++;
    const a = RAIL[i - 1], b = RAIL[i];
    const len = cum[i] - cum[i - 1] || 1;
    const f = Math.max(0, Math.min(1, (t - cum[i - 1]) / len));
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f, t: c.t };
  }
  const world = length ? createWorld({ player: cfg.player, pieces: stage.pieces }) : createWorld({ player: cfg.player, pieces: stage.pieces, movers });
  const ctrl = createController(cfg);
  const loop = createLoop();
  const pos = { x: stage.spawn.x, y: stage.spawn.y + 0.05, z: stage.spawn.z };
  const input = { moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: true, sprint };
  const cps = stage.checkpoints, cpTime = cps.map(() => null), goal = stage.goal;
  const goalR = goal.radius ?? 1.5, goalH = goal.height ?? 2;
  let simT = 0, falls = 0, jumps = 0, outcome = "timeout", note = "", goalTime = null, bestT = -Infinity, bestAt = 0, maxOff = 0, rides = 0, wasOn = false;
  while (simT < MAX_SIM_S) {
    if (!length) world.update(simT, pos);
    const grounded = world.groundedAt(pos);
    const aim = railAhead(pos, LOOK_AHEAD);
    let dx = aim.x - pos.x, dz = aim.z - pos.z;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const ahead = world.groundHeight(pos.x + dx * PROBE, pos.z + dz * PROBE, pos.y + 1);
    const hazard = ahead === -Infinity || ahead < pos.y - 0.3 || ahead > pos.y + 0.12;
    if (length) {
      input.moveX = dx; input.moveY = dz; input.jumpPressed = grounded && hazard; input.sprint = true;
    } else {
      const gapAhead = ahead === -Infinity;
      const onPlatform = world.onMover(pos);
      if (onPlatform && !wasOn) rides++;
      wasOn = onPlatform;
      const farX = pos.x + dx * WAIT_PROBE, farZ = pos.z + dz * WAIT_PROBE;
      const platformNear = movers.some((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - farX, p.z - farZ) < 6; });
      const wait = grounded && !onPlatform && gapAhead && platformNear;
      const ridden = movers.find((d) => { const p = platformAt(d, simT); return Math.hypot(p.x - pos.x, p.z - pos.z) < 2.5; });
      const parkedFar = !!ridden && platformProgress(ridden, simT) >= 0.999;
      const staticAhead = [0.3, 0.6, 1, 1.5, 2, 2.5, 3].some((d) => {
        const gx = pos.x + dx * d, gz = pos.z + dz * d;
        const g = world.groundHeight(gx, gz, pos.y + 1);
        return g !== -Infinity && Math.abs(g - pos.y) <= 0.05 && !world.onMover({ x: gx, y: g, z: gz });
      });
      const holdOnMover = onPlatform && !(parkedFar && staticAhead);
      const gapWithin3 = [0.5, 1, 1.5, 2, 2.5, 3].some((d) => world.groundHeight(pos.x + dx * d, pos.z + dz * d, pos.y + 1) === -Infinity);
      input.sprint = full ? true : sprint && !gapWithin3;
      const hold = wait || holdOnMover;
      input.moveX = hold ? 0 : dx; input.moveY = hold ? 0 : dz;
      input.jumpPressed = grounded && hazard && !hold && !(onPlatform && gapAhead);
    }
    if (input.jumpPressed) jumps++;
    loop.frame(FRAME, input, (inp, dt) => {
      const g = world.groundedAt(pos);
      const out = step(ctrl, { moveX: inp.moveX, moveY: inp.moveY, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: inp.sprint }, dt, g);
      world.move(pos, out.vx, out.vy, out.vz, dt);
    });
    simT += FRAME;
    if (pos.y < stage.killY) { falls++; outcome = "fell"; note = `fell at x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} rail ${bestT.toFixed(1)}`; break; }
    cps.forEach((c, i) => { if (cpTime[i] === null && Math.hypot(pos.x - c.x, pos.z - c.z) < (c.radius ?? 3) && Math.abs(pos.y - c.y) < 2) cpTime[i] = simT; });
    const near = closestOnRail(RAIL, pos);
    maxOff = Math.max(maxOff, Math.hypot(pos.x - near.point.x, pos.z - near.point.z));
    if (near.t > bestT + 0.5) { bestT = near.t; bestAt = simT; }
    if (simT - bestAt > STUCK_S) { outcome = "stuck"; note = `stuck x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} y=${pos.y.toFixed(2)} rail ${bestT.toFixed(1)}/${RAIL_LEN.toFixed(1)}`; break; }
    if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < goalR && Math.abs(pos.y - goal.y) < goalH) { outcome = "goal"; goalTime = simT; break; }
  }
  const marks = [0, ...cpTime, goalTime];
  const segs = [];
  for (let i = 1; i < marks.length; i++) segs.push(marks[i] === null || marks[i - 1] === null ? null : +(marks[i] - marks[i - 1]).toFixed(1));
  return { mode, outcome, falls, jumps, rides, simT: +simT.toFixed(1), note, segs, railLen: +RAIL_LEN.toFixed(1), maxOff: +maxOff.toFixed(2), stage };
}

if (process.argv[1].endsWith("bot.mjs") && process.argv[2]) {
  const json = JSON.parse(readFileSync(process.argv[2], "utf8"));
  for (const m of (process.argv[3] || "length,lengthm,walk,sprint").split(",")) {
    const r = runBot(json, m);
    console.log(m, r.outcome, "sim", r.simT, "jumps", r.jumps, "rides", r.rides, "falls", r.falls, "rail", r.railLen, "off", r.maxOff, "segs", JSON.stringify(r.segs), r.note);
  }
}
