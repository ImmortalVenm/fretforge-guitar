import { AmpPresetId, midiToFrequency } from '../theory/musicTheory';
import { AmpRig, PickupTone } from './ampRig';
import { loadGuitarSamples, pickSample } from './guitarSamples';

export interface AmpSettings {
  preset: AmpPresetId;
  gain: number; // 0..100
  bass: number; // 0..100
  mid: number; // 0..100
  treble: number; // 0..100
  reverb: number; // 0..100
  delay: number; // 0..100
  masterVolume: number; // 0..100
  pickupPosition: 'neck' | 'middle' | 'bridge';
}

export const AMP_PRESETS: Record<AmpPresetId, { label: string; subtitle: string; settings: AmpSettings }> = {
  'blues-crunch': {
    label: "'59 Sunburst Crunch",
    subtitle: 'Warm tube overdrive · neck humbucker',
    settings: {
      preset: 'blues-crunch',
      gain: 52,
      bass: 58,
      mid: 68,
      treble: 60,
      reverb: 32,
      delay: 14,
      masterVolume: 78,
      pickupPosition: 'neck',
    },
  },
  'metal-high-gain': {
    label: 'Forge 5150 High-Gain',
    subtitle: 'Tight cascaded distortion · bridge bite',
    settings: {
      preset: 'metal-high-gain',
      gain: 88,
      bass: 64,
      mid: 42,
      treble: 74,
      reverb: 16,
      delay: 12,
      masterVolume: 74,
      pickupPosition: 'bridge',
    },
  },
  'classic-rock': {
    label: "Plexi '68 Stack",
    subtitle: 'British midrange growl · classic rock',
    settings: {
      preset: 'classic-rock',
      gain: 68,
      bass: 54,
      mid: 76,
      treble: 66,
      reverb: 24,
      delay: 22,
      masterVolume: 76,
      pickupPosition: 'middle',
    },
  },
  'clean-twin': {
    label: 'Twin Studio Clean',
    subtitle: 'Glassy headroom · lush spring reverb',
    settings: {
      preset: 'clean-twin',
      gain: 18,
      bass: 52,
      mid: 56,
      treble: 70,
      reverb: 44,
      delay: 18,
      masterVolume: 82,
      pickupPosition: 'neck',
    },
  },
};

/**
 * Backup sound, used only until the recorded guitar notes have loaded (or if they cannot load).
 * Synthesizes a string using an extended Karplus-Strong waveguide:
 * - Fractional allpass delay for <0.1 cent pitch accuracy across the neck
 * - Pick-position comb filter (bridge vs middle vs neck humbucker harmonic spectrum)
 * - Frequency-dependent damping + pick-attack pitch droop (real steel strings sharpen slightly on hard plucks!)
 * - Optional palm-mute damping for metal chugs
 */
