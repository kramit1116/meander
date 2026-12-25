import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { play } from '../src/core/habits.ts';
import { nameFor, RULES, type NameId } from '../src/core/names.ts';
import { readSeed, seedWords } from '../src/core/seedwords.ts';
import { mapSvg, MAP_DYES, NAMED, toName } from '../src/shell/map.ts';
import { NAMES, STRINGS } from '../src/shell/strings.ts';

const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/^the /, '').replace(/ river$/, '').trim();

describe('what people call you', () => {
  it('is never the name of a real river', () => {
    const real = new Set(readFileSync(new URL('./data/real-rivers.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map(plain));
    // Natural Earth has no Hindi, so the great rivers of the subcontinent are written here.
    for (const n of 'गंगा यमुना सरस्वती नर्मदा गोदावरी कृष्णा कावेरी सिंधु ब्रह्मपुत्र महानदी ताप्ती साबरमती चंबल बेतवा सोन गंडक कोसी घाघरा सरयू गोमती तीस्ता सतलुज ब्यास रावी चिनाब झेलम माही लूनी पेरियार तुंगभद्रा भागीरथी अलकनंदा पद्मा मेघना दामोदर हुगली इंद्रावती'.split(' ')) real.add(plain(n));
    for (const [id] of RULES) for (const lang of ['en', 'hi'] as const) expect(real, `${id} ${lang}`).not.toContain(plain(NAMES[id][lang]));
  });

  it('has its own words for each rule, in both languages', () => {
    expect(RULES.length).toBeGreaterThanOrEqual(40);
    for (const lang of ['en', 'hi'] as const) expect(new Set(RULES.map(([id]) => NAMES[id][lang])).size).toBe(RULES.length);
  });

  it('is kept until something larger happens', () => {
    const calm = { first: false, how: 'rest' as const, age: 0, u: 0.5, dist: 25, dist0: 25, furthest: 25, width: 15, slope: 0, bend: 0, moved: 0, still: 0, crossed: false, floods: 0, dry: 0, homes: 3, room: 20, neighbours: 2, lake: false, hill: false, bridge: false, bridgeLost: false, dam: 'none' as const, arm: false };
    const used = new Map<NameId, number>();
    expect(nameFor(calm, null, used)).toBe('slow');
    expect(nameFor({ ...calm, how: 'rush' }, 'slow', used)).toBe('slow');
    expect(nameFor({ ...calm, age: 12 }, 'slow', used)).toBe('old_friend');
    expect(nameFor(calm, 'old_friend', used)).toBe('old_friend');
    expect(nameFor({ ...calm, floods: 3 }, 'old_friend', used)).toBe('takes_gives');
  });
});

describe('the wall, the mouths and the map', () => {
  const gated = play(2, 'right', 6), broken = play(5, 'rush', 6);

  it('can be lived with, or taken away by rushing in the rains, and no water is lost either way', () => {
    expect(gated.dam?.state).toBe('gate');
    expect(broken.dam?.state).toBe('broken');
    for (const r of [gated, broken]) {
      expect(r.dam!.year).toBeGreaterThanOrEqual(22);
      expect(r.dam!.year).toBeLessThan(31);
      expect(r.ledger().waterError).toBeLessThan(1e-6);
      expect(r.ledger().siltError).toBeLessThan(1e-3);
    }
  });

  it('reaches the sea by more than one way when the hand leans in the last flat land, never more than three', () => {
    expect(gated.arms.length).toBeGreaterThan(0);
    expect(gated.arms.length).toBeLessThanOrEqual(2);
    for (const a of gated.arms) expect(a.atSea).toBe(true);
  });

  it('names those with most to tell, dots the rest with their year, and has the words that find the land again', () => {
    for (const lang of ['en', 'hi'] as const) {
      const svg = mapSvg(gated, lang);
      const named = toName(gated.villages);
      expect(named.size).toBe(Math.min(NAMED, gated.villages.length));
      // Every name the valley used is on the sheet before any is written twice.
      const kinds = new Set(gated.villages.map((v) => v.name));
      expect(new Set([...named].map((v) => v.name)).size).toBe(Math.min(NAMED, kinds.size));
      for (const v of gated.villages) {
        if (named.has(v)) {
          expect(svg).toContain(`>${NAMES[v.name][lang]}</text>`);
          expect(svg).toContain(STRINGS[`came_${v.why.how}`][lang].replace('{n}', String(v.why.year)));
        }
      }
      // The others have a year each, where there is room for one.
      expect((svg.match(/>\d+<\/text>/g) ?? []).length).toBeGreaterThan((gated.villages.length - named.size) / 2);
      expect(svg).toContain(seedWords(2, lang));
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('keeps neighbouring years apart in grey', () => {
    const grey = (hex: string) => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.2126, 0.7152, 0.0722][k]!, 0);
    MAP_DYES.forEach((dye, i) => expect(Math.abs(grey(dye) - grey(MAP_DYES[(i + 1) % MAP_DYES.length]!))).toBeGreaterThan(40));
  });

  it('gives any seed three words that lead back to it, in either language', () => {
    for (let seed = 0; seed < 32768; seed += 97) for (const lang of ['en', 'hi'] as const) {
      expect(readSeed(seedWords(seed, lang))).toBe(seed);
      expect(readSeed(seedWords(seed, lang).replaceAll(' ', '-'))).toBe(seed);
    }
    expect(readSeed('slow goat')).toBeNull();
  });
});
