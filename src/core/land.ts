/**
 * The valley before any water. Units: one unit is about one pace. x runs from the snow (0) to the sea,
 * y across the valley (+y is on the right hand of somebody going down).
 */
import { clamp, noise, rng, smooth } from './rng.ts';

export const L = 2400, W = 1040, C = 4, NX = L / C + 61, NY = W / C + 1;
export const SEA_X = L - 60;

/** Steep at the snow, nearly flat for the second half: bends need a plain to be free in. */
export const longways = (u: number) => 400 * (1 - u) ** 3.8 + 16 * (1 - u) + 1.2;

/**
 * A long hill lying down the valley, thin at its upper end. To pass it on the left or on the right is to
 * come into different country, and they are what a lean decides.
 */
/** `side` is the way a river left to itself passes: -1 left, 1 right. */
export interface Spur { x: number; y: number; length: number; half: number; height: number; side: -1 | 1 }

export class Land {
  readonly height = new Float32Array(NX * NY);
  readonly spurs: Spur[] = [];
  private readonly bend: number;
  private readonly swing: number;

  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
    const r = rng(seed), n = noise(seed);
    this.bend = r() * 6.28;
    this.swing = 30 + r() * 30;
    for (let k = 0; k < 5; k++) {
      const x = 370 + k * 375 + r() * 40, u = x / L;
      // Now to one side of the middle and now to the other, as hills do.
      this.spurs.push({ x, y: this.axis(x + 120) + (k % 2 ? 1 : -1) * (14 + r() * 34), length: 300 + r() * 50, half: 72 + r() * 24, height: 46 - 26 * u, side: r() < 0.5 ? -1 : 1 });
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NY; j++) {
        const x = i * C, y = j * C - W / 2, u = clamp(x / L, 0, 1), dy = y - this.axis(x);
        let z = longways(u);
        const floor = this.halfWidth(x), out = Math.abs(dy) - floor;
        z += 150 * (1 - 0.62 * u) * smooth(0, 210, out) + 0.0006 * dy * dy * (1 - u);
        const rough = (n(x / 90, y / 90) - 0.5) * 70 + (n(x / 34, y / 34) - 0.5) * 26 + (n(x / 13 + 9, y / 13) - 0.5) * 8;
        z += rough * (0.08 + 0.92 * smooth(0, 160, out)) * (1.15 - u) + (n(x / 60 + 40, y / 60) - 0.5) * 5 * (1 - 0.5 * u);
        // Ragged, not moulded: each hill has its own shoulders and saddles.
        for (const q of this.spurs) z += this.spurAt(q, x, y + (n(x / 70 + 3, q.x) - 0.5) * 46) * (0.55 + 0.6 * n(x / 55 + 7, y / 55) + 0.35 * n(x / 19, y / 19));
        if (x > SEA_X) z -= (x - SEA_X) * 0.06;
        if (x > SEA_X + 30) z = Math.min(z, 0.5 - (x - SEA_X - 30) * 0.05);
        this.height[i * NY + j] = z;
      }
    }
  }

  /** The middle of the valley floor. */
  axis(x: number): number {
    return Math.sin(x / 620 + this.bend) * this.swing * (1 - 0.4 * clamp(x / L, 0, 1));
  }

  halfWidth(x: number): number {
    return 40 + 250 * smooth(0.06, 0.5, clamp(x / L, 0, 1));
  }

  private spurAt(q: Spur, x: number, y: number): number {
    const s = (x - q.x) / q.length;
    if (s < -0.05 || s > 1.08) return 0;
    const half = 5 + q.half * smooth(0, 0.45, s) * (1 - 0.6 * smooth(0.8, 1.05, s));
    const across = 1 - smooth(half * 0.45, half + 16, Math.abs(y - q.y));
    return q.height * across * smooth(-0.05, 0.08, s) * (1 - smooth(0.92, 1.08, s));
  }
}

/** Height between the grid points. */
export function sample(g: Float32Array, x: number, y: number): number {
  const a = clamp(x / C, 0, NX - 1.001), b = clamp((y + W / 2) / C, 0, NY - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = i * NY + j;
  return (g[k]! * (1 - u) + g[k + NY]! * u) * (1 - v) + (g[k + 1]! * (1 - u) + g[k + NY + 1]! * u) * v;
}

export const cellOf = (x: number, y: number) => clamp(Math.round(x / C), 0, NX - 1) * NY + clamp(Math.round((y + W / 2) / C), 0, NY - 1);
