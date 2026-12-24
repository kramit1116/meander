// node tools/pictures.mjs [folder]   The end of eight rivers at three widths, and what the two rules of
// colour say about each: by day the river is the lightest thing, at evening the lamps are the warmest.
// Writes results/pictures.json. Needs `npm run build` first.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '/tmp/meander-pictures';
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4188 }, logLevel: 'silent' });
const browser = await chromium.launch();
const SIZES = [[390, 780], [820, 1100], [1440, 810]];
const HABITS = ['nothing', 'left', 'right', 'swing', 'rest', 'rush', 'left', 'swing'];

/** Reads the picture's pixels back, buttons and words left out. */
async function read(page) {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 70, img.width, img.height - 140).data;
    const light = [], warm = [];
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      light.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
      warm.push([r - b, r, g, b]);
    }
    const sorted = [...light].sort((a, b) => a - b);
    const top = sorted[Math.floor(sorted.length * 0.998)];
    // Among the lightest two in a thousand: how much is the colour of water (cool and pale)?
    let lightest = 0, water = 0;
    for (let i = 0; i < light.length; i++) {
      if (light[i] < top) continue;
      const [, r, g, b] = warm[i];
      lightest++;
      if (g >= r && b >= r) water++;
    }
    // And among the two hundred warmest: how many are a lamp's colour?
    const warmest = warm.sort((a, b) => b[0] - a[0]).slice(0, 200);
    const lampLike = warmest.filter(([, r, g, b]) => r > 180 && g > 100 && b < 140).length;
    return { water: water / lightest, lamps: lampLike / warmest.length };
  }, png);
}

const rows = [];
for (let k = 0; k < HABITS.length; k++) {
  const seed = k + 1, habit = HABITS[k];
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Day: the look back at year 30. Evening: the end, once every lamp is lit.
    await page.goto(`http://localhost:4188/?seed=${seed}&habit=${habit}&at=30&lang=en`);
    await page.click('#look');
    await page.waitForTimeout(4500);
    const day = await read(page);
    await page.screenshot({ path: `${out}/day-${seed}-${w}.png` });
    await page.goto(`http://localhost:4188/?seed=${seed}&habit=${habit}&lang=en&fast=12`);
    await page.waitForTimeout(9000);
    const evening = await read(page);
    await page.screenshot({ path: `${out}/end-${seed}-${w}.png` });
    rows.push({ seed, habit, width: w, riverShareOfLightest: +day.water.toFixed(3), lampShareOfWarmest: +evening.lamps.toFixed(3), errors });
    console.log(JSON.stringify(rows[rows.length - 1]));
    await page.close();
  }
}
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/pictures.json', import.meta.url), `${JSON.stringify({ what: 'node tools/pictures.mjs, software rendering', rows }, null, 1)}\n`);
