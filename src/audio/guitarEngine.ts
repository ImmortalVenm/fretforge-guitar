import { AmpPresetId, midiToFrequency } from '../theory/musicTheory';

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
 * Generates an asymmetric tube-preamp clipping transfer curve.
 * Even harmonics from subtle asymmetry give electric guitar distortion its warm, organic bite.
 */
function createTubeCurve(drive: number, asymmetry: number): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = Math.max(1, drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    const shifted = x + asymmetry;
    let y: number;
    if (shifted >= 0) {
      y = Math.tanh(shifted * k * 1.15);
    } else {
      y = Math.tanh(shifted * k * 0.88) * 0.94;
    }
    curve[i] = y - Math.tanh(asymmetry * k);
  }
  return curve;
}

/**
 * Synthesizes a realistic 4x12 guitar speaker cabinet Impulse Response (IR).
 * Real electric guitar speakers roll off sharply above ~5.2 kHz and have woody
 * midrange cone resonances — without a cab IR, distortion sounds fizzy and synthetic.
 */
function createCabinetIR(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * 0.048); // 48 ms tight studio close-mic cabinet IR
  const buffer = ctx.createBuffer(2, length, sampleRate);

  // Build resonant impulse via damped multi-mode speaker cone + mic proximity reflections
  const modes = [
    { freq: 112, q: 4.5, amp: 0.48, decay: 0.015 }, // 4x12 sealed enclosure thump
    { freq: 240, q: 3.2, amp: 0.34, decay: 0.012 }, // wooden cabinet body warmth
    { freq: 780, q: 2.8, amp: 0.32, decay: 0.009 }, // punchy lower-mid bark
    { freq: 1450, q: 3.5, amp: 0.28, decay: 0.007 }, // Celestion V30 upper-mid vocal cut
    { freq: 2650, q: 4.0, amp: 0.25, decay: 0.005 }, // SM57 presence bite
    { freq: 3900, q: 5.0, amp: 0.14, decay: 0.0035 }, // edge brilliance before rolloff
  ];

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    const stereoOffset = ch === 0 ? 0 : 3; // tiny dual-mic phase offset (SM57 + R121 feel)

    // Initial direct speaker cone impulse (softened so >5.5 kHz naturally drops off)
    data[0] = 0.55;
    data[1] = 0.32;
    data[2] = 0.12;

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      let sum = 0;
      for (const m of modes) {
        const phaseShift = ch === 1 ? 0.18 : 0;
        sum += m.amp * Math.exp(-t / m.decay) * Math.sin(2 * Math.PI * m.freq * t + phaseShift);
      }
      // Early cabinet box reflections
      const idx = Math.min(length - 1, i + stereoOffset);
      data[idx] += sum * 0.18;
    }

    // Two-pass smoothing low-pass to enforce real 12" guitar speaker rolloff > 5.5 kHz
    for (let pass = 0; pass < 3; pass++) {
      let prev = 0;
      const alpha = 0.42;
      for (let i = 0; i < length; i++) {
        prev = prev + alpha * (data[i] - prev);
        data[i] = prev;
      }
    }

    // Normalize energy so cabinet doesn't drastically shift output loudness
    let peak = 0;
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(data[i]));
    if (peak > 0) {
      const norm = 0.85 / peak;
      for (let i = 0; i < length; i++) data[i] *= norm;
    }
  }

  return buffer;
}

/**
 * Synthesizes a lush spring/studio room reverb impulse response.
 */
function createReverbIR(ctx: AudioContext, durationSec = 1.65): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.7);
      const noise = (Math.random() * 2 - 1) * env;
      // Darken tail smoothly like a real guitar spring/plate reverb
      lp = lp * 0.68 + noise * 0.32;
      data[i] = lp * 0.55;
    }
  }
  return buffer;
}

