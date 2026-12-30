import { guitarEngine } from './guitarEngine';
import { detectPitch, PitchReading } from './pitchDetector';

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
}

export type RecordSourceMode = 'guitar-amp' | 'guitar-di' | 'full-mix';

export interface RecordedTake {
  id: string;
  name: string;
  createdAt: string;
  durationSec: number;
  sourceMode: RecordSourceMode;
  blobUrl: string;
  blob: Blob;
  waveformPeaks: number[];
}

/**
 * Encodes stereo/mono Float32 PCM chunks into a standard 16-bit PCM WAV Blob.
 */
function encodeWavBlob(chunks: Float32Array[], sampleRate: number): { blob: Blob; durationSec: number; peaks: number[] } {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  // Downsample into 80 visual waveform bars for playback card UI
  const bars = 80;
  const blockSize = Math.max(1, Math.floor(totalSamples / bars));
  const peaks: number[] = [];
  for (let b = 0; b < bars; b++) {
    let maxVal = 0;
    const start = b * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    for (let i = start; i < end; i++) {
      const a = Math.abs(merged[i]);
      if (a > maxVal) maxVal = a;
    }
    peaks.push(Math.min(1, maxVal));
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = totalSamples * 2;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let samplePos = 44;
  for (let i = 0; i < totalSamples; i++) {
    const s = Math.max(-1, Math.min(1, merged[i]));
    view.setInt16(samplePos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    samplePos += 2;
  }

  return {
    blob: new Blob([buffer], { type: 'audio/wav' }),
    durationSec: totalSamples / sampleRate,
    peaks,
  };
}

class AudioInputAndRecorderManager {
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private inputGainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private monitorGateGain: GainNode | null = null;
  /** Feeds the record-only amp, so a take captures the live guitar even while Monitor is off */
  private recordGateGain: GainNode | null = null;

  private activeDeviceId: string = 'default';
  private inputGainVal = 1.25;
  private monitoringEnabled = false;
  private isRecording = false;
  private recordMode: RecordSourceMode = 'guitar-amp';

  // PCM capture node
  private captureProcessor: ScriptProcessorNode | null = null;
  private captureSilentSink: GainNode | null = null;
  private captureSourceNode: AudioNode | null = null;
  private recordedChunks: Float32Array[] = [];
  private recordStartMs = 0;

  private pitchBuffer = new Float32Array(4096);

  public isInputActive(): boolean {
    return Boolean(this.stream && this.analyserNode);
  }

  public isMonitoring(): boolean {
    return this.monitoringEnabled;
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public getRecordingElapsedSec(): number {
    if (!this.isRecording) return 0;
    return (performance.now() - this.recordStartMs) / 1000;
  }

  public async listInputDevices(): Promise<AudioInputDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Audio Input ${idx + 1} (Grant mic permission to see name)`,
      }));
  }

  /**
   * Connects microphone or USB guitar interface (Focusrite, Zound I/O, PreSonus, etc.)
   * with raw un-processed audio flags so guitar tone & sustain stay intact.
   */
  public async startInput(deviceId?: string): Promise<AudioInputDeviceInfo[]> {
    const ctx = guitarEngine.getContext();
    if (deviceId) this.activeDeviceId = deviceId;

    // Cleanly stop any prior stream first
    this.stopInput();

    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: this.activeDeviceId && this.activeDeviceId !== 'default' ? { exact: this.activeDeviceId } : undefined,
        // Critical for USB electric guitar interfaces: disable voice DSP!
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.stream = stream;

    this.sourceNode = ctx.createMediaStreamSource(stream);
    this.inputGainNode = ctx.createGain();
    this.inputGainNode.gain.value = this.inputGainVal;

    this.analyserNode = ctx.createAnalyser();
    this.analyserNode.fftSize = 4096;
    this.analyserNode.smoothingTimeConstant = 0.12;

    this.monitorGateGain = ctx.createGain();
    this.monitorGateGain.gain.value = this.monitoringEnabled ? 1.0 : 0.0;

    this.sourceNode.connect(this.inputGainNode);
    this.inputGainNode.connect(this.analyserNode);
    this.inputGainNode.connect(this.monitorGateGain);
    this.monitorGateGain.connect(guitarEngine.getLiveAmpInputNode());
    this.recordGateGain = ctx.createGain();
    this.recordGateGain.gain.value = 0;
    this.inputGainNode.connect(this.recordGateGain);

    return this.listInputDevices();
  }

  public stopInput() {
    if (this.isRecording) {
      this.cancelRecording();
    }
    try {
      this.sourceNode?.disconnect();
      this.inputGainNode?.disconnect();
      this.analyserNode?.disconnect();
      this.monitorGateGain?.disconnect();
      this.recordGateGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.sourceNode = null;
    this.inputGainNode = null;
    this.analyserNode = null;
    this.monitorGateGain = null;
    this.recordGateGain = null;
    this.monitoringEnabled = false;
  }

  public setInputGain(gain: number) {
    this.inputGainVal = gain;
    if (this.inputGainNode) {
      const ctx = guitarEngine.getContext();
      this.inputGainNode.gain.setTargetAtTime(gain, ctx.currentTime, 0.02);
    }
  }

  public setLiveAmpMonitoring(enabled: boolean) {
    this.monitoringEnabled = enabled;
    if (this.monitorGateGain) {
      const ctx = guitarEngine.getContext();
      this.monitorGateGain.gain.setTargetAtTime(enabled ? 1.0 : 0.0, ctx.currentTime, 0.02);
    }
    this.updateRecordGate();
  }

  /**
   * While an amp or full-mix take runs with Monitor off, the live guitar goes through a second amp that is heard
   * only by the recorder. With Monitor on it is already in the main amp, so this path stays closed.
   */
  private updateRecordGate() {
    if (!this.recordGateGain) return;
    const ctx = guitarEngine.getContext();
    const open = this.isRecording && this.recordMode !== 'guitar-di' && !this.monitoringEnabled;
    if (open) this.recordGateGain.connect(guitarEngine.openRecordOnlyAmp());
    this.recordGateGain.gain.setTargetAtTime(open ? 1.0 : 0.0, ctx.currentTime, 0.01);
  }

  private closeRecordPath() {
    try {
      this.recordGateGain?.disconnect();
    } catch {
      // already disconnected
    }
    if (this.recordGateGain) this.recordGateGain.gain.value = 0;
    guitarEngine.closeRecordOnlyAmp();
  }

  /**
   * Reads real-time pitch & input level for Tuner, Live Scale Practice, and Input Meter.
   */
  public sampleLiveAudio(noiseGate = 0.011): { pitch: PitchReading | null; rms: number; peak: number; waveform: Float32Array } {
    if (!this.analyserNode) {
      return { pitch: null, rms: 0, peak: 0, waveform: this.pitchBuffer };
    }
    const ctx = guitarEngine.getContext();
    this.analyserNode.getFloatTimeDomainData(this.pitchBuffer);

    let peak = 0;
    let rmsSum = 0;
    for (let i = 0; i < this.pitchBuffer.length; i++) {
      const v = this.pitchBuffer[i];
      const a = Math.abs(v);
      if (a > peak) peak = a;
      rmsSum += v * v;
    }
    const rms = Math.sqrt(rmsSum / this.pitchBuffer.length);
    const pitch = detectPitch(this.pitchBuffer, ctx.sampleRate, noiseGate);

    return { pitch, rms, peak, waveform: this.pitchBuffer };
  }

  /**
   * Starts uncompressed WAV recording from the selected signal tap:
   * - guitar-di: Raw clean USB interface / mic signal
   * - guitar-amp: Guitar routed through Virtual Tube Amp & 4x12 Cab (works for live guitar OR interactive fretboard!)
   * - full-mix: Guitar + Virtual Amp + Metronome / Backing Track Jam Mix
   */
  public startRecording(mode: RecordSourceMode): void {
    if (this.isRecording) return;
    const ctx = guitarEngine.getContext();
    this.recordMode = mode;
    this.recordedChunks = [];

    let tapNode: AudioNode;
    if (mode === 'guitar-di') {
      if (!this.inputGainNode) {
        throw new Error('Enable your USB Interface or Microphone input first to record a Clean DI take.');
      }
      tapNode = this.inputGainNode;
    } else if (mode === 'guitar-amp') {
      tapNode = guitarEngine.getAmpWetTapNode();
    } else {
      tapNode = guitarEngine.getRecordMixBusNode();
    }

    // ScriptProcessorNode provides broad zero-config PCM capture across Chrome/Firefox/Safari/Linux
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silentSink = ctx.createGain();
    silentSink.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (!this.isRecording) return;
      const inputData = ev.inputBuffer.getChannelData(0);
      this.recordedChunks.push(new Float32Array(inputData));
    };

    tapNode.connect(processor);
    processor.connect(silentSink);
    silentSink.connect(ctx.destination);

    this.captureSourceNode = tapNode;
    this.captureProcessor = processor;
    this.captureSilentSink = silentSink;
    this.isRecording = true;
    this.recordStartMs = performance.now();
    this.updateRecordGate();
  }

  public stopRecording(takeNumber: number): RecordedTake | null {
    if (!this.isRecording) return null;
    this.isRecording = false;
    const ctx = guitarEngine.getContext();

    try {
      this.captureSourceNode?.disconnect(this.captureProcessor!);
      this.captureProcessor?.disconnect();
      this.captureSilentSink?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    this.captureSourceNode = null;
    this.captureProcessor = null;
    this.captureSilentSink = null;
    this.closeRecordPath();

    if (this.recordedChunks.length === 0) return null;
    const { blob, durationSec, peaks } = encodeWavBlob(this.recordedChunks, ctx.sampleRate);
    this.recordedChunks = [];

    const modeLabel =
      this.recordMode === 'guitar-di' ? 'Clean DI' : this.recordMode === 'guitar-amp' ? 'Amp Tone' : 'Full Jam Mix';

    return {
      id: `take-${Date.now()}`,
      name: `Take #${takeNumber} · ${modeLabel}`,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      durationSec,
      sourceMode: this.recordMode,
      blobUrl: URL.createObjectURL(blob),
      blob,
      waveformPeaks: peaks,
    };
  }

  public cancelRecording() {
    this.isRecording = false;
    try {
      this.captureSourceNode?.disconnect(this.captureProcessor!);
      this.captureProcessor?.disconnect();
      this.captureSilentSink?.disconnect();
    } catch {
      // ignore
    }
    this.captureSourceNode = null;
    this.captureProcessor = null;
    this.captureSilentSink = null;
    this.closeRecordPath();
    this.recordedChunks = [];
  }
}

export const inputAndRecorder = new AudioInputAndRecorderManager();
