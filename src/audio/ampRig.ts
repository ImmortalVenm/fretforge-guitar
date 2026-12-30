import type { AmpSettings } from './guitarEngine';

/** Input range each tube stage covers before the curve is completely flat */
const RANGE = 14;

/**
 * Tube stage: soft saturation with a bias offset, which clips one side earlier and adds even harmonics.
 * The curve spans +/-RANGE so loud peaks round off instead of hitting the WaveShaper's hard edge.
 */
function tubeCurve(bias: number): Float32Array<ArrayBuffer> {
  const n = 16385;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const rest = Math.tanh(bias);
  for (let i = 0; i < n; i++) {
    const v = ((i / (n - 1)) * 2 - 1) * RANGE;
    curve[i] = Math.tanh(v + bias) - rest;
  }
  return curve;
}

/** In-place radix-2 FFT */
function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k);
      const wi = Math.sin(ang * k);
      for (let a = k; a < n; a += len) {
        const b = a + len / 2;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export type CabType = 'closed-4x12' | 'open-2x12';

/**
 * Frequency (Hz) / level (dB) curves in the typical shape of a close-miked guitar speaker: low thump, a dip in the
 * low mids, a presence peak at 2-4 kHz, then a very steep drop. That drop is what stops distortion sounding like
 * a buzzing synth. These are hand-drawn curves, not measurements of a particular cabinet.
 */
const CAB_CURVES: Record<CabType, Array<[number, number]>> = {
  'closed-4x12': [
    [20, -40], [50, -16], [80, -4], [115, 2], [180, 1], [300, -1.5], [450, -3], [700, -1.5], [1000, 0],
    [1500, 2], [2100, 3.5], [2700, 4.5], [3300, 2.5], [3800, 3], [4500, -2], [5200, -10], [6000, -17], [7500, -29],
    [10000, -44], [16000, -65], [24000, -80],
  ],
  'open-2x12': [
    [20, -44], [60, -16], [90, -7], [130, -2], [200, 0], [350, 0], [500, -2], [800, -1], [1000, 0],
    [1600, 1], [2300, 3.5], [3100, 5], [4000, 4], [5000, 0], [6000, -8], [7500, -19], [10000, -34],
    [16000, -58], [24000, -75],
  ],
};

/** Turns a response curve into a minimum-phase impulse response (instant attack, no pre-ring). */
export function createCabinetIR(ctx: BaseAudioContext, type: CabType): AudioBuffer {
  const N = 8192;
  const sr = ctx.sampleRate;
  const pts = CAB_CURVES[type];
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let i = 0; i <= N / 2; i++) {
    const f = Math.max(20, (i * sr) / N);
    let k = 1;
    while (k < pts.length - 1 && pts[k][0] < f) k++;
    const [f0, d0] = pts[k - 1];
    const [f1, d1] = pts[k];
    const t = Math.min(1, Math.max(0, Math.log(f / f0) / Math.log(f1 / f0)));
    const smooth = t * t * (3 - 2 * t);
    // Small ripples stand in for cone break-up
    const ripple = f > 350 && f < 5500 ? 1.1 * Math.sin(Math.log2(f) * 17) + 0.7 * Math.sin(Math.log2(f) * 31 + 1) : 0;
    const ln = ((d0 + (d1 - d0) * smooth + ripple) / 20) * Math.LN10;
    re[i] = ln;
    if (i > 0 && i < N / 2) re[N - i] = ln;
  }
  fft(re, im, true); // cepstrum
  for (let i = 1; i < N / 2; i++) {
    re[i] *= 2;
    re[N - i] = 0;
  }
  im.fill(0);
  fft(re, im, false);
  for (let i = 0; i < N; i++) {
    const mag = Math.exp(re[i]);
    const ph = im[i];
    re[i] = mag * Math.cos(ph);
    im[i] = mag * Math.sin(ph);
  }
  fft(re, im, true);
  const len = Math.min(N, Math.floor(sr * 0.045));
  const buffer = ctx.createBuffer(1, len, sr);
  const out = buffer.getChannelData(0);
  const fade = Math.floor(len * 0.3);
  for (let i = 0; i < len; i++) out[i] = re[i] * (i > len - fade ? (len - i) / fade : 1);
  return buffer;
}

