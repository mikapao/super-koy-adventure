// Set-piece library (team/02_design.md section 5 and "New set pieces"). Each entry is a pure function
// (params, cursor) -> { pieces, rail, checkpoints?, enemies?, gems?, movers?, rollers?, exit }.
// SETPIECES = the 12 v1 types (pinned by tests/setpieces.test.mjs); EXTRA_SETPIECES = the M2 types (T28);
// ALL_SETPIECES = both (used by the assembler).
import { straight, bend, checkpointPad, sideNook, enemyClearing } from "./floors.js";
import { gapRun, steppingStones, bridge } from "./jumps.js";
import { stepsUp, stepsDown, rampUp, rampDown } from "./slopes.js";
import { movingPlatform, rollingLane } from "./moving.js";
import { gemSidePath } from "./sidepaths.js";

export const SETPIECES = {
  straight, gapRun, steppingStones, stepsUp, stepsDown, bend, rampUp, rampDown, bridge,
  enemyClearing, sideNook, checkpointPad,
};

export const EXTRA_SETPIECES = { movingPlatform, rollingLane, gemSidePath };

export const ALL_SETPIECES = { ...SETPIECES, ...EXTRA_SETPIECES };

export { straight, bend, checkpointPad, sideNook, enemyClearing, gapRun, steppingStones, bridge, stepsUp, stepsDown, rampUp, rampDown };
export { movingPlatform, rollingLane, gemSidePath };
