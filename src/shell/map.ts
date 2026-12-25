/**
 * The drawn map of one river, as SVG in millimetres on an A4 sheet (it scales to A3): the valley runs down
 * the page from the snow to the sea, every bed it ever lay in dyed and hatched, and beside it each village
 * with the name it uses and why it is there. No screen is needed to make it.
 */
import { C, NX, NY, SEA_X, W, sample } from '../core/land.ts';
import { rng } from '../core/rng.ts';
import { seedWords } from '../core/seedwords.ts';
import type { River, Village } from '../core/river.ts';
import { RULES, type NameId } from '../core/names.ts';
import { NAMES, STRINGS, type Lang, type Word } from './strings.ts';

export const PAPER = '#efe6cf', INK = '#2b3b42', WATER = '#2f6173';
/** Neighbours differ in how light they are, so that the order of the years can be read in grey. */
export const MAP_DYES = ['#c98f3a', '#e5cf94', '#97523f', '#a9c0c9', '#66803f', '#e8b59a', '#3f6169'] as const;
/** And each has its own fine hatching. */
const HATCH = [
  '<path d="M0 0L1.6 1.6"/>', '<circle cx=".8" cy=".8" r=".22"/>', '<path d="M0 1.6L1.6 0"/>', '<path d="M0 .8H1.6"/>',
  '<path d="M.8 0V1.6"/>', '<path d="M0 .8H1.6M.8 0V1.6"/>', '<path d="M0 0L1.6 1.6M0 1.6L1.6 0"/>',
];

const W_MM = 210, TOP = 34, SCALE = 0.1, MID = 105, HALF = 420;
/** Down the page is downstream, so your right hand is on the reader's left. */
const at = (x: number, y: number): [number, number] => [MID - y * SCALE, TOP + x * SCALE];
const f = (v: number) => (Math.round(v * 100) / 100).toString();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

interface Pt { x: number; y: number; w: number }

