export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export type NoteName = (typeof NOTE_NAMES)[number];

export interface TuningDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  /** MIDI numbers from String 6 (thickest/lowest) to String 1 (thinnest/highest) */
  midiNotes: [number, number, number, number, number, number];
  stringLabels: [string, string, string, string, string, string];
}

export const TUNINGS: TuningDefinition[] = [
  {
    id: 'standard',
    name: 'E Standard',
    shortLabel: 'E A D G B E',
    description: 'Classic electric & blues tuning',
    midiNotes: [40, 45, 50, 55, 59, 64],
    stringLabels: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  },
  {
    id: 'drop-d',
    name: 'Drop D',
    shortLabel: 'D A D G B E',
    description: 'One-finger power chords for rock & heavy metal',
    midiNotes: [38, 45, 50, 55, 59, 64],
    stringLabels: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  },
  {
    id: 'eb-standard',
    name: 'Eb Standard (Half-Step Down)',
    shortLabel: 'Eb Ab Db Gb Bb Eb',
    description: 'Stevie Ray Vaughan, Jimi Hendrix, Slash & Alice in Chains',
    midiNotes: [39, 44, 49, 54, 58, 63],
    stringLabels: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'],
  },
  {
    id: 'd-standard',
    name: 'D Standard (Full-Step Down)',
    shortLabel: 'D G C F A D',
    description: 'Heavy riffing, Gojira, Ghost, Death & thick blues bends',
    midiNotes: [38, 43, 48, 53, 57, 62],
    stringLabels: ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  },
  {
    id: 'drop-c',
    name: 'Drop C',
    shortLabel: 'C G C F A D',
    description: 'Modern metalcore, melodic death & crushing low chugs',
    midiNotes: [36, 43, 48, 53, 57, 62],
    stringLabels: ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  },
  {
    id: 'open-g',
    name: 'Open G (Blues)',
    shortLabel: 'D G D G B D',
    description: 'Delta blues, slide guitar & Keith Richards riffs',
    midiNotes: [38, 43, 50, 55, 59, 62],
    stringLabels: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'],
  },
];

export type ScaleCategory = 'blues' | 'metal' | 'essential';
export type AmpPresetId = 'blues-crunch' | 'metal-high-gain' | 'clean-twin' | 'classic-rock';

export interface ScaleDefinition {
  id: string;
  name: string;
  category: ScaleCategory;
  intervals: number[];
  intervalLabels: string[];
  /** Signature tension notes (e.g. blue note b5, or Phrygian b2) */
  characteristicIntervals: number[];
  mood: string;
  artists: string;
  recommendedPreset: AmpPresetId;
  recommendedBacking: 'blues-shuffle' | 'slow-blues' | 'metal-chug' | 'thrash-gallop';
  practiceTip: string;
  coachPrompt: string;
}

