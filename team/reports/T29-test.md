# T29-test: Three forest enemy looks

**Verdict:** PASS

## Commands run
```
node --test tests/enemy-kinds.test.mjs
npm test
npm run build
node --input-type=module -e 'import {triangleCount} from "./src/actors/enemies/models.js"; import {resolveTheme} from "./src/world/themes.js"; const t=resolveTheme("forest"); for (const k of ["mushroom","sprout","stump"]) console.log(k, triangleCount(k,t));'
```

## Results

New file `tests/enemy-kinds.test.mjs`: 16 of 16 pass.

| Check | Result |
|---|---|
| createEnemy({kind:"sprout"}) gives kind sprout, hp 1 | pass |
| createEnemy({kind:"mushroom"}) gives hp 2 | pass |
| createEnemy({kind:"stump"}) gives hp 2 | pass |
| missing kind gives mushroom, hp 2 | pass |
| unknown kind ("dragon") gives mushroom, hp 2 | pass |
| prototype-like kinds (constructor, toString, __proto__, hasOwnProperty) fall back to mushroom | pass |
| ENEMY_KINDS has exactly mushroom, sprout, stump | pass |
| ENEMY_KINDS hp values: mushroom 2, sprout 1, stump 2 | pass |
| models.js ENEMY_LOOKS matches ENEMY_KINDS keys | pass |
| mushroom triangles <= 600 (body + 2 feet + leaf) | pass (500) |
| sprout triangles <= 600 | pass (308) |
| stump triangles <= 600 | pass (506) |
| mushroom vertex data finite, colours in 0..1, arrays consistent | pass |
| sprout vertex data finite, colours in 0..1, arrays consistent | pass |
| stump vertex data finite, colours in 0..1, arrays consistent | pass |
| unknown look name builds the same geometry as mushroom | pass |

Triangle counts were also printed directly from `triangleCount` with the forest theme: mushroom 500, sprout 308, stump 506. These match the Coder's notes.

`npm test` (full suite): 683 tests, 682 pass, 0 fail, 1 todo. The todo is the known barrier tunnelling limitation (`tests/barrier.test.mjs`, marked KNOWN LIMITATION, already in the suite before T29). The runner prints a "failing tests" heading for that todo, but its own summary shows fail 0. Exit code 0. The earlier count in the Coder notes (666) plus 16 new tests gives 682, which agrees.

`npm run build`: exit 0, built in about 6 s, no errors. Only the usual large-chunk size notes.

## Failures
None.

## Notes
- `src/world/setpieces/floors.js` `enemyClearing` does not pass a `kind` (checked by grep: no "kind" in the file). So clearing enemies are all mushrooms. This matches the Coder's own note. It is not a failure of T29's acceptance criteria, but the Coder's stated plan for those enemies is not done. Not tested by a test, because it is outside T29's files.
- Each look's two feet are counted in the triangle total, as the Coder did.

## Not run
- Screenshots in `team/reports/T29-shots/` were not inspected by me. Looks, poof colours and hit tint are visual and need a browser.
- In-game behaviour (lock marker, homing, patrol with the stump's 0.6x pace, hit flash) was not exercised. The logic is shared with the existing tests in `tests/enemy.test.mjs`, which pass. The actor code in `src/actors/enemies/index.js` is Babylon-bound and was not run in Node.
- Dev server play was not run.

## For the user's browser checklist
- Grumpy mushroom, pebble sprout and mossy stump look different at a glance, are cute rather than scary, and do not look like any licensed character.
- Each kind's size reads right: mushroom medium, sprout small, stump large.
- The sprout dies in one hit. The mushroom and stump take two hits.
- Hit tint and poof sparkles use the forest theme colours and differ per kind.
- Lock marker sits well above the small sprout (the Coder noted it sits at y + 1.6 for every look).
- The stump moves more slowly than the others.
- Clearing enemies are all mushrooms until `enemyClearing` gets a `kind`.
