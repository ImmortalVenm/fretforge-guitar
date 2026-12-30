import React, { useEffect, useState } from 'react';
import { Flame, Music, Sliders, Volume2, Zap } from 'lucide-react';
import { AMP_PRESETS, AmpSettings, guitarEngine } from '../audio/guitarEngine';
import { getSampleStatus, loadGuitarSamples, subscribeSampleStatus } from '../audio/guitarSamples';
import { AmpPresetId } from '../theory/musicTheory';

interface AmpRackProps {
  settings: AmpSettings;
  palmMute: boolean;
  onChangeSettings: (next: AmpSettings) => void;
  onTogglePalmMute: () => void;
  rootPitchClass: number;
}

export const AmpRack: React.FC<AmpRackProps> = ({
  settings,
  palmMute,
  onChangeSettings,
  onTogglePalmMute,
  rootPitchClass,
}) => {
  const [samples, setSamples] = useState(getSampleStatus);
  useEffect(() => {
    const unsubscribe = subscribeSampleStatus(setSamples);
    void loadGuitarSamples();
    return unsubscribe;
  }, []);

  const handleSelectPreset = (id: AmpPresetId) => {
    const next = { ...AMP_PRESETS[id].settings };
    guitarEngine.applySettings(next);
    onChangeSettings(next);
  };

  const updateField = <K extends keyof AmpSettings>(key: K, val: AmpSettings[K]) => {
    const next = { ...settings, [key]: val };
    guitarEngine.applySettings(next);
    onChangeSettings(next);
  };

  const handleTestStrum = () => {
    // Strum a power chord (for metal/rock) or dominant 7th blues chord in the current root key!
    const rootMidi = 40 + ((rootPitchClass - 4 + 12) % 12); // E2..Eb3 range
    if (settings.preset === 'metal-high-gain' || settings.preset === 'classic-rock') {
      guitarEngine.strumChord([rootMidi, rootMidi + 7, rootMidi + 12], {
        palmMute,
        staggerSec: 0.014,
        velocity: 0.95,
      });
    } else {
      // Soulful dominant 7th chord (R, 5, b7, 3)
      guitarEngine.strumChord([rootMidi, rootMidi + 7, rootMidi + 10, rootMidi + 16], {
        palmMute,
        staggerSec: 0.024,
        velocity: 0.85,
      });
    }
  };

  return (
    <section className="amp-rack" aria-label="Virtual Tube Amplifier and Cabinet Controls">
      <div className="amp-top-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 700,
              fontSize: '0.88rem',
              color: 'var(--gold-bright)',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            <Sliders size={16} aria-hidden="true" />
            Tube Amp &amp; 4×12 Cab
          </span>

          <div className="amp-presets" role="group" aria-label="Amplifier Tone Presets">
            {(Object.keys(AMP_PRESETS) as AmpPresetId[]).map((id) => {
              const p = AMP_PRESETS[id];
              const isSelected = settings.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`btn ${
                    isSelected
                      ? id === 'metal-high-gain'
                        ? 'btn-metal-active'
                        : id === 'clean-twin'
                          ? 'btn-blues-active'
                          : 'btn-active'
                      : ''
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectPreset(id)}
                  style={{ padding: '0.32rem 0.7rem', minHeight: '32px', fontSize: '0.78rem' }}
                >
                  {id === 'metal-high-gain' ? (
                    <Flame size={14} aria-hidden="true" />
                  ) : (
                    <Zap size={14} aria-hidden="true" />
                  )}
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div role="group" aria-label="Guitar Pickup Selector" style={{ display: 'inline-flex', gap: '0.25rem' }}>
            {(['neck', 'middle', 'bridge'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                className={`btn ${settings.pickupPosition === pos ? 'btn-active' : ''}`}
                aria-pressed={settings.pickupPosition === pos}
                onClick={() => updateField('pickupPosition', pos)}
                style={{ padding: '0.25rem 0.55rem', minHeight: '30px', fontSize: '0.74rem', textTransform: 'capitalize' }}
              >
                {pos}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn ${palmMute ? 'btn-metal-active' : ''}`}
            aria-pressed={palmMute}
            onClick={onTogglePalmMute}
            style={{ padding: '0.25rem 0.65rem', minHeight: '30px', fontSize: '0.76rem' }}
          >
            Palm Mute: {palmMute ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleTestStrum}
            style={{ padding: '0.25rem 0.75rem', minHeight: '30px', fontSize: '0.78rem' }}
          >
            <Music size={14} aria-hidden="true" />
            Test Tone
          </button>
        </div>
      </div>

      {samples.state !== 'ready' && (
        <p role="status" style={{ margin: '0 0 0.6rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {samples.state === 'error'
            ? 'Some recorded guitar notes could not load, so those notes use a simpler backup sound. Reload the page to try again.'
            : `Loading the recorded guitar… ${Math.round((samples.loaded / samples.total) * 100)}%`}
        </p>
      )}

      <div className="amp-knobs-grid">
        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-gain">
            <span>Gain / Drive</span>
            <span className="slider-value">{settings.gain}</span>
          </label>
          <input
            id="amp-gain"
            type="range"
            min={0}
            max={100}
            value={settings.gain}
            onChange={(e) => updateField('gain', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-bass">
            <span>Bass</span>
            <span className="slider-value">{settings.bass}</span>
          </label>
          <input
            id="amp-bass"
            type="range"
            min={0}
            max={100}
            value={settings.bass}
            onChange={(e) => updateField('bass', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-mid">
            <span>Mid</span>
            <span className="slider-value">{settings.mid}</span>
          </label>
          <input
            id="amp-mid"
            type="range"
            min={0}
            max={100}
            value={settings.mid}
            onChange={(e) => updateField('mid', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-treble">
            <span>Treble</span>
            <span className="slider-value">{settings.treble}</span>
          </label>
          <input
            id="amp-treble"
            type="range"
            min={0}
            max={100}
            value={settings.treble}
            onChange={(e) => updateField('treble', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-reverb">
            <span>Spring Reverb</span>
            <span className="slider-value">{settings.reverb}</span>
          </label>
          <input
            id="amp-reverb"
            type="range"
            min={0}
            max={100}
            value={settings.reverb}
            onChange={(e) => updateField('reverb', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-delay">
            <span>Tape Delay</span>
            <span className="slider-value">{settings.delay}</span>
          </label>
          <input
            id="amp-delay"
            type="range"
            min={0}
            max={100}
            value={settings.delay}
            onChange={(e) => updateField('delay', Number(e.target.value))}
          />
        </div>

        <div className="slider-group">
          <label className="slider-header" htmlFor="amp-master">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <Volume2 size={12} aria-hidden="true" /> Master
            </span>
            <span className="slider-value">{settings.masterVolume}%</span>
          </label>
          <input
            id="amp-master"
            type="range"
            min={0}
            max={100}
            value={settings.masterVolume}
            onChange={(e) => updateField('masterVolume', Number(e.target.value))}
          />
        </div>
      </div>
    </section>
  );
};
