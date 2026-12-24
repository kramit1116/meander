# Progress

Done: design; milestone 1 (the hand and the river); milestone 2 (the look back): dyed beds, trees, fields, lamps lit
in the order of the tune, evening light, the tune of the whole river, sound while playing. `results/pictures.json`, `results/loudness.json`.

Next: milestone 3 in `docs/design.md`. Known and not yet done:
- The simulation runs on the main thread and the ground is rebuilt on the processor every 0.4 s: move to a worker and textures.
- No saving yet (`core/replay.ts` has the format), no tap-instead-of-hold, no glint or piled water on the leaning side.
- The front, seen close, is a young river drawn as a flat strip; seasons should make it live.
- On a wide screen the look back leaves much empty sky at the sides.

## Run

    npm ci && npm run check     # lint, types, tests (about 3 minutes), build
    npm start                   # http://localhost:4173, ?seed=3&fast=10
