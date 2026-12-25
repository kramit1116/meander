import { describe, expect, it } from 'vitest';
import { HABITS, play } from '../src/core/habits.ts';
import { sample } from '../src/core/land.ts';
import { SHORE, toTheSea } from '../src/core/shore.ts';

// Forty lands, six kinds of hand in turn: the end of every way the river took is drawn into the sea.
describe('the mouths as they are drawn', () => {
  const habits = Object.keys(HABITS);
  it('all end in the salt water, on forty lands', () => {
    let mouths = 0, arms = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = play(seed, habits[seed % habits.length]!, 6);
      expect(r.atSea, `land ${seed}`).toBe(true);
      for (const pts of [r.nodes, ...r.arms.filter((a) => a.pts.length > 1).map((a) => a.pts)]) {
        const { water, sea } = toTheSea(r.g, pts), end = water[water.length - 1]!;
        expect(sea, `land ${seed}: no shore found`).toBeGreaterThanOrEqual(0);
        expect(sample(r.g, end.x, end.y), `land ${seed}: ends on dry ground`).toBeLessThan(SHORE);
        mouths++;
        if (pts !== r.nodes) arms++;
      }
    }
    expect(mouths).toBeGreaterThan(40);
    expect(arms).toBeGreaterThan(5);
  }, 600000);
});
