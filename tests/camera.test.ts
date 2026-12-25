import { describe, expect, it } from 'vitest';
import { follow, groundOf, lift, toBeSeen, type Look, type Vec } from '../src/core/camera.ts';
import { River, STEP } from '../src/core/river.ts';

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: Vec): Vec => { const m = Math.hypot(a.x, a.y, a.z); return { x: a.x / m, y: a.y / m, z: a.z / m }; };

/** Where a place falls in the picture, -1 to 1 each way, as the screen's own camera would put it (48 degrees high). */
function inPicture({ eye, aim }: Look, p: Vec, aspect: number) {
  const f = unit(sub(aim, eye)), right = unit(cross(f, { x: 0, y: 1, z: 0 })), up = cross(right, f), d = sub(p, eye);
  const depth = dot(d, f), tan = Math.tan((24 * Math.PI) / 180);
  return { x: dot(d, right) / (depth * tan * aspect), y: dot(d, up) / (depth * tan), depth };
}

describe('the eye on the river (the first minute)', () => {
  it('sees the front and ten lengths behind it, on twenty lands, on both shapes of screen, whatever the lean', () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      for (const lean of [-1, 0, 1] as const) {
        const r = new River(seed), ground = groundOf(r);
        for (let second = 0; second <= 60; second++) {
          for (const aspect of [390 / 780, 1280 / 720]) {
            const look = follow(r, aspect < 1, lean);
            const seen = toBeSeen(r);
            look.eye.y += lift(ground, look.eye, seen);
            seen.forEach((p, i) => {
              const at = inPicture(look, p, aspect);
              if (at.depth <= 0 || Math.abs(at.x) > 0.92 || Math.abs(at.y) > 0.92) wrong.push(`land ${seed} lean ${lean} second ${second} ${aspect < 1 ? 'tall' : 'wide'}: node ${i} at ${at.x.toFixed(2)},${at.y.toFixed(2)}`);
              // Nothing between the eye and it.
              for (let t = 0.1; t < 0.99; t += 0.02) {
                const q = { x: p.x + (look.eye.x - p.x) * t, y: p.y + (look.eye.y - p.y) * t, z: p.z + (look.eye.z - p.z) * t };
                if (Math.hypot(q.x - p.x, q.z - p.z) > 16 && q.y < ground(q.x, q.z)) { wrong.push(`land ${seed} lean ${lean} second ${second}: node ${i} is hidden`); break; }
              }
            });
            // And the front itself in the middle of it.
            const head = inPicture(look, seen[seen.length - 1]!, aspect);
            if (Math.abs(head.x) > 0.5 || Math.abs(head.y) > 0.6) wrong.push(`land ${seed} lean ${lean} second ${second}: the front is at ${head.x.toFixed(2)},${head.y.toFixed(2)}`);
          }
          r.hand = { lean, pace: 0 };
          for (let i = 0; i < 1 / STEP; i++) r.step();
        }
      }
    }
    expect(wrong.slice(0, 12)).toEqual([]);
    expect(wrong.length).toBe(0);
  }, 120_000);
});
