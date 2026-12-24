// node tools/lean.mjs [seeds]   What one lean is worth: a 25-second lean just before a fork, left against
// right, beside a half-second touch, in years 8, 14 and 20. Writes results/lean.json.
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { LIMIT } from '../src/core/habits.ts';
import { River, STEP, YEAR } from '../src/core/river.ts';

const YEARS = [8, 14, 20], HOLDS = [0.5, 25];
/** How far before the upper end of a long hill the lean begins. */
const BEFORE = 40;

function one({ seed, year, hold }) {
  const go = (lean) => {
    const r = new River(seed);
    let at = null, spur = null, apart = [];
    while (r.t < LIMIT && !(r.atSea && r.t > r.seaTime + 60)) {
      if (at === null && r.t >= year * YEAR) {
        spur ??= r.land.spurs.find((q) => q.x - BEFORE >= r.head.x) ?? null;
        if (!spur) break;
        if (r.head.x >= spur.x - BEFORE) at = r.t;
      }
      r.hand = { lean: at !== null && r.t < at + hold ? lean : 0, pace: 0 };
      r.step();
      if (at !== null && r.t < at + 180 && r.ticks % Math.round(5 / STEP) === 0) apart.push([r.head.x, r.head.y]);
    }
    return { r, at, apart };
  };
  const a = go(-1), b = go(1);
  if (a.at === null) return { seed, year, hold, fork: false };
  const heads = Math.max(...a.apart.map(([x, y], i) => (b.apart[i] ? Math.hypot(x - b.apart[i][0], y - b.apart[i][1]) : 0)));
  const own = (p, q) => p.villages.filter((v) => !q.villages.some((w) => Math.hypot(v.x - w.x, v.y - w.y) < 45)).length / Math.max(1, p.villages.length);
  return { seed, year, hold, fork: true, at: a.at, heads, villages: (own(a.r, b.r) + own(b.r, a.r)) / 2 };
}

const seeds = Number(process.argv[2] ?? 40);
const jobs = YEARS.flatMap((year) => HOLDS.flatMap((hold) => Array.from({ length: seeds }, (_, i) => ({ year, hold, seed: i + 1 }))));
if (process.env.PART) {
  const [k, n] = process.env.PART.split('/').map(Number);
  process.send(jobs.filter((_, i) => i % n === k).map(one));
} else {
  const n = availableParallelism();
  const rows = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const c = fork(import.meta.filename, [String(seeds)], { env: { ...process.env, PART: `${k}/${n}` } });
    let got;
    c.on('message', (m) => { got = m; });
    c.on('exit', (code) => (code || !got ? no(new Error('a part failed')) : ok(got)));
  })))).flat().sort((a, b) => a.year - b.year || a.hold - b.hold || a.seed - b.seed);
  const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0, mean = (v) => v.reduce((s, x) => s + x, 0) / (v.length || 1);
  const table = YEARS.map((year) => {
    const of = (hold) => rows.filter((r) => r.year === year && r.hold === hold && r.fork);
    const long = of(25), touch = of(0.5);
    return {
      year, lands: long.length,
      headsApartMedian: Math.round(median(long.map((r) => r.heads))),
      landsWithHeads120: long.filter((r) => r.heads >= 120).length,
      villagesLong: +(mean(long.map((r) => r.villages)) * 100).toFixed(1),
      villagesTouch: +(mean(touch.map((r) => r.villages)) * 100).toFixed(1),
      ratio: +(mean(long.map((r) => r.villages)) / Math.max(1e-9, mean(touch.map((r) => r.villages)))).toFixed(2),
    };
  });
  console.table(table);
  mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../results/lean.json', import.meta.url), `${JSON.stringify({ what: 'node tools/lean.mjs', seeds, table, rows }, null, 1)}\n`);
}
