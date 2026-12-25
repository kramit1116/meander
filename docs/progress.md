# Progress

Done: design; milestone 1 (the hand and the river); milestone 2 (the look back): dyed beds, trees, fields, lamps lit
in the order of the tune, evening light, the tune of the whole river, sound while playing. `results/pictures.json`, `results/loudness.json`.

Milestone 3 done: the year that turns like a day (`core/season.ts`), rain, the yearly lamps, floods when you rush in the
rains, villages with a reason that is tested against the moves, fields, bridges, boats, birds, fish, cattle, kites and the
walker. `node tools/news.mjs` lists what is new and when (`results/news.json`).

Milestone 4 done: 46 names with rules (`core/names.ts`), the wall (lived with, gated or broken), up to three mouths,
seeds as three words, the map (on screen, print, PNG, SVG). `node tools/names.mjs` (`results/names.json`),
`node tools/print.mjs` (`results/map.json`).

Milestone 5 and Done means: done. Kept river (snapshot and jotted moves), pause menu, tap instead of hold, flight
home, spoken words, `?measure`, offline and installable, Windows window (CI run 51700865062 on claude/ci: web and
windows green, `--smoke` drew the valley). README, CREDITS, for-people.

Next: review.

Known, for the reviewer to weigh:
- The opening view among snow and boulders is plain, and most of it lies behind the start panel.
- On the map, leader lines in the crowded plain run long, and names repeat (several "Right-Handed").
- The leaning side shows by the view swinging and the water strokes gathering; no sound yet shifts with it beyond
  the note's side.
- 60 pictures a second is not measured on real hardware.
- Saving restores exactly; the list of moves grows with tapping but stays small.

## Run

    npm ci && npm run check     # lint, types, tests (about 3 minutes), build
    npm start                   # http://localhost:4173, ?seed=3&fast=10
