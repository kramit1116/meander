import '@fontsource/gotu/400.css';
import './style.css';
import { advance, newGame, replay } from '../core/replay.ts';
import { HABITS } from '../core/habits.ts';
import { River, STEP, type Village } from '../core/river.ts';
import { noteAt, score, villageNote, type Score } from '../core/tune.ts';
import { Sound } from './sound.ts';
import { handOf, keyZone, tapped, zoneAt, type Zone } from './hand.ts';
import { jot, later, load, save, type Kept } from './keep.ts';
import { NAMES, STRINGS, type Lang, type Word } from './strings.ts';
import { mapSvg } from './map.ts';
import { readSeed, seedWords } from '../core/seedwords.ts';
import { View } from './view.ts';

const q = new URLSearchParams(location.search);
let lang: Lang = (q.get('lang') ?? localStorage.getItem('meander.lang') ?? (navigator.language.startsWith('hi') ? 'hi' : 'en')) === 'hi' ? 'hi' : 'en';
const word = (w: Word) => STRINGS[w][lang];
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;

// A land can be handed on as three words after the # of the link.
const asked = readSeed(q.get('seed') ?? decodeURIComponent(location.hash.slice(1)));
let seed = asked ?? Math.floor(Math.random() * 32768);
/** For looking at the game quickly: ?fast=10 */
const fast = Math.min(60, Number(q.get('fast')) || 1);
let river = new River(seed), game = newGame(seed);
const view = new View($<HTMLCanvasElement>('valley'));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const held = new Map<string, Zone>();
let begun = false, spoken = false;
/** The river kept from last time, if there is one. */
let kept: Kept | undefined;
let tapping = localStorage.getItem('meander.tap') === 'yes', taps = new Set<Zone>();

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
  $('home').hidden = false;
  words();
  say();
  keepIt();
}

function keepIt() {
  // A river that is only being watched by a bot is nobody's to keep.
  if (!begun || q.has('habit')) return;
  jot(game);
  void save({ version: 1, game, river: river.snapshot() });
}

/** Up as mist and back to the snow, where the map lies open. */
function goHome() {
  $('home').hidden = true;
  if (still) {
    showMap();
    return;
  }
  view.homeward = 0;
  $('news').textContent = $('tell').textContent = word('goingHome');
}

