# Story scenes (for the owner)

Each stage can show pictures with dialog before it starts (`forest-intro.txt`) and after the goal
(`forest-outro.txt`). Files: `forest-intro`, `forest-outro`, `snow-intro`, `snow-outro`, `candy-intro`,
`candy-outro`, `ending`. A file that is missing or has no lines shows nothing.
`forest-boss` (T70) plays once when Mikoy reaches the bear at the end of the forest, before the fight (pictures forest_boss01-03; dialog to come).

## Writing a script
    [music forest-a]            music: public/audio/story/forest-a.mp3 (loops, keeps going over scenes)
    [scene forest_scene01]      show the picture public/keyarts/forest_scene01-1920.jpg
    mikha: Hello there!         one dialog box. "mikha" must be in cast.txt
    narrator: Dark clouds came.  a line with no name tag, in italics (built in, not in cast.txt)
    [wait 2]                    pause 2 seconds        [shake]  small shake
    [music off]                 fade the music out
    # a note                    ignored

Rules: at most 140 characters per dialog line. Put a `[scene]` before the first dialog line. A missing
music file just means silence. There is no Skip button; a tap finishes the line, the next tap goes on.

## Try it quickly
Open the game with `?story=forest-intro` (for example `http://localhost:5173/?story=forest-intro`) and refresh after
each edit. `&line=12` starts at line 12. Typos are shown on screen with the line number.
`npm test` also checks every script (picture exists, speaker in the cast, line length).

## New pictures
Put the original in `public/keyarts/` (named like `snow_scene01.jpeg`), then run
`powershell -File scripts/story-art.ps1` from the repo root: it makes the smaller `snow_scene01-1920.jpg` the game uses.

## Characters
`cast.txt`: `key = Name | Alias | #colour`.