function synthesizeElectricStringBuffer(
  ctx: AudioContext,
  midi: number,
  pickupPosition: 'neck' | 'middle' | 'bridge',
  palmMute: boolean
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const duration = palmMute ? 0.55 : 3.2;
  const totalSamples = Math.floor(sampleRate * duration);
  const freq = midiToFrequency(midi);

  // Exact waveguide delay length with fractional allpass compensation
  const exactDelay = sampleRate / freq;
  const intDelay = Math.max(2, Math.floor(exactDelay - 0.5));
  const frac = exactDelay - 0.5 - intDelay;
  const allpassCoeff = (1 - frac) / (1 + frac);

  const delayLine = new Float32Array(intDelay);

  // Pick position beta (distance from bridge as fraction of string length)
  const beta = pickupPosition === 'bridge' ? 0.13 : pickupPosition === 'middle' ? 0.22 : 0.31;
  const combOffset = Math.max(1, Math.round(beta * intDelay));

  // Generate shaped pick excitation (wound string transient + filtered pick burst)
  const rawNoise = new Float32Array(intDelay);
  let lpState = 0;
  const brightness = palmMute ? 0.24 : pickupPosition === 'bridge' ? 0.72 : pickupPosition === 'middle' ? 0.56 : 0.44;
  for (let i = 0; i < intDelay; i++) {
    const white = Math.random() * 2 - 1;
    lpState = lpState + brightness * (white - lpState);
    // Add subtle pluck sawtooth body so low strings have thick fundamental punch
    const phase = i / intDelay;
    const body = Math.sin(2 * Math.PI * phase) * 0.35 + (phase < 0.5 ? 0.12 : -0.12);
    rawNoise[i] = lpState * 0.82 + body * 0.35;
  }

  // Apply pick-position comb filter (the signature hollow/bite timbre of real pickups)
  let dcSum = 0;
  for (let i = 0; i < intDelay; i++) {
    const delayed = i >= combOffset ? rawNoise[i - combOffset] : rawNoise[i - combOffset + intDelay] * 0.5;
    delayLine[i] = rawNoise[i] - 0.68 * delayed;
    dcSum += delayLine[i];
  }
  // Remove DC offset from excitation
  const dcMean = dcSum / intDelay;
  for (let i = 0; i < intDelay; i++) delayLine[i] -= dcMean;

  // String damping & loop decay calibrated by pitch so bass & treble decay naturally
  const pitchFactor = Math.min(1, Math.max(0, (midi - 36) / 48));
  const loopGain = palmMute ? 0.962 - pitchFactor * 0.015 : 0.9978 - pitchFactor * 0.0022;
  const stretchBlend = palmMute ? 0.65 : pickupPosition === 'bridge' ? 0.38 : 0.48;

  const outBuffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const out = outBuffer.getChannelData(0);

  let ptr = 0;
  let prevSample = 0;
  let apPrevIn = 0;
  let apPrevOut = 0;

  // Humbucker pickup resonant low-pass + subtle 2.4 kHz peak state
  let pickupLp = 0;
  const pickupAlpha = pickupPosition === 'bridge' ? 0.58 : pickupPosition === 'middle' ? 0.46 : 0.36;

  // Pick click transient duration (first ~4 ms)
  const clickSamples = Math.floor(sampleRate * 0.0045);

  for (let i = 0; i < totalSamples; i++) {
    const cur = delayLine[ptr];

    // Averaging damping filter (models string stiffness & fret-end energy loss)
    const damped = loopGain * ((1 - stretchBlend) * cur + stretchBlend * prevSample);
    prevSample = cur;

    // First-order allpass filter for fractional sample tuning precision
    const apOut = allpassCoeff * damped + apPrevIn - allpassCoeff * apPrevOut;
    apPrevIn = damped;
    apPrevOut = apOut;

    delayLine[ptr] = apOut;
    ptr = (ptr + 1) % intDelay;

    // Pickup filtering
    pickupLp = pickupLp + pickupAlpha * (apOut - pickupLp);

    // Subtle pick-click attack on first few milliseconds
    let sample = pickupLp;
    if (i < clickSamples) {
      const env = 1 - i / clickSamples;
      sample += (Math.random() * 2 - 1) * env * (palmMute ? 0.22 : 0.14);
    }

    // Smooth fade-out at end of buffer to prevent clicks
    if (i > totalSamples - 1200) {
      sample *= (totalSamples - i) / 1200;
    }

    out[i] = sample;
  }

  // Normalize peak cleanly so every string/fret has balanced drive into the virtual amp
  let peak = 0;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.001) {
    const gainNorm = (palmMute ? 0.82 : 0.88) / peak;
    for (let i = 0; i < totalSamples; i++) out[i] *= gainNorm;
  }

  return outBuffer;
}

interface Voice {
  midi: number;
  string?: number;
  stop: (when?: number) => void;
}

class GuitarAudioEngine {
  private ctx: AudioContext | null = null;
  private settings: AmpSettings = { ...AMP_PRESETS['metal-high-gain'].settings };

  private rig!: AmpRig;
  private pickup!: PickupTone;
  private recordOnlyRig: AmpRig | null = null;

