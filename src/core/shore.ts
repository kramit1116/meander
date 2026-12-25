/**
 * How a mouth is drawn into the sea. The river counts as there a little before the shore that is seen, so the water is
 * drawn on from its last point, widening, until it is over ground that lies under the sea's face.
 */
import { sample } from './land.ts';
import { DS } from './river.ts';

/** The height the sea is drawn at. */
export const SHORE = -0.6;
/** How many points of the picture go on past the shore. */
const PAST = 7;

export interface Reach { x: number; y: number; w: number }

/** `water` is what is to be drawn, the river's own points first; `sea` is the first of them that is in the sea, or -1. */
export function toTheSea(g: Float32Array, pts: readonly Reach[]): { water: Reach[]; sea: number } {
  const water = pts.map((p) => ({ x: p.x, y: p.y, w: p.w })), end = water[water.length - 1]!;
  const back = water[Math.max(0, water.length - 6)]!, drift = Math.max(-0.8, Math.min(0.8, (end.y - back.y) / Math.max(DS, end.x - back.x)));
  let sea = -1;
  for (let k = 1; k <= 60; k++) {
    const x = end.x + k * DS, y = end.y + drift * k * DS * (1 - k / 120);
    water.push({ x, y, w: end.w });
    if (sea < 0 && sample(g, x, y) < SHORE) sea = water.length - 1;
    if (sea >= 0 && water.length - 1 - sea >= PAST) break;
  }
  // Wider and wider over the last hundred paces of land and out into the sea.
  const last = water.length - 1;
  for (let i = 0; i <= last; i++) {
    const t = Math.max(0, Math.min(1, (i - (sea - 11)) / (last - sea + 11)));
    water[i]!.w *= 1 + 1.8 * t * t;
  }
  return { water, sea };
}
