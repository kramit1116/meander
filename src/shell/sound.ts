/** Every sound is made here, in code: a blown voice, low strings, a pluck for a village, and water. */
import type { Score } from '../core/tune.ts';

export const LOUDNESS = 0.54;

export class Sound {
  readonly out: GainNode;
  private readonly noise: AudioBuffer;
  private water: { low: GainNode; mid: GainNode; high: GainNode } | null = null;

  constructor(readonly ctx: BaseAudioContext) {
    this.out = ctx.createGain();
    this.out.gain.value = LOUDNESS;
    // Nothing sudden and nothing loud, whatever is asked for.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.ratio.value = 6;
    this.out.connect(limit).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let s = 1;
    for (let i = 0; i < d.length; i++) {
      s = (Math.imul(s, 48271) % 2147483647) | 0;
      d[i] = (s / 2147483647);
    }
  }

  private place(pan: number): AudioNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.out);
    return p;
  }

  private envelope(to: AudioNode, at: number, peak: number, attack: number, length: number, release: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.setValueAtTime(peak, at + Math.max(attack, length));
    g.gain.linearRampToValueAtTime(0, at + Math.max(attack, length) + release);
    g.connect(to);
    return g;
  }

  private hiss(at: number, length: number, type: BiquadFilterType, hz: number, q: number, to: AudioNode) {
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    src.buffer = this.noise;
    src.loop = true;
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    src.connect(f).connect(to);
    src.start(at);
    src.stop(at + length);
  }

  private tone(at: number, length: number, type: OscillatorType, hz: number, to: AudioNode) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.connect(to);
    o.start(at);
    o.stop(at + length);
    return o;
  }

  /** A soft blown note: breath through two narrow filters, and a sine under it. */
  blow(at: number, hz: number, length: number, pan = 0, loud = 1) {
    const where = this.place(pan), end = length + 0.7;
    const tone = this.envelope(where, at, 0.17 * loud, 0.16, length, 0.5);
    const o = this.tone(at, end, 'sine', hz, tone);
    // The breath wavers a little, as breath does.
    const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
    lfo.frequency.value = 4.6;
    depth.gain.value = hz * 0.006;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(at);
    lfo.stop(at + end);
    const breath = this.envelope(where, at, 0.55 * loud, 0.09, length, 0.35);
    this.hiss(at, end, 'bandpass', hz, 38, breath);
    this.hiss(at, end, 'bandpass', hz * 2, 46, breath);
  }

  /** A low bowed string, under a wide river. */
  string(at: number, hz: number, length: number, loud = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = hz * 3;
    f.connect(this.envelope(this.out, at, 0.06 * loud, 0.9, length, 1.4));
    this.tone(at, length + 2.4, 'sawtooth', hz, f);
    this.tone(at, length + 2.4, 'sawtooth', hz * 1.004, f);
  }

  /** One plucked note: a village. */
  pluck(at: number, hz: number, pan = 0, loud = 1) {
    const where = this.place(pan);
    for (const [times, level, fade] of [[1, 0.2, 2.2], [2, 0.07, 1.1], [3, 0.03, 0.6]] as const) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level * loud, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + fade);
      g.connect(where);
      this.tone(at, fade + 0.05, 'sine', hz * times, g);
    }
  }

  /** The water under everything, in three bands. */
  flow(at: number, length = 3600) {
    const band = (type: BiquadFilterType, hz: number, q: number) => {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      g.connect(this.out);
      this.hiss(at, length, type, hz, q, g);
      return g;
    };
    this.water = { low: band('lowpass', 220, 0.5), mid: band('bandpass', 700, 0.7), high: band('bandpass', 2600, 0.9) };
  }

  /** How steep, how deep and how wide, each 0 to 1. */
  waters(steep: number, deep: number, wide: number) {
    if (!this.water) return;
    const t = this.ctx.currentTime;
    this.water.low.gain.setTargetAtTime(0.02 + 0.09 * wide * deep, t, 1.5);
    this.water.mid.gain.setTargetAtTime(0.015 + 0.04 * wide, t, 1.5);
    this.water.high.gain.setTargetAtTime(0.006 + 0.04 * steep, t, 1.5);
  }

  /** The whole river, from the moment `at`. */
  play(s: Score, at: number) {
    for (const n of s.notes) {
      this.blow(at + n.at, n.hz, n.length, n.pan);
      if (n.width > 0.25 && n.length > 0.7) this.string(at + n.at, n.hz / 4, n.length, n.width);
      if (n.width > 0.6) this.string(at + n.at, (n.hz / 4) * 1.5, n.length, n.width - 0.5);
    }
    for (const p of s.plucks) this.pluck(at + p.at, p.hz, p.pan, 0.8);
  }
}
