// node tools/offline.mjs   After one visit, with the network off: does the game still open, and is anything
// ever asked of another address? Writes results/offline.json. Build first.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
/* global navigator -- inside page.evaluate */

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await preview({ preview: { port: 4187 }, logLevel: 'silent' });
const browser = await chromium.launch();
const context = await browser.newContext(), page = await context.newPage(), asked = [], errors = [];
context.on('request', (r) => asked.push(r.url()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:4187/?lang=hi');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForTimeout(1500);
await context.setOffline(true);
await page.reload();
await page.click('#begin');
await page.waitForTimeout(1500);
const opened = await page.evaluate(() => Number((document.body.dataset.at ?? '').split(' ')[4]) > 0);
await page.click('#menu');
await page.click('#mapButton');
const download = page.waitForEvent('download');
await page.click('#png');
const picture = !!(await download).suggestedFilename().endsWith('.png');
const elsewhere = asked.filter((u) => !/^(http:\/\/localhost:4187|blob:|data:)/.test(u));
const result = { what: 'node tools/offline.mjs', opensAndPlaysOffline: opened, savesThePictureOffline: picture, requestsToOtherAddresses: elsewhere, errors };
console.log(result);
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/offline.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`);