/** Spring-style reverb tail: short pre-delay, no low-end mud, darkening as it decays. */
function createReverbIR(ctx: BaseAudioContext, seconds = 1.7): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const pre = Math.floor(sr * 0.018);
  const buffer = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buffer.getChannelData(ch);
    let lp = 0;
    let low = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const cutoff = 4200 * (1 - t) + 1200 * t;
      const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
      lp += a * ((Math.random() * 2 - 1) * Math.pow(1 - t, 3) - lp);
      low += (1 - Math.exp((-2 * Math.PI * 220) / sr)) * (lp - low);
      d[i] = lp - low;
    }
  }
  return buffer;
}

interface Voicing {
  cab: CabType;
  tightHz: number;
  boostHz: number;
  boostDb: number;
  /** Gain into each tube stage with the Gain knob at 0 and at 100 (moves exponentially in between) */
  g1: [number, number];
  g2: [number, number];
  g3: [number, number];
  /** Low cut between stages keeps heavy distortion tight */
  couplingHz: number;
  fizzHz: number;
  power: number;
  level: number;
}

const VOICINGS: Record<AmpSettings['preset'], Voicing> = {
  'clean-twin': {
    cab: 'open-2x12', tightHz: 60, boostHz: 900, boostDb: 0,
    g1: [0.5, 2.6], g2: [0.8, 1.5], g3: [0.9, 1.1], couplingHz: 25, fizzHz: 9000, power: 0.8, level: 2.1,
  },
  'blues-crunch': {
    cab: 'open-2x12', tightHz: 85, boostHz: 750, boostDb: 3,
    g1: [1, 7], g2: [1, 4], g3: [1, 1.6], couplingHz: 60, fizzHz: 7000, power: 1, level: 0.42,
  },
  'classic-rock': {
    cab: 'closed-4x12', tightHz: 105, boostHz: 850, boostDb: 4,
    g1: [1.5, 11], g2: [1.3, 6], g3: [1.1, 2], couplingHz: 90, fizzHz: 6500, power: 1.1, level: 0.3,
  },
  'metal-high-gain': {
    cab: 'closed-4x12', tightHz: 150, boostHz: 950, boostDb: 6,
    g1: [3, 18], g2: [3, 14], g3: [2, 6], couplingHz: 110, fizzHz: 6000, power: 1.1, level: 0.24,
  },
};

const sweep = ([lo, hi]: [number, number], t: number) => lo * Math.pow(hi / lo, t);

/** Complete amp: tightening filter, three tube stages, tone stack, power amp, speaker cabinet, delay and reverb. */
export class AmpRig {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private tight: BiquadFilterNode;
  private boost: BiquadFilterNode;
  private stages: Array<{ drive: GainNode; shaper: WaveShaperNode; coupling: BiquadFilterNode; fizz: BiquadFilterNode }>;
  private bass: BiquadFilterNode;
  private mid: BiquadFilterNode;
  private treble: BiquadFilterNode;
  private powerDrive: GainNode;
  private cab: ConvolverNode;
  private post: GainNode;
  private delayWet: GainNode;
  private reverbWet: GainNode;
  private cabs = new Map<CabType, AudioBuffer>();
  private currentCab: CabType | null = null;
  private ctx: BaseAudioContext;

