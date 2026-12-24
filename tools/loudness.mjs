// node tools/loudness.mjs [folder for the sound]   Renders the tune of three finished rivers as the ending
// plays it and measures loudness and peak. Needs ffmpeg. Writes results/loudness.json.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '/tmp/meander-sound';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'silent' });
await server.listen();
const browser = await chromium.launch(), page = await browser.newPage();
await page.goto(server.resolvedUrls.local[0]);

const rows = [];
for (const [seed, habit] of [[1, 'nothing'], [3, 'left'], [4, 'swing']]) {
  const r = await page.evaluate(async ({ seed, habit }) => {
    const { play } = await import('/src/core/habits.ts');
    const { score } = await import('/src/core/tune.ts');
    const { Sound } = await import('/src/shell/sound.ts');
    const river = play(seed, habit, 6), tune = score(river.nodes, river.villages), RATE = 44100;
    const ctx = new OfflineAudioContext(2, (tune.seconds + 3) * RATE, RATE), sound = new Sound(ctx);
    sound.flow(0, tune.seconds + 3);
    for (const [name, node] of Object.entries(sound.water)) node.gain.value = { low: 0.03, mid: 0.025, high: 0.01 }[name];
    sound.play(tune, 0);
    const b = await ctx.startRendering(), l = b.getChannelData(0), rr = b.getChannelData(1), pcm = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
      pcm[i * 2 + 1] = Math.max(-1, Math.min(1, rr[i])) * 32767;
    }
    let s = '';
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { pcm: btoa(s), seconds: tune.seconds, notes: tune.notes.length, plucks: tune.plucks.length };
  }, { seed, habit });
  const wav = `${out}/river-${seed}.wav`;
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', 'pipe:0', wav], { input: Buffer.from(r.pcm, 'base64') });
  const said = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const summary = said.slice(said.lastIndexOf('Summary:'));
  rows.push({ seed, habit, seconds: r.seconds, notes: r.notes, villages: r.plucks, lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)[1]), peakDbfs: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)[1]) });
}
console.table(rows);
await browser.close();
await server.close();
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/loudness.json', import.meta.url), `${JSON.stringify({ what: 'node tools/loudness.mjs', aim: 'near -24 LUFS, peak under -6 dBFS', rows }, null, 1)}\n`);
