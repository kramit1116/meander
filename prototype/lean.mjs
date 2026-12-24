// node prototype/lean.mjs   One lean, at three times and of three lengths: how far left and right come apart, on the way and at the sea.
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { River, YEAR } from './river.js';
const JOBS = [8, 14, 20].flatMap((year) => [0.5, 8, 25].flatMap((hold) => [1, 2, 3, 4, 5, 6].map((seed) => ({ year, hold, seed }))));
const one = ({ year, hold, seed }) => {
  const go = (lean) => { const r = new River(seed), at = year * YEAR, first = []; while (r.t < 5400 && !(r.atSea && r.t > r.seaT + 60)) { r.lean = r.t >= at && r.t < at + hold ? lean : 0; r.step(0.1); if (r.t >= at && r.t < at + 180 && Math.round(r.t * 10) % 50 === 0) first.push([r.head.x, r.head.y]); } return { r, first }; };
  const a = go(-1), b = go(1), near = Math.max(...a.first.map(([x, y], i) => (b.first[i] ? Math.hypot(x - b.first[i][0], y - b.first[i][1]) : 0)));
  const own = (p, q) => p.villages.filter((v) => !q.villages.some((w) => Math.hypot(v.x - w.x, v.y - w.y) < 45)).length / p.villages.length;
  return { year, hold, seed, soon: near, villages: (own(a.r, b.r) + own(b.r, a.r)) / 2 };
};
if (process.env.PART) { const i = +process.env.PART; process.send(JOBS.filter((_, k) => k % 4 === i).map(one)); }
else {
  const all = (await Promise.all([0, 1, 2, 3].map((i) => new Promise((ok) => fork(import.meta.filename, { env: { ...process.env, PART: i } }).on('message', ok))))).flat(), out = [];
  for (const year of [8, 14, 20]) for (const hold of [0.5, 8, 25]) { const s = all.filter((a) => a.year === year && a.hold === hold), mean = (k) => s.reduce((t, v) => t + v[k], 0) / s.length; out.push({ year, 'held for s': hold, 'heads apart within 3 min': Math.round(mean('soon')), 'villages only one has %': Math.round(mean('villages') * 100) }); }
  console.table(out); writeFileSync(new URL('lean.json', import.meta.url), JSON.stringify(all, null, 1));
}
