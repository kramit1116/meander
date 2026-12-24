import { describe, expect, it } from 'vitest';
import { play } from '../src/core/habits.ts';
import { SCALE, score, villageNote } from '../src/core/tune.ts';

describe('the tune of the whole river', () => {
  const river = play(3, 'left', 6), tune = score(river.nodes, river.villages);

  it('lasts a little over a minute, on five tones, and is the same each time', () => {
    expect(tune.seconds).toBeGreaterThanOrEqual(60);
    expect(tune.seconds).toBeLessThanOrEqual(75);
    expect(tune.notes.length).toBeGreaterThan(20);
    for (const n of tune.notes) {
      expect(SCALE).toContain(n.hz);
      expect(n.at + n.length).toBeLessThan(tune.seconds);
    }
    expect(score(river.nodes, river.villages)).toEqual(tune);
  });

  it('plucks every village once, from the snow down to the shore, each on its own note', () => {
    expect(tune.plucks.map((p) => p.village).sort((a, b) => a - b)).toEqual(river.villages.map((_, i) => i));
    for (const p of tune.plucks) expect(p.hz).toBe(villageNote(river.villages[p.village]!));
    const down = tune.plucks.map((p) => river.villages[p.village]!.x);
    const half = Math.floor(down.length / 2), mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
    expect(mean(down.slice(0, half))).toBeLessThan(mean(down.slice(half)));
    for (let i = 1; i < tune.plucks.length; i++) expect(tune.plucks[i]!.at - tune.plucks[i - 1]!.at).toBeGreaterThan(0.13);
  });
});
