# Stage audio

Each stage can have two looping files. Missing files are fine: the stage is just silent.

    public/audio/<stageId>/bgm.mp3        background music (played at volume ~0.35)
    public/audio/<stageId>/ambience.mp3   ambient loop (played at volume ~0.5)

Stage ids: `forest`, `snow`, `candy`.

Format: MP3, 44.1 kHz, mono or stereo, 128-192 kbps, ideally 1-3 minutes, under about 4 MB each.
Cut the loop at a zero crossing so it repeats seamlessly (the game loops the decoded buffer without a gap).
Both fade in when the stage starts, fade out on pause and stage clear, and follow the Sound On/Off button.

Title screen music: `public/audio/title/title.mp3` (one looping file, no ambience, same volume as stage music).
It starts after the first tap on the title, fades out with the fade to black when a stage starts, and comes back
whenever the game returns to the title. Sound Off mutes it.

Story music (T59): `public/audio/story/<name>.mp3`, chosen by `[music <name>]` in a script (`public/story/*.txt`, see
`public/story/README.md`). It loops, keeps playing across scene changes until the next `[music]` / `[music off]` or the
end of the script, then fades out. A missing file is silence. Same format and volume as stage music.
