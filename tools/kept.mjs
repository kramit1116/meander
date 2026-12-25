// node tools/kept.mjs   The things that happen around a game, through the page itself: a friend's link must not cost
// you your river; a hidden page, the pause and the map are silent; a browser that keeps nothing or draws nothing
// still says something. Writes results/kept.json. Build first.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
/* global AudioContext, Storage, DOMException, Event -- inside the page */

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await preview({ preview: { port: 4189 }, logLevel: 'silent' });
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const URL = 'http://localhost:4189/', problems = [], out = {};
const expect = (ok, what) => { if (!ok) problems.push(what); };
const year = async (page) => (await page.textContent('#say')).trim();
const ticks = (page) => page.evaluate(() => Number((document.body.dataset.at ?? '').split(' ')[4]));

async function open(context, address) {
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`script error: ${e.message}`));
  await page.goto(address);
  return page;
}

{
  const context = await browser.newContext();
  // Mine: a few years of it.
  let page = await open(context, `${URL}?lang=en&seed=3&fast=60`);
  await page.click('#begin');
  await page.waitForFunction(() => /year [4-9]/.test(document.querySelector('#say').textContent), null, { timeout: 90_000 });
  await page.click('#menu');
  await page.click('#resume');
  await page.click('#menu');
  const mine = { year: await year(page), ticks: await ticks(page) };
  await page.close();
  // A friend's link, begun.
  page = await open(context, `${URL}?lang=en#slow-goat-noon`);
  await page.click('#showOthers');
  expect(/Your river, in year [5-9]/.test(await page.textContent('#others')), 'under a friend\'s link my river is not offered');
  await page.click('#begin');
  await page.waitForTimeout(1500);
  await page.close();
  // Back at the plain address: the friend's land was last, and mine is one touch away, as I left it.
  page = await open(context, `${URL}?lang=en`);
  // The friend's land was not a year old, so mine is still the one to go on with.
  await page.click('#keepGoing');
  await page.waitForTimeout(600);
  const back = { year: await year(page), ticks: await ticks(page) };
  out.friendsLink = { mine, afterTheLink: back };
  expect(back.ticks >= mine.ticks && back.ticks < mine.ticks + 3000, `my river came back changed: ${JSON.stringify({ mine, back })}`);
  await page.close();
  // Six starts of a second or two, by both buttons: mine is still there and says how old it is.
  for (let i = 0; i < 6; i++) {
    page = await open(context, `${URL}?lang=en`);
    await page.click('#begin');
    await page.waitForTimeout(1200);
    await page.close();
  }
  page = await open(context, `${URL}?lang=en`);
  await page.waitForSelector('#keepGoing:not([hidden])');
  const offered = (await page.textContent('#keepGoing')).trim();
  // Its own link offers it too, and "another valley" there does not begin over it.
  await page.goto(`${URL}?lang=en&seed=3&fast=60`);
  await page.waitForSelector('#keepGoing:not([hidden])');
  await page.click('#begin');
  await page.waitForFunction(() => /year [4-9]/.test(document.querySelector('#say').textContent), null, { timeout: 90_000 });
  await page.close();
  page = await open(context, `${URL}?lang=en`);
  await page.click('#showOthers');
  const listed = await page.locator('#others button').allTextContents();
  out.manyStarts = { offered, afterAnother: listed };
  expect(/year ?[5-9]/.test(offered), `after six short starts: ${offered}`);
  expect(listed.some((l) => /in year [5-9]/.test(l)), `after another valley on my own link: ${JSON.stringify(listed)}`);
  await context.close();
}
{
  // The first screen does not change under the finger, however slowly the store answers.
  const context = await browser.newContext();
  let page = await open(context, `${URL}?lang=en&seed=3&fast=60`);
  await page.click('#begin');
  await page.waitForFunction(() => /year [3-9]/.test(document.querySelector('#say').textContent), null, { timeout: 90_000 });
  await page.close();
  await context.addInitScript(() => {
    const real = window.indexedDB.open.bind(window.indexedDB);
    window.indexedDB.open = (...a) => {
      const q = {}, r = real(...a);
      r.onupgradeneeded = () => q.onupgradeneeded?.();
      r.onerror = () => q.onerror?.();
      r.onsuccess = () => window.setTimeout(() => { q.result = r.result; q.onsuccess?.(); }, 900);
      return q;
    };
  });
  page = await open(context, `${URL}?lang=en`);
  const early = await page.locator('#start button:visible').count();
  await page.waitForSelector('#begin', { state: 'visible' });
  const then = await page.locator('#start button:visible').allTextContents();
  out.slowStore = { buttonsBeforeItAnswers: early, after: then };
  expect(early === 0 && then[0].startsWith('Go on with your river'), `slow store: ${JSON.stringify(out.slowStore)}`);
  await context.close();
}
{
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const Real = AudioContext;
    window.AudioContext = class extends Real { constructor() { super(); window.ctx = this; } };
  });
  const page = await open(context, `${URL}?lang=en&seed=3`);
  await page.click('#begin');
  await page.waitForTimeout(800);
  const state = async () => { await page.waitForTimeout(300); return page.evaluate(() => window.ctx.state); };
  const playing = await state();
  const hide = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await hide(true);
  const hidden = await state();
  await hide(false);
  const shown = await state();
  await page.click('#menu');
  const paused = await state();
  await page.click('#mapButton');
  const map = await state();
  await page.click('#close');
  const closed = await state();
  out.sound = { playing, hidden, shown, paused, map, closed };
  expect(playing === 'running' && hidden === 'suspended' && shown === 'running' && paused === 'suspended' && map === 'suspended' && closed === 'running', `sound: ${JSON.stringify(out.sound)}`);
  await context.close();
}
{
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const no = () => { throw new DOMException('blocked', 'SecurityError'); };
    Storage.prototype.getItem = no;
    Storage.prototype.setItem = no;
    Object.defineProperty(window, 'indexedDB', { get: no });
  });
  const page = await open(context, `${URL}?lang=en&seed=3`);
  await page.click('#begin');
  await page.waitForTimeout(1500);
  out.nothingKept = { plays: (await ticks(page)) > 0 };
  expect(out.nothingKept.plays, 'with storage blocked the game does not run');
  await context.close();
}
{
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const real = window.HTMLCanvasElement.prototype.getContext;
    window.HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : real.call(this, kind, ...more); };
  });
  const page = await context.newPage();
  await page.goto(URL);
  await page.waitForTimeout(1000);
  out.noDrawing = { says: (await page.textContent('#start')).replace(/\s+/g, ' ').trim(), buttons: await page.locator('#start button:visible').count() };
  expect(out.noDrawing.says.includes('cannot draw') && out.noDrawing.says.includes('घाटी') && out.noDrawing.buttons === 0, `without WebGL: ${JSON.stringify(out.noDrawing)}`);
  await context.close();
}
{
  // A first river: how to play is said once the water runs; a river left alone waits, and a touch wakes it.
  const context = await browser.newContext({ viewport: { width: 390, height: 780 } });
  const page = await open(context, `${URL}?lang=en&seed=3&doze=25`);
  const before = (await page.locator('#start').innerText()).replace(/\s+/g, ' ').trim();
  await page.click('#begin');
  await page.waitForFunction(() => document.querySelector('#news').textContent.startsWith('Hold the left'), null, { timeout: 40_000 }).catch(() => problems.push('the first hint never comes'));
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(600);
  const second = await page.textContent('#news');
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('#news').textContent.includes('waiting'), null, { timeout: 60_000 }).catch(() => problems.push('a river left alone does not wait'));
  const asleep = await ticks(page);
  await page.waitForTimeout(1500);
  const still = await ticks(page);
  await page.mouse.click(200, 400);
  await page.waitForTimeout(1500);
  out.firstVisit = { panel: before, secondHint: second, waited: still === asleep, woke: (await ticks(page)) > still };
  expect(!before.includes('Hold') && second.startsWith('Hold the top') && out.firstVisit.waited && out.firstVisit.woke, `first visit: ${JSON.stringify(out.firstVisit)}`);
  await context.close();
}
{
  // At the sea nothing asks to be touched until the last lamp is lit.
  const context = await browser.newContext();
  const page = await open(context, `${URL}?lang=en&seed=7&habit=swing`);
  await page.waitForTimeout(1500);
  const early = await page.locator('#again:visible, #home:visible').count();
  await page.waitForSelector('#again', { state: 'visible', timeout: 150_000 }).catch(() => problems.push('the buttons never come at the sea'));
  out.atSea = { buttonsAtOnce: early };
  expect(early === 0, 'buttons stand over the tune');
  await context.close();
}
await browser.close();
await new Promise((ok) => server.httpServer.close(ok));
mkdirSync('results', { recursive: true });
writeFileSync('results/kept.json', JSON.stringify({ what: 'node tools/kept.mjs', ...out, problems }, null, 1) + '\n');
console.log(JSON.stringify({ ...out, problems }, null, 1));
process.exit(problems.length ? 1 : 0);
