/**
 * The whole game without a screen: a river that is led at its front and lives by itself behind it.
 * A fixed step and its own dice, so that the same seed and the same leans give the same river.
 */
import { C, L, Land, NX, NY, SEA_X, W, sample } from './land.ts';
import { clamp, rng, smooth } from './rng.ts';
import { light } from './season.ts';

export const STEP = 0.1, YEAR = 60, DS = 9;

/** lean: -1 left, 1 right. pace: -1 rest, 1 rush. */
export interface Hand { lean: -1 | 0 | 1; pace: -1 | 0 | 1 }

/** What the hand was doing when a stretch of the river was first laid. */
export type How = 'rest' | 'rush' | 'left' | 'right' | 'flow';
export const howOf = (h: Hand): How => (h.pace < 0 ? 'rest' : h.pace > 0 ? 'rush' : h.lean < 0 ? 'left' : h.lean > 0 ? 'right' : 'flow');

/** One short length of the river. V water in the bed, F over the banks, S silt carried. */
export interface Node { x: number; y: number; b: number; V: number; F: number; S: number; q: number; w: number; v: number; h: number; r1: number; born: number; how: How }

export interface Lake { pts: { x: number; y: number; w: number; z: number }[]; V: number; V0: number; t: number }
/** Why a village is there. It only says what the run itself knows: when the water came, and what you did then. */
export interface Why { year: number; how: How; tick: number }
export interface Village { x: number; y: number; homes: number; room: number; good: number; since: number; why: Why; bridge: { x: number; y: number; turn: number; span: number } | null; flooded: number }
export type Kind = 'cattle' | 'kites' | 'grown' | 'lamps' | 'bend' | 'herons' | 'gulls' | 'moss' | 'woods' | 'falls' | 'fish' | 'village' | 'field' | 'birds' | 'walker' | 'lake' | 'bridge' | 'boat' | 'joined' | 'flood' | 'lost' | 'sea';
export interface Event { t: number; kind: Kind; x: number; y: number }

/** No river cuts below the sea it runs to. */
const bottom = (x: number) => -2 + Math.max(0, L - x) * 0.0025;

