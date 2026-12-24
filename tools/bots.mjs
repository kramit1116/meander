// node tools/bots.mjs [lands]   Six habits on many lands: does every river reach the sea, how long does it
// take, how different are the valleys, and do both ledgers add up? Writes results/rivers.json.
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { HABITS, play } from '../src/core/habits.ts';
import { L } from '../src/core/land.ts';

/** Where the river runs across the valley, at 48 places down it. */
function course(r) {
  const at = Array.from({ length: 48 }, () => []);
  for (const o of r.nodes) at[Math.min(47, Math.max(0, Math.floor((o.x / L) * 48)))].push(o.y);
  return at.map((v) => (v.length ? v.reduce((s, y) => s + y, 0) / v.length : null));
}
const apart = (a, b) => {
  const d = a.flatMap((v, i) => (v === null || b[i] === null ? [] : [Math.abs(v - b[i])]));
  return d.reduce((s, v) => s + v, 0) / d.length;
};
function land(seed) {
  let base = null;
  return Object.keys(HABITS).map((habit) => {
    const r = play(seed, habit), e = r.ledger(), c = course(r);
    base ??= c;
    let length = 0;
    for (let i = 1; i < r.nodes.length; i++) length += Math.hypot(r.nodes[i].x - r.nodes[i - 1].x, r.nodes[i].y - r.nodes[i - 1].y);
    return {
      seed, habit, sea: r.atSea, minutes: +((r.atSea ? r.seaTime : r.t) / 60).toFixed(1), bendiness: +(length / L).toFixed(2),
      lakes: r.lakes.length, cutoffs: r.cutoffs, villages: r.villages.length, apart: Math.round(apart(c, base)),
      waterError: e.waterError, siltError: e.siltError,
    };
  });
}

const seeds = Number(process.argv[2] ?? 200);
if (process.env.PART) {
  const [k, n] = process.env.PART.split('/').map(Number), rows = [];
  for (let seed = 1 + k; seed <= seeds; seed += n) rows.push(...land(seed));
  process.send(rows);
} else {
  const n = availableParallelism();
  const rows = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const c = fork(import.meta.filename, [String(seeds)], { env: { ...process.env, PART: `${k}/${n}` } });
    let got;
    c.on('message', (m) => { got = m; });
    c.on('exit', (code) => (code || !got ? no(new Error('a part failed')) : ok(got)));
  })))).flat().sort((a, b) => a.seed - b.seed);
  const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const table = Object.keys(HABITS).map((habit) => {
    const of = rows.filter((r) => r.habit === habit);
    return {
      habit, reached: of.filter((r) => r.sea).length, lands: of.length, minutes: median(of.map((r) => r.minutes)),
      shortest: Math.min(...of.map((r) => r.minutes)), longest: Math.max(...of.map((r) => r.minutes)),
      ...Object.fromEntries(['bendiness', 'lakes', 'cutoffs', 'villages', 'apart'].map((k) => [k, median(of.map((r) => r[k]))])),
    };
  });
  const ledger = { water: Math.max(...rows.map((r) => r.waterError)), silt: Math.max(...rows.map((r) => r.siltError)) };
  console.table(table);
  console.log('largest ledger errors', ledger, 'not at sea:', rows.filter((r) => !r.sea).map((r) => `${r.habit}${r.seed}`).join(' '));
  mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../results/rivers.json', import.meta.url), `${JSON.stringify({ what: 'node tools/bots.mjs', lands: seeds, ledger, table, notAtSea: rows.filter((r) => !r.sea).map((r) => ({ seed: r.seed, habit: r.habit })) }, null, 1)}\n`);
}
