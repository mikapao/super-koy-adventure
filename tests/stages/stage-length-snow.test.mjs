// T108 stage run: the speed-run length check on public/stages/snow.json (rules and checks in ./stage-length.mjs).
// Run: npm run test:stages
import { registerStageLength } from "./stage-length.mjs";

registerStageLength(["public/stages/snow.json"]);
