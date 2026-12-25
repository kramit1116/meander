# Progress

Done: design; milestone 1 (the hand and the river); milestone 2 (the look back): dyed beds, trees, fields, lamps lit
in the order of the tune, evening light, the tune of the whole river, sound while playing. `results/pictures.json`, `results/loudness.json`.

Milestone 3 done: the year that turns like a day (`core/season.ts`), rain, the yearly lamps, floods when you rush in the
rains, villages with a reason that is tested against the moves, fields, bridges, boats, birds, fish, cattle, kites and the
walker. `node tools/news.mjs` lists what is new and when (`results/news.json`).

Milestone 4 done: 41 names with rules (`core/names.ts`), the wall (lived with, gated or broken), up to three mouths,
seeds as three words, the map (on screen, print, PNG, SVG). `node tools/names.mjs` (`results/names.json`),
`node tools/print.mjs` (`results/map.json`).

Milestone 5 and Done means: done. Kept river (snapshot and jotted moves), pause menu, tap instead of hold, flight
home, spoken words, `?measure`, offline and installable, Windows window (CI run 51700865062 on claude/ci: web and
windows green, `--smoke` drew the valley). README, CREDITS, for-people.

Review findings (2026-12-25): 1 each land keeps its own river (`tools/kept.mjs`); 2 the eye rises until the front is free
(`core/camera.ts`, `tests/camera.test.ts`, twenty lands), and water strokes are as many as there is water for; 3 and 4 the
sound rests when hidden, paused or on the map, and the lamps follow its clock; 5 a phone without WebGL or storage is
told or goes on; 6 the mouths cut their own beds and reach the sea. Small 9 to 13 done. Small 7 (the slab at the sides on
a wide screen) and 8 (teeth on the hills) are looks, not faults in play, and are left for polish with the Experience list.

Recheck 1 (2026-12-25): A, a river is kept once it has lived a year, eight are kept, past that the least played goes
(never the one being played), every one is listed by its year, and "Another valley" never begins over a kept land.
B, the first screen's buttons wait for the store (two seconds at most; six under a link). Both are in
`tools/kept.mjs`. A snapshot is about 3.5 MB, which is why there is a limit at all.

Recheck 2 passed.

Known, for the reviewer to weigh:
- The opening view among snow and boulders is plain, and the young river is pale on the snow.
- On the map, leader lines in the crowded plain run long, and names repeat (several "Right-Handed").
- The leaning side shows by the view swinging and the water strokes gathering; no sound yet shifts with it beyond
  the note's side.
- 60 pictures a second is not measured on real hardware.
- Saving restores exactly; the list of moves grows with tapping but stays small.

## Run

    npm ci && npm run check     # lint, types, tests (about 3 minutes), build
    npm start                   # http://localhost:4173, ?seed=3&fast=10

Polish done (2026-12-25): the look of the first minute, Experience 1-9, small findings 7 and 8, and the first screen
with many rivers. Looked at in screenshots on a phone and a wide screen; `pictures`, `print`, `kept` and `offline` were
run again. `tools/print.mjs` now measures the river's name letter by letter. Not looked at: the Windows window since
these changes (it shows the same page), and the sound of the flock's notes. Next: final.

Final round 1 answered (2026-12-25). 1 the melt threads run on into the river, which starts narrow and in their colour;
2 `core/shore.ts` draws every mouth on into the sea, tested on forty lands (`tests/shore.test.ts`, about two minutes);
3 old lakes thin to points; 4 the ribbon is never wider than its bend; 5 the last line has its own row on a narrow
phone; 6 slopes for the light are taken over a wider patch. Looked at in screenshots on lands 2, 4, 7, 9, 11, 21 and 33.
The Windows window has not been looked at since. Next: final.