/** The map is open: the river waits. */
let reading = false;
function showMap() {
  reading = true;
  held.clear();
  view.homeward = -1;
  $('news').textContent = '';
  $('sheet').innerHTML = mapSvg(river, lang);
  const list = $('mapList');
  list.replaceChildren(...[...river.villages].sort((a, b) => a.x - b.x).map((v) => {
    const li = document.createElement('li');
    li.textContent = `${NAMES[v.name][lang]}. ${word(`came_${v.why.how}`).replace('{n}', String(v.why.year))}.`;
    return li;
  }));
  list.setAttribute('aria-label', word('mapList'));
  if ($<HTMLDialogElement>('pause').open) $<HTMLDialogElement>('pause').close();
  $('play').hidden = true;
  $('name').hidden = true;
  $('map').hidden = false;
  $('close').focus();
}
function closeMap() {
  reading = false;
  $('map').hidden = true;
  $('play').hidden = false;
  $('menu').focus();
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
  if (now > quietUntil && view.homeward < 0) $('news').textContent = '';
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

/** For somebody who cannot see the valley: what you do, and why each new village is there, said once. */
let told = 0, steered = '';
function tell() {
  const h = river.hand, now = `${h.lean} ${h.pace}`;
  if (now !== steered) {
    steered = now;
    const w: Word | null = h.pace < 0 ? 'resting' : h.pace > 0 ? 'rushing' : h.lean < 0 ? 'turnLeft' : h.lean > 0 ? 'turnRight' : null;
    if (w) $('tell').textContent = word(w);
  }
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
  $('hintLean').textContent = word(tapping ? 'hintTap' : 'hintLean');
  $('hintPace').textContent = tapping ? '' : word('hintPace');
  $('begin').textContent = word(kept ? 'another' : 'begin');
  $('begin').classList.toggle('second', !!kept);
  $('keepGoing').textContent = word('keepGoing');
  $('keepGoing').hidden = !kept;
  $('sharedLand').textContent = word('sharedLand');
  $('sharedLand').hidden = asked === null || !!kept;
  $('pauseTitle').textContent = word('menu');
  $('tap').textContent = word(tapping ? 'tapOn' : 'tapOff');
  $('language').textContent = word('language');
  $('look').textContent = word(view.lookingBack ? 'goOn' : 'lookBack');
  $('again').textContent = word('another');
  $('quiet').textContent = word(quiet ? 'soundOff' : 'soundOn');
  for (const [id, w] of [['menu', 'menu'], ['resume', 'resume'], ['pauseLanguage', 'language'], ['share', 'share'], ['leave', 'newValley'], ['home', 'home'], ['mapButton', 'map'], ['close', 'close'], ['larger', 'larger'], ['print', 'print'], ['png', 'savePng'], ['svg', 'saveSvg']] as const) $(id).textContent = word(w);
}

function say() {
  if (river.atSea) $('say').textContent = word('atSea');
  else $('say').textContent = `${word('year')} ${Math.floor(river.year) + 1}`;
}

function start() {
  begun = true;
  $('start').hidden = true;
  $('play').hidden = false;
  makeSound();
}
$('begin').addEventListener('click', () => {
  // Beginning anew where a river was kept: a new land, unless a link asked for one.
  start();
  keepIt();
});
$('keepGoing').addEventListener('click', () => {
  if (!kept) return;
  river = River.restore(kept.river);
  game = kept.game;
  const further = later(game);
  if (further) {
    replay(further, river);
    game = further;
  }
  seed = game.seed;
  // What was said before is not said again.
  read = heard = river.events.length;
  told = river.villages[river.villages.length - 1]?.why.tick ?? 0;
  view.paint(river);
  start();
  say();
  if (river.atSea && river.t > river.seaTime + 6) reachTheSea();
});

const pause = $<HTMLDialogElement>('pause');
function openPause() {
  held.clear();
  $('pauseSays').textContent = '';
  leaving = false;
  words();
  pause.showModal();
}
let leaving = false;
$('menu').addEventListener('click', openPause);
$('resume').addEventListener('click', () => pause.close());
$('tap').addEventListener('click', () => {
  tapping = !tapping;
  taps.clear();
  localStorage.setItem('meander.tap', tapping ? 'yes' : 'no');
  words();
});
$('share').addEventListener('click', () => {
  const link = `${location.origin}${location.pathname}#${seedWords(seed, lang).replaceAll(' ', '-')}`;
  // Where the clipboard is shut, the link itself is shown.
  void (navigator.clipboard?.writeText(link) ?? Promise.reject(new Error('no clipboard'))).then(() => word('shared'), () => link).then((t) => ($('pauseSays').textContent = t));
});
/** A new land. The kept river is only replaced once the new one is begun. */
const anotherValley = () => {
  begun = false;
  location.href = `${location.pathname}?lang=${lang}`;
};
$('leave').addEventListener('click', () => {
  if (leaving) anotherValley();
  else {
    leaving = true;
    $('pauseSays').textContent = word('sure');
  }
});
$('home').addEventListener('click', goHome);
$('quiet').addEventListener('click', () => {
  quiet = !quiet;
  localStorage.setItem('meander.quiet', quiet ? 'yes' : 'no');
  void (quiet ? audio?.suspend() : audio?.resume());
  words();
});
$('again').addEventListener('click', anotherValley);
const changeLanguage = () => {
  lang = lang === 'en' ? 'hi' : 'en';
  localStorage.setItem('meander.lang', lang);
  words();
  say();
};
$('language').addEventListener('click', changeLanguage);
$('pauseLanguage').addEventListener('click', changeLanguage);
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
  if (tapping) {
    if (begun) taps = tapped(taps, zoneAt(e.clientX, e.clientY, innerWidth, innerHeight));
    return;
  }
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
  // The dialog closes itself on Escape.
  if (pause.open) return;
  if (e.key === 'Escape' && begun) {
    e.preventDefault();
    openPause();
    return;
  }
  const z = keyZone(e.key);
  if (z && begun) {
    if (!tapping) held.set(e.code, z);
    else if (!e.repeat) taps = tapped(taps, z);
    e.preventDefault();
  } else if (e.key.toLowerCase() === 'l' && begun) $('look').click();
});
addEventListener('keyup', (e) => held.delete(e.code));
// A hand that left with the window is not still holding.
addEventListener('blur', () => held.clear());
document.addEventListener('visibilitychange', () => {
  held.clear();
  taps.clear();
  if (document.hidden) keepIt();
});
addEventListener('pagehide', keepIt);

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
} else {
  void load().then((k) => {
    // A link to another land is not an answer to the river already kept.
    if (!begun && k && (asked === null || k.game.seed === asked)) {
      kept = k;
      words();
    }
  });
}