export class River {
  readonly land: Land;
  /** The ground as the water has left it. */
  readonly g: Float32Array;
  /** Which stamp last found a channel here, when a bed was left behind, and the height of the bank. */
  readonly chan = new Int32Array(NX * NY);
  readonly course = new Float32Array(NX * NY).fill(-1);
  readonly silt = new Float32Array(NX * NY);
  private readonly bank = new Float32Array(NX * NY);
  stamps = 0;
  ticks = 0;
  hand: Hand = { lean: 0, pace: 0 };
  nodes: Node[] = [];
  lakes: Lake[] = [];
  villages: Village[] = [];
  events: Event[] = [];
  atSea = false;
  seaTime = 0;
  /** Somebody who was a child in the first village, walking your bank: how far down the river they are. */
  walker: { along: number; since: number } | null = null;
  private readonly firsts = new Set<Kind>();
  cutoffs = 0;
  heading = 0;
  /** Water and silt: everything that came in, and where it went. */
  book = { in: 0, air: 0, ground: 0, sea: 0, dug: 0, settled: 0, siltSea: 0 };
  private gone = 0;
  private speed = 1;
  private held = 0;
  private leant: { way: number; time: number } = { way: 0, time: 0 };
  private choice: { spur: object | null; held: number } = { spur: null, held: 0 };
  private since = 0;
  private turn = 0;
  private lastYear = -1;
  private spots: { x: number; y: number; luck: number; rich: number }[] | null = null;

  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
    this.land = new Land(seed);
    this.g = this.land.height.slice();
    let y0 = 0, low = Infinity;
    for (let y = -W / 3; y < W / 3; y += C) {
      const z = sample(this.g, 0, y);
      if (z < low) [low, y0] = [z, y];
    }
    for (let i = 0; i < 4; i++) this.nodes.push(this.node(i * DS, y0, sample(this.g, i * DS, y0) - 1 - i * 0.6));
    this.stamp();
  }

  private node(x: number, y: number, b: number): Node {
    return { x, y, b, V: 0, F: 0, S: 0, q: 6, w: 4, v: 0, h: 0, r1: 0, born: this.ticks ?? 0, how: howOf(this.hand ?? { lean: 0, pace: 0 }) };
  }

  get t() { return this.ticks * STEP; }
  get year() { return this.t / YEAR; }
  get head() { return this.nodes[this.nodes.length - 1]!; }
  /** 0 to 1 through the year: thaw, the dry months, the rains, the clear evening. */
  get flow() {
    const p = this.year % 1;
    return 0.45 + 0.35 * smooth(0, 0.12, p) * (1 - smooth(0.2, 0.35, p)) + 1.7 * smooth(0.45, 0.55, p) * (1 - smooth(0.7, 0.85, p));
  }
  depth(o: Node) { return 0.7 + 0.11 * o.w; }

  step(): void {
    this.ticks++;
    this.water(STEP);
    if (!this.atSea) this.lead(STEP);
    if (++this.since === 5) {
      this.since = 0;
      this.wander(5 * STEP);
      this.join();
      this.living(5 * STEP);
      if (++this.turn === 4) {
        this.turn = 0;
        this.stamp();
      }
    }
    if (Math.floor(this.year) !== this.lastYear) {
      this.lastYear = Math.floor(this.year);
      this.settle();
    }
  }

  private take(o: Node, volume: number) {
    o.S += volume;
    this.book.dug += volume;
  }

  /** Lay down as much of `volume` as is carried. Returns what was laid down. */
  private drop(o: Node, volume: number) {
    const v = Math.min(volume, o.S);
    o.S -= v;
    this.book.settled += v;
    return v;
  }

  private water(dt: number) {
    const N = this.nodes, push = this.hand.pace > 0 ? 1.5 : this.hand.pace < 0 ? 0.65 : 1, flow = this.flow, book = this.book;
    const pour = (o: Node, v: number) => {
      o.V += v;
      book.in += v;
    };
    pour(N[0]!, 12 * flow * dt);
    let out = 0, outS = 0;
    for (let i = 0; i < N.length; i++) {
      const o = N[i]!, p = N[i + 1];
      if (i) pour(o, 0.7 * flow * dt); // small streams from both sides
      o.V += out;
      o.S += outS;
      const slope = p ? Math.max((o.b - p.b) / DS, 0.002) : 0.01;
      o.h = o.V / (o.w * DS);
      o.v = Math.min(85 * Math.max(o.h, 0) ** 0.667 * Math.sqrt(slope) * push, 40);
      const f = Math.min((o.v * dt) / DS, 0.8);
      out = o.V * f;
      outS = o.S * f;
      o.V -= out;
      o.S -= outS;
      o.q += (out / dt - o.q) * Math.min(1, dt / 25);
      o.w += (clamp(1.35 * Math.sqrt(o.q), 3, 38) - o.w) * Math.min(1, dt / 20);
      // Over the banks and back again.
      const full = o.w * DS * this.depth(o);
      if (o.V > full) {
        const m = (o.V - full) * Math.min(1, dt * 1.5);
        o.V -= m;
        o.F += m;
      } else {
        const m = Math.min(o.F * dt * 0.12, full - o.V);
        o.F -= m;
        o.V += m;
      }
      const dry = o.F * 0.0015 * dt;
      o.F -= dry;
      book.air += dry;
      // Fast water cuts, slow water lets go.
      if (!p) continue;
      const want = 0.012 * o.V * Math.min(slope, 0.12) * o.v / 6, area = o.w * DS;
      const e = clamp((want - o.S) * Math.min(1, dt * 0.25), -0.02 * area, 0.02 * area);
      if (e > 0 && o.b > bottom(o.x)) {
        this.take(o, e);
        o.b -= e / area;
      } else if (e < 0) o.b += this.drop(o, -e) / area;
    }
    if (this.atSea) {
      book.sea += out;
      book.siltSea += outS;
    } else {
      // Dry earth drinks the front, and keeps what it carried.
      book.ground += out;
      book.settled += outS;
    }
    for (const k of this.lakes) {
      const d = k.V * 0.0006 * dt;
      k.V -= d;
      book.air += d;
    }
  }

  /** Where the front goes: downhill as the land was before any water, toward the sea, and where the hand leans. */
  private lead(dt: number) {
    const h = this.head, R = 12, z = (x: number, y: number) => sample(this.land.height, x, y);
    const gx = (z(h.x + R, h.y) - z(h.x - R, h.y)) / (2 * R), gy = (z(h.x, h.y + R) - z(h.x, h.y - R)) / (2 * R);
    // Caught in a hollow, the water rises until it finds a way over: the longer it waits, the more the sea pulls.
    this.held = Math.max(0, this.held + dt * (1 - (Math.cos(this.heading) * this.speed) / 0.5));
    const stuck = Math.max(0, this.held - 25), tired = 1 / (1 + stuck * 0.04);
    const m = Math.hypot(gx, gy), k = (m / (m + 0.05)) * 1.3 / (m + 1e-6);
    const wall = -3 * clamp((Math.abs(h.y) - 300) / 30, 0, 1) * Math.sign(h.y);
    let to = Math.atan2(-gy * k + wall, 0.55 + stuck * 0.03 - gx * k);
    // Water cannot lean for ever: held past a dozen seconds, a lean slowly loses some of its force.
    this.leant = this.hand.lean === this.leant.way ? { way: this.leant.way, time: this.leant.time + dt } : { way: this.hand.lean, time: 0 };
    // The old trough of the valley leads to the upper end of the next long hill, so that the river comes to
    // it with both sides still open, and a lean chooses.
    const ahead = this.land.spurs.find((q) => q.x + 30 > h.x);
    const drawn = ahead ? smooth(ahead.x - 280, ahead.x - 200, h.x) * (1 - smooth(ahead.x, ahead.x + 30, h.x)) : 0;
    let side = ahead?.side ?? 1;
    if (ahead && drawn) {
      // A lean held for three seconds on the way in settles the side, and the water remembers it. A touch does not.
      if (this.choice.spur !== ahead) this.choice = { spur: ahead, held: 0 };
      this.choice.held = clamp(this.choice.held + this.hand.lean * dt, -6, 6);
      if (Math.abs(this.choice.held) > 3) side = this.choice.held > 0 ? 1 : -1;
      to += (clamp((ahead.y + side * 14 - h.y) / 45, -1.1, 1.1) - to) * 0.85 * drawn;
    }
    // Look ahead to either side, and feel which is the lower way: this is how a hill is seen coming.
    const look = (turn: number) => z(h.x + Math.cos(this.heading + turn) * 45, h.y + Math.sin(this.heading + turn) * 45);
    to += clamp((look(-0.6) - look(0.6)) / 14, -0.7, 0.7) * (1 - drawn);
    to = clamp(to + this.hand.lean * 1.0 * tired * (1 - 0.75 * smooth(7, 20, this.leant.time)), -1.3 - stuck * 0.02, 1.3 + stuck * 0.02);
    let d = to - this.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading = clamp(this.heading + clamp(d, -1, 1) * Math.min(1, dt * 1.2), -1.9, 1.9);
    const T = z(h.x + Math.cos(this.heading) * DS, h.y + Math.sin(this.heading) * DS), climb = Math.max(0, T - h.b - 1);
    const pace = this.hand.pace > 0 ? 1.17 : this.hand.pace < 0 ? 0.75 : 1;
    this.speed = ((1.54 - 0.3 * smooth(0.3, 0.65, h.x / L)) * pace) / (1 + climb / 18);
    this.gone += this.speed * dt;
    if (this.gone < DS) return;
    this.gone -= DS;
    const x = h.x + Math.cos(this.heading) * DS, y = h.y + Math.sin(this.heading) * DS;
    const o = this.node(x, y, Math.min(h.b - 0.006, Math.max(bottom(x), T - this.depth(h))));
    o.w = h.w * 0.9;
    o.q = h.q;
    // The front digs its own bed, and carries what it dug.
    this.take(o, Math.max(0, T - o.b) * o.w * DS * 0.5);
    this.nodes.push(o);
    if (x > SEA_X + 25) {
      this.atSea = true;
      this.seaTime = this.t;
      this.events.push({ t: this.t, kind: 'sea', x, y });
    }
  }

  /** A bank where people live is planted and piled with stones: bends there move at a third of the pace. */
  private holds(o: Node) {
    for (const v of this.villages) {
      if (Math.abs(v.x - o.x) < 60 && Math.abs(v.y - o.y) < 60 && Math.hypot(v.x - o.x, v.y - o.y) < 60) return 1 / 3;
    }
    return 1;
  }

  /** Bends grow by themselves: Howard and Knutson (1984), the bank feels the bends upstream of it. */
  private wander(dt: number) {
    const N = this.nodes, n = N.length;
    if (n < 12) return;
    let sum = 0, weight = 0;
    for (let i = 1; i < n - 1; i++) {
      const a = N[i - 1]!, o = N[i]!, b = N[i + 1]!;
      const curve = ((o.x - a.x) * (b.y - o.y) - (o.y - a.y) * (b.x - o.x)) / (DS * DS * DS), r0 = clamp(o.w * curve, -0.45, 0.45);
      const f = Math.exp((-DS * 0.5) / o.w);
      sum = sum * f + r0 * DS;
      weight = weight * f + DS;
      o.r1 = -r0 + 2.5 * (sum / weight);
    }
    // A bank is one thing, not many points.
    for (let k = 0; k < 3; k++) {
      let was = N[1]!.r1;
      for (let i = 2; i < n - 2; i++) {
        const now = N[i]!.r1;
        N[i]!.r1 = (was + 2 * now + N[i + 1]!.r1) / 4;
        was = now;
      }
    }
    const moves: { o: Node; x: number; y: number }[] = [];
    for (let i = 2; i < n - 6; i++) {
      const a = N[i - 1]!, o = N[i]!, b = N[i + 1]!, tx = b.x - a.x, ty = b.y - a.y, m = Math.hypot(tx, ty) || 1;
      const side = -Math.sign(o.r1), nx = (-ty / m) * side, ny = (tx / m) * side;
      const slope = (a.b - b.b) / (2 * DS), reach = o.w * 0.5 + 9, bank = o.b + this.depth(o), land = this.land.height;
      const low = Math.max(Math.min(sample(land, o.x + (ty / m) * reach, o.y - (tx / m) * reach), sample(land, o.x - (ty / m) * reach, o.y + (tx / m) * reach)), bottom(o.x) + 2);
      if (low < bank - 1) {
        // Lower land beside it: the water finds it and cuts down.
        const down = Math.min(bank - 1 - low, 0.5 * dt);
        o.b -= down;
        this.take(o, down * o.w * DS);
      }
      const over = sample(this.g, o.x + nx * (o.w * 0.5 + 8), o.y + ny * (o.w * 0.5 + 8)) - (o.b + this.depth(o)), power = clamp((o.v * o.h) / 6, 0, 2.2);
      const d = ((0.95 * Math.min(Math.abs(o.r1), 0.6) * power * dt) / (1 + Math.max(0, over) / 7) ** 1.5) * clamp((n - 6 - i) / 8, 0, 1) * (1 - 0.93 * smooth(0.07, 0.26, slope)) * this.holds(o);
      // What the outer bank gives, the inner bank is given.
      const volume = d * this.depth(o) * DS;
      this.take(o, volume);
      this.drop(o, volume);
      moves.push({ o, x: nx * d, y: ny * d * (ny * o.y > 0 ? 1 - smooth(200, 320, Math.abs(o.y)) : 1) });
    }
    for (const { o, x, y } of moves) {
      o.x += x;
      o.y = clamp(o.y + y, -345, 345);
    }
    this.resample();
    this.cut();
    // Water never climbs.
    for (let i = 1; i < this.nodes.length; i++) {
      const a = this.nodes[i - 1]!, o = this.nodes[i]!;
      if (o.b > a.b - 0.004) {
        this.take(o, (o.b - (a.b - 0.004)) * o.w * DS);
        o.b = a.b - 0.004;
      }
    }
  }

  /** Keep the spacing. Water and silt are split and joined, never made. */
  private resample() {
    const N = this.nodes, out: Node[] = [N[0]!];
    for (let i = 1; i < N.length; i++) {
      const a = out[out.length - 1]!, o = N[i]!, d = Math.hypot(o.x - a.x, o.y - a.y);
      if (d < DS * 0.6 && i < N.length - 1) {
        a.V += o.V;
        a.F += o.F;
        a.S += o.S;
        continue;
      }
      if (d > DS * 1.5) {
        o.V /= 2;
        o.F /= 2;
        o.S /= 2;
        out.push({ ...o, x: (a.x + o.x) / 2, y: (a.y + o.y) / 2, b: (a.b + o.b) / 2 });
      }
      out.push(o);
    }
    this.nodes = out;
    for (let i = 2; i < out.length - 3; i++) {
      const a = out[i - 1]!, o = out[i]!, b = out[i + 1]!;
      o.x += ((a.x + b.x) / 2 - o.x) * 0.02;
      o.y += ((a.y + b.y) / 2 - o.y) * 0.02;
    }
  }

  /** Where a loop meets itself the river takes the short way, and the old bend lies as a lake. */
  private cut() {
    const N = this.nodes;
    for (let i = 3; i < N.length - 8; i++) {
      for (let j = i + 6; j < Math.min(N.length - 6, i + 120); j++) {
        const a = N[i]!, b = N[j]!, near = (a.w + b.w) * 0.5 + 11;
        if (Math.abs(a.x - b.x) > near || Math.hypot(a.x - b.x, a.y - b.y) > near) continue;
        const loop = N.splice(i + 1, j - i - 1), V = loop.reduce((s, o) => s + o.V + o.F, 0);
        this.book.settled += loop.reduce((s, o) => s + o.S, 0);
        this.cutoffs++;
        if (loop.length > 7) {
          this.lakes.push({ pts: loop.slice(2, -2).map((o) => ({ x: o.x, y: o.y, w: o.w * 0.72, z: o.b + this.depth(o) * 0.8 })), V, V0: V, t: this.t });
          this.events.push({ t: this.t, kind: 'lake', x: a.x, y: a.y });
        } else a.V += V;
        return;
      }
    }
  }

  /** A river that runs into an old lake takes its water in. */
  private join() {
    for (let k = this.lakes.length - 1; k >= 0; k--) {
      const lake = this.lakes[k]!;
      if (this.t - lake.t < 20) continue;
      let hit: Node | null = null;
      search: for (const p of lake.pts) {
        for (const o of this.nodes) {
          if (Math.abs(o.x - p.x) < (o.w + p.w) / 2 && Math.hypot(o.x - p.x, o.y - p.y) < (o.w + p.w) / 2) {
            hit = o;
            break search;
          }
        }
      }
      if (!hit) continue;
      hit.V += lake.V;
      this.lakes.splice(k, 1);
      this.events.push({ t: this.t, kind: 'joined', x: hit.x, y: hit.y });
    }
  }

  /** Press the channel into the ground, and leave damp silt where it no longer is. */
  private stamp() {
    const stamp = ++this.stamps, { g, chan, bank: B } = this, all = stamp === 1;
    let n = 0;
    for (const o of this.nodes) {
      const h = o.w / 2, D = this.depth(o), bank = o.b + D, u = clamp(o.x / L, 0, 1), fall = 0.95 - 0.72 * smooth(0.1, 0.6, u);
      const wide = all || (n++ + stamp) % 5 === 0 || n > this.nodes.length - 6, R = h + (wide ? 34 : 1);
      const i0 = Math.max(0, Math.ceil((o.x - R) / C)), i1 = Math.min(NX - 1, Math.floor((o.x + R) / C));
      const j0 = Math.max(0, Math.ceil((o.y - R + W / 2) / C)), j1 = Math.min(NY - 1, Math.floor((o.y + R + W / 2) / C));
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const X = i * C - o.x, Y = j * C - W / 2 - o.y, rr = X * X + Y * Y;
          if (rr > R * R) continue;
          const r = Math.sqrt(rr), k = i * NY + j;
          if (r <= h + 1) {
            const z = o.b + (r / h) ** 2 * D;
            if (chan[k] !== stamp) {
              chan[k] = stamp;
              g[k] = z;
              B[k] = bank;
            } else g[k] = Math.min(g[k]!, z);
          } else if (chan[k] !== stamp) g[k] = Math.min(g[k]!, bank + (r - h) * fall * (0.35 + (r - h) / 30));
        }
      }
    }
    for (let k = 0; k < g.length; k++) {
      if (chan[k] && chan[k] === stamp - 1) {
        this.course[k] = this.t;
        this.silt[k] = 1;
        g[k] = B[k]! - 0.2;
      }
    }
  }

  private first(kind: Kind, x: number, y: number) {
    if (this.firsts.has(kind)) return;
    this.firsts.add(kind);
    this.events.push({ t: this.t, kind, x, y });
  }

  /** What happens between the years: life arrives, floods reach the low houses, and somebody walks beside you. */
  private living(dt: number) {
    const N = this.nodes, mid = N[N.length >> 1]!;
    if (this.year > 0.4) this.first('moss', mid.x, mid.y);
    if (N.length > 12 && N[N.length - 8]!.b - this.head.b > 9) this.first('falls', this.head.x, this.head.y);
    if (this.year > 2.2) this.first('woods', mid.x, mid.y);
    if (this.year > 4 && mid.w > 6) this.first('fish', mid.x, mid.y);
    if (this.villages.length && light(this.year).lamps > 0.9) this.first('lamps', this.villages[0]!.x, this.villages[0]!.y);
    // Herons stand where the water first turns back on itself.
    if (this.year > 9) {
      for (let i = 10; i < N.length - 10; i += 3) {
        const a = N[i - 6]!, o = N[i]!, b = N[i + 6]!, turned = Math.atan2(b.y - o.y, b.x - o.x) - Math.atan2(o.y - a.y, o.x - a.x);
        if (Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) > 1.5) {
          this.first('bend', o.x, o.y);
          break;
        }
      }
    }
    if (this.year > 8.8 && this.villages.length) this.first('herons', mid.x, mid.y);
    // Cattle come down to the old beds, and in the clear evenings children fly kites.
    if (this.year > 11.5 && this.villages.length > 2) this.first('cattle', this.villages[1]!.x, this.villages[1]!.y);
    if (this.year > 17.8 && this.villages.length > 4) this.first('kites', this.villages[2]!.x, this.villages[2]!.y);
    // The child of the first village is grown, and walks taller.
    if (this.walker && this.year > this.walker.since + 8) {
      const at = this.walkerAt()!;
      this.first('grown', at.x, at.y);
    }
    if (this.head.x > L * 0.72) this.first('gulls', this.head.x, this.head.y);
    if (this.lakes.length && this.year > 4) this.first('birds', this.lakes[0]!.pts[0]!.x, this.lakes[0]!.pts[0]!.y);
    // In the rains a river that rushes takes the low houses. What it floods comes back richer.
    if (this.hand.pace > 0 && this.flow > 1.6) {
      const year = Math.floor(this.year);
      for (const v of this.villages) {
        if (v.flooded === year || !N.some((o) => Math.abs(o.x - v.x) < o.w / 2 + 30 && Math.hypot(o.x - v.x, o.y - v.y) < o.w / 2 + 30)) continue;
        v.flooded = year;
        v.homes = Math.max(1, v.homes - 4);
        v.good = Math.min(1, v.good + 0.12);
        this.events.push({ t: this.t, kind: 'flood', x: v.x, y: v.y });
      }
    }
    if (!this.walker && this.year >= 6 && this.villages.length) {
      const v = this.villages[0]!;
      let best = 0, d = Infinity;
      N.forEach((o, i) => {
        const e = Math.hypot(o.x - v.x, o.y - v.y);
        if (e < d) [d, best] = [e, i];
      });
      this.walker = { along: best * DS, since: this.year };
      this.first('walker', v.x, v.y);
    }
    // They walk on down as you do, never ahead of the water.
    if (this.walker) this.walker.along = Math.min(this.walker.along + 1.1 * dt, Math.max(0, (N.length - 8) * DS));
  }

  /** Where the walker is: beside the water. */
  walkerAt(): { x: number; y: number } | null {
    if (!this.walker) return null;
    const i = clamp(Math.floor(this.walker.along / DS), 1, this.nodes.length - 2), a = this.nodes[i - 1]!, o = this.nodes[i]!, b = this.nodes[i + 1]!;
    const tx = b.x - a.x, ty = b.y - a.y, m = Math.hypot(tx, ty) || 1, side = o.w / 2 + 7;
    return { x: o.x - (ty / m) * side, y: o.y + (tx / m) * side };
  }

  /** Once a year: people come to good places by the water, grow, and leave when it takes their houses or goes away. */
  private settle() {
    const N = this.nodes, year = this.year;
    for (const v of this.villages) {
      let d = Infinity, near = N[0]!;
      for (const o of N) {
        const e = Math.hypot(o.x - v.x, o.y - v.y);
        if (e < d) [d, near] = [e, o];
      }
      if (d < near.w / 2 + 7) {
        v.homes = 0;
        this.events.push({ t: this.t, kind: 'lost', x: v.x, y: v.y });
      } else if (d > 130) v.homes = Math.max(0, v.homes - 1);
      else v.homes = Math.min(v.room, v.homes + 0.5 + 1.2 * v.good);
      if (v.homes >= 6) this.first('field', v.x, v.y);
      // A village grown large enough puts a bridge across the water beside it, and boats follow.
      if (!v.bridge && v.homes >= 14 && d < 70) {
        const i = N.indexOf(near), a = N[Math.max(0, i - 1)]!, b = N[Math.min(N.length - 1, i + 1)]!;
        v.bridge = { x: near.x, y: near.y, turn: Math.atan2(b.y - a.y, b.x - a.x), span: near.w + 9 };
        this.events.push({ t: this.t, kind: 'bridge', x: near.x, y: near.y });
        if (near.w > 10) this.first('boat', near.x, near.y);
      }
    }
    this.villages = this.villages.filter((v) => v.homes > 0);
    if (N.length < 30) return;
    // Places belong to the land, not to a dice: the same spot is as good in every river of this seed. Only the water differs.
    if (!this.spots) {
      const g = rng(this.seed * 13 + 5);
      this.spots = [];
      for (let x = 60; x < SEA_X - 15; x += 34) for (let y = -390; y <= 390; y += 34) this.spots.push({ x: x + g() * 24, y: y + g() * 24, luck: g(), rich: g() * 0.45 });
    }
    const near = (x: number, y: number) => this.villages.some((v) => Math.hypot(v.x - x, v.y - y) < 54);
    const want: { x: number; y: number; good: number; by: number }[] = [];
    for (const s of this.spots) {
      const { x, y } = s;
      let d = Infinity, o: Node | undefined;
      for (const p of N) {
        if (Math.abs(p.x - x) > 70) continue;
        const e = Math.hypot(p.x - x, p.y - y);
        if (e < d) [d, o] = [e, p];
      }
      if (!o || d < o.w / 2 + 11 || d > o.w / 2 + 48 || near(x, y)) continue;
      const at = (a: number, b: number) => sample(this.g, a, b);
      const up = at(x, y) - (o.b + this.depth(o)), steep = Math.hypot(at(x + 8, y) - at(x - 8, y), at(x, y + 8) - at(x, y - 8)) / 16;
      // In the mountains people take what ground there is.
      const hill = 1 - smooth(0.36, 0.58, x / L);
      if (up < 0.8 || up > 16 + 26 * hill || steep > 0.32 + 0.5 * hill) continue;
      // The same place is as good in every river of this land; the water only decides whether it is reached.
      const good = clamp(0.45 + s.rich - steep * (1 - 0.7 * hill), 0, 1);
      if (good > 0.25 + s.luck * 0.7) want.push({ x, y, good, by: s.luck });
    }
    want.sort((a, b) => a.by - b.by);
    let made = 0;
    for (const { x, y, good } of want) {
      if (made >= 8) break;
      if (near(x, y)) continue;
      let by = N[0]!, d = Infinity;
      for (const o of N) {
        const e = Math.hypot(o.x - x, o.y - y);
        if (e < d) [d, by] = [e, o];
      }
      const why: Why = { year: Math.floor(by.born / (YEAR / STEP)) + 1, how: by.how, tick: by.born };
      this.villages.push({ x, y, homes: 3, room: 7 + Math.round(20 * good), good, since: year, why, bridge: null, flooded: -1 });
      this.events.push({ t: this.t, kind: 'village', x, y });
      made++;
    }
  }

  /** Both accounts, with how far each is from adding up, as a share of what came in. */
  ledger() {
    let water = 0, silt = 0;
    for (const o of this.nodes) {
      water += o.V + o.F;
      silt += o.S;
    }
    for (const k of this.lakes) water += k.V;
    const b = this.book;
    return {
      waterIn: b.in, waterHeld: water, air: b.air, ground: b.ground, sea: b.sea,
      waterError: Math.abs(b.in - (water + b.air + b.ground + b.sea)) / b.in,
      siltDug: b.dug, siltHeld: silt, siltSettled: b.settled, siltSea: b.siltSea,
      siltError: Math.abs(b.dug - (silt + b.settled + b.siltSea)) / b.dug,
    };
  }
}
