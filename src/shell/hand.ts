/**
 * One hand. Holding the left or right of the screen leans, the upper strip rushes, the lower strip rests.
 * Arrow keys and A, D, W, S do the same.
 */
import type { Hand } from '../core/river.ts';

export type Zone = 'left' | 'right' | 'rush' | 'rest';

/** Which part of a w×h screen a point is in. The strips are the top and bottom fifth. */
export function zoneAt(x: number, y: number, w: number, h: number): Zone {
  if (y < h * 0.2) return 'rush';
  if (y > h * 0.8) return 'rest';
  return x < w / 2 ? 'left' : 'right';
}

const KEYS: Record<string, Zone> = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'rush', w: 'rush', ArrowDown: 'rest', s: 'rest' };
export const keyZone = (key: string): Zone | undefined => KEYS[key.length === 1 ? key.toLowerCase() : key];

export function handOf(held: Iterable<Zone>): Hand {
  const z = new Set(held);
  return {
    lean: z.has('left') === z.has('right') ? 0 : z.has('left') ? -1 : 1,
    pace: z.has('rush') === z.has('rest') ? 0 : z.has('rush') ? 1 : -1,
  };
}

/**
 * For hands that cannot hold: a tap starts, the same tap stops, and left puts out right, as rush puts out
 * rest.
 */
export function tapped(on: ReadonlySet<Zone>, zone: Zone): Set<Zone> {
  const next = new Set(on), other: Record<Zone, Zone> = { left: 'right', right: 'left', rush: 'rest', rest: 'rush' };
  if (next.has(zone)) next.delete(zone);
  else {
    next.delete(other[zone]);
    next.add(zone);
  }
  return next;
}
