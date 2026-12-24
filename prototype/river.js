// Prototype of the one mechanic: a river that is led at its head and lives by itself behind it.
// No screen in here. Units: one unit is about one pace; one year is 60 seconds.
export const L = 2400, W = 1040, C = 4, NX = L / C + 61, NY = W / C + 1, YEAR = 60, DS = 9;
export const SEA_X = L - 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Steep at the snow, nearly flat for the second half: bends need a plain to be free in.
export const longways = (u) => 400 * (1 - u) ** 3.8 + 16 * (1 - u) + 1.2;
function noise(seed) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
  };
}

// No river cuts below the sea it runs to.
const floor = (x) => -2 + Math.max(0, L - x) * 0.0025;

export class River {
  constructor(seed) {
    this.seed = seed; this.t = 0; this.rand = rng(seed * 7 + 1); this.lean = 0; this.mode = 0; // -1 rest, 1 rush
    this.g = new Float32Array(NX * NY); this.chan = new Int32Array(NX * NY); this.course = new Float32Array(NX * NY).fill(-1); this.silt = new Float32Array(NX * NY);
    this.tick = 0; this.lakes = []; this.villages = []; this.events = []; this.atSea = false; this.cutoffs = 0;
    this.book = { in: 0, air: 0, ground: 0, sea: 0, siltUp: 0, siltDown: 0, siltSea: 0 };
    this.land(); this.old = this.g.slice(); this.bank = new Float32Array(NX * NY);
    const y0 = this.lowest(0);
    this.nodes = [];
    for (let i = 0; i < 4; i++) this.nodes.push(this.node(i * DS, y0, this.at(i * DS, y0) - 1 - i * 0.6));
    this.a = 0; this.stamp();
  }
  node(x, y, b) { return { x, y, b, V: 0, F: 0, S: 0, q: 6, w: 4, v: 0, h: 0, r1: 0 }; }
  land() {
    const r = rng(this.seed), n = noise(this.seed), hills = [];
    // Long hills in the middle of the valley: to pass left or right of one is to come into other country.
    for (let k = 0; k < 8; k++) hills.push({ x: 330 + k * 225 + r() * 90, y: (r() - 0.5) * 2 * (40 + k * 16), h: 34 + r() * 34, l: 80 + r() * 70, w: 30 + r() * 26, s: (r() - 0.5) * 0.7 });
    this.hills = hills; const bend = r() * 6.28, amp = 50 + r() * 60;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const x = i * C, y = j * C - W / 2, u = clamp(x / L, 0, 1), axis = Math.sin(x / 520 + bend) * amp * (1 - 0.4 * u), dy = y - axis;
      let z = longways(u);
      const hw = 26 + 260 * smooth(0.12, 0.72, u);
      z += 150 * (1 - 0.62 * u) * smooth(0, 210, Math.abs(dy) - hw) + 0.0006 * dy * dy * (1 - u);
      const rough = (n(x / 90, y / 90) - 0.5) * 70 + (n(x / 34, y / 34) - 0.5) * 26 + (n(x / 13 + 9, y / 13) - 0.5) * 8;
      z += rough * (0.08 + 0.92 * smooth(0, 160, Math.abs(dy) - hw)) * (1.15 - u) + (n(x / 60 + 40, y / 60) - 0.5) * 7 * (1 - 0.5 * u);
      for (const q of hills) { const c = Math.cos(q.s), s = Math.sin(q.s), ex = ((x - q.x) * c + (y - q.y) * s) / q.l, ey = (-(x - q.x) * s + (y - q.y) * c) / q.w; z += q.h * (1 - 0.45 * u) * Math.exp(-(ex * ex + ey * ey)) * (0.75 + 0.5 * n(x / 25, y / 25)); }
      if (x > SEA_X) z -= (x - SEA_X) * 0.06; if (x > SEA_X + 30) z = Math.min(z, 0.5 - (x - SEA_X - 30) * 0.05);
      this.g[i * NY + j] = z;
    }
  }
  at(x, y, g = this.g) {
    const a = clamp(x / C, 0, NX - 1.001), b = clamp((y + W / 2) / C, 0, NY - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = i * NY + j;
    return (g[k] * (1 - u) + g[k + NY] * u) * (1 - v) + (g[k + 1] * (1 - u) + g[k + NY + 1] * u) * v;
  }
  cell(x, y) { return clamp(Math.round(x / C), 0, NX - 1) * NY + clamp(Math.round((y + W / 2) / C), 0, NY - 1); }
  lowest(x) { let best = 0, z = 1e9; for (let y = -W / 3; y < W / 3; y += C) { const v = this.at(x, y); if (v < z) { z = v; best = y; } } return best; }
  get year() { return this.t / YEAR; }
  // 0 to 1 through the year: thaw, the dry months, the rains, the clear evening.
  get flow() { const p = this.year % 1; return 0.45 + 0.35 * smooth(0, 0.12, p) * (1 - smooth(0.2, 0.35, p)) + 1.7 * smooth(0.45, 0.55, p) * (1 - smooth(0.7, 0.85, p)); }
  get head() { return this.nodes[this.nodes.length - 1]; }

  step(dt) {
    this.t += dt; this.water(dt);
    if (!this.atSea) this.go(dt);
    this.acc = (this.acc ?? 0) + dt;
    if (this.acc >= 0.5) { this.wander(this.acc); this.acc = 0; this.turn = ((this.turn ?? 0) + 1) % 4; if (!this.turn) this.stamp(); }
    if (Math.floor(this.year) !== this.lastYear) { this.lastYear = Math.floor(this.year); this.people(); }
  }
  water(dt) {
    const N = this.nodes, n = N.length, push = this.mode > 0 ? 1.5 : this.mode < 0 ? 0.65 : 1, fl = this.flow, bk = this.book;
    const add = (o, v) => { o.V += v; bk.in += v; };
    add(N[0], 12 * fl * dt);
    let out = 0, outS = 0;
    for (let i = 0; i < n; i++) {
      const o = N[i], p = N[i + 1];
      if (i) add(o, 0.7 * fl * dt); // small streams from both sides
      o.V += out; o.S += outS;
      const s = p ? Math.max((o.b - p.b) / DS, 0.002) : 0.01;
      o.h = o.V / (o.w * DS); o.v = Math.min(85 * Math.max(o.h, 0) ** 0.667 * Math.sqrt(s) * push, 40);
      const f = Math.min((o.v * dt) / DS, 0.8); out = o.V * f; outS = o.S * f; o.V -= out; o.S -= outS;
      const q = out / dt; o.q += (q - o.q) * Math.min(1, dt / 25); o.w += (clamp(1.35 * Math.sqrt(o.q), 3, 38) - o.w) * Math.min(1, dt / 20);
      // Over the banks and back
      const full = o.w * DS * this.deep(o); if (o.V > full) { const m = (o.V - full) * Math.min(1, dt * 1.5); o.V -= m; o.F += m; } else { const m = Math.min(o.F * dt * 0.12, full - o.V); o.F -= m; o.V += m; }
      const dry = o.F * 0.0015 * dt; o.F -= dry; bk.air += dry;
      // Fast water cuts, slow water lets go
      const want = 0.012 * o.V * Math.min(s, 0.12) * o.v / 6, e = (want - o.S) * Math.min(1, dt * 0.25) * (want > o.S && o.b < floor(o.x) ? 0 : 1), db = e / (o.w * DS);
      const nb = o.b - clamp(db, -0.02, 0.02) * (p ? 1 : 0), real = (o.b - nb) * o.w * DS; o.S += real;
      if (o.S < 0) { o.b = nb - o.S / (o.w * DS); o.S = 0; } else o.b = nb; // cannot let go of more than it carries
    }
    if (this.atSea) { bk.sea += out; bk.siltSea += outS; } else bk.ground += out; // dry earth drinks at the front
    for (const k of this.lakes) { const d = k.V * 0.0006 * dt; k.V -= d; bk.air += d; }
  }
  deep(o) { return 0.7 + 0.11 * o.w; }
  go(dt) {
    // It feels the land as it was before any water: feel the carved land, and its own bed pulls it back.
    const h = this.head, R = 12, z = (x, y) => this.at(x, y, this.old), gx = (z(h.x + R, h.y) - z(h.x - R, h.y)) / (2 * R), gy = (z(h.x, h.y + R) - z(h.x, h.y - R)) / (2 * R);
    // Caught in a hollow, the water rises until it finds a way over: the longer it waits, the more the sea pulls.
    this.held = Math.max(0, (this.held ?? 0) + dt * (1 - (Math.cos(this.a) * (this.pace ?? 1)) / 0.5));
    const tired = 1 / (1 + Math.max(0, this.held - 25) * 0.04), lean = this.lean * tired; // and the less the hand can hold it back
    const sea = 0.55 + Math.max(0, this.held - 25) * 0.03, m = Math.hypot(gx, gy), k = m / (m + 0.05), dx = sea - (gx / (m + 1e-6)) * k * 1.3 - Math.sin(this.a) * lean * 1.9, dy = -(gy / (m + 1e-6)) * k * 1.3 + Math.cos(this.a) * lean * 1.9 - 3 * clamp((Math.abs(h.y) - 285) / 30, 0, 1) * Math.sign(h.y);
    let d = Math.atan2(dy, dx) - this.a; d = Math.atan2(Math.sin(d), Math.cos(d)); this.a += clamp(d, -1, 1) * Math.min(1, dt * 0.9); this.a = clamp(this.a, -1.9, 1.9);
    const T = z(h.x + Math.cos(this.a) * DS, h.y + Math.sin(this.a) * DS), cut = Math.max(0, T - h.b - 1);
    this.pace = (1.45 - 0.4 * smooth(0.3, 0.65, h.x / L)) * (this.mode > 0 ? 1.7 : this.mode < 0 ? 0.25 : 1) / (1 + cut / 18);
    this.gone = (this.gone ?? 0) + this.pace * dt;
    if (this.gone < DS) return;
    this.gone -= DS;
    const x = h.x + Math.cos(this.a) * DS, y = h.y + Math.sin(this.a) * DS, o = this.node(x, y, Math.min(h.b - 0.006, Math.max(floor(x), T - this.deep(h))));
    o.w = h.w * 0.9; o.q = h.q; this.nodes.push(o);
    if (x > SEA_X + 25) { this.atSea = true; this.seaT = this.t; }
  }
  // Bends grow by themselves: Howard and Knutson (1984), the bank feels the bends upstream of it.
  wander(dt) {
    const N = this.nodes, n = N.length; if (n < 12) return;
    let sum = 0, wt = 0;
    for (let i = 1; i < n - 1; i++) {
      const a = N[i - 1], o = N[i], b = N[i + 1], c = ((o.x - a.x) * (b.y - o.y) - (o.y - a.y) * (b.x - o.x)) / (DS * DS * DS), r0 = clamp(o.w * c, -0.45, 0.45);
      const f = Math.exp((-DS * 0.5) / o.w); sum = sum * f + r0 * DS; wt = wt * f + DS;
      o.r1 = -r0 + 2.5 * (sum / wt);
    }
    for (let k = 0; k < 3; k++) { let was = N[1].r1; for (let i = 2; i < n - 2; i++) { const now = N[i].r1; N[i].r1 = (was + 2 * now + N[i + 1].r1) / 4; was = now; } } // a bank is one thing, not many points
    const mv = [];
    for (let i = 2; i < n - 6; i++) {
      const a = N[i - 1], o = N[i], b = N[i + 1], tx = (b.x - a.x), ty = (b.y - a.y), m = Math.hypot(tx, ty) || 1, side = -Math.sign(o.r1), nx = (-ty / m) * side, ny = (tx / m) * side;
      const steep = (a.b - b.b) / (2 * DS), px = o.w * 0.5 + 9, bank = o.b + this.deep(o), low = Math.max(Math.min(this.at(o.x + (ty / m) * px, o.y - (tx / m) * px, this.old), this.at(o.x - (ty / m) * px, o.y + (tx / m) * px, this.old)), floor(o.x) + 2);
      if (low < bank - 1) o.b -= Math.min(bank - 1 - low, 0.5 * dt); // lower land beside it: the water finds it and cuts down
      const over = this.at(o.x + nx * (o.w * 0.5 + 8), o.y + ny * (o.w * 0.5 + 8)) - (o.b + this.deep(o)), power = clamp((o.v * o.h) / 6, 0, 2.2);
      const d = (0.95 * Math.min(Math.abs(o.r1), 0.6) * power * dt) / (1 + Math.max(0, over) / 7) ** 1.5 * clamp((n - 6 - i) / 8, 0, 1) * (1 - 0.93 * smooth(0.07, 0.26, steep)); mv.push([o, nx * d, ny * d * (ny * o.y > 0 ? 1 - smooth(170, 300, Math.abs(o.y)) : 1)]);
    }
    for (const [o, x, y] of mv) { o.x += x; o.y = clamp(o.y + y, -345, 345); }
    this.resample(); this.cut();
    for (let i = 1; i < this.nodes.length; i++) { const a = this.nodes[i - 1], o = this.nodes[i]; if (o.b > a.b - 0.004) o.b = a.b - 0.004; } // water never climbs
  }
  resample() { // keep the spacing; water and silt are split and joined, never made
    const N = this.nodes, out = [N[0]];
    for (let i = 1; i < N.length; i++) {
      const a = out[out.length - 1], o = N[i], d = Math.hypot(o.x - a.x, o.y - a.y);
      if (d < DS * 0.6 && i < N.length - 1) { a.V += o.V; a.F += o.F; a.S += o.S; continue; }
      if (d > DS * 1.5) { const m = { ...o, x: (a.x + o.x) / 2, y: (a.y + o.y) / 2, b: (a.b + o.b) / 2 }; for (const k of ['V', 'F', 'S']) { m[k] = o[k] / 2; o[k] /= 2; } out.push(m); }
      out.push(o);
    }
    this.nodes = out;
    for (let i = 2; i < out.length - 3; i++) { const a = out[i - 1], o = out[i], b = out[i + 1]; o.x += ((a.x + b.x) / 2 - o.x) * 0.02; o.y += ((a.y + b.y) / 2 - o.y) * 0.02; }
  }
  cut() {
    const N = this.nodes;
    for (let i = 3; i < N.length - 8; i++) for (let j = i + 6; j < Math.min(N.length - 6, i + 120); j++) {
      const a = N[i], b = N[j], near = (a.w + b.w) * 0.5 + 11; if (Math.abs(a.x - b.x) > near || Math.hypot(a.x - b.x, a.y - b.y) > near) continue;
      const loop = N.splice(i + 1, j - i - 1), V = loop.reduce((s, o) => s + o.V + o.F, 0); this.book.siltDown += loop.reduce((s, o) => s + o.S, 0); this.cutoffs++;
      if (loop.length > 7) { this.lakes.push({ pts: loop.slice(2, -2).map((o) => ({ x: o.x, y: o.y, w: o.w * 0.72, z: o.b + this.deep(o) * 0.8 })), V, V0: V, t: this.t }); this.events.push([this.t, 'lake', a.x, a.y]); } else a.V += V;
      return;
    }
  }
  stamp() {
    this.tick++; const { g, chan, tick, bank: B } = this, all = tick === 1; let n = 0;
    for (const o of this.nodes) {
      const h = o.w / 2, D = this.deep(o), bank = o.b + D, u = clamp(o.x / L, 0, 1), tal = 0.95 - 0.72 * smooth(0.1, 0.6, u), wide = all || (n++ + tick) % 5 === 0 || n > this.nodes.length - 6, R = h + (wide ? 34 : 1);
      const i0 = Math.max(0, Math.ceil((o.x - R) / C)), i1 = Math.min(NX - 1, Math.floor((o.x + R) / C)), j0 = Math.max(0, Math.ceil((o.y - R + W / 2) / C)), j1 = Math.min(NY - 1, Math.floor((o.y + R + W / 2) / C));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const X = i * C - o.x, Y = j * C - W / 2 - o.y, rr = X * X + Y * Y; if (rr > R * R) continue; const r = Math.sqrt(rr), k = i * NY + j;
        if (r <= h + 1) { const z = o.b + (r / h) ** 2 * D; if (chan[k] !== tick) { chan[k] = tick; g[k] = z; B[k] = bank; } else g[k] = Math.min(g[k], z); }
        else if (chan[k] !== tick) g[k] = Math.min(g[k], bank + (r - h) * tal * (0.35 + (r - h) / 30));
      }
    }
    for (let k = 0; k < g.length; k++) if (chan[k] && chan[k] === tick - 1) { this.course[k] = this.t; this.silt[k] = 1; g[k] = B[k] - 0.2; } // left behind: damp silt
  }
  people() {
    const N = this.nodes, V = this.villages, wet = this.year;
    for (const v of V) {
      let d = 1e9, near = N[0]; for (const o of N) { const e = Math.hypot(o.x - v.x, o.y - v.y); if (e < d) { d = e; near = o; } }
      if (d < near.w / 2 + 7) { v.homes = 0; v.lost = wet; this.events.push([this.t, 'lost', v.x, v.y]); } else if (d > 130) v.homes = Math.max(0, v.homes - 1);
      else v.homes = Math.min(v.room, v.homes + 0.5 + 1.2 * v.good);
    }
    this.villages = V.filter((v) => v.homes > 0);
    if (N.length < 60) return;
    // Places belong to the land, not to a dice: the same spot is as good in every river of this seed. Only the water differs.
    if (!this.spots) { const g = rng(this.seed * 13 + 5); this.spots = []; for (let x = 60; x < SEA_X - 15; x += 34) for (let y = -390; y <= 390; y += 34) this.spots.push({ x: x + g() * 24, y: y + g() * 24, luck: g() }); }
    const want = [];
    for (const s of this.spots) {
      const { x, y } = s; let d = 1e9, o; for (const p of N) { if (Math.abs(p.x - x) > 70) continue; const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; o = p; } }
      if (!o || d < o.w / 2 + 11 || d > o.w / 2 + 48) continue;
      const up = this.at(x, y) - (o.b + this.deep(o)), steep = Math.hypot(this.at(x + 8, y) - this.at(x - 8, y), this.at(x, y + 8) - this.at(x, y - 8)) / 16;
      if (up < 0.8 || up > 16 || steep > 0.32 || V.some((v) => Math.hypot(v.x - x, v.y - y) < 54)) continue;
      let silt = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) silt += this.silt[this.cell(x + a * 20, y + b * 20)] / 25;
      const good = clamp(0.25 + silt * 1.6 + (o.v < 6 ? 0.25 : 0) - steep, 0, 1); if (good > 0.25 + s.luck * 0.7) want.push({ x, y, good, by: good - s.luck });
    }
    want.sort((a, b) => b.by - a.by);
    let made = 0; for (const { x, y, good } of want) { if (made >= 3) break; if (this.villages.some((v) => Math.hypot(v.x - x, v.y - y) < 54)) continue; this.villages.push({ x, y, homes: 3, room: 7 + Math.round(20 * good), good, since: wet }); made++; }
  }
  ledger() {
    let held = 0, S = 0; for (const o of this.nodes) { held += o.V + o.F; S += o.S; } for (const k of this.lakes) held += k.V;
    const b = this.book, out = held + b.air + b.ground + b.sea; return { in: b.in, held, ...b, error: Math.abs(b.in - out) / b.in };
  }
}

// Habits for the bots: what a hand might do.
export const HABITS = {
  nothing: () => [0, 0], left: (r, t) => [t % 40 < 24 ? -1 : 0, 0], right: (r, t) => [t % 40 < 24 ? 1 : 0, 0],
  swing: (r, t) => [Math.sign(Math.sin(t / 14)), 0], rest: (r, t) => [Math.sin(t / 23) > 0.6 ? 1 : 0, t % 50 < 22 ? -1 : 0], rush: (r, t) => [Math.sin(t / 31) < -0.6 ? -1 : 0, t % 50 < 30 ? 1 : 0],
};
export function play(seed, habit, after = 120, limit = 5400) {
  const r = new River(seed), h = HABITS[habit]; while (r.t < limit && !(r.atSea && r.t > r.seaT + after)) { [r.lean, r.mode] = h(r, r.t); r.step(0.1); } return r;
}
