import React, { useRef } from 'react';
import { Disc3, Drum, Flame, Hand, Music2, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { BackingStyle, BeatEvent, RhythmState, Subdivision } from '../audio/metronomeAndBacking';
import { getPitchClassName, NOTE_NAMES } from '../theory/musicTheory';

interface MetronomePanelProps {
  rhythmState: RhythmState;
  lastBeat: BeatEvent | null;
  onUpdateRhythm: (partial: Partial<RhythmState>) => void;
  onTogglePlay: () => void;
  onChangeRoot: (pc: number) => void;
}

const BACKING_OPTIONS: Array<{
  id: BackingStyle;
  name: string;
  tag: string;
  suggestedBpm: number;
  description: string;
}> = [
  {
    id: 'off',
    name: 'Pure Metronome Only',
    tag: 'Click',
    suggestedBpm: 96,
    description: 'Clean studio woodblock click with customizable time signatures & subdivisions.',
  },
  {
    id: 'blues-shuffle',
    name: '12-Bar Electric Blues Shuffle',
    tag: 'Blues',
    suggestedBpm: 94,
    description: 'Swung triplet drums + walking I7–IV7–V7 bassline in your chosen Root key.',
  },
  {
    id: 'slow-blues',
    name: 'Slow Minor Blues Groove',
    tag: 'Blues',
    suggestedBpm: 68,
    description: 'Deep, spacious pocket for expressive bends, vibrato & Minor/Major Blues phrasing.',
  },
  {
    id: 'metal-chug',
    name: 'Heavy Metal Double-Kick Chug',
    tag: 'Metal',
    suggestedBpm: 126,
    description: 'Tight heavy drums & distorted bass groove (i5 → bVI5 → bVII5) for dark metal solos.',
  },
  {
    id: 'thrash-gallop',
    name: 'Thrash / Maiden Gallop Groove',
    tag: 'Metal',
    suggestedBpm: 146,
    description: 'High-energy 16th-note gallop kick & bass built for Phrygian & Harmonic Minor shredding.',
  },
];

const TIME_SIGNATURES = [
  { label: '4/4', beats: 4 },
  { label: '3/4', beats: 3 },
  { label: '6/8', beats: 6 },
  { label: '5/4', beats: 5 },
  { label: '7/8', beats: 7 },
];

const SUBDIVISIONS: Array<{ value: Subdivision; label: string }> = [
  { value: 1, label: 'Quarter (1)' },
  { value: 2, label: 'Eighth (1 &)' },
  { value: 3, label: 'Triplet (1-la-li)' },
  { value: 4, label: '16th (1-e-&-a)' },
];

export const MetronomePanel: React.FC<MetronomePanelProps> = ({
  rhythmState,
  lastBeat,
  onUpdateRhythm,
  onTogglePlay,
  onChangeRoot,
}) => {
  const tapTimesRef = useRef<number[]>([]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent.slice(-5);

    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) sum += recent[i] - recent[i - 1];
      const avgMs = sum / (recent.length - 1);
      const bpm = Math.max(40, Math.min(240, Math.round(60000 / avgMs)));
      onUpdateRhythm({ bpm });
    }
  };

  const adjustBpm = (delta: number) => {
    onUpdateRhythm({ bpm: Math.max(40, Math.min(240, rhythmState.bpm + delta)) });
  };

  return (
    <div className="rhythm-grid">
      {/* Left: Precision Metronome */}
      <section className="studio-card" aria-label="Precision Studio Metronome">
        <div className="studio-card-header">
          <div>
            <h2 className="section-heading">
              <Drum size={18} aria-hidden="true" />
              Precision Metronome
            </h2>
            <p className="section-sub">Sample-accurate Web Audio lookahead clock (zero tempo drift)</p>
          </div>

          <button
            type="button"
            className={`btn ${rhythmState.isPlaying ? 'btn-danger' : 'btn-primary'}`}
            onClick={onTogglePlay}
          >
            {rhythmState.isPlaying ? (
              <>
                <Square size={15} aria-hidden="true" /> Stop
              </>
            ) : (
              <>
                <Play size={15} aria-hidden="true" /> Start Clock
              </>
            )}
          </button>
        </div>

        {/* Visual Beat LEDs */}
        <div className="beat-leds" aria-hidden="true">
          {Array.from({ length: rhythmState.beatsPerBar }, (_, idx) => {
            const isActive = rhythmState.isPlaying && lastBeat?.beatIndex === idx;
            return (
              <div
                key={idx}
                className={`beat-led ${
                  isActive ? (idx === 0 ? 'led-accent-active' : 'led-active') : ''
                }`}
              >
                {idx + 1}
              </div>
            );
          })}
        </div>

        {/* BPM Big Readout + Steppers */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span className="bpm-readout">{rhythmState.bpm}</span>
            <span style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 700 }}>BPM</span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', justifyContent: 'center' }}>
            <button type="button" className="btn" onClick={() => adjustBpm(-5)}>
              -5
            </button>
            <button type="button" className="btn" onClick={() => adjustBpm(-1)}>
              -1
            </button>
            <button type="button" className="btn btn-active" onClick={handleTapTempo}>
              <Hand size={14} aria-hidden="true" /> Tap Tempo
            </button>
            <button type="button" className="btn" onClick={() => adjustBpm(1)}>
              +1
            </button>
            <button type="button" className="btn" onClick={() => adjustBpm(5)}>
              +5
            </button>
          </div>

          <div style={{ width: '100%', maxWidth: 420 }}>
            <label htmlFor="metro-bpm" className="visually-hidden">
              Tempo in beats per minute
            </label>
            <input
              id="metro-bpm"
              type="range"
              min={40}
              max={240}
              value={rhythmState.bpm}
              onChange={(e) => onUpdateRhythm({ bpm: Number(e.target.value) })}
            />
          </div>
        </div>

        {/* Time Signature & Subdivisions */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginTop: '1rem' }}>
          <div>
            <span className="control-label" style={{ marginBottom: '0.4rem' }}>
              Time Signature
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {TIME_SIGNATURES.map((ts) => (
                <button
                  key={ts.label}
                  type="button"
                  className={`btn ${rhythmState.beatsPerBar === ts.beats ? 'btn-active' : ''}`}
                  aria-pressed={rhythmState.beatsPerBar === ts.beats}
                  style={{ minHeight: '32px', padding: '0.25rem 0.6rem', fontSize: '0.8rem' }}
                  onClick={() => onUpdateRhythm({ beatsPerBar: ts.beats })}
                >
                  {ts.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="control-label" style={{ marginBottom: '0.4rem' }}>
              Subdivision (Click Mode)
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {SUBDIVISIONS.map((sub) => (
                <button
                  key={sub.value}
                  type="button"
                  className={`btn ${rhythmState.subdivision === sub.value ? 'btn-active' : ''}`}
                  aria-pressed={rhythmState.subdivision === sub.value}
                  style={{ minHeight: '32px', padding: '0.25rem 0.55rem', fontSize: '0.76rem' }}
                  onClick={() => onUpdateRhythm({ subdivision: sub.value })}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Click Mute & Volume */}
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '0.85rem',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={`btn ${rhythmState.metronomeEnabled ? 'btn-active' : ''}`}
            aria-pressed={rhythmState.metronomeEnabled}
            onClick={() => onUpdateRhythm({ metronomeEnabled: !rhythmState.metronomeEnabled })}
          >
            {rhythmState.metronomeEnabled ? (
              <>
                <Volume2 size={15} aria-hidden="true" /> Click ON
              </>
            ) : (
              <>
                <VolumeX size={15} aria-hidden="true" /> Click Muted
              </>
            )}
          </button>

          <div className="slider-group" style={{ flex: 1, minWidth: 160 }}>
            <label className="slider-header" htmlFor="click-vol">
              <span>Click Volume</span>
              <span className="slider-value">{rhythmState.metronomeVolume}%</span>
            </label>
            <input
              id="click-vol"
              type="range"
              min={0}
              max={100}
              value={rhythmState.metronomeVolume}
              onChange={(e) => onUpdateRhythm({ metronomeVolume: Number(e.target.value) })}
            />
          </div>
        </div>
      </section>

      {/* Right: Built-in Blues & Metal Backing Tracks */}
      <section className="studio-card" aria-label="Built-in Blues and Metal Jam Backing Tracks">
        <div className="studio-card-header">
          <div>
            <h2 className="section-heading">
              <Disc3 size={18} aria-hidden="true" />
              Blues &amp; Metal Jam Backing Tracks
            </h2>
            <p className="section-sub">
              Live synthesized drum + bass grooves locked to Key of{' '}
              <strong style={{ color: 'var(--gold-bright)' }}>{getPitchClassName(rhythmState.rootPitchClass)}</strong>
            </p>
          </div>

          {rhythmState.isPlaying && rhythmState.backingStyle !== 'off' && lastBeat?.chordLabel && (
            <div
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '999px',
                background: 'var(--gold-dim)',
                border: '1px solid var(--gold)',
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: 'var(--gold-bright)',
              }}
              aria-live="polite"
            >
              Bar {lastBeat.barIndex + 1} · {lastBeat.chordLabel}
            </div>
          )}
        </div>

        {/* Quick Key Selector */}
        <div style={{ marginBottom: '0.85rem' }}>
          <span className="control-label" style={{ marginBottom: '0.35rem' }}>
            Jam Key (Synced with Fretboard)
          </span>
          <div className="root-grid">
            {NOTE_NAMES.map((note, idx) => (
              <button
                key={note}
                type="button"
                className="root-btn"
                aria-pressed={rhythmState.rootPitchClass === idx}
                onClick={() => onChangeRoot(idx)}
              >
                {note}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {BACKING_OPTIONS.map((opt) => {
            const isSelected = rhythmState.backingStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="scale-item-btn"
                aria-pressed={isSelected}
                onClick={() => {
                  onUpdateRhythm({
                    backingStyle: opt.id,
                    bpm: opt.id === 'off' ? rhythmState.bpm : opt.suggestedBpm,
                    beatsPerBar: 4,
                  });
                }}
              >
                <div className="scale-item-top">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    {opt.tag === 'Metal' ? (
                      <Flame size={14} style={{ color: 'var(--metal-accent)' }} aria-hidden="true" />
                    ) : (
                      <Music2 size={14} style={{ color: 'var(--blues-accent)' }} aria-hidden="true" />
                    )}
                    {opt.name}
                  </span>
                  <span
                    className={`badge ${
                      opt.tag === 'Metal'
                        ? 'badge-metal'
                        : opt.tag === 'Blues'
                          ? 'badge-blues'
                          : 'badge-essential'
                    }`}
                  >
                    {opt.tag} · {opt.suggestedBpm} BPM
                  </span>
                </div>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{opt.description}</span>
              </button>
            );
          })}
        </div>

        <div className="slider-group" style={{ marginTop: '0.95rem' }}>
          <label className="slider-header" htmlFor="backing-vol">
            <span>Backing Track Level</span>
            <span className="slider-value">{rhythmState.backingVolume}%</span>
          </label>
          <input
            id="backing-vol"
            type="range"
            min={0}
            max={100}
            value={rhythmState.backingVolume}
            onChange={(e) => onUpdateRhythm({ backingVolume: Number(e.target.value) })}
          />
        </div>
      </section>
    </div>
  );
};
