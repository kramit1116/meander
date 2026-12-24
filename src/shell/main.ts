import '@fontsource/gotu/400.css';
import './style.css';
import { advance, newGame } from '../core/replay.ts';
import { HABITS } from '../core/habits.ts';
import { River, STEP, type Village } from '../core/river.ts';
import { noteAt, score, villageNote, type Score } from '../core/tune.ts';
import { Sound } from './sound.ts';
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

let audio: AudioContext | null = null, sound: Sound | null = null, quiet = localStorage.getItem('meander.quiet') === 'yes';
/** The way home once the sea is reached: the tune of the whole river, and how far into it we are. */
let ending: { score: Score; lamps: Map<Village, number>; time: number } | null = null;

function makeSound() {
  if (audio) return;
  try {
    audio = new AudioContext();
  } catch {
    return; // a phone with no sound still has a river
  }
  sound = new Sound(audio);
  sound.flow(audio.currentTime);
  if (quiet) void audio.suspend();
}

function reachTheSea() {
  const tune = score(river.nodes, river.villages);
  ending = { score: tune, lamps: new Map(tune.plucks.map((p) => [river.villages[p.village]!, p.at])), time: -5 };
  view.lookingBack = true;
  view.evening = 1;
  view.paint(river, ending.lamps);
  sound?.waters(0, 0.4, 0.3);
  if (sound && audio) sound.play(tune, audio.currentTime + 5);
  $('look').hidden = true;
  $('again').hidden = false;
  words();
  say();
}

/** While playing: a note now and then from where the front is, and the water. */
let sung = 0, heard = 0;
function live(dt: number) {
  if (!sound || !audio) return;
  const h = river.head, before = river.nodes[Math.max(0, river.nodes.length - 6)]!;
  sound.waters(Math.min(1, ((before.b - h.b) / 45) * 6), Math.min(1, h.h / 3), Math.min(1, h.w / 30));
  sung += dt;
  if (sung > 2.4) {
    sung = 0;
    const bend = Math.abs(river.heading) > 0.25 || river.hand.lean !== 0;
    if (bend) sound.blow(audio.currentTime + 0.05, noteAt(h.y), 1.1, river.hand.lean * 0.7, 0.8);
  }
  for (; heard < river.events.length; heard++) {
    const e = river.events[heard]!;
    if (e.kind === 'village') sound.pluck(audio.currentTime + 0.1 + Math.random() * 0.8, villageNote(e), 0, 0.6);
  }
}

/** For somebody who cannot see the valley: why each new village is there, said once. */
let told = 0;
function tell() {
  if (river.villages.length === 0) return;
  const newest = river.villages[river.villages.length - 1]!;
  if (newest.why.tick === told) return;
  told = newest.why.tick;
  $('tell').textContent = word(`why_${newest.why.how}`).replace('{n}', String(newest.why.year));
}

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
  $('again').textContent = word('another');
  $('quiet').textContent = word(quiet ? 'soundOff' : 'soundOn');
}

function say() {
  if (river.atSea) $('say').textContent = word('atSea');
  else $('say').textContent = `${word('year')} ${Math.floor(river.year) + 1}`;
}

$('begin').addEventListener('click', () => {
  begun = true;
  $('start').hidden = true;
  $('play').hidden = false;
  makeSound();
});
$('quiet').addEventListener('click', () => {
  quiet = !quiet;
  localStorage.setItem('meander.quiet', quiet ? 'yes' : 'no');
  void (quiet ? audio?.suspend() : audio?.resume());
  words();
});
$('again').addEventListener('click', () => {
  location.search = `?lang=${lang}`;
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

// For looking at any moment: ?habit=left plays a bot to year ?at=20, or to the sea.
const habit = HABITS[q.get('habit') ?? ''];
if (habit) {
  const until = q.has('at') ? Number(q.get('at')) * 60 : Infinity;
  while (river.t < Math.min(until, 5400) && !(river.atSea && river.t > river.seaTime + 6)) advance(game, river, habit(river.t));
  $('begin').click();
  if (river.atSea) reachTheSea();
}

let last = performance.now(), owed = 0, sinceWater = 0, sinceLand = 0;
view.paint(river);
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (ending) {
    // The lamps and the tune keep the same time, by the sound's own clock where there is one.
    ending.time += dt * (q.has('fast') ? fast : 1);
    view.lampTime = ending.time;
  } else if (begun) {
    owed += dt * fast;
    const hand = handOf(held.values());
    for (let i = 0; owed >= STEP && i < 120; i++, owed -= STEP) advance(game, river, hand);
    sinceWater += dt;
    sinceLand += dt;
    if (sinceLand > 0.4 || sinceWater > 0.4) {
      view.paint(river);
      sinceLand = sinceWater = 0;
    }
    live(dt);
    tell();
    if (river.year > 0.2 || !spoken) say();
    spoken = true;
    // Let the river run on a moment into the salt water, then turn round.
    if (river.atSea && river.t > river.seaTime + 6) reachTheSea();
  }
  view.draw(river, dt, still);
  // What a test can read without a picture.
  document.body.dataset['at'] = `${river.head.x.toFixed(0)} ${river.head.y.toFixed(1)} ${river.hand.lean} ${river.hand.pace} ${river.ticks}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