/** A band as wide as the water, as one outline. */
function band(pts: readonly Pt[], least: number): string {
  const left: string[] = [], right: string[] = [];
  pts.forEach((o, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, m = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const h = Math.max(o.w * 0.5, least) * Math.min(1, 0.25 + i / 20), nx = (-(b.y - a.y) / m) * h, ny = ((b.x - a.x) / m) * h;
    left.push(at(o.x + nx, o.y + ny).map(f).join(' '));
    right.push(at(o.x - nx, o.y - ny).map(f).join(' '));
  });
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/** The dyed beds: every grid point you lay on and left, run together down the valley. */
function beds(r: River): string[] {
  const out = MAP_DYES.map(() => ''), edge = C / 2;
  for (let j = 0; j < NY; j++) {
    const y = j * C - W / 2;
    if (Math.abs(y) > HALF) continue;
    let from = 0, dye = -1;
    for (let i = 0; i <= NX; i++) {
      const k = i * NY + j, born = i < NX ? r.course[k]! : -1;
      const now = born >= 0 && r.chan[k] !== r.stamps && i * C < SEA_X + 25 ? Math.floor(born / 420) % 7 : -1;
      if (now === dye) continue;
      if (dye >= 0) {
        const [px, py] = at(from * C - edge, y + edge);
        out[dye] += `M${f(px)} ${f(py)}h${f(C * SCALE)}v${f((i - from) * C * SCALE)}h${f(-C * SCALE)}z`;
      }
      [from, dye] = [i, now];
    }
  }
  return out;
}

/** Short strokes running downhill, longer and darker where the ground is steeper. */
function hills(r: River): string {
  const g = rng(r.seed * 3 + 1), h = r.land.height, out: string[] = ['', ''];
  for (let x = 8; x < SEA_X; x += 17) {
    for (let y = -HALF + 8; y < HALF - 8; y += 17) {
      const px = x + (g() - 0.5) * 9, py = y + (g() - 0.5) * 9;
      const gx = (sample(h, px + 8, py) - sample(h, px - 8, py)) / 16, gy = (sample(h, px, py + 8) - sample(h, px, py - 8)) / 16, m = Math.hypot(gx, gy);
      if (m < 0.16) continue;
      const long = Math.min(15, 5 + m * 12), [a, b] = at(px, py), [c, d] = at(px - (gx / m) * long, py - (gy / m) * long);
      out[m > 0.45 ? 1 : 0] += `M${f(a)} ${f(b)}L${f(c)} ${f(d)}`;
    }
  }
  return `<path d="${out[0]}" stroke="${INK}" stroke-width=".16" opacity=".4" fill="none"/><path d="${out[1]}" stroke="${INK}" stroke-width=".3" opacity=".55" fill="none"/>`;
}

interface Label { v: Village; x: number; y: number; to: number; left: boolean }

/** How many villages are named on the sheet; the rest are a dot and a year, and all are in the list for a reader. */
export const NAMED = 20;
/** Those with the most to tell: the rarest names and the largest places, and each name once before any twice. */
export function toName(villages: readonly Village[]): Set<Village> {
  const rank = new Map<NameId, number>(RULES.map(([id, n]) => [id, n]));
  const best = [...villages].sort((a, b) => rank.get(b.name)! - rank.get(a.name)! || b.homes - a.homes);
  const seen = new Set<NameId>(), first = best.filter((v) => !seen.has(v.name) && seen.add(v.name));
  return new Set([...first, ...best.filter((v) => !first.includes(v))].slice(0, NAMED));
}

/** Names down both margins, in the order of the valley, never on top of each other. */
function labels(villages: readonly Village[]): Label[] {
  const all: Label[] = villages.map((v) => {
    const [x, y] = at(v.x, v.y);
    return { v, x, y, to: y, left: x < MID };
  }).sort((a, b) => a.y - b.y);
  // Neither margin takes more than its share.
  const share = Math.ceil(all.length / 2) + 2;
  for (const side of [true, false]) {
    const mine = all.filter((l) => l.left === side);
    if (mine.length > share) for (const l of [...mine].sort((a, b) => Math.abs(a.x - MID) - Math.abs(b.x - MID)).slice(0, mine.length - share)) l.left = !side;
  }
  for (const side of [true, false]) {
    const mine = all.filter((l) => l.left === side), low = TOP + 3, high = 276, gap = Math.min(9, (high - low) / Math.max(1, mine.length - 1));
    let last = low - gap;
    for (const l of mine) last = l.to = Math.max(l.y, last + gap);
    last = high + gap;
    for (let i = mine.length - 1; i >= 0; i--) last = mine[i]!.to = Math.min(mine[i]!.to, last - gap);
  }
  return all;
}

/** A stretch of at least `length` paces that hardly turns, a little to one side of the water, in page millimetres. */
function straightReach(r: River, length: number): [number, number][] | null {
  const N = r.nodes, span = Math.ceil(length / 9) + 4;
  let best = -1, least = Infinity;
  for (let i = 12; i + span < N.length - 12; i += 3) {
    const a = N[i]!, b = N[i + span]!, chord = Math.hypot(b.x - a.x, b.y - a.y);
    if (chord < length) continue;
    let off = 0;
    for (let k = i; k <= i + span; k++) off = Math.max(off, Math.abs((N[k]!.x - a.x) * (b.y - a.y) - (N[k]!.y - a.y) * (b.x - a.x)) / chord);
    if (off < least) [least, best] = [off, i];
  }
  if (best < 0) return null;
  const a = N[best]!, b = N[best + span]!, m = Math.hypot(b.x - a.x, b.y - a.y), side = least + 40;
  // Down the page, on the reader's right.
  const nx = (b.y - a.y) / m, ny = -(b.x - a.x) / m, more = Math.max(0, (length * 1.5 - m) / 2) / m, ex = (b.x - a.x) * more, ey = (b.y - a.y) * more;
  // Run on a little past both ends, so that no letter falls off.
  return [at(a.x - ex + nx * side, a.y - ey + ny * side), at(b.x + ex + nx * side, b.y + ey + ny * side)];
}

/** The name the valley uses for the river: the one most homes use, the larger one counting for more. */
const LOCAL: readonly NameId[] = ['newcomer', 'kept', 'thin', 'gate', 'broke', 'fingers', 'first_cup'];
export function riverName(villages: readonly Village[]): NameId | null {
  const count = new Map<NameId, number>();
  // What only the people by the wall say is theirs, not the valley's.
  for (const v of villages) if (!LOCAL.includes(v.name)) count.set(v.name, (count.get(v.name) ?? 0) + v.homes);
  const rank = new Map<NameId, number>(RULES.map(([id, n]) => [id, n]));
  let best: NameId | null = null, score = 0;
  for (const [id, homes] of count) {
    const s = homes * rank.get(id)!;
    if (s > score) [best, score] = [id, s];
  }
  return best;
}

/** `fonts` is CSS for a file that must carry its own letters. */
export function mapSvg(r: River, lang: Lang, fonts = ''): string {
  const word = (w: Word) => STRINGS[w][lang];
  const out: string[] = [];
  const text = (x: number, y: number, size: number, s: string, more = '') => out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${size}"${more}>${esc(s)}</text>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W_MM} 297" width="${W_MM}mm" height="297mm" font-family="Gotu, 'Noto Sans Devanagari', system-ui, sans-serif" fill="${INK}" role="img">`);
  const main = riverName(r.villages);
  const title = main ? `${word('mapTitle')} ${lang === 'en' ? NAMES[main].en : `“${NAMES[main].hi}”`}` : word('mapYoung');
  out.push(`<title>${esc(title)}</title><style>${fonts}</style><defs>`);
  HATCH.forEach((h, i) => out.push(`<pattern id="h${i}" width="1.6" height="1.6" patternUnits="userSpaceOnUse"><g stroke="${INK}" stroke-width=".18" fill="none" opacity=".5">${h}</g></pattern>`));
  out.push(`<clipPath id="valley"><rect x="${f(MID - HALF * SCALE)}" y="${TOP - 2}" width="${f(2 * HALF * SCALE)}" height="${f((SEA_X + 75) * SCALE + 2)}"/></clipPath></defs>`);
  out.push(`<rect width="${W_MM}" height="297" fill="${PAPER}"/>`);
  text(MID, 17, Math.min(8, 340 / title.length), title, ' text-anchor="middle"');
  text(MID, 25, 3.4, word('mapCount').replace('{v}', String(r.villages.length)).replace('{y}', String(Math.floor(r.year) + 1)), ' text-anchor="middle"');

  out.push('<g clip-path="url(#valley)">');
  beds(r).forEach((d, i) => {
    if (d) out.push(`<path d="${d}" fill="${MAP_DYES[i]}"/><path d="${d}" fill="url(#h${i})"/>`);
  });
  out.push(hills(r));
  // The sea: short level waves below the shore.
  let waves = '';
  for (let x = SEA_X + 30, row = 0; x < SEA_X + 75; x += 14, row++) for (let y = -HALF + (row % 2) * 22; y < HALF; y += 44) waves += `M${at(x, y + 11).map(f).join(' ')}q.55 -.8 1.1 0t1.1 0`;
  out.push(`<path d="${waves}" fill="none" stroke="${WATER}" stroke-width=".25"/>`);
  for (const k of r.lakes) if (k.V > k.V0 * 0.1 && k.pts.length > 1) out.push(`<path d="${band(k.pts, 5)}" fill="#7ea3ad" stroke="${WATER}" stroke-width=".2"/>`);
  for (const a of r.arms) if (a.pts.length > 1) out.push(`<path d="${band(a.pts, 4.5)}" fill="${WATER}"/>`);
  out.push(`<path id="river" d="${band(r.nodes, 4)}" fill="${WATER}" stroke="${PAPER}" stroke-width=".25"/>`);
  for (const v of r.villages) {
    const b = v.bridge;
    if (!b) continue;
    const h = b.span / 2 + 3, [x1, y1] = at(b.x - Math.sin(b.turn) * h, b.y + Math.cos(b.turn) * h), [x2, y2] = at(b.x + Math.sin(b.turn) * h, b.y - Math.cos(b.turn) * h);
    out.push(`<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${INK}" stroke-width=".6"/>`);
  }
  const dam = r.dam;
  if (dam) {
    const h = dam.span / 2 + 8, nx = -Math.sin(dam.turn) * h, ny = Math.cos(dam.turn) * h;
    const line = (a: number, b: number) => `M${at(dam.x + nx * a, dam.y + ny * a).map(f).join(' ')}L${at(dam.x + nx * b, dam.y + ny * b).map(f).join(' ')}`;
    // Whole, with a gate in it, or two stumps.
    const d = dam.state === 'standing' ? line(-1, 1) : dam.state === 'gate' ? line(-1, -0.2) + line(0.2, 1) : line(-1.2, -0.65) + line(0.65, 1.2);
    out.push(`<path d="${d}" stroke="${INK}" stroke-width="1.3"/>`);
  }
  out.push('</g>');

  const named = toName(r.villages);
  // A year is written only where it lies on no other words: beside its dot, on one side or the other.
  const written: [left: number, top: number, right: number, bottom: number][] = [];
  const reach = main ? straightReach(r, NAMES[main][lang].length * (lang === 'en' ? 19 : 17)) : null;
  if (reach) {
    const [[ax, ay], [bx, by]] = reach as [[number, number], [number, number]];
    for (let t = 0; t <= 1; t += 0.05) written.push([ax + (bx - ax) * t - 3, ay + (by - ay) * t - 3, ax + (bx - ax) * t + 3, ay + (by - ay) * t + 3]);
  }
  for (const v of r.villages) {
    if (named.has(v)) continue;
    const [x, y] = at(v.x, v.y);
    out.push(`<circle cx="${f(x)}" cy="${f(y)}" r=".6" fill="${PAPER}" stroke="${INK}" stroke-width=".3"/>`);
    for (const side of [1, -1]) {
      const left = side > 0 ? x + 1 : x - 3.6, box: (typeof written)[number] = [left, y - 1.2, left + 2.6, y + 1.2];
      if (written.some((w) => box[0] < w[2] && box[2] > w[0] && box[1] < w[3] && box[3] > w[1])) continue;
      written.push(box);
      text(side > 0 ? x + 1 : x - 1, y + 0.7, 1.9, String(v.why.year), ` stroke="${PAPER}" stroke-width=".6" paint-order="stroke"${side > 0 ? '' : ' text-anchor="end"'}`);
      break;
    }
  }
  for (const l of labels(r.villages.filter((v) => named.has(v)))) {
    const edge = l.left ? MID - HALF * SCALE - 1 : MID + HALF * SCALE + 1, end = l.left ? edge - 1 : edge + 1, anchor = l.left ? ' text-anchor="end"' : '';
    out.push(`<path d="M${f(end)} ${f(l.to - 0.4)}H${f(edge)}L${f(l.x)} ${f(l.y)}" fill="none" stroke="${INK}" stroke-width=".12" opacity=".5"/>`);
    out.push(`<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(0.55 + Math.min(27, l.v.homes) / 40)}" fill="${PAPER}" stroke="${INK}" stroke-width=".35"/>`);
    text(end + (l.left ? -0.6 : 0.6), l.to, 3, NAMES[l.v.name][lang], anchor);
    text(end + (l.left ? -0.6 : 0.6), l.to + 3, 2.1, word(`came_${l.v.why.how}`).replace('{n}', String(l.v.why.year)), `${anchor} opacity=".85"`);
  }

  // The river's name, lettered beside its own line where that line runs straightest.
  const along = reach;
  if (main && along) {
    out.push(`<path id="along" d="M${along.map((p) => p.map(f).join(' ')).join('L')}" fill="none"/><text font-size="4.2" letter-spacing="${lang === 'en' ? 0.4 : 0}" stroke="${PAPER}" stroke-width="1.2" paint-order="stroke"><textPath href="#along" startOffset="50%" text-anchor="middle">${esc(NAMES[main][lang])}</textPath></text>`);
  }

  // The sandal of the one who drew it.
  out.push(`<g transform="translate(14 286) rotate(-18)" fill="none" stroke="${INK}" stroke-width=".4"><path d="M0 -5C2.6 -5 2.9 -2 2.3 .2S2.6 5 0 5S-2.3 2.600 -2.1 0S-2.6 -5 0 -5Z"/><path d="M-1.9 -.8L0 -2.8L1.9 -.8M0 -2.8V-3.6"/></g>`);
  text(20, 287, 3, word('mapWalked'));
  text(W_MM - 10, 287, 3, `${word('mapLand')}: ${seedWords(r.seed, lang)}`, ' text-anchor="end"');
  out.push('</svg>');
  return out.join('');
}
