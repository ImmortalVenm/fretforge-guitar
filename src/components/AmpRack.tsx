import React, { useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { AmpTubes } from './AmpTubes';
import { Knob } from './Knob';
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

  // Tubes: Gain sets how hot they run, and the sound itself makes them flare
  const rackRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = rackRef.current;
    if (!el) return;
    const idle = 0.22 + (settings.gain / 100) * 0.4;
    el.style.setProperty('--glow', idle.toFixed(3));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let flare = 0;
    let shown = idle;
    const tick = () => {
      const level = Math.min(1, guitarEngine.getOutputLevel() * 2.2);
      flare += (level - flare) * (level > flare ? 0.25 : 0.04);
      const next = Math.min(1, idle + flare * 0.5);
      if (Math.abs(next - shown) > 0.004) {
        shown = next;
        el.style.setProperty('--glow', next.toFixed(3));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [settings.gain]);

  return (
    <section className="amp-rack" ref={rackRef} aria-label="Virtual tube amplifier and cabinet controls">
      <div className="amp-grille">
        <AmpTubes />
        <div className="amp-mesh" aria-hidden="true" />
        <div className="amp-badge">
          <strong>{AMP_PRESETS[settings.preset].label}</strong>
          <span>{AMP_PRESETS[settings.preset].subtitle.replace(' · ', ', ')}</span>
        </div>
        <span className="amp-lamp" aria-hidden="true" />
      </div>

      <div className="amp-face">
        <div className="amp-top-row">
          <div className="amp-presets" role="group" aria-label="Amplifier tone presets">
            {(Object.keys(AMP_PRESETS) as AmpPresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`btn amp-channel ${settings.preset === id ? 'btn-active' : ''}`}
                data-channel={id}
                aria-pressed={settings.preset === id}
                onClick={() => handleSelectPreset(id)}
              >
                {AMP_PRESETS[id].label}
              </button>
            ))}
          </div>

          <div className="amp-switches">
            <div role="group" aria-label="Guitar pickup selector" className="pickup-switch">
              {(['neck', 'middle', 'bridge'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  className={`btn ${settings.pickupPosition === pos ? 'btn-active' : ''}`}
                  aria-pressed={settings.pickupPosition === pos}
                  onClick={() => updateField('pickupPosition', pos)}
                >
                  {pos[0].toUpperCase() + pos.slice(1)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`btn ${palmMute ? 'btn-active' : ''}`}
              aria-pressed={palmMute}
              onClick={onTogglePalmMute}
            >
              Palm mute: {palmMute ? 'on' : 'off'}
            </button>
            <button type="button" className="btn btn-primary" onClick={handleTestStrum}>
              <Zap size={15} aria-hidden="true" />
              Test tone
            </button>
          </div>
        </div>

        {samples.state !== 'ready' && (
          <p role="status" className="amp-status">
            {samples.state === 'error'
              ? 'Some recorded guitar notes could not load, so those notes use a simpler backup sound. Reload the page to try again.'
              : `Loading the recorded guitar… ${Math.round((samples.loaded / samples.total) * 100)}%`}
          </p>
        )}

        <div className="amp-knobs">
          <Knob id="amp-gain" label="Gain" value={settings.gain} onChange={(v) => updateField('gain', v)} />
          <Knob id="amp-bass" label="Bass" value={settings.bass} onChange={(v) => updateField('bass', v)} />
          <Knob id="amp-mid" label="Mid" value={settings.mid} onChange={(v) => updateField('mid', v)} />
          <Knob id="amp-treble" label="Treble" value={settings.treble} onChange={(v) => updateField('treble', v)} />
          <Knob id="amp-reverb" label="Reverb" value={settings.reverb} onChange={(v) => updateField('reverb', v)} />
          <Knob id="amp-delay" label="Delay" value={settings.delay} onChange={(v) => updateField('delay', v)} />
          <Knob id="amp-master" label="Master" suffix="%" value={settings.masterVolume} onChange={(v) => updateField('masterVolume', v)} />
        </div>
      </div>
    </section>
  );
};
