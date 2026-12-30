import { frequencyToMidi, NOTE_NAMES } from '../theory/musicTheory';

export interface PitchReading {
  frequency: number;
  midi: number;
  noteName: string;
  octave: number;
  fullNote: string;
  cents: number; // -50 .. +50
  rms: number;
  clarity: number; // 0 .. 1
}

/**
 * YIN-inspired difference-function pitch detector tuned specifically for electric & acoustic guitar
 * (supports Drop C / 7-string lows ~55 Hz up to 24th-fret highs ~1450 Hz).
 */
export function detectPitch(buffer: Float32Array, sampleRate: number, noiseGateRms = 0.012): PitchReading | null {
  const size = buffer.length;

  // 1. Compute RMS level to reject room noise / silence
  let rmsSum = 0;
  for (let i = 0; i < size; i++) {
    rmsSum += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(rmsSum / size);
  if (rms < noiseGateRms) return null;

  // Guitar frequency search window: 55 Hz (A1) to 1450 Hz (~F#6)
  const minLag = Math.max(2, Math.floor(sampleRate / 1450));
  const maxLag = Math.min(Math.floor(size / 2) - 1, Math.ceil(sampleRate / 55));

  if (maxLag <= minLag) return null;

  // 2. YIN squared difference function d(tau)
  const diff = new Float32Array(maxLag + 1);
  for (let tau = minLag; tau <= maxLag; tau++) {
    let sum = 0;
    const limit = size - maxLag;
    for (let i = 0; i < limit; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 3. Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // 4. Absolute threshold search (first dip below 0.16 avoids octave errors)
  const threshold = 0.16;
  let bestTau = -1;
  for (let tau = minLag; tau < maxLag; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 < maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback to global minimum if signal is slightly noisier (e.g. acoustic room mic)
  if (bestTau === -1) {
    let minVal = 0.34;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
  }

  if (bestTau === -1) return null;

  // 5. Parabolic interpolation around bestTau for sub-sample frequency precision
  let refinedTau = bestTau;
  if (bestTau > minLag && bestTau < maxLag) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (Math.abs(denom) > 1e-8) {
      refinedTau = bestTau + (s2 - s0) / (2 * denom);
    }
  }

  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency < 52 || frequency > 1500) return null;

  const exactMidi = frequencyToMidi(frequency);
  const nearestMidi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - nearestMidi) * 100);
  const pc = ((nearestMidi % 12) + 12) % 12;
  const octave = Math.floor(nearestMidi / 12) - 1;
  const noteName = NOTE_NAMES[pc];

  return {
    frequency,
    midi: nearestMidi,
    noteName,
    octave,
    fullNote: `${noteName}${octave}`,
    cents,
    rms,
    clarity: Math.max(0, Math.min(1, 1 - cmndf[bestTau])),
  };
}
