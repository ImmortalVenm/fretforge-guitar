import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Flame,
  Guitar,
  Lightbulb,
  Mic,
  MicOff,
  Play,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import {
  getFretPositionBoxes,
  getPitchClassName,
  getScaleDegreeInfo,
  midiToNoteName,
  NOTE_NAMES,
  PRACTICE_RIFFS,
  PracticeRiff,
  SCALES,
  ScaleCategory,
  ScaleDefinition,
  TUNINGS,
  TuningDefinition,
} from '../theory/musicTheory';
import { AMP_PRESETS, AmpSettings, guitarEngine } from '../audio/guitarEngine';
import { PitchReading } from '../audio/pitchDetector';

interface InteractiveFretboardProps {
  tuning: TuningDefinition;
  onChangeTuning: (tuning: TuningDefinition) => void;
  rootPitchClass: number;
  onChangeRoot: (pc: number) => void;
  selectedScale: ScaleDefinition;
  onChangeScale: (scale: ScaleDefinition) => void;
  palmMute: boolean;
  bpm: number;
  onApplyAmpPreset: (settings: AmpSettings) => void;
  micActive: boolean;
  onToggleMic: () => void;
  livePitch: PitchReading | null;
}

const SINGLE_INLAY_FRETS = new Set([3, 5, 7, 9, 15]);
const FRETS = Array.from({ length: 16 }, (_, i) => i);
const STRING_THICKNESS_PX = [3.6, 3.0, 2.4, 1.9, 1.4, 1.1]; // Low 6th to High 1st

