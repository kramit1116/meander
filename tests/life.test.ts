import { describe, expect, it } from 'vitest';
import { HABITS, play } from '../src/core/habits.ts';
import { advance, newGame } from '../src/core/replay.ts';
import { howOf, River, type Hand } from '../src/core/river.ts';
import { light } from '../src/core/season.ts';

describe('a year like a day', () => {
  it('never jumps: in five seconds the light moves by no more than a third of its range', () => {
    const at = (s: number) => light(s / 60);
    for (const key of ['bright', 'warm'] as const) {
      const all = Array.from({ length: 600 }, (_, i) => at(i / 10)[key]);
      const range = Math.max(...all) - Math.min(...all);
      for (let i = 0; i < 1200; i++) expect(Math.abs(at((i + 50) / 10)[key] - at(i / 10)[key])).toBeLessThanOrEqual(range / 3);
    }
  });

  it('sets the lamps once a year, for about eight seconds', () => {
    const lit = Array.from({ length: 600 }, (_, i) => light(i / 600).lamps).filter((v) => v > 0.6).length / 10;
    expect(lit).toBeGreaterThan(6);
    expect(lit).toBeLessThan(10);
  });
});

describe('a village', () => {
  for (const habit of ['rest', 'swing', 'left']) {
    it(`gives a reason that is true of the run, when the hand does "${habit}"`, () => {
      const game = newGame(3), r = new River(3);
      while (r.year < 25) advance(game, r, HABITS[habit]!(r.ticks * 0.1));
      // What the hand was doing at a tick, from what was written down at the time.
      const handAt = (tick: number): Hand => {
        let hand: Hand = { lean: 0, pace: 0 };
        for (const [from, lean, pace] of game.moves) if (from < tick) hand = { lean, pace };
        return hand;
      };
      expect(r.villages.length).toBeGreaterThan(3);
      for (const v of r.villages) {
        expect(v.why.how).toBe(howOf(handAt(v.why.tick)));
        expect(v.why.year).toBe(Math.floor(v.why.tick / 600) + 1);
      }
    }, 60000);
  }
});

describe('along the way', () => {
  it('always brings something new within three minutes, and a walker who is never ahead of the water', () => {
    for (const habit of ['nothing', 'left', 'swing', 'rest', 'rush']) {
      const r = play(4, habit);
      const news = [0, ...r.events.filter((e) => e.kind !== 'lost' && e.kind !== 'named').map((e) => e.t), r.seaTime].sort((a, b) => a - b);
      for (let i = 1; i < news.length; i++) if (news[i]! <= r.seaTime) expect(news[i]! - news[i - 1]!).toBeLessThanOrEqual(181);
      expect(r.events.some((e) => e.kind === 'walker')).toBe(true);
      expect(r.walkerAt()!.x).toBeLessThan(r.head.x + 40);
      expect(r.events.some((e) => e.kind === 'bridge')).toBe(true);
    }
  }, 120000);

  it('takes low houses only when the river rushes in the rains', () => {
    expect(play(4, 'rush').events.some((e) => e.kind === 'flood')).toBe(true);
    expect(play(4, 'left').events.some((e) => e.kind === 'flood')).toBe(false);
  }, 60000);
});
