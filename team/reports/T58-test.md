# T58-test report

**Verdict:** PASS

All 9 new T58 checks pass. The full `npm test` run exits 0 with 0 failures. The app code was not changed and no existing test was edited.

## Commands run
```
node --test tests/t58.test.mjs
npm test
```

`npm test` was run twice (once for the counts, once to capture the exit code and the log in the scratchpad). Both runs gave the same counts.

## Results
New file `tests/t58.test.mjs`: 9 checks, 9 pass, 0 fail.

Full suite (`npm test`): 1128 tests, 1126 pass, 0 fail, 1 skipped, 1 todo. Exit code 0.

| Check | Result |
|---|---|
| audioPaths("title") gives bgm "/audio/title/title.mp3" | pass |
| audioPaths("title") follows the base argument ("", "/super-koy/") | pass |
| audioPaths("title") has no ambience (null) | pass |
| audioPaths: stage ids (forest, snow, candy, snow_mountain-2) still give bgm and ambience | pass |
| audioPaths("Title") (capital T) is a normal stage id, not the title track | pass |
| audioPaths: bad ids still give null (null, undefined, "", 5, {}, [], "../title", "title/..", "a b", "title?x=1", "ti.tle") | pass |
| GEM.radius is still 0.7 m (same value as tests/gems.test.mjs) | pass |
| collectGems default radius: gem at 0.9 m collected, gem at 1.2 m not collected | pass |
| public/audio/title/title.mp3 exists, has an MPEG/ID3 header, and is > 100 KB (1,633,175 bytes) | pass |

## Failures
None.

## Notes
- The gem check uses the pure logic in `src/logic/gems.js`. The T58 Coder notes say the gem scale change is a Babylon-side change (`src/actors/gems.js`), so the 0.7x size itself is not testable here. Only the pickup radius is checked.
- The one todo in `npm test` is `tests/barrier.test.mjs:84` ("KNOWN LIMITATION - one 60 m move jumps over the wall (tunnelling)"). It is a pre-existing, deliberately marked todo, not a T58 result. It prints a warning but does not count as a failure.
- The one skip is pre-existing and not from T58.

## Not run
- Title music actually playing in a browser (first-tap start, loop, fade-out on Start, return on going back to the title, Sound Off mute). Needs a browser and an audio device.
- The 0.7x gem size and the gold, glossy look. Those are visual and need a browser or screenshots.
- `npm run build`. Not part of this task's request.
- `npm run test:stages`. Not part of this task's request.

## For the user's browser checklist
- Open the title screen: after the first tap, the title music should start, loop without a gap, and be quiet enough for a child.
- Press Start: the title music should fade out with the fade to black, and the stage music should then start as before.
- Pause and go back to the title (and clear a stage to the title): the title music should come back.
- Turn Sound Off: the title music should be silent. Turn it back on: it should return.
- Gems: they should look gold and glossy, and be about 30% smaller than before.
