# Plan — Milestone "concept" (stack choice)

Status: **Draft, waiting for GATE 1** (2026-12-02)
Source: `team/analysis/stack-options.md` (Analyst, unverified general knowledge — no browsing).

## Options and trade-offs
| Stack | Strengths | Weaknesses |
|---|---|---|
| **Babylon.js + Capacitor** | Follow camera with collision, gamepad manager, virtual joystick, physics built in. All text code, so agents can write and test it. Small download (1-3 MB engine). Free, Apache-2.0 | Character controller feel is hand-tuned |
| **Godot 4** | Best platformer feel out of the box (CharacterBody3D, SpringArm3D camera). Free, MIT | Heaviest and riskiest on iPhone web (large Wasm, memory). Scenes are set up in its editor, so agents test less |
| **Three.js + Capacitor** | Smallest runtime, all text | Camera, collision and controller all hand-written |
| **Unity** | Strong tooling | Heavy, iPhone web memory risk, CI licence needed, editor-bound. Not recommended |

Key constraint: a free iPhone install means a Home-Screen web app (a native iPhone build needs a Mac and a paid Apple account). So iPhone browser performance decides the stack.

## Recommendation
Two-step decision, so we choose on evidence rather than guesses:

1. **Prototype bake-off (small):** build the same movement slice in **Babylon.js** and **Godot 4 web** —
   walk, sprint, jump with coyote time and jump buffering, a few walls and gaps, a free-turning
   behind-the-character camera that never clips walls, touch joystick + buttons, gamepad if present.
   Placeholder shapes only, no art. Owner plays both on a real Android phone and an iPhone and we
   measure fps, download size and start time.
2. **Pick the winner**, then plan the real build (Mikoy model, 3 stages, enemies) and the free GitHub
   Actions pipeline (APK on Releases, web on Pages) for that stack only.

If the owner prefers to skip the bake-off: go straight to **Babylon.js + Capacitor**.

## Questions for the owner (with this gate)
- Bake-off first, or go straight to Babylon.js?
- Which real phones will we test on (models), so "mid-range" is concrete?
- Any upper limit on download size for the web version?

## Approval
**GATE 1 passed 2026-12-02.** Owner chose "Bake-off first" (Babylon.js vs Godot 4 movement slice).
Test device named by the owner: **Samsung S23+ (Android phone)**. Note: the S23+ is a high-end phone,
so 30 fps on it does not prove mid-range performance. Download-size limit: not given.
**Revision 1 (owner, 2026-12-02): "go with babylon".** Bake-off stopped after the Babylon slice (T01,
T02 done); Godot slice T03 cancelled. **Stack decided: Babylon.js + Vite + Capacitor** (APK) and a
Home-Screen web app on GitHub Pages (iPhone). T04 narrows to publishing the Babylon build only.
Known Babylon trade-offs accepted: hand-written collision (`proto/babylon/src/collision.js`), iPhone
web performance still unverified.
**No iPhone available yet (owner, 2026-12-02).** The bake-off is judged on the S23+ only; the iPhone web
risk (worst for Godot) stays open and must be re-checked when an iPhone is available, before release.
