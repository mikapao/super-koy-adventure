# Punchlist
Open items parked by the owner, to pick up later. Newest first.

## Boss bear (T65)
- [ ] **Rigging / skirt when animated** (owner 2026-12-06): the leaf skirt is one rigid piece, so a walking or
  stomping thigh can swing into it. When the bear gets animated: split the skirt into leaves that follow the legs
  (front/side leaves per thigh), or swing the leaves with the hips, and extend the "no leaf inside the body" test to
  the animated poses. The parts are split by face label, so seams can open at the joints when parts rotate; check
  the shoulder, hip, neck and jaw seams too (skinning may be needed).
- [ ] Likeness leftovers vs `team/art/boss-bear-sheet.jpg`: upper fangs longer than the reference, the lower jaw a
  brown block with small lower canines in profile, the skull mask wider from the front, and the leaves short.

## Stone gate (T76)
- [ ] Gate slabs a little thinner than `team/art/gate-sheet.jpg`; leaf fans spikier than the sheet's soft leaves.
- [ ] Continue after the bear is beaten but before using the gate starts the boss fight again (save "boss beaten"?).

## Log cabin (T83, polished T84)
- [x] T84: lumpier snow with drips, round logs, muted log ends, sill beams, smaller chimney.
- [ ] Still simpler than `team/art/house-sheet.jpg`: snow facets small/regular, no log texture/knots, chimney a touch
  tall in the front view; porch awning not built (clashes with the overhang).

## Town hall (T85)
- [ ] Belfry a bit squat, bell small; snow facets simpler than `team/art/hall-sheet.jpg`; underside grey. ~100 tris left.
- [ ] Village camera (3.4 m) cuts off the clock and spire when Mikoy stands near the hall (camera tilt/zoom-out near tall buildings?).

## Village environment (T86)
- [ ] Bluffs by the north gate read as thin grey ledges from above (white tops blend into the snowfield); mountain rock a bit dark.
- [ ] Camera: spire tip is cut when Mikoy is within ~12 m of the hall (lookHeight 3.0 already); owner phone check of height 6.2.
- [ ] T87: snowdrifts at the fence read only as soft white bumps; stone wall sections are short grey blocks; no pines on the bluff tops.

## Village props (T88)
- [ ] Hearth reads as a plain grey stone pillar (embers hardly visible); paths plain (no cobbles/fountain); snowmen small and away from doors (3 m rule).
- [ ] V4 done: owner phone check of the whole village (fps on a real phone; ~51k tris, 73 draw calls).
- [ ] T89: scene at 54.3k / 55k active tris at spawn; next village art must trim elsewhere first (e.g. far pines, terrain).

## Village V4.1 (T90)
- [ ] Shadows: the 28 casters are Mikoy's parts; village buildings cast none. Owner to decide (proxy / building shadows).
- [ ] Hearth chimney a plain stone block; fire-pit ring collider square; hero peak less sharp than the art.

## Village dusk (T91-T92)
- [ ] Forest sparser than `team/art/village-dusk-ref.jpg` south of the river; river slightly saturated; glow pools faceted.
- [ ] V4.2 done: owner phone check (fps; 57.8k mesh / 63.5k active tris, 75 draw calls on High).
- [ ] T93: wood knots look like pits up close (fewer/softer); flakes are hard triangles; High has 0 tri / draw-call headroom (trim before adding anything).

## Village NPC models (T95)
- [ ] Faces boxier than `team/art/npc-*.jpg`; side profiles blocky; child's head smaller than ~2/5; elder woman's hood round (sheet pointed). Opus polish pass possible.

## Village NPCs (T96)
- [x] (T99 done) Talk button/hint uses the gate icon (make a speech-bubble icon); pause ignored during NPC dialog; scenery thinner after the trim (pines 68) - phone check.
- [ ] Owner writes the real NPC dialog in public/story/village-<npc>.txt (placeholders now); key-NPC quest (elder_man isKeyStoryNpc) not built yet.

## Village quests (T100)
- [ ] Owner: key art for the elder scenes (village-elder-quest.txt / village-elder-done.txt use forest_scene placeholders) and the real quest dialog lines.
- [ ] Gate clear menu: add "Snow Mountain coming soon" text (stageClear.js).
- [ ] T107 cave: path level (not uphill), no "Gunung Salju" sign, clear title "Stage clear!" in the coming-soon case; snow switch untested until snow.json exists.

## Snow Mountain (T108-T111)
- [ ] Sled: keyboard "E" hint over the sled (hud.js), white snow poof + own sound, banked turns; snowmen are not solid when walking.
- [ ] Gems 95 (T116 tunes to ~70-80); optional wind hint at the summit not built.
