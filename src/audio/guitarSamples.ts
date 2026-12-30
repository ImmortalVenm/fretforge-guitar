/**
 * Real electric guitar notes (Höfner Club, recorded straight from the pickups).
 * Source: "Black And Green Guitars" by Karoryfer Samples, released as CC0. See public/samples/guitar/CREDITS.txt.
 * Two takes of every second fret are stored, so a note is never shifted by more than one semitone
 * inside the recorded range (E2 to D6), and repeated notes do not sound identical.
 */
export type SampleStatus = { state: 'idle' | 'loading' | 'ready' | 'error'; loaded: number; total: number };
export interface GuitarSample {
  buffer: AudioBuffer;
  rootMidi: number;
  /** Seconds of encoder padding to skip, so the pick attack is immediate in every browser */
  offset: number;
}
type Kind = 'open' | 'mute';

const TAKES = 2;
const ROOTS: Record<Kind, number[]> = {
  open: Array.from({ length: 24 }, (_, i) => 40 + i * 2), // E2..D6
  mute: Array.from({ length: 17 }, (_, i) => 40 + i * 2), // E2..C5
};

const bank: Record<Kind, Map<number, GuitarSample[]>> = { open: new Map(), mute: new Map() };
const lastTake = new Map<string, number>();
const listeners = new Set<(s: SampleStatus) => void>();
let status: SampleStatus = { state: 'idle', loaded: 0, total: (ROOTS.open.length + ROOTS.mute.length) * TAKES };
let loading: Promise<void> | null = null;

function setStatus(next: Partial<SampleStatus>) {
  status = { ...status, ...next };
  listeners.forEach((fn) => fn(status));
}

export function getSampleStatus(): SampleStatus {
  return status;
}

export function subscribeSampleStatus(fn: (s: SampleStatus) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function findOnset(buffer: AudioBuffer): number {
  const d = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < peak * 0.06) i++;
  return Math.max(0, i / buffer.sampleRate - 0.002);
}

async function loadAll(): Promise<void> {
  setStatus({ state: 'loading', loaded: 0 });
  // An offline context can decode audio before the first click, when a live one is still blocked
  const decoder = new OfflineAudioContext(1, 1, 44100);
  let failed = 0;
  const jobs: Promise<void>[] = [];
  (Object.keys(ROOTS) as Kind[]).forEach((kind) => {
    ROOTS[kind].forEach((rootMidi) => {
      for (let take = 1; take <= TAKES; take++) {
        jobs.push(
          (async () => {
            try {
              const res = await fetch(new URL(`samples/guitar/${kind}-${rootMidi}-${take}.mp3`, document.baseURI));
              if (!res.ok) throw new Error(String(res.status));
              const buffer = await decoder.decodeAudioData(await res.arrayBuffer());
              const list = bank[kind].get(rootMidi) ?? [];
              list.push({ buffer, rootMidi, offset: findOnset(buffer) });
              bank[kind].set(rootMidi, list);
              setStatus({ loaded: status.loaded + 1 });
            } catch {
              failed++;
            }
          })()
        );
      }
    });
  });
  await Promise.all(jobs);
  setStatus({ state: failed ? 'error' : 'ready' });
}

export function loadGuitarSamples(): Promise<void> {
  loading ??= loadAll();
  return loading;
}

/** Nearest recorded note, alternating between takes. Null until something close enough has loaded. */
export function pickSample(midi: number, muted: boolean): GuitarSample | null {
  const kind: Kind = muted ? 'mute' : 'open';
  let root = -1;
  for (const r of bank[kind].keys()) {
    if (root < 0 || Math.abs(r - midi) < Math.abs(root - midi)) root = r;
  }
  const farthest = midi < 40 ? 4 : muted ? 16 : 3;
  if (root < 0 || Math.abs(root - midi) > farthest) return null;
  const takes = bank[kind].get(root)!;
  const key = `${kind}-${root}`;
  const next = ((lastTake.get(key) ?? -1) + 1) % takes.length;
  lastTake.set(key, next);
  return takes[next];
}
