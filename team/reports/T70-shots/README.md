# T70 browser check (Commander, 2026-12-07, Ubuntu server)
Chrome 158 unpacked without root into ~/.local/opt/chrome (`dpkg-deb -x` of the official .deb); run the tools with
`CHROME=$HOME/.local/opt/chrome/opt/google/chrome/chrome TMPDIR=/tmp/ska` (a short TMPDIR: Chrome refuses long socket paths).
Dev server: `npm run dev -- --port 5180 --strictPort`.

`node team/reports/T70-shots/fight.mjs <high|low> <outDir>` (`HURT=1`: Can't get hurt off, Mikoy stands still).
- high and low: fence1 open1 rebuild1 fence2 open2 rebuild2 fence3 open3 defeated3, then the goal -> state "clear";
  **0 shader compiles after the first play frame**; no exceptions. (fight-high.json, fight-low.json)
- HURT=1: three rocks land on Mikoy, out of hearts -> fight back to idle, Mikoy at the arena checkpoint with 3 hearts,
  fence standing, no rocks, bar hidden (fight-hurt.json, high-3-after-reset.png).
- T49 `drive.mjs high` 600 m forest walk: 0 compiles after the first frame, 0 exceptions.
- Review fix: the fence bar sat over the bear's face; lowered to 0.3 m over the stakes (arena.js barAnchor).
Screenshots: <gfx>-1-entrance, 2-fence-rock, 3-fence-damaged, 4-open-bear, 5-rebuild, 6-defeated.
