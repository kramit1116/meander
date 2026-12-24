/** A game is kept as the land's seed and the list of what the hand did, and at which tick it changed. */
import { River, type Hand } from './river.ts';

export interface Game { seed: number; ticks: number; moves: [tick: number, lean: Hand['lean'], pace: Hand['pace']][] }

export const newGame = (seed: number): Game => ({ seed, ticks: 0, moves: [] });

/** One tick with this hand, written down. */
export function advance(game: Game, river: River, hand: Hand): void {
  const last = game.moves[game.moves.length - 1];
  if ((last?.[1] ?? 0) !== hand.lean || (last?.[2] ?? 0) !== hand.pace) game.moves.push([river.ticks, hand.lean, hand.pace]);
  river.hand = { ...hand };
  river.step();
  game.ticks = river.ticks;
}

/** The same river again, from its seed and its moves. */
export function replay(game: Game): River {
  const r = new River(game.seed);
  let k = 0;
  while (r.ticks < game.ticks) {
    while (k < game.moves.length && game.moves[k]![0] <= r.ticks) {
      const [, lean, pace] = game.moves[k++]!;
      r.hand = { lean, pace };
    }
    r.step();
  }
  return r;
}
