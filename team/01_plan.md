# Plan — Game version 1

Status: **Draft, waiting for GATE 1** (2026-12-02)
Brief: `team/00_brief.md`. Stack (decided): Babylon.js + Vite, Capacitor for the Android APK,
Home-Screen web app on GitHub Pages for iPhone. Earlier concept/bake-off: `team/archive/concept/`.

## What version 1 is
Mikoy runs through 3 short stages (magical forest, magic snow mountain, candyland), 3-5 minutes
each, behind-the-character rail camera, walk/sprint/jump/magic shot, gentle enemies, roaming animals,
hearts + checkpoints, no game over. Touch first, gamepad optional.

## Decision 1 — How Mikoy is made (biggest art question)
| Option | How | Quality | Cost / risk |
|---|---|---|---|
| **A. Built in code from shapes** | Chibi body from spheres/capsules/cones (big head, hair, ears hairband, dress), animated in code (bob, leg/arm swing, jump squash) | Cute and consistent with a low-poly world; limited detail | Cheapest; agents can do it fully; easy to tweak colours |
| **B. Script-generated GLB with a skeleton** | A Python/Node script builds the mesh + bones + Idle/Run/Jump/Shoot clips and exports `.glb` | Better animation (real skinning) | Medium; harder to get pretty |
| **C. Blender model** | Made in Blender by you or a hired artist, exported as `.glb` | Best | Needs Blender skills or money |
| **D. AI 3D generator + auto-rig** | Concept image → AI tool (e.g. Meshy, Tripo) → auto-rig + animations | Good, fast | External accounts, licence terms per tool, less control |
**Recommendation: A now, with the code arranged so a GLB (B/C/D) can replace it later** without
touching gameplay. Same approach for enemies and animals.

## Decision 2 — How stages are built
**Recommendation:** each stage is a JSON file (path pieces, platforms, hazards, checkpoints, enemies,
animals, decorations) plus a small biome theme (colours, sky, props, fog). Built from reusable
low-poly pieces made in code. An agent can write and adjust stages as text; a hidden `?debug` free
camera helps check them. (Alternative: a visual level editor — much more work, not for v1.)

## Decision 3 — Gameplay rules (proposed, gentle)
- **Hearts:** 3. A hit costs 1 heart, with 1.5 s of blinking safety. Losing all 3 → back to the last
  checkpoint with hearts refilled. Falling off → back to the checkpoint, costs 1 heart.
- **Checkpoints:** about every 30-45 s of play. A glowing stone that lights up when passed.
- **Magic shot:** a sparkly star bolt, 1 shot per 0.3 s, gentle **aim assist** toward the nearest
  enemy in front (so a 7-year-old can hit things).
- **Enemies:** one kind per stage, slow, telegraphed (they wobble before moving), defeated by 1-2
  shots with a soft "poof" into sparkles. Forest: grumpy mushroom; snow: snowball puff; candy:
  sour gummy. No boss in v1.
- **Animals:** 2-3 kinds per stage, purely decorative, wander slowly, never block the path.
- **Collectibles (to confirm):** small glowing gems along the path, a count shown at the stage end
  only. Gives a reason to explore and to walk back.
- **Stage end:** a portal; a calm "Stage clear!" screen with gems found; next stage unlocks.
- **Progress saved** on the device (which stages are unlocked).

## Decision 4 — Sound (to confirm)
Simple synthesized sound effects (jump, shot, poof, gem, checkpoint) in Web Audio. Background music:
royalty-free tracks you choose, or none in v1.

## Delivery — milestones (one at a time, each ends with a Gate 2 play test)
| Milestone | Contents | You can test |
|---|---|---|
| **M1 Foundation** | Real game project at the repo root (based on the proto code), title screen, stage loader, hearts/checkpoints/respawn, magic shot + 1 placeholder enemy, Mikoy built in code, forest stage as a grey-box. **Cloud builds: APK on GitHub Releases + web app on Pages.** | Install the APK on the S23+, play a grey-box forest with a gamepad |
| **M2 Magical forest** | Forest art (trees, mushrooms, glowing flowers, fog), forest animals, mushroom enemy, gems, sounds, stage clear screen | The first real stage, start to finish |
| **M3 Snow + candy** | Two more stages with their themes, animals and enemies; stage select | All 3 stages |
| **M4 Polish** | Difficulty tuning after watching Mikoy play, music, settings (volume, controls size), iPhone check when available | Release candidate |

Repo layout from M1: `src/` (game), `public/stages/*.json`, `tests/`, `.github/workflows/`.
`proto/` stays as a reference.

## Risks
- Hand-written collision must stay solid as stages get bigger (tests + a debug view).
- iPhone performance unverified until an iPhone is available.
- Touch feel only proven on a real device — each milestone ends with you playing on the S23+.
- A code-built Mikoy may look simpler than you imagine; the GLB swap path keeps that open.

## Approval
**GATE 1 passed 2026-12-02** — owner: "Approve, start M1". Decisions:
- Mikoy, enemies, animals: **built in code now, GLB swap later** (Option A).
- Collectibles: **yes, glowing gems**, count shown only at the stage end.
- Sound: **effects now (synthesized), music later** (M4).
- Gameplay rules in Decision 3 accepted as proposed.
Work continues on branch `milestone/m1-foundation`.
