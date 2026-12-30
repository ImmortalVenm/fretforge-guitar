import { guitarEngine } from './guitarEngine';
import { midiToFrequency } from '../theory/musicTheory';

export type BackingStyle = 'off' | 'blues-shuffle' | 'slow-blues' | 'metal-chug' | 'thrash-gallop';
export type Subdivision = 1 | 2 | 3 | 4;

export interface RhythmState {
  isPlaying: boolean;
  bpm: number;
  beatsPerBar: number;
  subdivision: Subdivision;
  metronomeEnabled: boolean;
  metronomeVolume: number; // 0..100
  backingStyle: BackingStyle;
  backingVolume: number; // 0..100
  rootPitchClass: number; // 0..11
}

export interface BeatEvent {
  beatIndex: number; // 0 .. beatsPerBar - 1
  subIndex: number; // 0 .. subdivision - 1
  barIndex: number; // 0 .. 11 (for 12-bar blues progress)
  chordLabel: string;
}

const TWELVE_BAR_OFFSETS = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7];
const TWELVE_BAR_ROMAN = ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'];

const METAL_FOUR_BAR_OFFSETS = [0, 0, 8, 10]; // i - i - bVI - bVII
const METAL_FOUR_BAR_ROMAN = ['i5', 'i5', 'bVI5', 'bVII5'];

class MetronomeAndBackingEngine {
  private state: RhythmState = {
    isPlaying: false,
    bpm: 96,
    beatsPerBar: 4,
    subdivision: 1,
    metronomeEnabled: true,
    metronomeVolume: 75,
    backingStyle: 'off',
    backingVolume: 75,
    rootPitchClass: 4, // E
  };

  private timerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0; // counts sub-steps
  private listeners = new Set<(ev: BeatEvent) => void>();
  private noiseBuffer: AudioBuffer | null = null;

  public getState(): RhythmState {
    return { ...this.state };
  }

