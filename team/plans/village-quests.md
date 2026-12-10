# Village quests: the elder's 4 tasks that open the north gate to Snow Mountain
Owner design 2026-12-10 (answers in chat, recorded here). Status (2026-12-10): T99-T104 done - quest core, wood trees, fishing, maths quiz, memory cards; full ending checked headless. Open: owner key art + real dialog lines; phone check.

## Flow
1. Mikha talks to the **Village Elder** (elder_man) the first time -> fade to black -> **key-art scene**
   (`public/story/village-elder-quest.txt`, like the forest boss scenes; the owner sends the key art later, placeholder
   pictures until then) -> back to play. The **4 quests** become active and a **small gold quest list** shows top-left
   (tap to fold; calm: no timers, no fail).
2. Each quest is started by talking to its villager (their dialog offers the task), done through a small activity, and
   finished by talking to them again (thanks line). The list ticks it off.
3. When all 4 are done: talk to the elder -> key-art scene (`village-elder-done.txt`) -> the **north gate opens** (doors
   swing open, collision removed). Walking through the gate -> sets `snowMapUnlocked` (T98 hook) and shows the stage clear
   menu (Snow Mountain "coming soon" until `snow.json` exists).
4. Progress is saved (quest states, counters), so leaving and coming back keeps it.

## The 4 quests (owner's words, then the plan)
1. **Woodcutter (adult_man #1) - 5 bundles of wood.** "collect 5 bundles of wood from trees outside the village near the
   entry area before the bridge (shoot the 5 spawned & scattered trees until its hp bar turns 0)". -> 5 special trees appear
   in/around the T89 clearing south of the bridge when the quest is active; each has a small HP bar; magic shots chop it;
   at 0 it drops a wood bundle Mikha walks over to collect (counter 0/5); bring them back = talk to the woodcutter.
2. **Granny (elder_woman) - fishing.** "a simple fishing minigame on the bridge above the river ... like a tap the scrolling
   arrows challenge". -> talk to Granny, then stand at the fishing spot on the bridge crest: a minigame overlay where arrows
   (up/down/left/right) scroll toward a target ring; tap the matching arrow (touch buttons / keys / pad) when it is in the
   ring. Enough good taps fill a "catch" meter -> a fish is caught. Catch e.g. 3 fish. Misses just slow the meter (no fail).
3. **Children - learn maths.** "some math addition & subtraction quiz with multiple option, use dialogs for the question &
   choices for the options" -> talk to the children (child #1 asks); questions in the dialog box with 3 big answer buttons;
   sums within 10 (or 20), e.g. 5 questions; wrong answer: a gentle "try again" and the same question.
4. **Adult woman (adult_woman #1) - cooking memory game.** "memorization flip card game" -> overlay with face-down cards of
   cooking ingredients (e.g. 6 pairs, 12 cards); flip two, matching pairs stay open; all pairs = the meal is ready.

## Tasks
- **T100** quest system core: pure quest state + save, elder key-art scenes (placeholders), quest list HUD, quest-giver
  dialog routing (offer / in progress / done), gate opening at the end, dev panel buttons to set quest states. The four
  activities are stubs (dev buttons complete them) until T101-T104.
- **T101** woodcutter trees (shootable, HP bars, wood bundles).
- **T102** fishing minigame on the bridge.
- **T103** maths quiz in the dialog box.
- **T104** cooking memory cards.
