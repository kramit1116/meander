// node tools/print.mjs [folder]   Does the map go on one A4 sheet, and can it still be read in grey and by
// three kinds of colour blindness? Saves the pictures to look at and writes results/map.json. Build first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? '/tmp/meander-map';
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4189 }, logLevel: 'silent' });
const browser = await chromium.launch();
const rows = [];
for (const [seed, habit, lang] of [[2, 'right', 'en'], [5, 'rush', 'hi'], [6, 'nothing', 'en']]) {
  const page = await browser.newPage({ viewport: { width: 900, height: 1400 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:4189/?seed=${seed}&habit=${habit}&lang=${lang}`);
  await page.click('#menu');
  await page.click('#mapButton');
  await page.click('#larger');
  await page.pdf({ path: `${out}/map-${seed}.pdf`, preferCSSPageSize: true, printBackground: true });
  const pages = (readFileSync(`${out}/map-${seed}.pdf`, 'latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  await page.click('#larger');
  // Labels that lie on each other, or run off the sheet.
  const layout = await page.evaluate(() => {
    const svg = document.querySelector('#sheet svg'), sheet = svg.getBoundingClientRect();
    const boxes = [...svg.querySelectorAll(':scope > text')].map((t) => t.getBoundingClientRect());
    let overlapping = 0, outside = 0;
    boxes.forEach((a, i) => {
      if (a.left < sheet.left || a.right > sheet.right || a.bottom > sheet.bottom) outside++;
      for (const b of boxes.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > a.height * 0.25) overlapping++;
    });
    return { words: boxes.length, overlapping, outside };
  });
  const eyes = await page.context().newCDPSession(page);
  for (const kind of ['none', 'achromatopsia', 'deuteranopia', 'protanopia', 'tritanopia']) {
    await eyes.send('Emulation.setEmulatedVisionDeficiency', { type: kind });
    await page.locator('#sheet svg').screenshot({ path: `${out}/map-${seed}-${kind}.png` });
  }
  rows.push({ seed, habit, lang, printedPages: pages, ...layout, errors });
  console.log(JSON.stringify(rows[rows.length - 1]));
  await page.close();
}
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/map.json', import.meta.url), `${JSON.stringify({ what: 'node tools/print.mjs', rows }, null, 1)}\n`);
