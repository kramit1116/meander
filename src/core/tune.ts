/**
 * The river's line is the tune. Where it lies across the valley is the note, on five tones; a bend is a
 * phrase; a straight reach is silence. Each village has one plucked note of its own, always the same.
 */
import type { Node, Village } from './river.ts';

/** Five tones with no half steps, over two and a half octaves, from G3. In hertz. */
export const SCALE = [196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.25, 783.99, 880];

export interface Voice { at: number; hz: number; length: number; /** How wide the river is there, 0 to 1. */ width: number; /** -1 left, 1 right. */ pan: number }
export interface Pluck { at: number; hz: number; pan: number; village: number }
export interface Score { seconds: number; notes: Voice[]; plucks: Pluck[] }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The note of a place across the valley. */
export const noteAt = (y: number) => SCALE[clamp(Math.round(SCALE.length / 2 - 0.5 + y / 26), 0, SCALE.length - 1)]!;

/** A village keeps its note: it comes from where it stands and nothing else. */
export const villageNote = (v: { x: number; y: number }) => SCALE[5 + (Math.abs(Math.round(v.x * 7 + v.y * 13)) % 7)]!;

/** How much a river turns around node i: 0 on a straight reach. */
function turning(n: readonly Node[], i: number): number {
  const at = (k: number) => n[clamp(k, 0, n.length - 1)]!;
  const a = at(i - 4), b = at(i), c = at(i + 4);
  const d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

/** The whole river from source to sea, in a little over a minute. */
export function score(nodes: readonly Node[], villages: readonly Village[], seconds = 68): Score {
  const n = nodes.length, when = (i: number) => (i / Math.max(1, n - 1)) * (seconds - 6) + 1;
  const notes: Voice[] = [];
  let straight = 0;
  for (let t = 1; t < seconds - 5; t += 0.85) {
    const i = Math.round(((t - 1) / (seconds - 6)) * (n - 1)), o = nodes[i]!;
    // A straight reach is silence, but never for so long that the tune seems to have stopped.
    if (turning(nodes, i) < 0.12 && straight < 3) {
      straight++;
      continue;
    }
    straight = 0;
    const hz = noteAt(o.y), last = notes[notes.length - 1];
    if (last && last.hz === hz && t - (last.at + last.length) < 0.3) {
      last.length = t + 0.8 - last.at;
      continue;
    }
    notes.push({ at: t, hz, length: 0.8, width: clamp((o.w - 6) / 24, 0, 1), pan: clamp(o.y / 200, -1, 1) * 0.6 });
  }
  const plucks = villages.map((v, k) => {
    let best = 0, d = Infinity;
    nodes.forEach((o, i) => {
      const e = Math.hypot(o.x - v.x, o.y - v.y);
      if (e < d) [d, best] = [e, i];
    });
    return { at: when(best), hz: villageNote(v), pan: clamp(v.y / 200, -1, 1) * 0.8, village: k };
  });
  plucks.sort((a, b) => a.at - b.at);
  // Two lamps at the same moment are one sound too many: spread them by a breath.
  for (let i = 1; i < plucks.length; i++) plucks[i]!.at = Math.max(plucks[i]!.at, plucks[i - 1]!.at + 0.14);
  return { seconds, notes, plucks };
}
