# Stage audio

Each stage can have two looping files. Missing files are fine: the stage is just silent.

    public/audio/<stageId>/bgm.mp3        background music (played at volume ~0.35)
    public/audio/<stageId>/ambience.mp3   ambient loop (played at volume ~0.5)

Stage ids: `forest`, `snow`, `candy`.

Format: MP3, 44.1 kHz, mono or stereo, 128-192 kbps, ideally 1-3 minutes, under about 4 MB each.
Cut the loop at a zero crossing so it repeats seamlessly (the game loops the decoded buffer without a gap).
Both fade in when the stage starts, fade out on pause and stage clear, and follow the Sound On/Off button.
