# T26-test report

**Verdict:** PASS

## Commands run
```
node --test tests/sfx.test.mjs
npm test
npm run build
```

## Results

`node --test tests/sfx.test.mjs`: 24 tests, 24 pass, 0 fail.

`npm test`: 564 tests, 563 pass, 0 fail, 1 todo (the existing barrier tunnelling "KNOWN LIMITATION" todo, unchanged; exit code 0). The 563 passing = Coder's 539 + the 24 new tests. The runner's "failing tests" heading lists only that todo entry, which is expected for a todo.

`npm run build`: built in 5.67 s, exit 0 (Vite, `dist/` written).

| Check | Result |
|---|---|
| midiToHz(69) === 440 | pass |
| midiToHz octave check (81 = 880 Hz, 57 = 220 Hz) | pass |
| envelope 0 at t=0 (attack > 0) | pass |
| envelope 0 at t = dur and after dur | pass |
| envelope 0 for t < 0 | pass |
| envelope 1 at attack peak | pass |
| envelope rises then falls, stays within 0..1 | pass |
| envelope with attack 0 gives 1 and no NaN | pass |
| MASTER_VOLUME === 0.4 | pass |
| MUTE_KEY === "ska.muted" | pass |
| loadMuted/saveMuted round-trip with fake storage | pass |
| loadMuted treats only "1" as muted | pass |
| loadMuted/saveMuted with null storage do not throw | pass |
| loadMuted/saveMuted with throwing storage do not throw | pass |
| SOUNDS has exactly the 10 names (button, checkpoint, clear, gem, hit, hurt, jump, land, poof, shot) | pass |
| every SOUNDS note valid (at >= 0, integer midi 0..127, dur 0..2 s, gain 0..1, known waveform, valid slideTo) | pass |
| createSfx(null) and createSfx() do not throw in Node | pass |
| createSfx(null): unlock and all 10 sound methods plus play() unknown name are no-ops that do not throw | pass |
| createSfx(null): setMuted/isMuted/toggleMuted change state correctly | pass |
| setMuted coerces to boolean | pass |
| createSfx reads mute from storage and saves toggles back | pass |
| createSfx with throwing storage: no throw, starts unmuted, in-memory mute still works | pass |
| THEMES.forest fog "#c9ffdc", fogStart 40, fogEnd 110 | pass |
| forest fogEnd >= ACTIVE_RANGE (80) and <= KEEP_RANGE (120) and <= 120, read from src/world/chunks.js | pass |

## Failures
None in the new tests or the build. In `npm test` the only non-passing entry is the existing todo in `tests/barrier.test.mjs:84` (known tunnelling limitation). It is recorded as todo and does not fail the run. Not a regression from T26.

## Test notes
- Fog check imports `src/world/chunks.js` after `loadMikoyEnv()` (tests/babylon-node.mjs), because chunks.js imports Babylon `Mesh`. Takes about 0.4 s.
- App code was not edited. Only `tests/sfx.test.mjs` was added. Test-file note: the Coder's wording "fogEnd >= the active range lower edge" was read as the +-80 m ACTIVE_RANGE edge, so the test asserts fogEnd >= 80 and fogEnd <= 120 (KEEP_RANGE). Both hold with fogEnd 110.
- Test scope: the sound-method no-op checks run with `createSfx(null)` in Node, where `window` is undefined, so no real AudioContext path is exercised. The Web Audio path (`unlock`, `play` scheduling, gain values) is not covered.

## Not run
- Real Web Audio playback (`createSfx` with an AudioContext): no browser or audio device in this run. Audio was not listened to.
- Wiring of sounds to game events in `src/main.js`, `src/ui/hud.js` (pause menu "Sound: On/Off" button, delegated button tick): not in the task's acceptance tests in Node. Not tested by this run.
- Screenshot `team/reports/T26-shots/forest-mist.png` was not re-checked by the Tester. The folder exists; the Coder recorded it.
- Fog visual on screen (mist, pop-in hiding): needs a browser.

## For the user's browser checklist
- Start `npm run dev`, open the forest stage, and walk along the rail. Mint mist should thicken from about 40 m and be near full by about 110 m. No chunk should visibly pop in at the edge of the mist.
- Jump, land, shoot, hit an enemy, collect a checkpoint, take damage, and clear the stage. Each should make a soft chime, at a comfortable volume, with no harsh or clipping sound.
- Open the pause menu, press "Sound: On/Off" to mute, reload the page, and confirm the mute is remembered. Confirm the button tick plays on menu buttons.
- Check that the sound does not start before the first tap or key press (browsers block audio until a gesture).
- Check the audio is quiet enough for a child to hear comfortably and that no sound repeats too fast.