export const SCALES: ScaleDefinition[] = [
  {
    id: 'minor-blues',
    name: 'Minor Blues',
    category: 'blues',
    intervals: [0, 3, 5, 6, 7, 10],
    intervalLabels: ['R', 'b3', '4', 'b5', '5', 'b7'],
    characteristicIntervals: [6],
    mood: 'Gritty, soulful electric blues tension',
    artists: 'B.B. King, Stevie Ray Vaughan, Gary Moore, Jimi Hendrix',
    recommendedPreset: 'blues-crunch',
    recommendedBacking: 'blues-shuffle',
    practiceTip:
      'Use the b5 "blue note" as a quick passing note or slight half-step bend from the 4th—never linger too long unless building tension.',
    coachPrompt:
      'Welcome to the Minor Blues scale. Focus on bending the fourth up toward the flat five blue note and landing firmly on the root with warm vibrato.',
  },
  {
    id: 'major-blues',
    name: 'Major Blues',
    category: 'blues',
    intervals: [0, 2, 3, 4, 7, 9],
    intervalLabels: ['R', '2', 'b3', '3', '5', '6'],
    characteristicIntervals: [3, 4],
    mood: 'Upbeat, sweet southern & Chicago blues',
    artists: 'Allman Brothers, B.B. King, Eric Clapton, Freddie King',
    recommendedPreset: 'blues-crunch',
    recommendedBacking: 'blues-shuffle',
    practiceTip:
      'Hammer-on quickly from the b3 to the major 3rd—that snap between minor and major is the signature sound of classic Gibson electric blues.',
    coachPrompt:
      'Let us work on the Major Blues scale. Hammer briskly from the flat third into the natural third to capture that classic soulful bite.',
  },
  {
    id: 'minor-pentatonic',
    name: 'Minor Pentatonic',
    category: 'blues',
    intervals: [0, 3, 5, 7, 10],
    intervalLabels: ['R', 'b3', '4', '5', 'b7'],
    characteristicIntervals: [3, 10],
    mood: 'Essential rock, blues & hard-rock lead foundation',
    artists: 'Jimmy Page, Angus Young, Slash, Zakk Wylde',
    recommendedPreset: 'classic-rock',
    recommendedBacking: 'blues-shuffle',
    practiceTip:
      'Master Box 1 first with two notes per string. Practice alternate picking down-up cleanly, then add whole-step bends on the 4th and b7.',
    coachPrompt:
      'The Minor Pentatonic is the backbone of rock and blues guitar. Keep your picking alternating evenly down and up across all six strings.',
  },
  {
    id: 'mixolydian-blues',
    name: 'Mixolydian Blues Hybrid',
    category: 'blues',
    intervals: [0, 2, 3, 4, 5, 7, 9, 10],
    intervalLabels: ['R', '2', 'b3', '3', '4', '5', '6', 'b7'],
    characteristicIntervals: [4, 10],
    mood: 'Sophisticated dominant-7th blues-rock & jam band lead',
    artists: 'Robben Ford, Joe Bonamassa, Derek Trucks',
    recommendedPreset: 'blues-crunch',
    recommendedBacking: 'slow-blues',
    practiceTip:
      'Target the major 3rd and b7 over the I7 chord, then lean into the minor b3 when the progression shifts to the IV chord.',
    coachPrompt:
      'Mixolydian Blues blends major brightness with gritty minor phrasing. Target the natural third on the one chord for instant melodic lift.',
  },
  {
    id: 'natural-minor',
    name: 'Natural Minor (Aeolian)',
    category: 'metal',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    intervalLabels: ['R', '2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicIntervals: [8],
    mood: 'Epic, heroic heavy metal riffs & harmonized leads',
    artists: 'Iron Maiden, Metallica, Judas Priest, Avenged Sevenfold',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'metal-chug',
    practiceTip:
      'The b6 interval gives metal its dramatic gallop feel. Try palm-muting the open root string between fretted scale notes.',
    coachPrompt:
      'Natural Minor is the heart of classic heavy metal. Lock your palm muting to the metronome and accent the flat sixth for that heroic gallop.',
  },
  {
    id: 'phrygian',
    name: 'Phrygian Mode',
    category: 'metal',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    intervalLabels: ['R', 'b2', 'b3', '4', '5', 'b6', 'b7'],
    characteristicIntervals: [1],
    mood: 'Dark, aggressive thrash & sinister groove metal',
    artists: 'Metallica, Megadeth, Slayer, Lamb of God',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'thrash-gallop',
    practiceTip:
      'Hammer between the Root and the b2 (1st fret on the root string)—that half-step crunch is pure thrash metal venom.',
    coachPrompt:
      'Phrygian delivers instant thrash metal aggression. Lean hard into the half-step tension between the root and flat second with tight palm mutes.',
  },
  {
    id: 'phrygian-dominant',
    name: 'Phrygian Dominant',
    category: 'metal',
    intervals: [0, 1, 4, 5, 7, 8, 10],
    intervalLabels: ['R', 'b2', '3', '4', '5', 'b6', 'b7'],
    characteristicIntervals: [1, 4],
    mood: 'Exotic, scorching neoclassical & progressive metal',
    artists: 'Yngwie Malmsteen, Marty Friedman, Symphony X, Nile',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'metal-chug',
    practiceTip:
      'Highlight the wide 3-semitone leap between b2 and major 3rd—use strict alternate picking or legato slides for smooth speed.',
    coachPrompt:
      'Phrygian Dominant creates a dramatic neoclassical atmosphere. Emphasize the augmented second leap between the flat second and natural third.',
  },
  {
    id: 'harmonic-minor',
    name: 'Harmonic Minor',
    category: 'metal',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    intervalLabels: ['R', '2', 'b3', '4', '5', 'b6', '7'],
    characteristicIntervals: [8, 11],
    mood: 'Gothic, dramatic shred & sweeping arpeggios',
    artists: 'Yngwie Malmsteen, Randy Rhoads, Children of Bodom, Opeth',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'thrash-gallop',
    practiceTip:
      'That raised major 7th pulls hard back to the Root—finish ascending shred runs on the 7th -> Root for maximum neoclassical drama.',
    coachPrompt:
      'Harmonic Minor powers neoclassical metal shredding. Let the raised seventh resolve sharply into the root to maximize tension and release.',
  },
  {
    id: 'locrian',
    name: 'Locrian Mode',
    category: 'metal',
    intervals: [0, 1, 3, 5, 6, 8, 10],
    intervalLabels: ['R', 'b2', 'b3', '4', 'b5', 'b6', 'b7'],
    characteristicIntervals: [1, 6],
    mood: 'Unstable, tritone-heavy extreme & djent dissonance',
    artists: 'Meshuggah, Slipknot, Gojira, Death',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'metal-chug',
    practiceTip:
      'Combine the b2 and b5 tritone with heavy palm-muted chugs on the low string to build unsettling, crushing breakdown riffs.',
    coachPrompt:
      'Locrian stacks both the flat second and flat fifth tritone for maximum darkness. Anchor your riffs around tight low-string chugs.',
  },
  {
    id: 'diminished-hw',
    name: 'Half-Whole Diminished',
    category: 'metal',
    intervals: [0, 1, 3, 4, 6, 7, 9, 10],
    intervalLabels: ['R', 'b2', 'b3', '3', 'b5', '5', '6', 'b7'],
    characteristicIntervals: [1, 6],
    mood: 'Symmetrical shred runs & ominous metal transitions',
    artists: 'Randy Rhoads, John Petrucci, Marty Friedman',
    recommendedPreset: 'metal-high-gain',
    recommendedBacking: 'thrash-gallop',
    practiceTip:
      'Because this scale is symmetrical every 3 frets, any lick you learn can be shifted up or down by 3 frets for instant shred sequences!',
    coachPrompt:
      'Half-Whole Diminished repeats symmetrically every three frets. Learn one four-note motif and slide it up the neck in minor thirds.',
  },
  {
    id: 'dorian',
    name: 'Dorian Mode',
    category: 'essential',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    intervalLabels: ['R', '2', 'b3', '4', '5', '6', 'b7'],
    characteristicIntervals: [9],
    mood: 'Smooth, smoky minor groove (Carlos Santana & Pink Floyd)',
    artists: 'Carlos Santana, David Gilmour, Warren Haynes',
    recommendedPreset: 'clean-twin',
    recommendedBacking: 'slow-blues',
    practiceTip:
      'The natural 6th distinguishes Dorian from standard minor—land on it smoothly during sustaining phrases for a classy blues-fusion vibe.',
    coachPrompt:
      'Dorian lifts the minor mood with a bright natural sixth. Let your notes breathe with smooth vibrato and dynamic pick control.',
  },
  {
    id: 'major',
    name: 'Major (Ionian)',
    category: 'essential',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    intervalLabels: ['R', '2', '3', '4', '5', '6', '7'],
    characteristicIntervals: [4, 11],
    mood: 'Bright, melodic & foundational theory reference',
    artists: 'Eric Johnson, Steve Vai, John Mayer',
    recommendedPreset: 'clean-twin',
    recommendedBacking: 'blues-shuffle',
    practiceTip:
      'Learn where the Root, 3rd, and 5th sit across the fretboard—every other blues and metal scale is measured as alterations from Major.',
    coachPrompt:
      'The Major scale is your fretboard roadmap. Pay attention to where the root, third, and fifth align so you can visualize every interval.',
  },
];

export interface FretPositionBox {
  id: string;
  label: string;
  minFret: number;
  maxFret: number;
}

export function getFretPositionBoxes(rootPitchClass: number, lowStringMidi: number): FretPositionBox[] {
  const lowPc = ((lowStringMidi % 12) + 12) % 12;
  let rootFret = (rootPitchClass - lowPc + 12) % 12;
  if (rootFret === 0) rootFret = 0;

  // Build 5 ergonomic CAGED/box zones starting around the root fret
  const base = rootFret;
  const wrap = (f: number) => ((f % 12) + 12) % 12;
  const b1 = base;
  const b2 = wrap(base + 3);
  const b3 = wrap(base + 5);
  const b4 = wrap(base + 7);
  const b5 = wrap(base + 10);

  return [
    { id: 'all', label: 'Full Neck (0–15)', minFret: 0, maxFret: 15 },
    { id: 'pos-1', label: `Pos 1 (Fret ${b1}–${Math.min(15, b1 + 4)})`, minFret: b1, maxFret: Math.min(15, b1 + 4) },
    { id: 'pos-2', label: `Pos 2 (Fret ${b2}–${Math.min(15, b2 + 4)})`, minFret: b2, maxFret: Math.min(15, b2 + 4) },
    { id: 'pos-3', label: `Pos 3 (Fret ${b3}–${Math.min(15, b3 + 4)})`, minFret: b3, maxFret: Math.min(15, b3 + 4) },
    { id: 'pos-4', label: `Pos 4 (Fret ${b4}–${Math.min(15, b4 + 4)})`, minFret: b4, maxFret: Math.min(15, b4 + 4) },
    { id: 'pos-5', label: `Pos 5 (Fret ${b5}–${Math.min(15, b5 + 4)})`, minFret: b5, maxFret: Math.min(15, b5 + 4) },
  ];
}

export interface PracticeRiffNote {
  /** String index 0 = low E (6th string) .. 5 = high E (1st string) */
  stringIdx: number;
  /** Fret offset relative to the root fret on low string (clamped >= 0) */
  fret: number;
  durationBeats: number;
  palmMute?: boolean;
  accent?: boolean;
}

export interface PracticeRiff {
  id: string;
  name: string;
  style: 'blues' | 'metal';
  bpm: number;
  preset: AmpPresetId;
  description: string;
  /** Generates concrete notes adapted to current root & tuning */
  buildNotes: (rootPc: number, tuning: TuningDefinition) => PracticeRiffNote[];
}

export const PRACTICE_RIFFS: PracticeRiff[] = [
  {
    id: 'blues-box-lick',
    name: 'Classic Electric Blues Box Lick',
    style: 'blues',
    bpm: 92,
    preset: 'blues-crunch',
    description: 'Gritty Box-1 Minor Blues phrase hitting the b5 blue note and resolving to the Root.',
    buildNotes: (rootPc, tuning) => {
      const lowPc = tuning.midiNotes[0] % 12;
      let base = (rootPc - lowPc + 12) % 12;
      if (base < 3) base += 12;
      if (base > 10) base -= 12;
      const b = Math.max(0, base);
      return [
        { stringIdx: 3, fret: b + 2, durationBeats: 0.5 },
        { stringIdx: 3, fret: b + 3, durationBeats: 0.5, accent: true }, // blue note!
        { stringIdx: 3, fret: b + 2, durationBeats: 0.5 },
        { stringIdx: 3, fret: b, durationBeats: 0.5 },
        { stringIdx: 2, fret: b + 2, durationBeats: 0.75, accent: true },
        { stringIdx: 2, fret: b, durationBeats: 0.25 },
        { stringIdx: 3, fret: b, durationBeats: 0.5 },
        { stringIdx: 2, fret: b + 2, durationBeats: 1.5, accent: true },
      ];
    },
  },
  {
    id: 'blues-turnaround',
    name: '12-Bar Blues Chromatic Turnaround',
    style: 'blues',
    bpm: 88,
    preset: 'blues-crunch',
    description: 'Classic descending electric blues turnaround heard from B.B. King to SRV.',
    buildNotes: (rootPc, tuning) => {
      const lowPc = tuning.midiNotes[0] % 12;
      let base = (rootPc - lowPc + 12) % 12;
      const b = Math.min(10, Math.max(0, base));
      return [
        { stringIdx: 5, fret: b, durationBeats: 0.5, accent: true },
        { stringIdx: 3, fret: b + 4, durationBeats: 0.5 },
        { stringIdx: 5, fret: b, durationBeats: 0.5 },
        { stringIdx: 3, fret: b + 3, durationBeats: 0.5 },
        { stringIdx: 5, fret: b, durationBeats: 0.5 },
        { stringIdx: 3, fret: b + 2, durationBeats: 0.5 },
        { stringIdx: 3, fret: b + 1, durationBeats: 0.5, accent: true },
        { stringIdx: 2, fret: b + 2, durationBeats: 1.5, accent: true },
      ];
    },
  },
  {
    id: 'metal-phrygian-gallop',
    name: 'Phrygian Thrash Palm-Mute Gallop',
    style: 'metal',
    bpm: 138,
    preset: 'metal-high-gain',
    description: 'Tight palm-muted low-string chugs alternating with aggressive Phrygian b2 & b3 stabs.',
    buildNotes: (rootPc, tuning) => {
      const lowPc = tuning.midiNotes[0] % 12;
      const b = (rootPc - lowPc + 12) % 12;
      return [
        { stringIdx: 0, fret: b, durationBeats: 0.5, palmMute: true },
        { stringIdx: 0, fret: b, durationBeats: 0.25, palmMute: true },
        { stringIdx: 0, fret: b, durationBeats: 0.25, palmMute: true },
        { stringIdx: 0, fret: b + 1, durationBeats: 0.5, accent: true },
        { stringIdx: 0, fret: b, durationBeats: 0.25, palmMute: true },
        { stringIdx: 0, fret: b, durationBeats: 0.25, palmMute: true },
        { stringIdx: 0, fret: b + 3, durationBeats: 0.5, accent: true },
        { stringIdx: 0, fret: b + 1, durationBeats: 0.5, accent: true },
        { stringIdx: 0, fret: b, durationBeats: 1.0, palmMute: false, accent: true },
      ];
    },
  },
  {
    id: 'metal-harmonic-shred',
    name: 'Harmonic Minor Neoclassical Run',
    style: 'metal',
    bpm: 124,
    preset: 'metal-high-gain',
    description: 'Dramatic neoclassical climb highlighting the b6 -> major 7th -> Root tension.',
    buildNotes: (rootPc, tuning) => {
      const highPc = tuning.midiNotes[4] % 12;
      let b = (rootPc - highPc + 12) % 12;
      if (b > 7) b -= 12;
      b = Math.max(0, b);
      return [
        { stringIdx: 4, fret: b, durationBeats: 0.5, accent: true },
        { stringIdx: 4, fret: b + 2, durationBeats: 0.5 },
        { stringIdx: 4, fret: b + 3, durationBeats: 0.5 },
        { stringIdx: 4, fret: b + 5, durationBeats: 0.5 },
        { stringIdx: 5, fret: b + 2, durationBeats: 0.5 },
        { stringIdx: 5, fret: b + 3, durationBeats: 0.5, accent: true },
        { stringIdx: 5, fret: b + 6, durationBeats: 0.5, accent: true },
        { stringIdx: 5, fret: b + 7, durationBeats: 1.5, accent: true },
      ];
    },
  },
];

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi: number, useFlats = false): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(midi) / 12) - 1;
  const names = useFlats ? NOTE_NAMES_FLAT : NOTE_NAMES;
  return `${names[pc]}${octave}`;
}

export function getPitchClassName(pc: number): NoteName {
  return NOTE_NAMES[((pc % 12) + 12) % 12];
}

export function getScaleDegreeInfo(
  midi: number,
  rootPc: number,
  scale: ScaleDefinition
): { inScale: boolean; interval: number; label: string; isRoot: boolean; isCharacteristic: boolean } {
  const pc = ((midi % 12) + 12) % 12;
  const interval = (pc - rootPc + 12) % 12;
  const idx = scale.intervals.indexOf(interval);
  if (idx === -1) {
    return { inScale: false, interval, label: '', isRoot: false, isCharacteristic: false };
  }
  return {
    inScale: true,
    interval,
    label: scale.intervalLabels[idx],
    isRoot: interval === 0,
    isCharacteristic: scale.characteristicIntervals.includes(interval),
  };
}
