import '@fontsource/gotu/400.css';
import './style.css';
import { advance, newGame } from '../core/replay.ts';
import { HABITS } from '../core/habits.ts';
import { River, STEP, type Village } from '../core/river.ts';
import { noteAt, score, villageNote, type Score } from '../core/tune.ts';
import { Sound } from './sound.ts';
import { handOf, keyZone, zoneAt, type Zone } from './hand.ts';
import { NAMES, STRINGS, type Lang, type Word } from './strings.ts';
import { mapSvg } from './map.ts';
import { readSeed } from '../core/seedwords.ts';
import { View } from './view.ts';

const q = new URLSearchParams(location.search);
let lang: Lang = (q.get('lang') ?? localStorage.getItem('meander.lang') ?? (navigator.language.startsWith('hi') ? 'hi' : 'en')) === 'hi' ? 'hi' : 'en';
const word = (w: Word) => STRINGS[w][lang];
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;

// A land can be handed on as three words after the # of the link.
const seed = readSeed(q.get('seed') ?? decodeURIComponent(location.hash.slice(1))) ?? Math.floor(Math.random() * 32768);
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

/** The map is open: the river waits. */
let reading = false;
function showMap() {
  reading = true;
  held.clear();
  $('sheet').innerHTML = mapSvg(river, lang);
  const list = $('mapList');
  list.replaceChildren(...[...river.villages].sort((a, b) => a.x - b.x).map((v) => {
    const li = document.createElement('li');
    li.textContent = `${NAMES[v.name][lang]}. ${word(`came_${v.why.how}`).replace('{n}', String(v.why.year))}.`;
    return li;
  }));
  list.setAttribute('aria-label', word('mapList'));
  $('play').hidden = true;
  $('name').hidden = true;
  $('map').hidden = false;
  $('close').focus();
}
function closeMap() {
  reading = false;
  $('map').hidden = true;
  $('play').hidden = false;
  $('mapButton').focus();
}

/** A new name stands beside its village for four seconds, one at a time and not too often. */
let naming: { x: number; y: number; until: number } | null = null, namedAt = 0, read = 0, quietUntil = 0;
function happenings(now: number) {
  for (; read < river.events.length; read++) {
    const e = river.events[read]!;
    if (e.kind === 'dam' || e.kind === 'gate' || e.kind === 'broke' || e.kind === 'arm') {
      $('tell').textContent = word(`said_${e.kind}`);
      $('news').textContent = word(`said_${e.kind}`);
      quietUntil = now + 7000;
    } else if (e.kind === 'named' && now > namedAt + 9000) {
      if (!view.onScreen(river, e.x, e.y, innerWidth, innerHeight)) continue;
      naming = { x: e.x, y: e.y, until: now + 4000 };
      namedAt = now;
      $('name').textContent = NAMES[e.name!][lang];
      $('tell').textContent = NAMES[e.name!][lang];
    }
  }
  if (now > quietUntil) $('news').textContent = '';
  const at = naming && now < naming.until ? view.onScreen(river, naming.x, naming.y, innerWidth, innerHeight) : null;
  $('name').hidden = !at;
  // Kept clear of the edges, so that a long name is read whole.
  if (at) $('name').style.transform = `translate(-50%, -100%) translate(${Math.max(110, Math.min(innerWidth - 110, at.x))}px, ${Math.max(90, at.y)}px)`;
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
  for (const [id, w] of [['mapButton', 'map'], ['close', 'close'], ['larger', 'larger'], ['print', 'print'], ['png', 'savePng'], ['svg', 'saveSvg']] as const) $(id).textContent = word(w);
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
$('mapButton').addEventListener('click', showMap);
$('close').addEventListener('click', closeMap);
/** The whole sheet at once, or large enough to read, moved about with a finger. */
function enlarge(big: boolean) {
  $('map').classList.toggle('big', big);
  $('larger').setAttribute('aria-pressed', String(big));
  if (big) $('map').scrollLeft = ($('map').scrollWidth - $('map').clientWidth) / 2;
}
$('larger').addEventListener('click', () => enlarge(!$('map').classList.contains('big')));
$('sheet').addEventListener('click', () => enlarge(!$('map').classList.contains('big')));
$('print').addEventListener('click', () => print());
// The letters that go into a saved file are fetched only when somebody saves one.
async function keep(kind: 'svg' | 'png') {
  const { saveFile, svgFile, pngFile } = await import('./save.ts');
  const svg = await svgFile(mapSvg.bind(null, river, lang));
  saveFile(kind === 'svg' ? svg : await pngFile(svg), `meander-${seed}.${kind}`);
}
$('svg').addEventListener('click', () => void keep('svg'));
$('png').addEventListener('click', () => void keep('png'));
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
  if (reading) {
    if (e.key === 'Escape') closeMap();
    return;
  }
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
  if (ending && !reading) {
    // The lamps and the tune keep the same time, by the sound's own clock where there is one.
    ending.time += dt * (q.has('fast') ? fast : 1);
    view.lampTime = ending.time;
  } else if (begun && !reading && !ending) {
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
    happenings(now);
    if (river.year > 0.2 || !spoken) say();
    spoken = true;
    // Let the river run on a moment into the salt water, then turn round.
    if (river.atSea && river.t > river.seaTime + 6) reachTheSea();
  }
  if (ending) $('name').hidden = true;
  view.draw(river, dt, still);
  // What a test can read without a picture.
  document.body.dataset['at'] = `${river.head.x.toFixed(0)} ${river.head.y.toFixed(1)} ${river.hand.lean} ${river.hand.pace} ${river.ticks}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
