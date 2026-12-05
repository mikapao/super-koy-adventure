# T55-test report

**Verdict:** FAIL

Two new checks fail because `fadeValue` and `loopOffset` return NaN for NaN input (the acceptance-style check "finite for bad input" was not met). The app code was not changed. The tests were not weakened.

## Commands run
```
node --test tests/t55-music.test.mjs
node -e "import('./src/audio/music.js').then(...)"   (probe of the bad-input outputs)
npm test
```

## Results
Targeted file: 16 checks, 14 pass, 2 fail.
Full suite (`npm test`): 1089 tests, 1085 pass, 2 fail, 1 skipped. The 2 failures are the two T55 checks below. The 1 skip is not from T55 (not investigated; it was already in the suite).

| Check | Result |
|---|---|
| Volume constants: MUSIC_VOLUME 0.35, AMBIENCE_VOLUME 0.5 | pass |
| audioPaths("forest") gives /audio/forest/bgm.mp3 and ambience.mp3 | pass |
| audioPaths paths follow the base argument ("", "/super-koy/") | pass |
| audioPaths accepts letters, digits, _ and - | pass |
| audioPaths returns null for bad ids (null, "", non-string, "../x", "a/b", "a b", "a.b", etc.) | pass |
| fadeValue: 0 at start, target at fade end, monotonic up and down | pass |
| fadeValue: clamped outside [0, dur] | pass |
| fadeValue: zero or negative duration jumps to target | pass |
| fadeValue: finite for bad numeric input | FAIL |
| loopOffset: wraps into [0, duration) | pass |
| loopOffset: negative elapsed wraps back into range | pass |
| loopOffset: result in [0, duration) over a grid of inputs | pass |
| loopOffset: duration 0, negative or NaN gives 0 | pass |
| loopOffset: finite for bad offset or elapsed input | FAIL |
| createMusic(stub with null getContext/getOutput): start with bad id, fadeOut, resume, stop do not throw | pass |
| createMusic(null-context stub): resume, fadeOut, stop(true) do not throw | pass |

## Failures

### 1. fadeValue: finite for bad numeric input (tests/t55-music.test.mjs, line ~77-90)
- Did: called `fadeValue` with bad numbers.
- Expected: a finite number for each bad input.
- Actual (probed directly):
  - `fadeValue(0, 0.35, 0.5, NaN)` gives NaN
  - `fadeValue(0, 0.35, NaN, 1.5)` gives NaN
  - `fadeValue(0, 0.35, 0.5, Infinity)` gives 0
  - `fadeValue(0, 0.35, Infinity, 1.5)` gives 0.35
  - `fadeValue(0, 0.35, -Infinity, 1.5)` gives 0
  - `fadeValue(0, 0.35, 0.5, -Infinity)` gives 0.35
- Cause: in `src/audio/music.js` (lines 16-19) the `dur <= 0` and `t >= dur` / `t <= 0` guards do not catch NaN, so the linear formula runs with NaN. Infinity values are finite-safe; only NaN gives NaN.
- Impact: a NaN gain would be passed to `linearRampToValueAtTime`. Low risk in practice because the callers pass `ctx.currentTime` and constants, but the stated requirement is not met.

### 2. loopOffset: finite for bad offset or elapsed input (tests/t55-music.test.mjs, line ~121-128)
- Did: called `loopOffset` with NaN offset, NaN elapsed, and Infinity offset.
- Expected: a finite number.
- Actual: `loopOffset(NaN, 1, 10)` gives NaN; `loopOffset(0, NaN, 10)` gives NaN; `loopOffset(Infinity, 1, 10)` gives NaN.
- Cause: `src/audio/music.js` line 24, the modulo of NaN or Infinity is NaN. The guard only checks `duration > 0`.
- Impact: `halt()` (line 58) stores this as `tr.offset`, and the next `start(0, tr.offset)` would get NaN. Low risk, since `startedAt` comes from `ctx.currentTime`, but it is a real gap.

Suggested fix for the Coder (not applied by me): treat non-finite inputs as 0 in both helpers, for example `if (!Number.isFinite(t)) return from;` in `fadeValue`, and a `Number.isFinite` check on `offset` and `elapsed` in `loopOffset`. The tests will then pass without any change.

## Not run
- `createMusic(...).start(validId)` with a real or stub AudioContext. Not run: with no context it polls for up to 5 minutes, so it cannot be run as a quick Node test. A stub with a fake context (fetch and decodeAudioData mocked) was not written; it would be a new check, not in the task's list.
- Real MP3 decode and the gapless loop. Not run: needs a browser audio context. The owner files (`public/audio/forest/*.mp3`) were not decoded in this session.
- Fade and mute behaviour at runtime (Sound On/Off, pause, stage clear). Not run in Node. Needs a browser or a Web Audio stub.
- The 1 skipped test in `npm test` was not investigated; it is not part of T55.

## For the user's browser checklist
- Start a forest stage after the first tap: music and ambience should be audible, calm, and fade in over about 1.5 s.
- Pause the game: sound fades out in about 0.6 s; resume: it continues from the same place.
- Clear the stage: music fades out.
- Turn Sound Off: all audio, including music, goes quiet; Sound On restores it.
- Loop is seamless (no click at the loop point) on Android and iPhone.
- Music sits under the chimes (SFX).