  constructor(ctx: BaseAudioContext, settings: AmpSettings) {
    this.ctx = ctx;
    const filter = (type: BiquadFilterType, hz: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      return f;
    };
    const shaper = (bias: number) => {
      const s = ctx.createWaveShaper();
      s.curve = tubeCurve(bias);
      s.oversample = '4x';
      return s;
    };

    this.input = ctx.createGain();
    // Keep the amp mono, like a real one. Without this a stereo source would double the work.
    this.input.channelCount = 1;
    this.input.channelCountMode = 'explicit';
    this.output = ctx.createGain();
    this.tight = filter('highpass', 85);
    this.boost = filter('peaking', 800, 0.8);
    this.input.connect(this.tight).connect(this.boost);

    let node: AudioNode = this.boost;
    this.stages = [0.35, -0.25, 0.15].map((bias) => {
      const stage = { drive: ctx.createGain(), shaper: shaper(bias), coupling: filter('highpass', 50), fizz: filter('lowpass', 7000) };
      node.connect(stage.drive).connect(stage.shaper).connect(stage.coupling).connect(stage.fizz);
      node = stage.fizz;
      return stage;
    });

    this.bass = filter('lowshelf', 160);
    this.mid = filter('peaking', 650, 0.8);
    this.treble = filter('highshelf', 2200);
    this.powerDrive = ctx.createGain();
    const power = shaper(0);
    this.cab = ctx.createConvolver();
    this.cab.normalize = false;
    this.post = ctx.createGain();
    node.connect(this.bass).connect(this.mid).connect(this.treble).connect(this.powerDrive).connect(power).connect(this.cab).connect(this.post);
    this.post.connect(this.output);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.36;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const delayTone = filter('lowpass', 2400);
    this.delayWet = ctx.createGain();
    this.post.connect(delay).connect(delayTone);
    delayTone.connect(feedback).connect(delay);
    delayTone.connect(this.delayWet).connect(this.output);

    const reverb = ctx.createConvolver();
    reverb.buffer = createReverbIR(ctx);
    this.reverbWet = ctx.createGain();
    this.post.connect(reverb).connect(this.reverbWet).connect(this.output);

    this.apply(settings, true);
  }

  public apply(s: AmpSettings, instant = false) {
    const now = this.ctx.currentTime;
    const set = (p: AudioParam, v: number) => (instant ? p.setValueAtTime(v, now) : p.setTargetAtTime(v, now, 0.02));
    const v = VOICINGS[s.preset];
    const gain = s.gain / 100;

    if (this.currentCab !== v.cab) {
      let ir = this.cabs.get(v.cab);
      if (!ir) {
        ir = createCabinetIR(this.ctx, v.cab);
        this.cabs.set(v.cab, ir);
      }
      this.cab.buffer = ir;
      this.currentCab = v.cab;
    }

    set(this.tight.frequency, v.tightHz);
    set(this.boost.frequency, v.boostHz);
    set(this.boost.gain, v.boostDb);
    [v.g1, v.g2, v.g3].forEach((g, i) => {
      set(this.stages[i].drive.gain, sweep(g, gain) / RANGE);
      set(this.stages[i].coupling.frequency, v.couplingHz);
      set(this.stages[i].fizz.frequency, v.fizzHz);
    });

    const toDb = (val: number) => ((val - 50) / 50) * 10;
    set(this.bass.gain, toDb(s.bass));
    set(this.mid.gain, toDb(s.mid));
    set(this.treble.gain, toDb(s.treble));
    set(this.powerDrive.gain, v.power / RANGE);
    set(this.post.gain, v.level);
    set(this.delayWet.gain, (s.delay / 100) * 0.55);
    set(this.reverbWet.gain, (s.reverb / 100) * 0.9);
  }

  public dispose() {
    this.input.disconnect();
    this.output.disconnect();
  }
}

/** Pickup voicing for the recorded guitar. A live guitar uses its own pickup switch instead. */
export class PickupTone {
  public readonly input: GainNode;
  private low: BiquadFilterNode;
  private bite: BiquadFilterNode;
  private top: BiquadFilterNode;
  private ctx: BaseAudioContext;

  constructor(ctx: BaseAudioContext, destination: AudioNode, position: AmpSettings['pickupPosition']) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.low = ctx.createBiquadFilter();
    this.low.type = 'lowshelf';
    this.low.frequency.value = 260;
    this.bite = ctx.createBiquadFilter();
    this.bite.type = 'peaking';
    this.bite.frequency.value = 2600;
    this.bite.Q.value = 0.9;
    this.top = ctx.createBiquadFilter();
    this.top.type = 'highshelf';
    this.top.frequency.value = 3500;
    this.input.connect(this.low).connect(this.bite).connect(this.top).connect(destination);
    this.apply(position);
  }

  public apply(position: AmpSettings['pickupPosition']) {
    const [low, bite, top] = { neck: [-1, -2, -4], middle: [-1, 0, -1], bridge: [-4, 5, 2] }[position];
    const now = this.ctx.currentTime;
    this.low.gain.setTargetAtTime(low, now, 0.02);
    this.bite.gain.setTargetAtTime(bite, now, 0.02);
    this.top.gain.setTargetAtTime(top, now, 0.02);
  }
}


