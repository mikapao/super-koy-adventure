// T46 stage run: the speed-run length check on public/stages/forest.json (rules and checks in ./stage-length.mjs).
// Run: npm run test:stages
import { registerStageLength } from "./stage-length.mjs";

registerStageLength(["public/stages/forest.json"]);
