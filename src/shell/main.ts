import '@fontsource/gotu/400.css';
import './style.css';
import { advance, newGame } from '../core/replay.ts';
import { River, STEP, YEAR } from '../core/river.ts';
import { handOf, keyZone, zoneAt, type Zone } from './hand.ts';
import { STRINGS, type Lang, type Word } from './strings.ts';
import { View } from './view.ts';

const q = new URLSearchParams(location.search);
let lang: Lang = (q.get('lang') ?? localStorage.getItem('meander.lang') ?? (navigator.language.startsWith('hi') ? 'hi' : 'en')) === 'hi' ? 'hi' : 'en';
const word = (w: Word) => STRINGS[w][lang];
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;

const seed = Number(q.get('seed')) || 1 + Math.floor(Math.random() * 100000);
/** For looking at the game quickly: ?fast=10 */
const fast = Math.min(60, Number(q.get('fast')) || 1);
const river = new River(seed), game = newGame(seed), view = new View($<HTMLCanvasElement>('valley'));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const held = new Map<string, Zone>();
let begun = false, spoken = false;

function words() {
  document.documentElement.lang = lang;
  document.title = word('title');
  $('title').textContent = word('title');
  $('youAre').textContent = word('youAre');
  $('hintLean').textContent = word('hintLean');
  $('hintPace').textContent = word('hintPace');
  $('begin').textContent = word('begin');
  $('language').textContent = word('language');
  $('look').textContent = word(view.lookingBack ? 'goOn' : 'lookBack');
}

function say() {
  if (river.atSea) $('say').textContent = word('atSea');
  else $('say').textContent = `${word('year')} ${Math.floor(river.year) + 1}`;
}

$('begin').addEventListener('click', () => {
  begun = true;
  $('start').hidden = true;
  $('play').hidden = false;
});
$('language').addEventListener('click', () => {
  lang = lang === 'en' ? 'hi' : 'en';
  localStorage.setItem('meander.lang', lang);
  words();
  say();
});
$('look').addEventListener('click', () => {
  view.lookingBack = !view.lookingBack;
  words();
});

const canvas = $<HTMLCanvasElement>('valley');
const press = (e: PointerEvent) => held.set(`p${e.pointerId}`, zoneAt(e.clientX, e.clientY, innerWidth, innerHeight));
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  press(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (held.has(`p${e.pointerId}`)) press(e);
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(end, (e) => held.delete(`p${e.pointerId}`));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  const z = keyZone(e.key);
  if (z && begun) {
    held.set(e.code, z);
    e.preventDefault();
  } else if (e.key.toLowerCase() === 'l' && begun) $('look').click();
});
addEventListener('keyup', (e) => held.delete(e.code));
// A hand that left with the window is not still holding.
addEventListener('blur', () => held.clear());
document.addEventListener('visibilitychange', () => held.clear());

const size = () => view.resize(innerWidth, innerHeight);
addEventListener('resize', size);
size();
words();

let last = performance.now(), owed = 0, sinceWater = 0, sinceLand = 0;
view.paint(river);
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (begun && !(river.atSea && river.t > river.seaTime + YEAR)) {
    owed += dt * fast;
    const hand = handOf(held.values());
    for (let i = 0; owed >= STEP && i < 120; i++, owed -= STEP) advance(game, river, hand);
    sinceWater += dt;
    sinceLand += dt;
    if (sinceLand > 0.4 || sinceWater > 0.4) {
      view.paint(river);
      sinceLand = sinceWater = 0;
    }
    if (river.year > 0.2 || !spoken) say();
    spoken = true;
  }
  view.draw(river, dt, still);
  // What a test can read without a picture.
  document.body.dataset['at'] = `${river.head.x.toFixed(0)} ${river.head.y.toFixed(1)} ${river.hand.lean} ${river.hand.pace} ${river.ticks}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