// After one visit the whole game is on the device. The Windows window holds it already.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
// The Windows window waits to hear that the valley is drawn; only it has `ipc`.
const host = (window as { ipc?: { postMessage(message: string): void } }).ipc;
let drawn = false;
let last = performance.now(), owed = 0, sinceKept = 0;
// ?measure shows what a picture costs on this device.
const measure = q.has('measure') ? document.body.appendChild(Object.assign(document.createElement('pre'), { id: 'measure' })) : null;
const times: number[] = [];
let slow = 0;
function measured(ms: number) {
  // Three seconds or so of late pictures, and the picture gets a little coarser. A pause in another tab is not one.
  if (ms < 250) slow = ms > 24 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 90) {
    slow = 0;
    view.coarser();
  }
  if (!measure) return;
  times.push(ms);
  if (times.length < 120) return;
  const sorted = [...times].sort((a, b) => a - b), mean = times.reduce((s, v) => s + v, 0) / times.length, i = view.info();
  measure.textContent = `${(1000 / mean).toFixed(0)} pictures a second\n95 in 100 within ${sorted[113]!.toFixed(0)} ms\nworst ${sorted[119]!.toFixed(0)} ms\n${(i.triangles / 1000).toFixed(0)}k triangles, ${i.calls} calls\n${innerWidth}×${innerHeight} at ${devicePixelRatio}`;
  times.length = 0;
}
view.paint(river);
function frame(now: number) {
  // The first picture can be stamped a hair before we began counting: time never runs backwards.
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  measured(now - last);
  last = now;
  if (view.homeward >= 0) {
    view.homeward = Math.min(1, view.homeward + (dt * (q.has('fast') ? fast : 1)) / 30);
    if (view.homeward >= 1) showMap();
  }
  if (ending && !reading) {
    // The lamps and the tune keep the same time, by the sound's own clock where there is one.
    ending.time += dt * (q.has('fast') ? fast : 1);
    view.lampTime = ending.time;
  } else if (begun && !reading && !ending && !pause.open) {
    owed += dt * fast;
    const hand = handOf(tapping ? taps : held.values());
    sinceKept += dt;
    if (sinceKept > 15) {
      sinceKept = 0;
      keepIt();
    }
    for (let i = 0; owed >= STEP && i < 120; i++, owed -= STEP) advance(game, river, hand);
    view.repaint(river);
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
  if (!drawn && view.info().triangles > 0) {
    drawn = true;
    host?.postMessage('drawn');
  }
  // What a test can read without a picture.
  document.body.dataset['at'] = `${river.head.x.toFixed(0)} ${river.head.y.toFixed(1)} ${river.hand.lean} ${river.hand.pace} ${river.ticks}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
