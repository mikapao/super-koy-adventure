# Snow Mountain stage audio (folder prepared 2026-12-11, the owner sends the files later)

Drop the files here with exactly these names (missing files = silence, nothing else to change):

    bgm.mp3        background music, loops (volume ~0.35)
    ambience.mp3   optional ambient loop, e.g. wind (volume ~0.5)

Format: MP3, 44.1 kHz, 128-192 kbps, 1-3 minutes, under about 4 MB, loop cut at a zero crossing.
The game picks them up by the stage id `snow` (src/audio/music.js). See ../README.md.