export const InteractiveFretboard: React.FC<InteractiveFretboardProps> = ({
  tuning,
  onChangeTuning,
  rootPitchClass,
  onChangeRoot,
  selectedScale,
  onChangeScale,
  palmMute,
  bpm,
  onApplyAmpPreset,
  micActive,
  onToggleMic,
  livePitch,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | ScaleCategory>('metal');
  const [labelMode, setLabelMode] = useState<'interval' | 'note'>('interval');
  const [selectedBoxId, setSelectedBoxId] = useState<string>('all');
  const [playingCell, setPlayingCell] = useState<string | null>(null);
  const [isDemoPlaying, setIsDemoPlaying] = useState(false);
  const [activeRiffId, setActiveRiffId] = useState<string | null>(null);
  const [scaleHits, setScaleHits] = useState(0);
  const [lastLiveStatus, setLastLiveStatus] = useState<'idle' | 'in-scale' | 'out-of-scale'>('idle');

  // Last pluck on each string: which fret, and a counter that restarts the shake
  const [plucks, setPlucks] = useState<Record<number, { fret: number; n: number }>>({});
  const showPluck = (stringIdx: number, fret: number) => {
    setPlayingCell(`${stringIdx}-${fret}`);
    setPlucks((p) => ({ ...p, [stringIdx]: { fret, n: (p[stringIdx]?.n ?? 0) + 1 } }));
  };

  const demoTimersRef = useRef<number[]>([]);
  const lastCountedMidiRef = useRef<number | null>(null);

  const boxes = useMemo(
    () => getFretPositionBoxes(rootPitchClass, tuning.midiNotes[0]),
    [rootPitchClass, tuning]
  );

  const activeBox = useMemo(
    () => boxes.find((b) => b.id === selectedBoxId) ?? boxes[0],
    [boxes, selectedBoxId]
  );

  const filteredScales = useMemo(
    () => (categoryFilter === 'all' ? SCALES : SCALES.filter((s) => s.category === categoryFilter)),
    [categoryFilter]
  );

  // Track Gibson-App style real-time pitch matches when microphone/USB guitar is listening
  useEffect(() => {
    if (!micActive || !livePitch) {
      lastCountedMidiRef.current = null;
      return;
    }
    const deg = getScaleDegreeInfo(livePitch.midi, rootPitchClass, selectedScale);
    if (deg.inScale) {
      setLastLiveStatus('in-scale');
      if (lastCountedMidiRef.current !== livePitch.midi) {
        lastCountedMidiRef.current = livePitch.midi;
        setScaleHits((h) => h + 1);
      }
    } else {
      setLastLiveStatus('out-of-scale');
    }
  }, [micActive, livePitch, rootPitchClass, selectedScale]);

  const stopDemo = () => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
    setIsDemoPlaying(false);
    setActiveRiffId(null);
    setPlayingCell(null);
    guitarEngine.stopAllNotes();
  };

  useEffect(() => {
    return () => {
      demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const triggerFretNote = (stringIdx: number, fret: number, opts?: { palmMute?: boolean; duration?: number }) => {
    const midi = tuning.midiNotes[stringIdx] + fret;
    guitarEngine.playNote(midi, {
      palmMute: opts?.palmMute ?? palmMute,
      duration: opts?.duration,
      velocity: 0.92,
      string: stringIdx,
    });
    const key = `${stringIdx}-${fret}`;
    showPluck(stringIdx, fret);
    window.setTimeout(() => {
      setPlayingCell((cur) => (cur === key ? null : cur));
    }, 280);
  };

  const handlePlayScaleDemo = () => {
    if (isDemoPlaying) {
      stopDemo();
      return;
    }

    // Collect scale notes inside active position box (ascending across strings low -> high, then descending)
    const seq: Array<{ stringIdx: number; fret: number; midi: number }> = [];
    const seenMidi = new Set<number>();

    const minF = activeBox.id === 'all' ? 0 : activeBox.minFret;
    const maxF = activeBox.id === 'all' ? 5 : activeBox.maxFret;

    for (let s = 0; s < 6; s++) {
      for (let f = minF; f <= maxF; f++) {
        const midi = tuning.midiNotes[s] + f;
        const deg = getScaleDegreeInfo(midi, rootPitchClass, selectedScale);
        if (deg.inScale && !seenMidi.has(midi)) {
          seenMidi.add(midi);
          seq.push({ stringIdx: s, fret: f, midi });
        }
      }
    }

    if (seq.length === 0) return;

    const fullPath = [...seq, ...seq.slice(0, -1).reverse()];
    const stepMs = Math.max(150, Math.round((60000 / Math.max(60, bpm)) * 0.5)); // 8th notes at current BPM

    setIsDemoPlaying(true);
    setActiveRiffId(null);

    fullPath.forEach((note, idx) => {
      const tId = window.setTimeout(() => {
        guitarEngine.playNote(note.midi, {
          palmMute,
          duration: (stepMs / 1000) * 1.15,
          velocity: idx === 0 || idx === seq.length - 1 ? 0.98 : 0.85,
          string: note.stringIdx,
        });
        showPluck(note.stringIdx, note.fret);
      }, idx * stepMs);
      demoTimersRef.current.push(tId);
    });

    const endId = window.setTimeout(() => {
      setIsDemoPlaying(false);
      setPlayingCell(null);
    }, fullPath.length * stepMs + 250);
    demoTimersRef.current.push(endId);
  };

  const handlePlayRiff = (riff: PracticeRiff) => {
    if (activeRiffId === riff.id) {
      stopDemo();
      return;
    }
    stopDemo();

    // Auto-load matching amp tone so the Blues lick sounds crunchy & Metal riff sounds crushing!
    const presetSettings = { ...AMP_PRESETS[riff.preset].settings };
    guitarEngine.applySettings(presetSettings);
    onApplyAmpPreset(presetSettings);

    const notes = riff.buildNotes(rootPitchClass, tuning);
    const beatMs = 60000 / riff.bpm;

    setIsDemoPlaying(true);
    setActiveRiffId(riff.id);

    let cursorMs = 0;
    notes.forEach((n) => {
      const clampedFret = Math.max(0, Math.min(15, n.fret));
      const midi = tuning.midiNotes[n.stringIdx] + clampedFret;
      const durMs = n.durationBeats * beatMs;

      const tId = window.setTimeout(() => {
        guitarEngine.playNote(midi, {
          palmMute: n.palmMute ?? false,
          velocity: n.accent ? 0.98 : 0.82,
          string: n.stringIdx,
          duration: (durMs / 1000) * (n.palmMute ? 0.8 : 1.15),
        });
        showPluck(n.stringIdx, clampedFret);
      }, cursorMs);
      demoTimersRef.current.push(tId);
      cursorMs += durMs;
    });

    const endId = window.setTimeout(() => {
      setIsDemoPlaying(false);
      setActiveRiffId(null);
      setPlayingCell(null);
    }, cursorMs + 300);
    demoTimersRef.current.push(endId);
  };

  const handleSelectScale = (scale: ScaleDefinition) => {
    stopDemo();
    onChangeScale(scale);
    // Suggest matching amp tone automatically
    const presetSettings = { ...AMP_PRESETS[scale.recommendedPreset].settings };
    guitarEngine.applySettings(presetSettings);
    onApplyAmpPreset(presetSettings);
  };

  // Visual display order: String 1 (High E, idx 5) on TOP down to String 6 (Low E, idx 0) on BOTTOM (standard TAB/Gibson view)
  const displayStringIndices = [5, 4, 3, 2, 1, 0];

  return (
    <div className="practice-layout">
      {/* Left Sidebar: Key, Tuning & Scale Browser */}
      <aside className="studio-card scale-sidebar" aria-label="Scale and Key Controls">
        <div>
          <h2 className="section-heading">
            <Guitar size={18} aria-hidden="true" />
            Root Key &amp; Tuning
          </h2>
          <p className="section-sub">Pick a root note to shift all scale patterns &amp; jam tracks</p>

          <div
            className="root-grid"
            role="group"
            aria-label="Root Note Selector"
            style={{ marginTop: '0.65rem' }}
          >
            {NOTE_NAMES.map((note, idx) => (
              <button
                key={note}
                type="button"
                className="root-btn"
                aria-pressed={rootPitchClass === idx}
                onClick={() => onChangeRoot(idx)}
              >
                {note}
              </button>
            ))}
          </div>

          <div className="control-label" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="fretboard-tuning">Guitar Tuning</label>
            <select
              id="fretboard-tuning"
              className="studio-select"
              value={tuning.id}
              onChange={(e) => {
                const found = TUNINGS.find((t) => t.id === e.target.value);
                if (found) onChangeTuning(found);
              }}
            >
              {TUNINGS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.shortLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="category-pills" role="group" aria-label="Filter scales by style">
            {(['all', 'blues', 'metal', 'essential'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn ${
                  categoryFilter === cat
                    ? cat === 'blues'
                      ? 'btn-blues-active'
                      : cat === 'metal'
                        ? 'btn-metal-active'
                        : 'btn-active'
                    : ''
                }`}
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                style={{ padding: '0.3rem 0.2rem', fontSize: '0.73rem', textTransform: 'capitalize' }}
              >
                {cat}
              </button>
            ))}
          </div>

          <ul className="scale-list" style={{ marginTop: '0.6rem' }} aria-label="Available guitar scales">
            {filteredScales.map((scale) => (
              <li key={scale.id}>
                <button
                  type="button"
                  className="scale-item-btn"
                  aria-pressed={selectedScale.id === scale.id}
                  onClick={() => handleSelectScale(scale)}
                >
                  <div className="scale-item-top">
                    <span>{scale.name}</span>
                    <span className={`badge badge-${scale.category}`}>{scale.category}</span>
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {scale.intervalLabels.join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main Fretboard Workspace */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
        <section className="studio-card" aria-label="Interactive Guitar Fretboard">
          <div className="studio-card-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <h2 className="section-heading" style={{ fontSize: '1.25rem' }}>
                  {getPitchClassName(rootPitchClass)} {selectedScale.name}
                </h2>
                <span className={`badge badge-${selectedScale.category}`}>{selectedScale.category}</span>
              </div>
              <p className="section-sub">
                {selectedScale.mood} · Artists: {selectedScale.artists}
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              <label htmlFor="box-select" className="visually-hidden">
                Fretboard Position Box
              </label>
              <select
                id="box-select"
                className="studio-select"
                value={selectedBoxId}
                onChange={(e) => setSelectedBoxId(e.target.value)}
              >
                {boxes.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn"
                onClick={() => setLabelMode((m) => (m === 'interval' ? 'note' : 'interval'))}
              >
                Labels: {labelMode === 'interval' ? 'Intervals (R, b5)' : 'Note Names'}
              </button>

              <button
                type="button"
                className={`btn ${isDemoPlaying && !activeRiffId ? 'btn-danger' : 'btn-primary'}`}
                onClick={handlePlayScaleDemo}
              >
                {isDemoPlaying && !activeRiffId ? (
                  <>
                    <Square size={14} aria-hidden="true" /> Stop Scale
                  </>
                ) : (
                  <>
                    <Play size={14} aria-hidden="true" /> Play Scale ({bpm} BPM)
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Gibson-App Style Live Guitar Pitch Feedback Bar */}
          <div className="live-feedback-strip" style={{ marginBottom: '0.9rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn ${micActive ? 'btn-emerald-active' : ''}`}
                aria-pressed={micActive}
                onClick={onToggleMic}
              >
                {micActive ? (
                  <>
                    <Mic size={15} aria-hidden="true" /> Live Guitar Listening: ON
                  </>
                ) : (
                  <>
                    <MicOff size={15} aria-hidden="true" /> Enable Live Pitch Feedback
                  </>
                )}
              </button>

              <div aria-live="polite" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                {!micActive ? (
                  <span>Plug in your USB guitar interface or use your mic to highlight notes as you play!</span>
                ) : livePitch ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={15} aria-hidden="true" />
                    Detected:{' '}
                    <strong style={{ color: 'var(--text-primary)', fontFamily: 'JetBrains Mono, monospace' }}>
                      {livePitch.fullNote}
                    </strong>{' '}
                    ({livePitch.frequency.toFixed(1)} Hz) —{' '}
                    {lastLiveStatus === 'in-scale' ? (
                      <strong style={{ color: 'var(--emerald)' }}>✓ In Scale!</strong>
                    ) : (
                      <strong style={{ color: 'var(--metal-accent)' }}>✗ Outside Scale</strong>
                    )}
                  </span>
                ) : (
                  <span>Listening… pluck any string on your guitar to see it light up on the neck.</span>
                )}
              </div>
            </div>

            {micActive && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Scale Hits:</span>
                <strong
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    color: 'var(--emerald)',
                    fontSize: '0.95rem',
                  }}
                >
                  {scaleHits}
                </strong>
                {scaleHits > 0 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: '26px', padding: '0.15rem 0.5rem', fontSize: '0.72rem' }}
                    onClick={() => setScaleHits(0)}
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Interactive Rosewood Neck */}
          <div className="fretboard-scroll">
            <div className="fretboard-neck" role="group" aria-label="Six-string interactive guitar fretboard">
              {displayStringIndices.map((stringIdx, visualRowIdx) => {
                const openMidi = tuning.midiNotes[stringIdx];
                return (
                  <div
                    className="fret-row"
                    key={stringIdx}
                    style={{ '--string-thickness': `${STRING_THICKNESS_PX[stringIdx]}px` } as React.CSSProperties}
                  >
                    <span className="string-line" aria-hidden="true" />
                    {plucks[stringIdx] && (
                      <span
                        key={`pluck-${plucks[stringIdx].n}`}
                        className="string-shake"
                        style={{ gridColumn: `${plucks[stringIdx].fret + 2} / -1` }}
                        aria-hidden="true"
                      />
                    )}
                    <div className="string-label" aria-hidden="true">
                      {tuning.stringLabels[stringIdx]}
                    </div>
                    {FRETS.map((fret) => {
                      const midi = openMidi + fret;
                      const deg = getScaleDegreeInfo(midi, rootPitchClass, selectedScale);
                      const noteLabel = midiToNoteName(midi);
                      const cellKey = `${stringIdx}-${fret}`;
                      const isPlaying = playingCell === cellKey;
                      const isLiveMatch = Boolean(micActive && livePitch && livePitch.midi === midi);
                      const inBox = fret >= activeBox.minFret && fret <= activeBox.maxFret;

                      const showInlay =
                        (visualRowIdx === 2 && SINGLE_INLAY_FRETS.has(fret)) ||
                        ((visualRowIdx === 1 || visualRowIdx === 4) && fret === 12);

                      let dotClass = 'note-dot ';
                      if (isLiveMatch) {
                        dotClass += 'note-live-hit';
                      } else if (deg.isRoot) {
                        dotClass += 'note-root';
                      } else if (deg.isCharacteristic) {
                        dotClass += 'note-characteristic';
                      } else if (deg.inScale) {
                        dotClass += 'note-scale';
                      } else {
                        dotClass += 'note-ghost';
                      }
                      if (isPlaying) dotClass += ' note-playing';

                      const displayText = deg.inScale
                        ? labelMode === 'interval'
                          ? deg.label
                          : noteLabel.replace(/\d+$/, '')
                        : noteLabel.replace(/\d+$/, '');

                      return (
                        <button
                          key={fret}
                          type="button"
                          className={`fret-cell ${fret === 0 ? 'nut-cell' : ''} ${
                            !inBox && deg.inScale ? 'outside-box' : ''
                          } ${showInlay ? 'inlay-single' : ''}`}
                          aria-label={`String ${6 - stringIdx} (${tuning.stringLabels[stringIdx]}), Fret ${fret}, Note ${noteLabel}${
                            deg.inScale ? `, scale degree ${deg.label}` : ''
                          }`}
                          onClick={() => triggerFretNote(stringIdx, fret)}
                        >
                          <span className={dotClass}>{displayText}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              <div className="fret-numbers-row" aria-hidden="true">
                <span>Str</span>
                {FRETS.map((f) => (
                  <span
                    key={f}
                    className={SINGLE_INLAY_FRETS.has(f) || f === 12 ? 'fret-num-marked' : ''}
                  >
                    {f === 0 ? 'Open' : f}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Legend & Coaching Tip */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              marginTop: '0.85rem',
            }}
          >
            <div className="fretboard-legend">
              <span className="legend-item">
                <span className="legend-swatch note-dot note-root" style={{ minWidth: 16, height: 16 }} />
                Root (Square)
              </span>
              <span className="legend-item">
                <span className="legend-swatch note-dot note-characteristic" style={{ minWidth: 16, height: 16 }} />
                Signature Tension (Dashed · e.g. b5 / b2)
              </span>
              <span className="legend-item">
                <span className="legend-swatch note-dot note-scale" style={{ minWidth: 16, height: 16 }} />
                Scale Tone
              </span>
              <span className="legend-item">
                <span className="legend-swatch note-dot note-live-hit" style={{ minWidth: 16, height: 16 }} />
                Live Guitar Detected
              </span>
            </div>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              <Volume2 size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} aria-hidden="true" />
              Click any fret to hear real electric guitar tone
            </span>
          </div>

          <div
            style={{
              marginTop: '0.9rem',
              padding: '0.75rem 0.95rem',
              borderRadius: '10px',
              background: 'color-mix(in srgb, var(--heat) 8%, transparent)',
              border: '1px solid color-mix(in srgb, var(--heat) 25%, transparent)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.65rem',
              fontSize: '0.85rem',
            }}
          >
            <Lightbulb size={18} style={{ color: 'var(--gold-bright)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div>
              <strong style={{ color: 'var(--gold-bright)' }}>Technique Tip: </strong>
              <span style={{ color: 'var(--text-secondary)' }}>{selectedScale.practiceTip}</span>
            </div>
          </div>
        </section>

        {/* Interactive Blues & Metal Riffs / Licks Trainer */}
        <section className="studio-card" aria-label="Blues and Metal Practice Licks">
          <div className="studio-card-header" style={{ marginBottom: '0.7rem' }}>
            <div>
              <h2 className="section-heading">
                <Sparkles size={17} aria-hidden="true" />
                Playable Blues &amp; Metal Riffs (Key of {getPitchClassName(rootPitchClass)})
              </h2>
              <p className="section-sub">
                Hear each riff through the matching tube amp preset while watching the exact frets light up
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
            {PRACTICE_RIFFS.map((riff) => {
              const isPlayingThis = activeRiffId === riff.id;
              return (
                <div
                  key={riff.id}
                  style={{
                    background: 'var(--bg-surface)',
                    border: `1px solid ${isPlayingThis ? 'var(--gold)' : 'var(--border-subtle)'}`,
                    borderRadius: '12px',
                    padding: '0.85rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.6rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '0.9rem' }}>{riff.name}</strong>
                      <span className={`badge badge-${riff.style}`}>
                        {riff.style === 'metal' && <Flame size={10} aria-hidden="true" />}
                        {riff.style}
                      </span>
                    </div>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.79rem', color: 'var(--text-muted)' }}>
                      {riff.description}
                    </p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.74rem', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-secondary)' }}>
                      {riff.bpm} BPM
                    </span>
                    <button
                      type="button"
                      className={`btn ${isPlayingThis ? 'btn-danger' : 'btn-active'}`}
                      style={{ minHeight: '30px', padding: '0.25rem 0.7rem', fontSize: '0.78rem' }}
                      onClick={() => handlePlayRiff(riff)}
                    >
                      {isPlayingThis ? (
                        <>
                          <Square size={12} aria-hidden="true" /> Stop
                        </>
                      ) : (
                        <>
                          <Play size={12} aria-hidden="true" /> Play Riff
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
