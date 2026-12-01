# T08 test report

**Verdict:** PASS

Scope: pure logic only. `src/logic/shot.js` (cooldown, aim assist), `src/logic/enemy.js` (state machine, hits, poof, canHurt), `src/logic/health.js` (`grantInvuln`). Visuals, aim feel, bolt pooling and contact damage in `src/main.js` are browser checks (see below).

## Commands run
```
node --test tests/shot.test.mjs tests/enemy.test.mjs tests/health-invuln.test.mjs
npm test
npm run build
node <scratchpad>\idle-probe.mjs   (one-off probe, not kept in tests/)
```
Scratchpad probe path: `C:\Users\IHSAND~1\AppData\Local\Temp\claude\273fec3e55f3b44c\c81d9f53-b178-43a9-8891-47890b05b94d\scratchpad\idle-probe.mjs`

## Results

New files (73 checks, all pass):

| Check | Result |
|---|---|
| shot: cooldown defaults 0.3 s, custom cooldown works | pass (2) |
| shot: first shot fires at time 0 and at any later time | pass (2) |
| shot: 0.2999 s after a shot is refused; exactly 0.3 s is allowed | pass (2) |
| shot: refused attempt does not restart the cooldown; cooldown counts from last accepted shot | pass (2) |
| shot: holding fire at 0.1 s ticks fires only at 0, 0.3, 0.6 s | pass |
| shot: cooldown 0 allows every call | pass |
| shot pickTarget: nearest wins regardless of order; flat x/z distance; returns same object | pass (3) |
| shot pickTarget: range 14 m edge (14 in, 14.01 out); custom range | pass (3) |
| shot pickTarget: 35 deg cone edge (34 in, 35 in, 36 out); symmetric; follows facing yaw; custom coneDeg; nearer out-of-cone loses | pass (8 incl. above) |
| shot pickTarget: enemy on top of origin counts as in front | pass |
| shot pickTarget: dead enemies skipped; only dead gives null; no enemies gives null; all out of range / out of cone gives null; origin used as start | pass (6) |
| enemy: createEnemy defaults (idle, 2 HP, alive, not removed); patrol with 1 point becomes null | pass (3) |
| enemy: idle with player within 6 m waits 1.0 s, then wobbles | pass |
| enemy: wobble lasts 0.6 s, does not move, then hops | pass |
| enemy: hop direction locked toward player; covers 0.75 m (1.5 m/s x 0.5 s), returns to idle; keeps direction if player moves | pass (3) |
| enemy: full cycle idle -> wobble -> hop -> idle -> wobble | pass |
| enemy: wobble with player beyond 6 m returns to idle without hop; idle with far player never wobbles | pass (2) |
| enemy: aggro edge (6.00 m near, 6.01 m not) | pass (2) |
| enemy patrol: 0.8 m/s toward point; switches and turns back at arrival; no move while player near; no patrol = stays put | pass (4) |
| enemy: first hit -> "hit", 1 HP, flash 0.2 s fades; second hit -> "defeated", poof; n=5 clamps at 0; repeated damage is a no-op; hit during wobble keeps telegraph | pass (6) |
| enemy poof: holds 0.5 s without moving, then removed; not interrupted by player | pass (2) |
| enemy canHurt: true in idle/wobble/hop; true after one hit; false while poofing; false after defeat in hop; false after removal | pass (5) |
| health grantInvuln: 1.5 s window from now, no heart taken, returns same object | pass (2) |
| health grantInvuln: 1.49 s invulnerable, 1.5 s not; hit inside ignored; hit at end is hurt | pass (3) |
| health grantInvuln: custom invulnTime 2 s; replaces (not extends) existing window; at 0 hearts does not refill | pass (3) |
| health grantInvuln: respawn after fall (2 hearts kept, touch ignored); respawn after last heart (fall, refill, grant gives 3 hearts and window); window expires; refill after grant clears it | pass (4) |

Full suite (`npm test`): **272 of 272 pass, 0 fail** (the 199 from the Coder's notes plus these 73).

Build (`npm run build`): **ok**, exit code 0, `built in 1.75s`.

Totals for the new checks: 73 passed, 0 failed.

## Failures
None. No existing test was changed. No application code was edited.

## Observations (not failures)
1. **Idle timer is not reset while patrolling (src/logic/enemy.js, `updateEnemy`, idle branch).** The 1.0 s wait before a wobble counts `e.t` from the last state change, and `e.t` keeps growing during patrol. Probe output: an enemy that patrolled for 2 s, then sees the player at 3 m, goes straight to `wobble` with `t = 0` (no 1 s pause). An enemy that was just hopping/returning to idle does wait 1.0 s. The design doc ("idle -> wobble (0.6 s telegraph)") does not mention any idle wait, so the 1.0 s constant `ENEMY.idleTime` is an undocumented addition. This is not pinned by a test. Commander to decide whether to keep the wait and reset the timer when patrol starts, or drop it.
2. A hit during the wobble does not cancel the telegraph (pinned by a test, since the design is silent).
3. `grantInvuln` replaces the window rather than extending it (pinned by a test).
4. `main.js` `applyHealthResult` calls `refill` before `grantInvuln`, as required. If that order were reversed, the window would be cleared (shown by the last health test).

## Not run
- `src/actors/bolt.js` and `src/actors/enemyBlob.js` (Babylon visuals, pooling). No headless Babylon run was done, so the "no per-shot allocation after warm-up" criterion is not checked.
- `src/main.js` `updateCombat`: the wiring of `tryShoot` -> `pickTarget` -> bolt, the contact check (flat distance < 0.6 + player radius, vertical overlap, `canHurt`), and the `damagePlayer()` call. These need the browser or a Babylon scene. The pure pieces they call are tested above.
- `npm run dev` and any in-browser play (needs a browser).
- The enemy ground check (enemies refusing steps off ground via `world.groundHeight`) is in `main.js`, not in `enemy.js`, so it is not tested here.

## For the user's browser checklist
- Hold J (or the shoot button) on the forest stage: bolts fly as sparkly stars with a short trail, one every 0.3 s while held.
- Stand so a blob is roughly in front (within about 35 deg): the bolt curves toward or lines up with the blob (aim assist feel). Stand off to the side: the bolt goes straight ahead.
- Blob shape reads as a soft rounded blob with eyes; it flashes on the first hit; the second hit makes it shrink and sparkle away.
- Walk into an awake blob: lose one heart, Mikoy blinks for about 1.5 s, the blob passes through during that time.
- Walk into a blob while it is poofing: no damage.
- Blob wobbles (telegraph) before it hops at you; check that the pause before the wobble (see observation 1) feels right for a 7-year-old.
- Blob never hops off a ledge.
- Fire rapidly for 20+ seconds and watch frame rate (`?stats`): no slowdown from bolt or sparkle allocation.
- After a respawn (fall or last heart), walking into a blob right away does not hurt.
