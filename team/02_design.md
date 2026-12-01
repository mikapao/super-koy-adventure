# Design — Bake-off: movement slice in Babylon.js and Godot 4

Status: **Draft** (2026-12-02). Plan: `team/01_plan.md` (Gate 1 passed: bake-off).
Goal: two throwaway prototypes that are as identical as possible, so the owner can compare feel,
fps, size and start time on the Samsung S23+. Placeholder shapes only, no art, no sound.

## Folder layout
```
proto/
  spec.json          shared tuning numbers and track layout (both prototypes read the same values)
  babylon/           Vite + @babylonjs/core, plain JS (ES modules)
    src/logic/       pure logic, no Babylon imports -> unit-tested with node --test
  godot/             Godot 4 project (text .tscn/.gd files), single-threaded web export
tests/               node --test files for proto/babylon/src/logic
```
The real game is built later in the winning stack; `proto/` is kept only as a reference.

## Test track (identical in both, defined in `proto/spec.json`)
A linear path about 80 m long, 6 m wide, with low side walls, in this order:
1. Start pad + straight run (practise walking/sprinting)
2. A 2 m gap (jump)
3. A 1 m step up, then a 1 m step down
4. A 90° left turn through a narrow walled corridor (camera wall-collision test)
5. Three small floating platforms with 1.5 m gaps (precision jumps)
6. A gentle ramp up and a ramp down
7. Goal flag. Touching it shows "Goal!" and a Restart button
Falling below the track respawns at the last of 3 checkpoints (start, after step 3, after step 5).
Colours: soft flat colours, sky gradient, one directional light, cheap blob shadow under the player.

## Player (capsule placeholder, ~1.2 m tall)
| Parameter (spec.json) | Value |
|---|---|
| walkSpeed / sprintSpeed | 4 / 7 m/s |
| accel / decel | 30 / 40 m/s^2 (snappy, not slippery) |
| jumpHeight | 1.6 m; gravity 25 m/s^2; fall gravity x1.6 |
| variable jump | releasing jump early cuts the rise (x0.5 upward velocity) |
| coyoteTime | 0.12 s after leaving a ledge, jump still works |
| jumpBuffer | 0.15 s: a jump pressed just before landing fires on landing |
| turnSpeed | the capsule faces its movement direction, turning at 720°/s |
Movement is **camera-relative**: stick up = away from the camera. She can turn and walk back along
the track freely (brief requirement).

## Camera — "rail behind" (Crash-style)
- The track has a centre-line spline in spec.json. The camera sits behind and above the player's
  closest point on that spline (distance 7 m, height 3.5 m), looking slightly ahead along the track.
- When she walks backwards the camera retreats along the rail and keeps facing forward, so the
  path stays readable (like Crash). It never spins around to face backwards.
- Smoothing: position lerp ~8/s. Wall collision: raycast from player to camera, pull the camera in
  to just before the hit; never closer than 2 m.
- Babylon: hand-written (UniversalCamera positioned each frame + scene.pickWithRay).
  Godot: Path3D for the spline, SpringArm3D for wall collision.

## Controls
- **Touch:** floating joystick on the left half of the screen (appears where the thumb lands,
  radius 60 px, dead zone 10%). Right side: big round buttons **Jump** (largest), **Sprint** (hold),
  **Shoot** (does nothing in the bake-off except a small flash; it only tests button layout).
  Buttons >= 80 px, multi-touch (move + jump at once).
- **Gamepad (if connected):** left stick move, A/Cross jump, B/Circle shoot, right trigger or
  X/Square sprint. Works only on https (Gamepad API needs a secure context).
- **Keyboard (desktop testing only):** WASD/arrows, Space jump, Shift sprint, J shoot.

## Measurement overlay (top-left, small)
fps (1 s average), min fps over last 10 s, frame time ms, time from page open to first frame.
Hidden unless the URL has `?stats`. Download size is measured from the build output.

## How the owner plays them
Gamepad and fullscreen need https, so both prototypes are published to **GitHub Pages**:
`.../super-koy-adventure/babylon/` and `.../super-koy-adventure/godot/`, by one GitHub Actions
workflow (Godot is exported headless in CI). This needs a push, which needs the owner's OK.
Local desktop check: Babylon `npm run dev`; Godot via the editor or a local export.

## Contracts (pure logic, Babylon side — tested by the Tester)
`proto/babylon/src/logic/controller.js`
- `createController(spec)` -> state object
- `step(state, input, dt, grounded)` -> `{ vx, vy, vz, jumped }`
  - `input = { moveX, moveY (-1..1, camera-relative already resolved to world x/z), jumpPressed, jumpHeld, sprint }`
  - implements accel/decel, coyote time, jump buffer, variable jump, fall gravity
`proto/babylon/src/logic/rail.js`
- `closestOnRail(points, pos)` -> `{ t, point, tangent }`
- `cameraTarget(points, playerPos, spec)` -> `{ position, lookAt }`

## Comparison scorecard (filled in by the owner after playing; goes in team/analysis/bakeoff.md)
fps avg/min on S23+, start time, download size, jump feel (1-5), camera readability (1-5),
touch comfort (1-5), "which one would Mikoy enjoy more?".

## Decisions during the build
- 2026-12-02 (T01): Babylon's `moveWithCollisions` misbehaved in headless tests, so the Babylon slice
  uses a hand-written `src/collision.js`. Accepted for the prototype and noted on the scorecard as a
  point against Babylon. **T03 uses Godot's own CharacterBody3D collision**, not a copy of collision.js,
  so each engine is judged on its own tools.
- Tester findings to fix in T02: jump height depends on frame rate (1.675 m at 60 fps vs 1.6 m design;
  dt cap 0.05 s makes slow devices jump higher) — use a fixed physics step; rail `point.y` not
  interpolated (unused today).

## Task list
| Task | What | Files | Model |
|---|---|---|---|
| T01 | `spec.json` + Babylon scaffold, test track, player, logic modules, rail camera, keyboard | `proto/spec.json`, `proto/babylon/**` | Sonnet |
| T02 | Babylon touch joystick + buttons, gamepad, `?stats` overlay, goal/checkpoints polish | `proto/babylon/**` | Sonnet |
| T03 | Godot project: same track/player/camera/controls/overlay from `spec.json` | `proto/godot/**` | Sonnet (Opus if T03 fails once) |
| T04 | GitHub Actions: build Babylon + export Godot web, publish both to Pages | `.github/workflows/bakeoff.yml`, `proto/godot/export_presets.cfg` | Sonnet |
Tester runs after T01, T02 (logic tests for controller/rail) and does build checks for T03/T04.
