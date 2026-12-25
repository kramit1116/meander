// Where the eye stands while the river is followed. No screen in it, so that a test can ask at any moment
// whether the front of the river can be seen.
import { C, L, NY, W, sample, type Land } from './land.ts';
import { clamp, noise, smooth } from './rng.ts';
import type { River } from './river.ts';

export interface Vec { x: number; y: number; z: number }
/** In the picture's own terms: x down the valley, y up, z across. */
export interface Look { eye: Vec; aim: Vec }

/** Behind the spring the mountains go on up into the snow. */
export function beyond(land: Land) {
  const n = noise(land.seed + 7);
  // Near the spring the slope is left smooth, so that no hump of snow stands between the eye and the trickle.
  return (back: number, j: number) => land.height[j]! + back * 0.22 + smooth(70, 330, back) * ((n(back / 120, (j * C - W / 2) / 90) - 0.5) * 190 + (n(back / 37, (j * C - W / 2) / 31) - 0.5) * 60);
}

/** The height of whatever stands there, the known ground or the mountains behind it. */
export function groundOf(r: River) {
  const far = beyond(r.land);
  return (x: number, z: number) => (x >= 0 ? sample(r.g, x, z) : far(-x, clamp(Math.round((z + W / 2) / C), 0, NY - 1)));
}

/** Behind and above the front, looking over it into what comes. `side` is the lean, -1 to 1. */
export function follow(r: River, tall: boolean, side: number): Look {
  // At the spring it is close: a trickle among rocks and snow.
  const h = r.head, grown = h.x / L, near = 0.27 + 0.73 * smooth(30, 420, h.x);
  const back = ((tall ? 230 : 210) + grown * 80) * near, up = ((tall ? 270 : 160) + grown * 80) * near;
  const N = r.nodes, back2 = N[Math.max(0, N.length - 11)]!;
  return {
    // Always behind and above the last of what must be seen, even where the water falls steeply from the snow.
    eye: { x: Math.min(h.x - back, back2.x - back * 0.8), y: Math.max(h.b + up, back2.b + up * 0.75), z: h.y - side * 22 * near },
    // Looked at a little behind the front, so that the water it has just laid is in the picture too.
    aim: { x: h.x + (back2.x - h.x) * (tall ? 0.5 : 0.45), y: h.b + (back2.b - h.b) * 0.5, z: h.y + (back2.y - h.y) * 0.45 + side * (tall ? 20 : 34) * near },
  };
}

/** The front and ten lengths behind it: what must always be seen. */
export function toBeSeen(r: River): Vec[] {
  const N = r.nodes;
  return N.slice(Math.max(0, N.length - 11)).map((o) => ({ x: o.x, y: o.b + r.depth(o) + 0.5, z: o.y }));
}

/** How much higher the eye must stand for nothing to lie between it and any of these places. */
export function lift(ground: (x: number, z: number) => number, eye: Vec, seen: Vec[]): number {
  let need = eye.y;
  for (const p of seen) {
    const far = Math.hypot(eye.x - p.x, eye.z - p.z), steps = Math.ceil(far / 6);
    // The first few paces are the river's own banks.
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (t * far < 14) continue;
      const g = ground(p.x + (eye.x - p.x) * t, p.z + (eye.z - p.z) * t) + 3;
      need = Math.max(need, p.y + (g - p.y) / t);
    }
  }
  return need - eye.y;
}
