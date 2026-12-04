// T46 split of tests/ground-layers.test.mjs: the m2b-demo and m2a-test floor and layer checks (checks in ./support/ground-checks.mjs).
import { registerGroundField, registerLayerChecks } from "./support/ground-checks.mjs";

for (const id of ["m2b-demo", "m2a-test"]) {
  registerGroundField(id);
  registerLayerChecks(id);
}