  public subscribe(fn: (ev: BeatEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public updateState(partial: Partial<RhythmState>) {
    this.state = { ...this.state, ...partial };
  }

  public start() {
    if (this.state.isPlaying) return;
    const ctx = guitarEngine.getContext();
    this.state.isPlaying = true;
    this.currentStep = 0;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.timerId = window.setInterval(() => this.scheduler(), 25);
  }

  public stop() {
    this.state.isPlaying = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public toggle(): boolean {
    if (this.state.isPlaying) {
      this.stop();
    } else {
      this.start();
    }
    return this.state.isPlaying;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    return buf;
  }

  private scheduler() {
    const ctx = guitarEngine.getContext();
    const lookaheadSec = 0.11;

    while (this.nextStepTime < ctx.currentTime + lookaheadSec) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.advanceStep();
    }
  }

  private getEffectiveSubdivision(): number {
    // Backing tracks run on 12-step (triplets for blues) or 16-step (16ths for metal) grids internally
    if (this.state.backingStyle === 'blues-shuffle' || this.state.backingStyle === 'slow-blues') {
      return 3; // triplet shuffle grid
    }
    if (this.state.backingStyle === 'metal-chug' || this.state.backingStyle === 'thrash-gallop') {
      return 4; // 16th-note precision metal grid
    }
    return this.state.subdivision;
  }

  private advanceStep() {
    const sub = this.getEffectiveSubdivision();
    const secPerBeat = 60.0 / Math.max(30, Math.min(260, this.state.bpm));
    this.nextStepTime += secPerBeat / sub;
    this.currentStep++;
  }

  private scheduleStep(step: number, time: number) {
    const ctx = guitarEngine.getContext();
    const outBus = guitarEngine.getBackingBusNode();
    const sub = this.getEffectiveSubdivision();
    const stepsPerBar = this.state.beatsPerBar * sub;

    const stepInBar = step % stepsPerBar;
    const beatIndex = Math.floor(stepInBar / sub);
    const subIndex = stepInBar % sub;
    const totalBars = Math.floor(step / stepsPerBar);

    // 1. Schedule Metronome Click
    if (this.state.metronomeEnabled) {
      const clickVol = (this.state.metronomeVolume / 100) * 0.55;
      if (subIndex === 0) {
        this.playClick(ctx, outBus, time, beatIndex === 0 ? 1320 : 880, beatIndex === 0 ? clickVol * 1.25 : clickVol * 0.85);
      } else if (this.state.backingStyle === 'off' && this.state.subdivision > 1) {
        this.playClick(ctx, outBus, time, 620, clickVol * 0.45);
      }
    }

    // 2. Schedule Backing Track Groove
    const bVol = (this.state.backingVolume / 100) * 0.72;
    let chordLabel = '';
    let barIndex = totalBars % 12;

    if (this.state.backingStyle === 'blues-shuffle' || this.state.backingStyle === 'slow-blues') {
      barIndex = totalBars % 12;
      chordLabel = TWELVE_BAR_ROMAN[barIndex];
      const chordOffset = TWELVE_BAR_OFFSETS[barIndex];
      const rootMidi = 36 + ((this.state.rootPitchClass + chordOffset) % 12); // Bass range C2..B2
      const isSlow = this.state.backingStyle === 'slow-blues';

      // Swung triplet drums
      if (beatIndex === 0 && subIndex === 0) this.playKick(ctx, outBus, time, bVol * 0.95);
      if (beatIndex === 2 && subIndex === 0) this.playKick(ctx, outBus, time, bVol * 0.8);
      if (!isSlow && beatIndex === 2 && subIndex === 2) this.playKick(ctx, outBus, time, bVol * 0.55);

      if ((beatIndex === 1 || beatIndex === 3) && subIndex === 0) {
        this.playSnare(ctx, outBus, time, bVol * 0.72, false);
      }

      // Ride / Hi-hat shuffle pattern (1, &, 3 -> subIndex 0 & 2)
      if (subIndex === 0) {
        this.playHiHat(ctx, outBus, time, bVol * 0.32, false);
      } else if (subIndex === 2) {
        this.playHiHat(ctx, outBus, time, bVol * 0.24, false);
      }

      // Walking blues bassline
      const walkSteps = [0, 4, 7, 9];
      if (subIndex === 0) {
        const note = rootMidi + walkSteps[beatIndex % 4];
        this.playBassNote(ctx, outBus, time, note, (60 / this.state.bpm) * 0.85, bVol * 0.72, false);
      } else if (!isSlow && subIndex === 2 && beatIndex % 2 === 1) {
        const note = rootMidi + 7;
        this.playBassNote(ctx, outBus, time, note, (60 / this.state.bpm) * 0.3, bVol * 0.45, false);
      }
    } else if (this.state.backingStyle === 'metal-chug' || this.state.backingStyle === 'thrash-gallop') {
      barIndex = totalBars % 4;
      chordLabel = METAL_FOUR_BAR_ROMAN[barIndex];
      const chordOffset = METAL_FOUR_BAR_OFFSETS[barIndex];
      const rootMidi = 36 + ((this.state.rootPitchClass + chordOffset) % 12);
      const isGallop = this.state.backingStyle === 'thrash-gallop';

      // Heavy metal drums
      if (beatIndex === 0 && subIndex === 0) {
        this.playKick(ctx, outBus, time, bVol * 1.1);
        this.playHiHat(ctx, outBus, time, bVol * 0.5, true); // crash/open hat accent
      }
      if (isGallop) {
        // Gallop kick: 1 . e a (subIndex 0, 2, 3)
        if (subIndex === 0 || subIndex === 2 || subIndex === 3) {
          this.playKick(ctx, outBus, time, bVol * (subIndex === 0 ? 1.0 : 0.72));
          this.playBassNote(ctx, outBus, time, rootMidi, (60 / this.state.bpm) * 0.22, bVol * 0.8, true);
        }
      } else {
        // Heavy chug groove with double kick burst on beat 4
        if ((beatIndex === 0 || beatIndex === 2) && (subIndex === 0 || subIndex === 2)) {
          this.playKick(ctx, outBus, time, bVol * 1.0);
        }
        if (beatIndex === 3 && (subIndex === 2 || subIndex === 3)) {
          this.playKick(ctx, outBus, time, bVol * 0.85);
        }
        if (subIndex === 0 || subIndex === 2) {
          this.playBassNote(
            ctx,
            outBus,
            time,
            beatIndex === 3 && subIndex === 2 ? rootMidi + 1 : rootMidi, // subtle Phrygian tension turnaround
            (60 / this.state.bpm) * 0.38,
            bVol * 0.78,
            true
          );
        }
      }

      // Snare backbeat on 2 & 4
      if ((beatIndex === 1 || beatIndex === 3) && subIndex === 0) {
        this.playSnare(ctx, outBus, time, bVol * 0.95, true);
      }

      // Driving 8th hi-hat
      if (subIndex === 0 || subIndex === 2) {
        this.playHiHat(ctx, outBus, time, bVol * 0.35, beatIndex === 0 && subIndex === 0);
      }
    }

    // 3. Emit UI Beat Sync Event at exact audio time
    if (subIndex === 0) {
      const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
      const ev: BeatEvent = { beatIndex, subIndex, barIndex, chordLabel };
      window.setTimeout(() => {
        if (!this.state.isPlaying) return;
        this.listeners.forEach((fn) => fn(ev));
      }, delayMs);
    }
  }

  private playClick(ctx: AudioContext, dest: AudioNode, time: number, freq: number, gainAmt: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + 0.025);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainAmt, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.045);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private playKick(ctx: AudioContext, dest: AudioNode, time: number, gainAmt: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, time: number, gainAmt: number, punchyMetal: boolean) {
    // Noise snare wires
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = punchyMetal ? 1100 : 1600;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainAmt * 0.72, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + (punchyMetal ? 0.16 : 0.12));

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(dest);
    noise.start(time);
    noise.stop(time + 0.18);

    // Snare drum body
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(punchyMetal ? 210 : 185, time);
    osc.frequency.exponentialRampToValueAtTime(105, time + 0.07);
    oGain.gain.setValueAtTime(gainAmt * 0.55, time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    osc.connect(oGain);
    oGain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.12);
  }

  private playHiHat(ctx: AudioContext, dest: AudioNode, time: number, gainAmt: number, open: boolean) {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 8400;
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + (open ? 0.28 : 0.055));

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + (open ? 0.3 : 0.065));
  }

  private playBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    midi: number,
    duration: number,
    gainAmt: number,
    metalGrit: boolean
  ) {
    const osc = ctx.createOscillator();
    osc.type = metalGrit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(midiToFrequency(midi), time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(metalGrit ? 920 : 420, time);
    lp.frequency.exponentialRampToValueAtTime(metalGrit ? 260 : 180, time + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainAmt * (metalGrit ? 0.55 : 0.72), time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }
}

export const rhythmEngine = new MetronomeAndBackingEngine();