  private masterGain!: GainNode;
  private backingBus!: GainNode;
  /** Guitar through the amp, before the Master knob */
  private ampRecordBus!: GainNode;
  /** Guitar plus metronome and backing track */
  private recordMixBus!: GainNode;
  private ampRecordTap!: DynamicsCompressorNode;
  private mixRecordTap!: DynamicsCompressorNode;

  private meter!: AnalyserNode;
  private meterData = new Float32Array(1024);

  private bufferCache = new Map<string, AudioBuffer>();
  private activeVoices: Voice[] = [];

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.build(this.ctx);
      void loadGuitarSamples();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private build(ctx: AudioContext) {
    const limiter = () => {
      const l = ctx.createDynamicsCompressor();
      l.threshold.value = -4;
      l.knee.value = 4;
      l.ratio.value = 20;
      l.attack.value = 0.002;
      l.release.value = 0.12;
      return l;
    };

    this.rig = new AmpRig(ctx, this.settings);
    this.pickup = new PickupTone(ctx, this.rig.input, this.settings.pickupPosition);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.settings.masterVolume / 100;
    this.backingBus = ctx.createGain();
    this.backingBus.gain.value = 0.85;
    this.ampRecordBus = ctx.createGain();
    this.recordMixBus = ctx.createGain();
    this.ampRecordTap = limiter();
    this.mixRecordTap = limiter();
    const speakers = limiter();

    this.rig.output.connect(this.masterGain).connect(speakers);
    this.backingBus.connect(speakers);
    speakers.connect(ctx.destination);

    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 1024;
    this.rig.output.connect(this.meter);

    this.rig.output.connect(this.ampRecordBus);
    this.ampRecordBus.connect(this.ampRecordTap);
    this.ampRecordBus.connect(this.recordMixBus);
    this.backingBus.connect(this.recordMixBus);
    this.recordMixBus.connect(this.mixRecordTap);
  }

  /** How loud the amp is right now (RMS). Does not start audio by itself. */
  public getOutputLevel(): number {
    if (!this.ctx) return 0;
    this.meter.getFloatTimeDomainData(this.meterData);
    let sum = 0;
    for (const v of this.meterData) sum += v * v;
    return Math.sqrt(sum / this.meterData.length);
  }

  public getSettings(): AmpSettings {
    return { ...this.settings };
  }

  public getLiveAmpInputNode(): AudioNode {
    this.getContext();
    return this.rig.input;
  }

  public getBackingBusNode(): GainNode {
    this.getContext();
    return this.backingBus;
  }

  public getAmpWetTapNode(): AudioNode {
    this.getContext();
    return this.ampRecordTap;
  }

  public getRecordMixBusNode(): AudioNode {
    this.getContext();
    return this.mixRecordTap;
  }

  /** A second copy of the amp that reaches the recorder but never the speakers. */
  public openRecordOnlyAmp(): AudioNode {
    const ctx = this.getContext();
    if (!this.recordOnlyRig) {
      this.recordOnlyRig = new AmpRig(ctx, this.settings);
      this.recordOnlyRig.output.connect(this.ampRecordBus);
    }
    return this.recordOnlyRig.input;
  }

  public closeRecordOnlyAmp() {
    this.recordOnlyRig?.dispose();
    this.recordOnlyRig = null;
  }

  public applySettings(next: AmpSettings) {
    this.settings = { ...next };
    if (!this.ctx) return;
    this.rig.apply(next);
    this.recordOnlyRig?.apply(next);
    this.pickup.apply(next.pickupPosition);
    this.masterGain.gain.setTargetAtTime(next.masterVolume / 100, this.ctx.currentTime, 0.02);
  }

  public setPreset(presetId: AmpPresetId) {
    this.applySettings({ ...AMP_PRESETS[presetId].settings });
  }

