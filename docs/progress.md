# Progress

Done: design; milestone 1 (the hand and the river); milestone 2 (the look back): dyed beds, trees, fields, lamps lit
in the order of the tune, evening light, the tune of the whole river, sound while playing. `results/pictures.json`, `results/loudness.json`.

Milestone 3 done: the year that turns like a day (`core/season.ts`), rain, the yearly lamps, floods when you rush in the
rains, villages with a reason that is tested against the moves, fields, bridges, boats, birds, fish, cattle, kites and the
walker. `node tools/news.mjs` lists what is new and when (`results/news.json`).

Milestone 4 done: 46 names with rules (`core/names.ts`), the wall (lived with, gated or broken), up to three mouths,
seeds as three words, the map (on screen, print, PNG, SVG). `node tools/names.mjs` (`results/names.json`),
`node tools/print.mjs` (`results/map.json`).

Next: milestone 5 in `docs/design.md` (the way home, saving, tap for hold, reduced motion, screen reader, offline,
Windows, `?measure`), then Done means. Known and not yet done:
- The simulation runs on the main thread and the ground is rebuilt on the processor every 0.4 s: move to a worker and textures.
- No saving yet (`core/replay.ts` has the format), no tap-instead-of-hold, no glint or piled water on the leaning side.
- On the map, many leader lines in the crowded plain run long; a later pass could lay labels closer to their dots.
- Seen close, the river is a flat ribbon: it wants a little movement on it.
- On a wide screen the look back leaves much empty sky at the sides.

## Run

    npm ci && npm run check     # lint, types, tests (about 3 minutes), build
    npm start                   # http://localhost:4173, ?seed=3&fast=10
