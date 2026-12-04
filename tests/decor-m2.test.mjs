// T46 split of tests/decor.test.mjs: the decor checks on the m2b-demo and m2a-test stages (checks in ./support/decor-checks.mjs).
import { registerDecorChecks } from "./support/decor-checks.mjs";

for (const id of ["m2b-demo", "m2a-test"]) registerDecorChecks(id);
