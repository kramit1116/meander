import { describe, expect, it } from 'vitest';
import { HABITS, play } from '../src/core/habits.ts';
import { advance, newGame, replay } from '../src/core/replay.ts';
import { River, YEAR } from '../src/core/river.ts';
import { SEA_X, sample } from '../src/core/land.ts';
import { handOf, keyZone, zoneAt } from '../src/shell/hand.ts';

const shape = (r: River) => r.nodes.map((o) => `${o.x},${o.y},${o.b},${o.V}`).join(';') + r.villages.map((v) => `${v.x},${v.homes}`).join(';');

describe('the river', () => {
  it('is the same river again from its seed and what the hand did', () => {
    const game = newGame(7), live = new River(7);
    for (let i = 0; i < 6000; i++) advance(game, live, HABITS['swing']!(i * 0.1));
    expect(game.moves.length).toBeGreaterThan(5);
    expect(game.moves.length).toBeLessThan(100);
    expect(shape(replay(JSON.parse(JSON.stringify(game))))).toBe(shape(live));
  }, 60000);

  for (const habit of Object.keys(HABITS)) {
    it(`reaches the sea in 35 to 50 minutes and more or less keeps its accounts, when the hand does "${habit}"`, () => {
      const r = play(3, habit);
      expect(r.atSea).toBe(true);
      expect(r.seaTime / 60).toBeGreaterThan(30);
      expect(r.seaTime / 60).toBeLessThan(55);
      const books = r.ledger();
      expect(books.waterError).toBeLessThan(1e-6);
      expect(books.siltError).toBeLessThan(1e-3);
      expect(r.villages.length).toBeGreaterThan(8);
    }, 60000);
  }
});

/** Plays to year `year`, then holds a lean for `hold` seconds just before the next long hill. */
function atAFork(seed: number, year: number, lean: -1 | 1, hold: number) {
  const r = new River(seed);
  let spur: { x: number } | undefined, at: number | null = null;
  const heads: [number, number][] = [];
  while (!(r.atSea && r.t > r.seaTime + 60) && r.t < 5400) {
    if (at === null && r.t >= year * YEAR) {
      spur ??= r.land.spurs.find((q) => q.x - 40 >= r.head.x);
      if (!spur) break;
      if (r.head.x >= spur.x - 40) at = r.t;
    }
    r.hand = { lean: at !== null && r.t < at + hold ? lean : 0, pace: 0 };
    r.step();
    if (at !== null && r.t < at + 180 && r.ticks % 50 === 0) heads.push([r.head.x, r.head.y]);
  }
  return { r, heads };
}
const ownVillages = (a: River, b: River) => a.villages.filter((v) => !b.villages.some((w) => Math.hypot(v.x - w.x, v.y - w.y) < 45)).length / a.villages.length;

describe('the hand', () => {
  for (const year of [8, 14, 20]) {
    it(`chooses a country at a fork in year ${year}`, () => {
      let long = 0, touch = 0;
      for (const seed of [2, 5]) {
        const a = atAFork(seed, year, -1, 25), b = atAFork(seed, year, 1, 25), c = atAFork(seed, year, -1, 0.5), d = atAFork(seed, year, 1, 0.5);
        const apart = Math.max(...a.heads.map(([x, y], i) => Math.hypot(x - b.heads[i]![0], y - b.heads[i]![1])));
        expect(apart).toBeGreaterThan(120);
        long += ownVillages(a.r, b.r) + ownVillages(b.r, a.r);
        touch += ownVillages(c.r, d.r) + ownVillages(d.r, c.r);
      }
      expect(long).toBeGreaterThan(2 * touch);
    }, 120000);
  }

  it('leans left or right by the side held, rushes at the top and rests at the bottom', () => {
    expect(handOf([zoneAt(10, 400, 390, 800)])).toEqual({ lean: -1, pace: 0 });
    expect(handOf([zoneAt(380, 400, 390, 800)])).toEqual({ lean: 1, pace: 0 });
    expect(handOf([zoneAt(100, 10, 390, 800)])).toEqual({ lean: 0, pace: 1 });
    expect(handOf([zoneAt(100, 790, 390, 800)])).toEqual({ lean: 0, pace: -1 });
    expect(handOf(['left', 'right'])).toEqual({ lean: 0, pace: 0 });
    expect([keyZone('a'), keyZone('D'), keyZone('ArrowDown'), keyZone('x')]).toEqual(['left', 'right', 'rest', undefined]);
  });
});

describe('the mouths of the river (review 6)', () => {
  it('lie in their own beds all the way, and end in the sea', () => {
    let mouths = 0;
    for (const seed of [7, 3, 11, 19]) {
      for (const habit of ['rush', 'swing']) {
        const r = new River(seed);
        while (r.t < 5400 && !(r.atSea && r.t > r.seaTime + 8)) {
          r.hand = HABITS[habit]!(r.t);
          r.step();
        }
        for (const arm of r.arms) {
          mouths++;
          expect(arm.pts[arm.pts.length - 1]!.x, `land ${seed}, ${habit}`).toBeGreaterThan(SEA_X + 25);
          // The water is drawn 2.4 above the bed: nothing of the ground may stand over it.
          for (const p of arm.pts) expect(sample(r.g, p.x, p.y), `land ${seed}, ${habit}, at ${p.x.toFixed(0)}`).toBeLessThan(p.b + 2.4);
        }
      }
    }
    expect(mouths).toBeGreaterThan(3);
  }, 120_000);
});
