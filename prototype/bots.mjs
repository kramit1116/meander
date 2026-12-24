// node prototype/bots.mjs [seeds]   writes prototype/bots.json
import { writeFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { HABITS, L, play } from './river.js';
const seeds = +(process.argv[2] ?? 6), part = process.env.PART?.split('/').map(Number), rows = [], line = (r) => { const a = Array(48).fill(null); for (const o of r.nodes) { const k = Math.floor((o.x / L) * 48); if (k >= 0 && k < 48) a[k] = a[k] === null ? o.y : (a[k] + o.y) / 2; } return a; };
const apart = (a, b) => { const d = a.map((v, i) => (v === null || b[i] === null ? null : Math.abs(v - b[i]))).filter((v) => v !== null); return d.reduce((s, v) => s + v, 0) / d.length; };
if (!part) { // one process for each processor
  const k = availableParallelism();
  const all = await Promise.all(Array.from({ length: k }, (_, i) => new Promise((ok, no) => { const c = fork(import.meta.filename, [seeds], { env: { ...process.env, PART: `${i}/${k}` } }); let got; c.on('message', (m) => { got = m; }); c.on('exit', (e) => (e || !got ? no(new Error('a part failed')) : ok(got))); })));
  rows.push(...all.flat().sort((a, b) => a.seed - b.seed));
} else for (let s = 1 + part[0]; s <= seeds; s += part[1]) { const ls = {}; for (const h of Object.keys(HABITS)) { const t0 = performance.now(), r = play(s, h), ms = performance.now() - t0; let len = 0; for (let i = 1; i < r.nodes.length; i++) len += Math.hypot(r.nodes[i].x - r.nodes[i - 1].x, r.nodes[i].y - r.nodes[i - 1].y);
  ls[h] = line(r); const e = r.ledger(); rows.push({ seed: s, habit: h, sea: r.atSea, minutes: +((r.seaT ?? r.t) / 60).toFixed(1), bendiness: +(len / L).toFixed(2), lakes: r.lakes.length, cutoffs: r.cutoffs, villages: r.villages.length, homes: Math.round(r.villages.reduce((a, v) => a + v.homes, 0)), width: +r.nodes.at(-30).w.toFixed(1), waterError: e.error, msPerSecond: +(ms / r.t).toFixed(2), apart: h === 'nothing' ? 0 : +apart(ls[h], ls.nothing).toFixed(0) }); } }
if (part) process.send(rows);
else {
  const mid = (k, h) => rows.filter((r) => r.habit === h).map((r) => r[k]).sort((a, b) => a - b)[Math.floor(seeds / 2)];
  console.table(Object.keys(HABITS).map((habit) => ({ habit, reached: rows.filter((r) => r.habit === habit && r.sea).length + '/' + seeds, ...Object.fromEntries(['minutes', 'bendiness', 'lakes', 'cutoffs', 'villages', 'homes', 'width', 'apart', 'msPerSecond'].map((k) => [k, mid(k, habit)])) })));
  console.log('largest water error', Math.max(...rows.map((r) => r.waterError)), 'not at sea:', rows.filter((r) => !r.sea).map((r) => r.habit + r.seed).join(' '));
  writeFileSync(new URL('bots.json', import.meta.url), JSON.stringify(rows, null, 1));
}