/**
 * Synthesizes a realistic electric guitar string using an extended Karplus-Strong waveguide:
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

class GuitarAudioEngine {
  private ctx: AudioContext | null = null;
  private initialized = false;
  private settings: AmpSettings = { ...AMP_PRESETS['blues-crunch'].settings };

  // Signal chain nodes
  private instrumentBus!: GainNode;
  private liveAmpInput!: GainNode;
  private preHpf!: BiquadFilterNode;
  private midBoost!: BiquadFilterNode;
  private preDriveGain!: GainNode;
  private tubeStage1!: WaveShaperNode;
  private interStageFilter!: BiquadFilterNode;
  private stage2Gain!: GainNode;
  private tubeStage2!: WaveShaperNode;
  private bassEq!: BiquadFilterNode;
  private midEq!: BiquadFilterNode;
  private trebleEq!: BiquadFilterNode;
  private presenceEq!: BiquadFilterNode;
  private cabConvolver!: ConvolverNode;
  private cabPostGain!: GainNode;

  // FX loop
  private dryFxGain!: GainNode;
  private delayNode!: DelayNode;
  private delayFeedback!: GainNode;
  private delayTone!: BiquadFilterNode;
  private delayWetGain!: GainNode;
  private reverbConvolver!: ConvolverNode;
  private reverbWetGain!: GainNode;

  // Output & Recording Tap
  private masterGain!: GainNode;
  private limiter!: DynamicsCompressorNode;
  private backingBus!: GainNode;
  private recordMixBus!: GainNode;
  private ampWetTap!: GainNode;

  // Synthesized electric guitar string cache
  private bufferCache = new Map<string, AudioBuffer>();
  private activeVoices: Array<{ stop: (when?: number) => void; midi: number }> = [];

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (!this.initialized) {
      this.buildRig(this.ctx);
      this.initialized = true;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildRig(ctx: AudioContext) {
    this.instrumentBus = ctx.createGain();
    this.instrumentBus.gain.value = 1.0;

    this.liveAmpInput = ctx.createGain();
    this.liveAmpInput.gain.value = 1.0;

    // 1. Pre-gain tightening (classic Tube Screamer style tight low-end before distortion)
    this.preHpf = ctx.createBiquadFilter();
    this.preHpf.type = 'highpass';
    this.preHpf.frequency.value = 95;
    this.preHpf.Q.value = 0.7;

    this.midBoost = ctx.createBiquadFilter();
    this.midBoost.type = 'peaking';
    this.midBoost.frequency.value = 820;
    this.midBoost.Q.value = 1.1;
    this.midBoost.gain.value = 3.5;

    // 2. Dual-stage tube preamp saturation
    this.preDriveGain = ctx.createGain();
    this.tubeStage1 = ctx.createWaveShaper();
    this.tubeStage1.oversample = '4x';

    this.interStageFilter = ctx.createBiquadFilter();
    this.interStageFilter.type = 'lowpass';
    this.interStageFilter.frequency.value = 5800;

    this.stage2Gain = ctx.createGain();
    this.tubeStage2 = ctx.createWaveShaper();
    this.tubeStage2.oversample = '4x';

    // 3. 3-Band Amp Tone Stack + Presence
    this.bassEq = ctx.createBiquadFilter();
    this.bassEq.type = 'lowshelf';
    this.bassEq.frequency.value = 135;

    this.midEq = ctx.createBiquadFilter();
    this.midEq.type = 'peaking';
    this.midEq.frequency.value = 740;
    this.midEq.Q.value = 1.05;

    this.trebleEq = ctx.createBiquadFilter();
    this.trebleEq.type = 'highshelf';
    this.trebleEq.frequency.value = 2900;

    this.presenceEq = ctx.createBiquadFilter();
    this.presenceEq.type = 'peaking';
    this.presenceEq.frequency.value = 4100;
    this.presenceEq.Q.value = 1.4;
    this.presenceEq.gain.value = 2.0;

    // 4. 4x12 Guitar Speaker Cabinet Convolution IR
    this.cabConvolver = ctx.createConvolver();
    this.cabConvolver.buffer = createCabinetIR(ctx);

    this.cabPostGain = ctx.createGain();
    this.cabPostGain.gain.value = 0.95;

    // 5. FX Loop: Analog Delay & Spring Reverb
    this.dryFxGain = ctx.createGain();
    this.dryFxGain.gain.value = 0.92;

    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.34;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;
    this.delayTone = ctx.createBiquadFilter();
    this.delayTone.type = 'lowpass';
    this.delayTone.frequency.value = 2400;
    this.delayWetGain = ctx.createGain();

    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = createReverbIR(ctx);
    this.reverbWetGain = ctx.createGain();

    // 6. Master Bus, Backing Track Bus & Recording Tap
    this.ampWetTap = ctx.createGain();
    this.ampWetTap.gain.value = 1.0;

    this.backingBus = ctx.createGain();
    this.backingBus.gain.value = 0.85;

    this.recordMixBus = ctx.createGain();
    this.recordMixBus.gain.value = 1.0;

    this.masterGain = ctx.createGain();
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 8;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.12;

    // Connect Amp Signal Chain
    this.instrumentBus.connect(this.preHpf);
    this.liveAmpInput.connect(this.preHpf);

    this.preHpf.connect(this.midBoost);
    this.midBoost.connect(this.preDriveGain);
    this.preDriveGain.connect(this.tubeStage1);
    this.tubeStage1.connect(this.interStageFilter);
    this.interStageFilter.connect(this.stage2Gain);
    this.stage2Gain.connect(this.tubeStage2);
    this.tubeStage2.connect(this.bassEq);
    this.bassEq.connect(this.midEq);
    this.midEq.connect(this.trebleEq);
    this.trebleEq.connect(this.presenceEq);
    this.presenceEq.connect(this.cabConvolver);
    this.cabConvolver.connect(this.cabPostGain);

    // Parallel FX loop
    this.cabPostGain.connect(this.dryFxGain);
    this.dryFxGain.connect(this.ampWetTap);

    // Delay path
    this.cabPostGain.connect(this.delayNode);
    this.delayNode.connect(this.delayTone);
    this.delayTone.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayTone.connect(this.delayWetGain);
    this.delayWetGain.connect(this.ampWetTap);

    // Reverb path
    this.cabPostGain.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbWetGain);
    this.reverbWetGain.connect(this.ampWetTap);

    // Merge Guitar Amp + Backing Bus into Record Mix Bus & Master Output
    this.ampWetTap.connect(this.masterGain);
    this.ampWetTap.connect(this.recordMixBus);
    this.backingBus.connect(this.recordMixBus);
    this.backingBus.connect(this.limiter);

    this.masterGain.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    this.applySettings(this.settings);
  }

  public getSettings(): AmpSettings {
    return { ...this.settings };
  }

  public getLiveAmpInputNode(): GainNode {
    this.getContext();
    return this.liveAmpInput;
  }

  public getBackingBusNode(): GainNode {
    this.getContext();
    return this.backingBus;
  }

  public getAmpWetTapNode(): GainNode {
    this.getContext();
    return this.ampWetTap;
  }

  public getRecordMixBusNode(): GainNode {
    this.getContext();
    return this.recordMixBus;
  }

  public applySettings(next: AmpSettings) {
    this.settings = { ...next };
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const gNorm = next.gain / 100;

    // Preset-specific voicing tweaks
    const isMetal = next.preset === 'metal-high-gain';
    const isClean = next.preset === 'clean-twin';

    this.preHpf.frequency.setTargetAtTime(isMetal ? 130 : isClean ? 65 : 95, now, 0.02);
    this.midBoost.gain.setTargetAtTime(isMetal ? 5.5 : isClean ? 0.5 : 3.2, now, 0.02);

    // Drive scaling & tube waveshaper curves
    const preDrive = isClean ? 0.65 + gNorm * 1.4 : isMetal ? 2.4 + gNorm * 8.5 : 1.1 + gNorm * 5.2;
    this.preDriveGain.gain.setTargetAtTime(preDrive, now, 0.02);

    const drive1 = isClean ? 1.2 + gNorm * 1.8 : isMetal ? 5.0 + gNorm * 11 : 2.2 + gNorm * 6.5;
    const drive2 = isClean ? 1.0 : isMetal ? 3.5 + gNorm * 8.5 : 1.4 + gNorm * 3.2;
    this.tubeStage1.curve = createTubeCurve(drive1, isMetal ? 0.08 : 0.14);
    this.tubeStage2.curve = createTubeCurve(drive2, isMetal ? -0.05 : 0.04);

    this.stage2Gain.gain.setTargetAtTime(isClean ? 0.85 : isMetal ? 1.65 : 1.1, now, 0.02);

    // Auto makeup gain so clean & high-gain have balanced perceived volume
    const makeup = isClean ? 1.35 : isMetal ? 0.58 : 0.78;
    this.cabPostGain.gain.setTargetAtTime(makeup, now, 0.02);

    // 3-Band EQ (-10 dB to +10 dB)
    const toDb = (val: number) => ((val - 50) / 50) * 9.5;
    this.bassEq.gain.setTargetAtTime(toDb(next.bass), now, 0.02);
    this.midEq.gain.setTargetAtTime(toDb(next.mid), now, 0.02);
    this.trebleEq.gain.setTargetAtTime(toDb(next.treble), now, 0.02);
    this.presenceEq.gain.setTargetAtTime(isMetal ? 3.5 : 1.5, now, 0.02);

    // FX Wetness
    this.reverbWetGain.gain.setTargetAtTime((next.reverb / 100) * 0.65, now, 0.02);
    this.delayWetGain.gain.setTargetAtTime((next.delay / 100) * 0.5, now, 0.02);

    // Master Volume
    this.masterGain.gain.setTargetAtTime((next.masterVolume / 100) * 0.92, now, 0.02);
  }

  public setPreset(presetId: AmpPresetId) {
    this.applySettings({ ...AMP_PRESETS[presetId].settings });
  }

  /**
   * Plays a realistic electric guitar note through the virtual amp & 4x12 cabinet rig.
   */
  public playNote(
    midi: number,
    options?: {
      velocity?: number;
      palmMute?: boolean;
      when?: number;
      duration?: number;
    }
  ) {
    const ctx = this.getContext();
    const velocity = options?.velocity ?? 0.9;
    const palmMute = options?.palmMute ?? false;
    const startTime = options?.when ?? ctx.currentTime;
    const pickup = this.settings.pickupPosition;

    const cacheKey = `${midi}-${pickup}-${palmMute ? 'pm' : 'open'}`;
    let buffer = this.bufferCache.get(cacheKey);
    if (!buffer) {
      buffer = synthesizeElectricStringBuffer(ctx, midi, pickup, palmMute);
      // Keep cache bounded
      if (this.bufferCache.size > 180) {
        const firstKey = this.bufferCache.keys().next().value;
        if (firstKey) this.bufferCache.delete(firstKey);
      }
      this.bufferCache.set(cacheKey, buffer);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    // Subtle organic pluck pitch-droop (real strings sharpen ~12 cents on initial attack then settle)
    const bendCents = palmMute ? 8 : 14 * velocity;
    src.detune.setValueAtTime(bendCents, startTime);
    src.detune.exponentialRampToValueAtTime(0.1, startTime + 0.065);

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0.001, startTime);
    noteGain.gain.linearRampToValueAtTime(velocity, startTime + 0.003);

    src.connect(noteGain);
    noteGain.connect(this.instrumentBus);
    src.start(startTime);

    if (options?.duration) {
      const stopAt = startTime + options.duration;
      noteGain.gain.setValueAtTime(velocity * 0.8, Math.max(startTime + 0.04, stopAt - 0.05));
      noteGain.gain.exponentialRampToValueAtTime(0.0008, stopAt + 0.04);
      src.stop(stopAt + 0.05);
    }

    const voice = {
      midi,
      stop: (when?: number) => {
        try {
          const t = when ?? ctx.currentTime;
          noteGain.gain.cancelScheduledValues(t);
          noteGain.gain.setTargetAtTime(0.0001, t, 0.015);
          src.stop(t + 0.08);
        } catch {
          // already stopped
        }
      },
    };
    this.activeVoices.push(voice);
    src.onended = () => {
      const idx = this.activeVoices.indexOf(voice);
      if (idx !== -1) this.activeVoices.splice(idx, 1);
    };
  }

  /**
   * Strums a chord (e.g., Power Chord or Blues 7th) with realistic pick stagger across strings.
   */
  public strumChord(midis: number[], options?: { palmMute?: boolean; staggerSec?: number; velocity?: number }) {
    const ctx = this.getContext();
    const now = ctx.currentTime;
    const stagger = options?.staggerSec ?? 0.018;
    midis.forEach((midi, i) => {
      this.playNote(midi, {
        when: now + i * stagger,
        palmMute: options?.palmMute,
        velocity: (options?.velocity ?? 0.85) * (1 - i * 0.05),
      });
    });
  }

  /**
   * Plays a clean reference tuning tone for tuning by ear.
   */
  public playTuningReference(midi: number) {
    this.playNote(midi, { velocity: 0.85, duration: 2.2 });
  }

  public stopAllNotes() {
    const voices = [...this.activeVoices];
    voices.forEach((v) => v.stop());
    this.activeVoices = [];
  }
}

export const guitarEngine = new GuitarAudioEngine();
