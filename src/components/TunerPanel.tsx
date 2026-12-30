import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Mic, MicOff, Radio, Volume2 } from 'lucide-react';
import { midiToFrequency, TUNINGS, TuningDefinition } from '../theory/musicTheory';
import { PitchReading } from '../audio/pitchDetector';
import { guitarEngine } from '../audio/guitarEngine';
import { AudioInputDeviceInfo } from '../audio/inputAndRecorder';

interface TunerPanelProps {
  tuning: TuningDefinition;
  onChangeTuning: (tuning: TuningDefinition) => void;
  micActive: boolean;
  onToggleMic: () => void;
  devices: AudioInputDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  livePitch: PitchReading | null;
  micError: string | null;
}

export const TunerPanel: React.FC<TunerPanelProps> = ({
  tuning,
  onChangeTuning,
  micActive,
  onToggleMic,
  devices,
  selectedDeviceId,
  onSelectDevice,
  livePitch,
  micError,
}) => {
  const [lockedStringIdx, setLockedStringIdx] = useState<number | null>(null);

  // Determine nearest target string in the selected tuning
  const matchedString = useMemo(() => {
    if (!livePitch) return null;
    if (lockedStringIdx !== null) {
      const targetMidi = tuning.midiNotes[lockedStringIdx];
      const exactDiffCents = Math.round(1200 * Math.log2(livePitch.frequency / midiToFrequency(targetMidi)));
      return {
        index: lockedStringIdx,
        label: tuning.stringLabels[lockedStringIdx],
        targetFreq: midiToFrequency(targetMidi),
        centsFromTarget: exactDiffCents,
      };
    }

    let bestIdx = 0;
    let bestAbs = Infinity;
    let bestCents = 0;
    tuning.midiNotes.forEach((m, idx) => {
      const cents = Math.round(1200 * Math.log2(livePitch.frequency / midiToFrequency(m)));
      if (Math.abs(cents) < bestAbs) {
        bestAbs = Math.abs(cents);
        bestIdx = idx;
        bestCents = cents;
      }
    });

    return {
      index: bestIdx,
      label: tuning.stringLabels[bestIdx],
      targetFreq: midiToFrequency(tuning.midiNotes[bestIdx]),
      centsFromTarget: bestCents,
    };
  }, [livePitch, tuning, lockedStringIdx]);

  // Chromatic cents or locked string cents clamped to -50..+50 for meter display
  const activeCents = livePitch
    ? lockedStringIdx !== null && matchedString
      ? matchedString.centsFromTarget
      : livePitch.cents
    : 0;
  const clampedCents = Math.max(-50, Math.min(50, activeCents));
  const needlePercent = ((clampedCents + 50) / 100) * 100;
  const isInTune = Boolean(livePitch && Math.abs(activeCents) <= 5);

  const handlePlayStringRef = (idx: number) => {
    guitarEngine.playTuningReference(tuning.midiNotes[idx]);
  };

  return (
    <div className="tuner-grid">
      <section className="studio-card" aria-label="Chromatic Guitar Tuner">
        <div className="studio-card-header">
          <div>
            <h2 className="section-heading">
              <Radio size={18} aria-hidden="true" />
              Precision Chromatic Tuner
            </h2>
            <p className="section-sub">
              Auto-detects any note from Drop C (65 Hz) up to 24th fret · works with mic or USB guitar interface
            </p>
          </div>

          <button
            type="button"
            className={`btn ${micActive ? 'btn-emerald-active' : 'btn-primary'}`}
            aria-pressed={micActive}
            onClick={onToggleMic}
          >
            {micActive ? (
              <>
                <Mic size={15} aria-hidden="true" /> Stop Listening
              </>
            ) : (
              <>
                <MicOff size={15} aria-hidden="true" /> Start Tuner Mic / USB
              </>
            )}
          </button>
        </div>

        {micError && (
          <div
            role="alert"
            style={{
              padding: '0.65rem 0.9rem',
              marginBottom: '0.85rem',
              borderRadius: '10px',
              background: 'var(--danger-dim)',
              border: '1px solid var(--danger)',
              color: '#fecaca',
              fontSize: '0.84rem',
            }}
          >
            {micError}
          </div>
        )}

        <div className="tuner-dial-wrap">
          <div
            className={`tuner-big-note ${isInTune ? 'in-tune' : 'off-tune'}`}
            aria-live="polite"
          >
            {livePitch ? livePitch.fullNote : '--'}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '0.9rem',
              color: 'var(--text-secondary)',
            }}
          >
            <span>{livePitch ? `${livePitch.frequency.toFixed(1)} Hz` : 'A4 = 440.0 Hz'}</span>
            <span>·</span>
            <span style={{ color: isInTune ? 'var(--emerald)' : 'var(--gold-bright)', fontWeight: 700 }}>
              {livePitch ? `${activeCents > 0 ? '+' : ''}${activeCents} cents` : 'Ready'}
            </span>
          </div>

          {/* Cents Meter */}
          <div style={{ width: '100%', maxWidth: 440 }}>
            <div className="tuner-meter-track" aria-hidden="true">
              <div className="tuner-center-tick" />
              {livePitch && <div className="tuner-needle" style={{ left: `${needlePercent}%` }} />}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: '0.45rem',
                fontSize: '0.75rem',
                fontFamily: 'JetBrains Mono, monospace',
                color: 'var(--text-muted)',
              }}
            >
              <span>-50¢ Flat (♭)</span>
              <span>0¢ In Tune</span>
              <span>+50¢ Sharp (♯)</span>
            </div>
          </div>

          {/* Actionable Direction Prompt (never relies on color alone!) */}
          <div
            aria-live="polite"
            style={{
              minHeight: '34px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontWeight: 700,
              fontSize: '0.95rem',
              color: !livePitch
                ? 'var(--text-muted)'
                : isInTune
                  ? 'var(--emerald)'
                  : activeCents < 0
                    ? 'var(--blues-accent)'
                    : 'var(--metal-accent)',
            }}
          >
            {!micActive ? (
              <span>Click "Start Tuner Mic / USB" or tap any string peg below to tune by ear.</span>
            ) : !livePitch ? (
              <span>Pluck one open string cleanly and let it ring…</span>
            ) : isInTune ? (
              <>
                <CheckCircle2 size={18} aria-hidden="true" />
                In Tune! {matchedString ? `(Target: ${matchedString.label})` : ''}
              </>
            ) : activeCents < 0 ? (
              <>
                <ArrowUp size={18} aria-hidden="true" />
                Too Flat — Tighten tuning peg (Tune UP)
              </>
            ) : (
              <>
                <ArrowDown size={18} aria-hidden="true" />
                Too Sharp — Loosen tuning peg (Tune DOWN)
              </>
            )}
          </div>

          {/* String Pegs */}
          <div style={{ width: '100%', marginTop: '0.35rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.5rem',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>Tap a string to hear reference tone · Lock target string for guided tuning</span>
              {lockedStringIdx !== null && (
                <button
                  type="button"
                  className="btn"
                  style={{ minHeight: '26px', padding: '0.15rem 0.5rem', fontSize: '0.72rem' }}
                  onClick={() => setLockedStringIdx(null)}
                >
                  Auto-Detect Strings
                </button>
              )}
            </div>

            <div className="string-pegs-grid">
              {tuning.stringLabels.map((lbl, idx) => {
                const isMatched = Boolean(livePitch && matchedString?.index === idx);
                const isLocked = lockedStringIdx === idx;
                return (
                  <div key={`${tuning.id}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                    <button
                      type="button"
                      className={`peg-btn ${isMatched && isInTune ? 'peg-active' : ''}`}
                      style={isLocked ? { borderColor: 'var(--gold)', boxShadow: '0 0 0 1px var(--gold)' } : undefined}
                      onClick={() => handlePlayStringRef(idx)}
                    >
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>String {6 - idx}</span>
                      <strong style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '1.1rem' }}>{lbl}</strong>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          color: 'var(--gold-bright)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                        }}
                      >
                        <Volume2 size={11} aria-hidden="true" />
                        {midiToFrequency(tuning.midiNotes[idx]).toFixed(1)} Hz
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`btn ${isLocked ? 'btn-active' : ''}`}
                      aria-pressed={isLocked}
                      style={{ minHeight: '26px', padding: '0.15rem 0.35rem', fontSize: '0.7rem' }}
                      onClick={() => setLockedStringIdx(isLocked ? null : idx)}
                    >
                      {isLocked ? 'Locked' : 'Lock'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Alternate Tunings & Input Device */}
      <aside className="studio-card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }} aria-label="Tuning Presets and Audio Source">
        <div>
          <h2 className="section-heading">Alternate Tunings</h2>
          <p className="section-sub">Switching tuning updates both the Tuner and the Fretboard</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.75rem' }}>
            {TUNINGS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="scale-item-btn"
                aria-pressed={tuning.id === t.id}
                onClick={() => {
                  setLockedStringIdx(null);
                  onChangeTuning(t);
                }}
              >
                <div className="scale-item-top">
                  <span>{t.name}</span>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.74rem', color: 'var(--gold-bright)' }}>
                    {t.shortLabel}
                  </span>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.description}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="control-label">
          <label htmlFor="tuner-input-device">Audio Input Device (Mic / USB Interface)</label>
          <select
            id="tuner-input-device"
            className="studio-select"
            value={selectedDeviceId}
            onChange={(e) => onSelectDevice(e.target.value)}
          >
            <option value="default">System Default Microphone / Interface</option>
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      </aside>
    </div>
  );
};
