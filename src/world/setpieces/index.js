// Set-piece library (team/02_design.md section 5 and "New set pieces"). Each entry is a pure function
// (params, cursor) -> { pieces, rail, checkpoints?, enemies?, gems?, movers?, rollers?, exit }.
// SETPIECES = the 12 v1 types (pinned by tests/setpieces.test.mjs); EXTRA_SETPIECES = the M2 types (T28);
// ALL_SETPIECES = both (used by the assembler for v1 stages); SETPIECES_V2 = the natural path pieces (v2 stages).
import { straight, bend, checkpointPad, sideNook, enemyClearing } from "./floors.js";
import { gapRun, steppingStones, bridge } from "./jumps.js";
import { stepsUp, stepsDown, rampUp, rampDown } from "./slopes.js";
import { movingPlatform, rollingLane } from "./moving.js";
import { gemSidePath } from "./sidepaths.js";
import * as natural from "./natural.js";
import { ledgeRun, switchback } from "./climb.js"; // T110
import { sledRun } from "./sled.js"; // T111
import { windBridge } from "./wind.js"; // T112
import { crystalBridge, crystalDoor } from "./crystal.js"; // T113
import { wolfLake } from "./wolfLake.js"; // T127

export const SETPIECES = {
  straight, gapRun, steppingStones, stepsUp, stepsDown, bend, rampUp, rampDown, bridge,
  enemyClearing, sideNook, checkpointPad,
};

export const EXTRA_SETPIECES = { movingPlatform, rollingLane, gemSidePath };

export const ALL_SETPIECES = { ...SETPIECES, ...EXTRA_SETPIECES };

export { straight, bend, checkpointPad, sideNook, enemyClearing, gapRun, steppingStones, bridge, stepsUp, stepsDown, rampUp, rampDown };
export { movingPlatform, rollingLane, gemSidePath };

// Natural path v2 (team/02_design.md "Addendum (2026-12-04)"), used for stages with `"version": 2`: the same
// types (ribbons, arc bends, eased slopes, disc stones, any yaw) plus `curve`. See natural.js.
export const SETPIECES_V2 = {
  straight: natural.straight, bend: natural.bend, curve: natural.curve, checkpointPad: natural.checkpointPad,
  sideNook: natural.sideNook, enemyClearing: natural.enemyClearing, gapRun: natural.gapRun,
  steppingStones: natural.steppingStones, bridge: natural.bridge, stepsUp: natural.stepsUp, stepsDown: natural.stepsDown,
  rampUp: natural.rampUp, rampDown: natural.rampDown, movingPlatform: natural.movingPlatform,
  rollingLane: natural.rollingLane, gemSidePath: natural.gemSidePath,
  ledgeRun, switchback, // T110: the Snow Mountain cliff climb
  sledRun, // T111: the Snow Mountain sled run (one winding downhill lane, logic/sled.js rides it)
  windBridge, // T112: a plank bridge with landings, wind-break walls and a wind zone (logic/wind.js)
  crystalBridge, crystalDoor, // T113: crystal light puzzles: an ice bridge over a chasm / the sealed cave door (logic/crystals.js)
  wolfLake, // T127: the summit frozen lake of the Ice Wolf trial (one wide plateau ribbon + an invisible bank ring; decorSnowPlan draws the lake)
};
