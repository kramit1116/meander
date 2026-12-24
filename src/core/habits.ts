/** What a hand might do: the bots that play. */
import { River, STEP, type Hand } from './river.ts';

export const HABITS: Record<string, (t: number) => Hand> = {
  nothing: () => ({ lean: 0, pace: 0 }),
  left: (t) => ({ lean: t % 40 < 24 ? -1 : 0, pace: 0 }),
  right: (t) => ({ lean: t % 40 < 24 ? 1 : 0, pace: 0 }),
  swing: (t) => ({ lean: Math.sin(t / 14) > 0 ? 1 : -1, pace: 0 }),
  rest: (t) => ({ lean: Math.sin(t / 23) > 0.6 ? 1 : 0, pace: t % 50 < 22 ? -1 : 0 }),
  rush: (t) => ({ lean: Math.sin(t / 31) < -0.6 ? -1 : 0, pace: t % 50 < 30 ? 1 : 0 }),
};

export const LIMIT = 5400;

/** Play a whole river, and `after` seconds more once it is at the sea. */
export function play(seed: number, habit: keyof typeof HABITS, after = 60): River {
  const r = new River(seed), hand = HABITS[habit]!;
  while (r.t < LIMIT && !(r.atSea && r.t > r.seaTime + after)) {
    r.hand = hand(r.ticks * STEP);
    r.step();
  }
  return r;
}
