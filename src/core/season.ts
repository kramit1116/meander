/**
 * A year is a minute, and it passes like a day: the pale morning of the snow melt, the white noon of the
 * dry months, the dark afternoon of the rains, a washed evening when the lamps are set, a short night.
 * Nothing here ever jumps.
 */
export interface Light {
  /** How bright the day is, 0 to 1. */
  bright: number;
  /** How warm the light is: the evening. */
  warm: number;
  /** How hard it rains. */
  rain: number;
  /** The few seconds a year when every village sets its lamps by the water. */
  lamps: number;
}

type Keys = readonly (readonly [at: number, value: number])[];
const BRIGHT: Keys = [[0, 0.58], [0.14, 0.86], [0.28, 1], [0.4, 0.9], [0.54, 0.62], [0.66, 0.62], [0.75, 0.78], [0.85, 0.58], [0.93, 0.42], [1, 0.58]];
const WARM: Keys = [[0, 0.35], [0.16, 0.05], [0.55, 0], [0.84, 0.72], [1, 0.35]];
const RAIN: Keys = [[0, 0], [0.44, 0], [0.54, 1], [0.66, 1], [0.76, 0], [1, 0]];
/** About eight seconds at full, once a year. */
const LAMPS: Keys = [[0, 0], [0.77, 0], [0.82, 1], [0.92, 1], [0.97, 0], [1, 0]];

function read(keys: Keys, p: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [b, to] = keys[i]!;
    if (p <= b) {
      const [a, from] = keys[i - 1]!;
      return from + ((to - from) * (p - a)) / (b - a);
    }
  }
  return keys[keys.length - 1]![1];
}

export function light(year: number): Light {
  const p = year - Math.floor(year);
  return { bright: read(BRIGHT, p), warm: read(WARM, p), rain: read(RAIN, p), lamps: read(LAMPS, p) };
}
