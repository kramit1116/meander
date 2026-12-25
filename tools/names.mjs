// node tools/names.mjs [runs]   Plays 200 rivers with six habits of the hand and counts which names people
// give, what became of the wall, and how both ledgers stand. Writes results/names.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { HABITS, play } from '../src/core/habits.ts';
import { RULES } from '../src/core/names.ts';

const runs = Number(process.argv[2]) || 200, habits = Object.keys(HABITS);
const names = Object.fromEntries(RULES.map(([id]) => [id, 0])), dams = {}, arms = [0, 0, 0];
let water = 0, silt = 0;
for (let k = 0; k < runs; k++) {
  const habit = habits[k % habits.length], r = play(k + 1, habit);
  // In how many runs each name was given at all.
  for (const id of new Set(r.events.map((e) => e.name).filter(Boolean))) names[id]++;
  const end = `${habit}: ${r.dam?.state ?? 'no wall'}`;
  dams[end] = (dams[end] ?? 0) + 1;
  arms[r.arms.length]++;
  const books = r.ledger();
  water = Math.max(water, books.waterError);
  silt = Math.max(silt, books.siltError);
  if (k % 20 === 19) console.log(k + 1);
}
const result = { what: 'node tools/names.mjs', runs, runsInWhichEachNameWasGiven: names, neverGiven: RULES.map(([id]) => id).filter((id) => !names[id]), wallAtTheEnd: dams, runsWithSoManyExtraMouths: arms, worstWaterError: water, worstSiltError: silt };
console.log(result);
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/names.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`);
