# T32a test report

**Verdict:** PASS (rework run, 2026-12-04; the first run FAILED on the m2b-demo sprint bot, see "Run 1" below)

## Commands run
```
node --test tests/t32a-platforms.test.mjs tests/movers-collision.test.mjs
node --test tests/v2-demo-bots.test.mjs
npm test
npm run build
```
Scratch traces (not in the suite, Tester's scratchpad only): `dbg2.mjs`, `exp3.mjs`, `exp4.mjs` from the first run.

## Results (rework run)

`npm test`: 903 tests, 901 pass, 0 fail, 1 skipped, 1 todo. The todo is the existing `barrier.test.mjs` "KNOWN LIMITATION - tunnelling" test (its failing output is printed under "failing tests" but it is marked todo, so the runner counts it as not failed). `npm run build`: exit 0.

### Collision (tests/movers-collision.test.mjs, tests/t32a-platforms.test.mjs)
| Check | Result |
|---|---|
| guard test replaced by "she can step off the open side over the gap and falls" | pass |
| the other 9 movers-collision tests | pass |
| 45-degree yawed platform is solid only along its rotated axes (public groundHeight agrees) | pass |
| 45-degree yawed platform can be ridden (carried z 0 to 3, height unchanged) | pass |
| stepping off mid-gap falls; last safe point on the lead floor (z 1 to 2.4), y 0, not on a mover | pass |
| LAND_PAD: centre at x=1.95 lands (public groundHeight there is -Infinity); x=2.05 lands; x=2.2 falls | pass |
| natural movingPlatform at PI/4 emits `yaw` with w=PW, d=P; yaw 0 and PI/2 emit no `yaw` | pass |

### Bots (tests/v2-demo-bots.test.mjs), rework run
| Stage | Bot | Outcome | Time | Jumps | Falls | Result |
|---|---|---|---|---|---|---|
| sections-demo | walk | goal | 62.3 s | 8 | 0 | pass |
| sections-demo | sprint | goal | 38.6 s | 8 | 0 | pass |
| m2b-demo | walk | goal | 52.1 s | 0 | 0 | pass |
| m2b-demo | sprint | goal | 30.7 s | 0 | 0 | pass |
| m2a-test | walk | goal | 1459.8 s | 160 | 0 | pass |
| m2a-test | sprint | goal | 894.5 s | 160 | 0 | pass |

m2a-test sprint segments: spawn->cp1 157.5 s, cp1->cp2 144.0 s, cp2->cp3 143.9 s, cp3->cp4 143.9 s, cp4->cp5 160.9 s, cp5->goal 144.3 s. All at least 120 s (pass).
Checkpoint lighting (sections-demo, m2a-test; walk and sprint): pass.

Bot rules now in the file (see header, lines 7-22):
- (a) and (b) from the Coder notes, as before. Rule (b) still measures the 6 m platform distance from the point 1.5 m ahead.
- (c) Release sprint when a gap is within 3 m ahead (sampled every 0.5 m). Stops the braking overshoot.
- (d) While riding a platform, hold still until it is parked at its far end (progress 1) and static ground at her height is within 3 m ahead; then walk on.

Deviation from the brief: rule (d) says "static ground within 0.3 m ahead". I used "within 3 m ahead" with the parked-far-end check. Reason: the bot stands at the platform centre, so the far edge is 1.5 m away and the platform itself carries her there. A 0.3 m probe from the centre never sees the tail floor, and the bot stayed on the platform until the stuck check fired (run of the literal rule: m2b walk "stuck" at z=40.97, sprint "stuck" at z=41.32). With the parked-far-end check both m2b bots cross with no falls.

## Failures
None in the rework run.

## Run 1 (first run, before the rework; for the record)
- Result: 1 failure, the m2b-demo sprint bot "fell at z=46.87 y=-8.05, jumps 0" at 6.7 s. Walk bot passed.
- Trace: at 5.35 s the wait rule stopped her 0.8 m short of the lead-floor open end, but sprint deceleration carried her to z 39.11 into the gap. LAND_PAD caught her on the platform's near edge. The platform then parked at its near dock, and she walked off the far edge at z~42.2 at sprint (no rule stopped her). Scratch variants with a third rule (stand still on a platform with a gap ahead) and a 1.5 m probe still fell (z 46.60 and 47.11), so the rework above added rules (c) and (d) instead.

## Not run
- Mutation checks (for example LAND_PAD set to 0) to confirm the new tests fail when the behaviour breaks. No app code was edited, and I did not run the checks against a copy.
- `?stats` and the live game (Babylon scene, `hazards.js` drawing of turned platforms, respawn in `main.js`). The pure logic in `src/world` and `src/logic` was run; respawn was checked by reading `main.js`, not by running it.
- Visual checks, which are for the user.

## For the user's browser checklist
- Step off a moving platform in the game: she falls, the fall is gentle, and she respawns on the last solid ground before the gap.
- Walk and jump onto a turned (non-quarter-turn) moving platform after the `hazards.js` drawing change (a Commander trivial fix, not tested in a browser).
- Jump slightly early at a moving platform: she still lands on it.
- Sprint toward a gap with a platform: check the game's own braking feels right for a child (the bot releases sprint 3 m before a gap; the game itself does not do that).
