# Progress

Done: design; milestone 1 (the hand and the river): core, ledgers, replay, plain view with one hand and keys, checks in `results/`.

Next: milestone 2 in `docs/design.md` (the look back). Notes for it:
- `src/shell/view.ts` is the plain picture, to be replaced: tinted relief, dyed beds, trees, lamps, day and evening.
- The simulation runs on the main thread and the ground is rebuilt on the processor every 0.4 s: move to a worker and textures.
- The head is computed from `land.height`; water ribbon sits 0.5 over the bank because the ground grid (4 paces) is coarser than a young river.
- Not yet: saving to the device (`core/replay.ts` has the format), tap-instead-of-hold, the glint and piled water on the leaning side.

## Run

    npm ci && npm run check     # lint, types, tests (about 3 minutes), build
    npm start                   # http://localhost:4173, ?seed=3&fast=10