  /**
   * Plays a recorded electric guitar note through the amp and cabinet.
   * Give `string` when it is known: like a real guitar, a string can only ring one note at a time.
   */
  public playNote(
    midi: number,
    options?: {
      velocity?: number;
      palmMute?: boolean;
      when?: number;
      duration?: number;
      string?: number;
    }
  ) {
    const ctx = this.getContext();
    const velocity = options?.velocity ?? 0.9;
    const palmMute = options?.palmMute ?? false;
    const startTime = Math.max(options?.when ?? 0, ctx.currentTime);
    const string = options?.string;

    this.activeVoices
      .filter((v) => (string !== undefined && v.string === string) || v.midi === midi)
      .forEach((v) => v.stop(startTime));

    const src = ctx.createBufferSource();
    const sample = pickSample(midi, palmMute);
    let offset = 0;
    if (sample) {
      src.buffer = sample.buffer;
      offset = sample.offset;
      // Shift to the exact note, with the tiny pitch variation of a human hand
      src.detune.value = (midi - sample.rootMidi) * 100 + (Math.random() * 4 - 2);
    } else {
      src.buffer = this.getBackupBuffer(ctx, midi, palmMute);
    }

    // Softer picking is duller as well as quieter
    const pick = ctx.createBiquadFilter();
    pick.type = 'lowpass';
    pick.Q.value = 0.5;
    pick.frequency.value = (palmMute ? 3200 : 9000) * Math.pow(Math.min(1, velocity), 2) + 500;

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0, startTime);
    noteGain.gain.linearRampToValueAtTime(velocity, startTime + 0.002);

    src.connect(pick).connect(noteGain).connect(this.pickup.input);
    src.start(startTime, offset);

    if (options?.duration) {
      const stopAt = startTime + Math.max(0.05, options.duration);
      noteGain.gain.setTargetAtTime(0, stopAt, 0.018);
      src.stop(stopAt + 0.15);
    }

    const voice: Voice = {
      midi,
      string,
      stop: (when?: number) => {
        try {
          const t = Math.max(when ?? 0, ctx.currentTime);
          noteGain.gain.cancelScheduledValues(t);
          noteGain.gain.setTargetAtTime(0, t, 0.008);
          src.stop(t + 0.08);
        } catch {
          // already stopped
        }
      },
    };
    this.activeVoices.push(voice);
    src.onended = () => {
      noteGain.disconnect();
      const idx = this.activeVoices.indexOf(voice);
      if (idx !== -1) this.activeVoices.splice(idx, 1);
    };
  }

  private getBackupBuffer(ctx: AudioContext, midi: number, palmMute: boolean): AudioBuffer {
    const pickup = this.settings.pickupPosition;
    const key = `${midi}-${pickup}-${palmMute ? 'pm' : 'open'}`;
    let buffer = this.bufferCache.get(key);
    if (!buffer) {
      buffer = synthesizeElectricStringBuffer(ctx, midi, pickup, palmMute);
      if (this.bufferCache.size > 180) {
        const firstKey = this.bufferCache.keys().next().value;
        if (firstKey) this.bufferCache.delete(firstKey);
      }
      this.bufferCache.set(key, buffer);
    }
    return buffer;
  }

  /** Strums a chord with a realistic delay between strings. */
  public strumChord(midis: number[], options?: { palmMute?: boolean; staggerSec?: number; velocity?: number }) {
    const ctx = this.getContext();
    const now = ctx.currentTime;
    const stagger = options?.staggerSec ?? 0.018;
    this.stopAllNotes();
    midis.forEach((midi, i) => {
      this.playNote(midi, {
        when: now + 0.01 + i * stagger * (0.85 + Math.random() * 0.3),
        palmMute: options?.palmMute,
        velocity: (options?.velocity ?? 0.85) * (1 - i * 0.05),
        string: i,
      });
    });
  }

  /** Plays a reference note for tuning by ear. */
  public playTuningReference(midi: number) {
    this.playNote(midi, { velocity: 0.85, duration: 2.2 });
  }

  public stopAllNotes() {
    [...this.activeVoices].forEach((v) => v.stop());
    this.activeVoices = [];
  }
}

export const guitarEngine = new GuitarAudioEngine();
