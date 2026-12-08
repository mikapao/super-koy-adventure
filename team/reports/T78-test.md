# T78 test report (Coder run)

- `npm test`: 1264 tests, 1262 pass, 0 fail (2 skipped as before). `npm run build`: OK.
- Headless check with the story: the stock `STORY=1 fight.mjs` does not tap through the story (it waits 30 s for the fight
  and then times out), so a small driver was used instead (taps Space through the story, holds the shot key, plays the whole
  fight and the end scenes; `?stage=forest&stats&dev&gfx=high&cp=end`, dev storage skipStory=false, invincible).
  Driver kept outside the repo (scratchpad `t78drive.mjs`). Chrome headless, dev server :5180.

Reading the log: `bossMusic` = {act: wanted, pl: source playing, src: playbacks started, g: gain}; `stageGains` = the stage
music tracks (bgm, ambience) as playing:gain.

```
   6.0s LOG [Super Koy] shaders warmed: 3901 checks in 964 ms
  10.1s at arena entrance {"phase":"idle","state":"playing","bossMusic":{"act":false,"pl":false,"src":0,"g":0},"stageGains":"on:0.35,on:0.50","rocks":0}
  10.1s STATE {"phase":"idle","state":"playing","bossMusic":{"act":false,"pl":false,"src":0,"g":0},"stageGains":"on:0.35,on:0.50","rocks":0}
  10.4s STATE {"phase":"idle","state":"paused","bossMusic":{"act":false,"pl":false,"src":0,"g":0},"stageGains":"off:0.23,off:0.32","rocks":0}
  15.7s       {"phase":"idle","state":"paused","bossMusic":{"act":false,"pl":false,"src":0,"g":0},"stageGains":"off:0.00,off:0.00","rocks":0}
  19.3s LOG [boss music] start
  19.5s LOG [boss music] source started (#1) at 0.0 s
  20.9s       {"phase":"idle","state":"paused","bossMusic":{"act":true,"pl":true,"src":1,"g":0.32},"stageGains":"off:0.00,off:0.00","rocks":0}
  26.1s       {"phase":"idle","state":"paused","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  31.3s       {"phase":"idle","state":"paused","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  31.9s STATE {"phase":"idle","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  33.5s STATE {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  35.9s LOG [sfx] roar (throw)
  38.6s LOG [sfx] rockCrush
  38.7s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  39.4s LOG [sfx] roar (throw)
  42.1s LOG [sfx] rockCrush
  43.0s LOG [sfx] roar (throw)
  43.8s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
  46.0s LOG [sfx] rockCrush
  46.9s LOG [sfx] roar (throw)
  48.6s LOG [sfx] roar (fence broken)
  48.7s STATE {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
  49.5s LOG [sfx] rockCrush
  53.8s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  59.0s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  61.8s STATE {"phase":"rebuild","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  64.2s STATE {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  66.4s LOG [sfx] roar (throw)
  69.2s LOG [sfx] rockCrush
  69.4s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  69.8s LOG [sfx] roar (throw)
  72.4s LOG [sfx] rockCrush
  73.0s LOG [sfx] roar (throw)
  74.5s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
  75.7s LOG [sfx] rockCrush
  76.4s LOG [sfx] roar (throw)
  78.4s LOG [sfx] roar (fence broken)
  78.5s STATE {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
  79.0s LOG [sfx] rockCrush
  83.7s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  88.8s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  91.8s STATE {"phase":"rebuild","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  93.7s STATE {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
  96.3s LOG [sfx] roar (throw)
  98.8s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
  98.9s LOG [sfx] rockCrush
  98.9s LOG [sfx] roar (throw)
 101.5s LOG [sfx] rockCrush
 101.5s LOG [sfx] roar (throw)
 104.0s       {"phase":"fence","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
 104.4s LOG [sfx] rockCrush
 104.4s LOG [sfx] roar (throw)
 107.3s LOG [sfx] rockCrush
 107.3s LOG [sfx] roar (throw)
 108.5s LOG [sfx] roar (fence broken)
 108.5s STATE {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":1}
 110.2s LOG [sfx] rockCrush
 113.7s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
 118.9s       {"phase":"open","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
 121.0s STATE {"phase":"defeated","state":"playing","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
 121.9s STATE {"phase":"defeated","state":"paused","bossMusic":{"act":true,"pl":true,"src":1,"g":0.35},"stageGains":"off:0.00,off:0.00","rocks":0}
 122.0s LOG [boss music] fade out over 0.7 s
 127.1s       {"phase":"defeated","state":"paused","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"off:0.00,off:0.00","rocks":0}
 132.3s       {"phase":"defeated","state":"paused","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"off:0.00,off:0.00","rocks":0}
 137.6s       {"phase":"defeated","state":"paused","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"off:0.00,off:0.00","rocks":0}
 142.8s       {"phase":"defeated","state":"paused","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"off:0.00,off:0.00","rocks":0}
 148.0s STATE {"phase":"defeated","state":"playing","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"on:0.06,on:0.08","rocks":0}
 150.5s BACK TO PLAY {"phase":"defeated","state":"playing","bossMusic":{"act":false,"pl":false,"src":1,"g":0},"stageGains":"on:0.35,on:0.50","rocks":0}
 150.5s done=true
 150.5s shader compiles after first play frame: 0
```

Result: boss music starts at the story scene forest_boss02 (19.3 s), exactly one source (`src:1`) for the whole story + fight,
never restarted; the stage BGM and ambience are off with gain 0 from the story start to the defeat; the boss music fades out at
the defeat fade (122.0 s); the stage BGM is back after the end scenes (148-150 s, gain 0.35/0.50); `[sfx] rockCrush` once per
landing, `[sfx] roar (throw)` once per throw, `[sfx] roar (fence broken)` at each of the 3 fence breaks; 0 shader compiles after
the first play frame. (The roar does not stack: a second roar within its 1 s is skipped.)
