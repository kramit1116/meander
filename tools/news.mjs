// node tools/news.mjs   What is new along the way and when, for ten rivers, leaving out the villages and
// floods that keep coming. Writes results/news.json.
import { writeFileSync, mkdirSync } from 'node:fs';
import { HABITS, play } from '../src/core/habits.ts';

const rows = [];
const habits = Object.keys(HABITS);
for (let k = 0; k < 10; k++) {
  const seed = k + 1, habit = habits[k % habits.length], r = play(seed, habit), seen = new Set(), news = [];
  for (const e of r.events) {
    if (e.t > r.seaTime) break;
    if (e.kind === 'lost' || e.kind === 'named' || seen.has(e.kind)) continue;
    seen.add(e.kind);
    news.push({ kind: e.kind, minute: +(e.t / 60).toFixed(1) });
  }
  // With villages, floods and bridges counted each time they come: the longest stretch with nothing.
  let longest = 0, from = 0, last = 0;
  for (const t of [...r.events.filter((e) => e.kind !== 'lost' && e.kind !== 'named' && e.t <= r.seaTime).map((e) => e.t), r.seaTime]) {
    if (t - last > longest) [longest, from] = [t - last, last];
    last = t;
  }
  rows.push({ seed, habit, minutes: +(r.seaTime / 60).toFixed(1), longestQuietMinutes: +(longest / 60).toFixed(1), quietFromMinute: +(from / 60).toFixed(1), news });
}
console.table(rows.map((r) => ({ seed: r.seed, habit: r.habit, minutes: r.minutes, quiet: r.longestQuietMinutes, from: r.quietFromMinute, firsts: r.news.map((n) => `${n.kind} ${Math.round(n.minute)}`).join(', ') })));
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/news.json', import.meta.url), `${JSON.stringify({ what: 'node tools/news.mjs', rows }, null, 1)}\n`);
