// Set-piece library v1 (team/02_design.md section 5). Each entry is a pure function
// (params, cursor) -> { pieces, rail, checkpoints?, enemies?, gems?, exit }.
import { straight, bend, checkpointPad, sideNook, enemyClearing } from "./floors.js";
import { gapRun, steppingStones, bridge } from "./jumps.js";
import { stepsUp, stepsDown, rampUp, rampDown } from "./slopes.js";

export const SETPIECES = {
  straight, gapRun, steppingStones, stepsUp, stepsDown, bend, rampUp, rampDown, bridge,
  enemyClearing, sideNook, checkpointPad,
};

export { straight, bend, checkpointPad, sideNook, enemyClearing, gapRun, steppingStones, bridge, stepsUp, stepsDown, rampUp, rampDown };
