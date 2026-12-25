import { describe, expect, it } from 'vitest';
import { HABITS } from '../src/core/habits.ts';
import { advance, newGame, replay } from '../src/core/replay.ts';
import { River } from '../src/core/river.ts';
import { KEPT, sorted, type Card } from '../src/shell/keep.ts';

const state = (r: River) => JSON.stringify([r.ticks, r.nodes, r.villages, r.lakes, r.dam, r.arms, r.book, r.walker, r.events.length]);

describe('a river that was put away', () => {
  it('goes on exactly as if it had never stopped', () => {
    const run = (r: River, game = newGame(2), until = 0) => {
      while (r.t < until) advance(game, r, HABITS['swing']!(r.ticks * 0.1));
      return r;
    };
    const whole = run(new River(2), newGame(2), 1700);
    // Put away in the middle of a choice at a hill, and after the wall is built.
    for (const at of [395, 1450]) {
      const half = run(new River(2), newGame(2), at);
      const back = River.restore(half.snapshot());
      expect(state(back)).toBe(state(half));
      expect(state(run(back, newGame(2), 1700))).toBe(state(whole));
    }
  }, 120000);
});

describe('the moves jotted down after the last snapshot', () => {
  it('bring the river the rest of the way', () => {
    const game = newGame(9), live = new River(9);
    let snap = live.snapshot();
    while (live.t < 130) {
      advance(game, live, HABITS['swing']!(live.ticks * 0.1));
      if (live.ticks === 700) snap = live.snapshot();
    }
    expect(state(replay(JSON.parse(JSON.stringify(game)), River.restore(snap)))).toBe(state(live));
  }, 60000);
});

describe('which rivers are kept', () => {
  const card = (seed: number, ticks: number, when: number): Card => ({ key: String(seed), seed, ticks, atSea: false, when });

  it('lets the least played go, never the one being played, and lists the last played first', () => {
    // One long river, played long ago, and then many short ones.
    const all = [card(3, 20000, 1), ...Array.from({ length: KEPT }, (_, i) => card(100 + i, 700 + i, 10 + i))];
    const { keep, drop } = sorted(all, 100);
    expect(keep).toHaveLength(KEPT);
    expect(drop).toEqual(['101']);
    expect(keep.map((c) => c.seed)).toContain(3);
    expect(keep[0]!.seed).toBe(100 + KEPT - 1);
  });

  it('keeps one for each land', () => {
    expect(sorted([card(3, 900, 2), { ...card(3, 800, 1), key: 'river' }]).drop).toEqual(['river']);
  });
});
