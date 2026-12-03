# T30-test report

**Verdict:** PASS

## Commands run
```
node --test tests/animals.test.mjs
npm test
npm run build
```

## Results

`node --test tests/animals.test.mjs`: 16 tests, 16 pass, 0 fail.

`npm test`: 699 tests, 698 pass, 0 fail, 1 todo (the existing barrier tunnelling "KNOWN LIMITATION" todo, unchanged). Exit code 0. The 698 passing = Coder's 682 + the 16 new tests. The runner's "failing tests" heading lists only that todo entry, as in earlier reports.

`npm run build`: built in 6.87 s, exit 0 (Vite, `dist/` written).

| Check | Result |
|---|---|
| placeAnimals: bunny 3.0 m from rail dropped, 3.5 m kept | pass |
| box footprint + 0.5 m margin: centre, inside margin (x and z) dropped; outside margin kept | pass |
| ramp footprint + 0.5 m margin: beside, before start, past end; outside margin kept | pass |
| unknown kind, NaN x, Infinity z, missing x, null def dropped; valid owl kept | pass |
| empty / undefined defs give [] | pass |
| firefly cap: 12 + 12 + 10 + 2 kept, following swarm dropped, total 36 | pass |
| firefly count clamp: 0 and -5 to 1, 99 to 12, 3.7 floors to 3, undefined and NaN use 6 | pass |
| non-firefly count is 1 | pass |
| y defaults to rail height at nearest point (1.5 at midpoint of rising segment); explicit y kept | pass |
| bunny area shrunk to 0.4 m when 4 m from rail (requested 2.5) | pass |
| stepWander bunny, 20,000 steps at 1/60 s: stays within 2.5 m of home, finite, and moves beyond 0.5 m | pass |
| stepWander same seed gives identical walk | pass |
| flutterAt deterministic and within area (4 times) | pass |
| fireflyAt deterministic, glow in 0.15..1, finite | pass |
| activeRange: 80 m inclusive, 80.01 false, both sides | pass |
| shouldDispose: 120 m strictly beyond, both sides | pass |

## Failures

None.

## Not run

- In-game check with a real stage: no stage has animals yet (`forest.json` `animals: []`), so placement through `src/world/stage.js` and `src/main.js` was not exercised.
- `team/reports/T30-shots/` screenshots: not part of this job and not checked by the Tester.
- Visual look, owl blink in motion, fps with many animals on a phone: needs a person (see browser checklist).

## Notes on the tests

- No existing test was changed. The new file is `tests/animals.test.mjs`.
- The rail and footprint values in the test are local fixtures (straight rail along +z, one box, one ramp). They are not read from a stage file.
- Animals do not collide with Mikoy and nothing is registered with the world, so there is no collision test.

## For the user's browser checklist

- Once a stage has animals in its `animals` list, walk Mikoy past them: bunnies hop beside the clearing, fawns graze and look up, owl turns its head and blinks, butterflies flutter, fireflies glow softly.
- No animal stands on the path or sits inside a floor or ramp.
- Frame rate stays smooth with a full set of animals (phone).
