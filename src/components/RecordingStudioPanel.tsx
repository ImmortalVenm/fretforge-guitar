import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  Circle,
  Download,
  Headphones,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Square,
  Trash2,
  Waves,
} from 'lucide-react';
import {
  AudioInputDeviceInfo,
  inputAndRecorder,
  RecordedTake,
  RecordSourceMode,
} from '../audio/inputAndRecorder';
import { RhythmState } from '../audio/metronomeAndBacking';

interface RecordingStudioPanelProps {
  micActive: boolean;
  onToggleMic: () => void;
  devices: AudioInputDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onRefreshDevices: () => void;
  inputPeak: number;
  liveWaveform: Float32Array | null;
  micError: string | null;
  rhythmState: RhythmState;
  onToggleRhythm: () => void;
  isRecording: boolean;
  onRecordingStateChange: (recording: boolean) => void;
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const RecordingStudioPanel: React.FC<RecordingStudioPanelProps> = ({
  micActive,
  onToggleMic,
  devices,
  selectedDeviceId,
  onSelectDevice,
  onRefreshDevices,
  inputPeak,
  liveWaveform,
  micError,
  rhythmState,
  onToggleRhythm,
  isRecording,
  onRecordingStateChange,
}) => {
  const [inputGain, setInputGain] = useState(125); // 100 = 1.0x
  const [liveMonitor, setLiveMonitor] = useState(false);
  const [recordMode, setRecordMode] = useState<RecordSourceMode>('guitar-amp');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recError, setRecError] = useState<string | null>(null);
  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const takeCounterRef = useRef(1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync live monitoring state if mic stops
  useEffect(() => {
    if (!micActive && liveMonitor) {
      setLiveMonitor(false);
    }
  }, [micActive, liveMonitor]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec(inputAndRecorder.getRecordingElapsedSec());
    }, 100);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Draw live oscilloscope waveform on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Center studio grid line
    ctx.strokeStyle = 'rgba(240, 171, 60, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!micActive || !liveWaveform) return;

    ctx.strokeStyle = isRecording ? '#f87171' : '#f0ab3c';
    ctx.lineWidth = 2;
    ctx.beginPath();

    const step = Math.max(1, Math.floor(liveWaveform.length / w));
    for (let x = 0; x < w; x++) {
      const sample = liveWaveform[x * step] ?? 0;
      const y = h / 2 - sample * (h * 0.44);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }, [micActive, liveWaveform, isRecording]);

  const handleToggleMonitor = () => {
    const next = !liveMonitor;
    setLiveMonitor(next);
    inputAndRecorder.setLiveAmpMonitoring(next);
  };

  const handleGainChange = (val: number) => {
    setInputGain(val);
    inputAndRecorder.setInputGain(val / 100);
  };

  const handleToggleRecord = () => {
    setRecError(null);
    if (isRecording) {
      const take = inputAndRecorder.stopRecording(takeCounterRef.current);
      onRecordingStateChange(false);
      if (take) {
        takeCounterRef.current += 1;
        setTakes((prev) => [take, ...prev]);
        if (Math.max(...take.waveformPeaks) < 0.004) {
          setRecError(
            micActive
              ? 'That take is silent. Check that the right input is selected and that the signal level moves when you play.'
              : 'That take is silent. Connect your guitar or mic first, or play the on-screen fretboard while recording.'
          );
        }
      }
      return;
    }

    try {
      inputAndRecorder.startRecording(recordMode);
      onRecordingStateChange(true);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Unable to start recording.');
    }
  };

  const handleDeleteTake = (id: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.blobUrl);
      return prev.filter((t) => t.id !== id);
    });
  };

  const handleDownloadTake = (take: RecordedTake) => {
    const a = document.createElement('a');
    a.href = take.blobUrl;
    a.download = `${take.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const meterPercent = Math.min(100, Math.round(inputPeak * 140));
  const isClipping = inputPeak > 0.92;

  return (
    <div className="rhythm-grid">
      {/* Left: USB Interface Setup & Live Amp Monitoring */}
      <section className="studio-card" aria-label="USB Guitar Interface and Input Rig">
        <div className="studio-card-header">
          <div>
            <h2 className="section-heading">
              <Cable size={18} aria-hidden="true" />
              USB Guitar Interface &amp; Input
            </h2>
            <p className="section-sub">
              Raw guitar capture (Focusrite, Zound I/O, PreSonus, or mic) with browser voice-DSP disabled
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
                <Mic size={15} aria-hidden="true" /> Input Connected
              </>
            ) : (
              <>
                <MicOff size={15} aria-hidden="true" /> Connect USB / Mic
              </>
            )}
          </button>
        </div>

        {(micError || recError) && (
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
            {micError || recError}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
            <div className="control-label" style={{ flex: 1 }}>
              <label htmlFor="rec-device-select">Audio Input Device</label>
              <select
                id="rec-device-select"
                className="studio-select"
                value={selectedDeviceId}
                onChange={(e) => onSelectDevice(e.target.value)}
              >
                <option value="default">Default System Audio Input</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="btn" onClick={onRefreshDevices} aria-label="Refresh connected audio interfaces">
              <RefreshCw size={15} aria-hidden="true" />
              Scan
            </button>
          </div>

          {/* Input Gain & Peak Meter */}
          <div className="slider-group">
            <label className="slider-header" htmlFor="usb-input-gain">
              <span>Input Preamp Trim</span>
              <span className="slider-value">{inputGain}%</span>
            </label>
            <input
              id="usb-input-gain"
              type="range"
              min={20}
              max={250}
              value={inputGain}
              onChange={(e) => handleGainChange(Number(e.target.value))}
            />
          </div>

          <div>
            <div className="slider-header" style={{ marginBottom: '0.35rem' }}>
              <span>Input Signal Level</span>
              <span style={{ color: isClipping ? 'var(--danger)' : 'var(--emerald)' }}>
                {!micActive ? 'Disconnected' : isClipping ? 'CLIP! Lower interface gain' : `${meterPercent}%`}
              </span>
            </div>
            <div className="meter-bar-outer" aria-hidden="true">
              <div
                className="meter-bar-fill"
                style={{
                  width: `${micActive ? meterPercent : 0}%`,
                  background: isClipping
                    ? 'var(--danger)'
                    : meterPercent > 72
                      ? 'var(--gold)'
                      : 'var(--emerald)',
                }}
              />
            </div>
          </div>

          {/* Live Virtual Amp Monitoring */}
          <div
            style={{
              padding: '0.85rem',
              borderRadius: '12px',
              background: 'var(--bg-surface)',
              border: `1px solid ${liveMonitor ? 'var(--gold)' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Headphones size={16} style={{ color: 'var(--gold-bright)' }} aria-hidden="true" />
                  Live Virtual Amp Monitoring
                </strong>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                  Hear your real USB guitar through the Tube Amp &amp; 4×12 Cab above in real time
                </p>
              </div>
              <button
                type="button"
                className={`btn ${liveMonitor ? 'btn-active' : ''}`}
                aria-pressed={liveMonitor}
                disabled={!micActive}
                onClick={handleToggleMonitor}
              >
                {liveMonitor ? 'Monitor: ON' : 'Monitor: OFF'}
              </button>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: '0.74rem',
                color: 'var(--gold-bright)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <AlertTriangle size={13} aria-hidden="true" />
              Use headphones with a USB guitar interface to avoid speaker feedback.
            </p>
            {micActive && !liveMonitor && (
              <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                With Monitor off you won&apos;t hear your guitar through the amp, but recordings still include it.
              </p>
            )}
          </div>

          {/* Live Oscilloscope */}
          <div>
            <div className="slider-header" style={{ marginBottom: '0.35rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Waves size={14} aria-hidden="true" /> Live Input Waveform
              </span>
              <span className="slider-value">{micActive ? '48 kHz / Raw PCM' : 'Idle'}</span>
            </div>
            <canvas
              ref={canvasRef}
              width={560}
              height={110}
              className="waveform-canvas"
              aria-label="Live guitar audio waveform visualizer"
            />
          </div>
        </div>
      </section>

      {/* Right: WAV Recorder & Takes Library */}
      <section className="studio-card" aria-label="WAV Recording Deck and Saved Takes">
        <div className="studio-card-header">
          <div>
            <h2 className="section-heading">
              <Circle size={16} style={{ color: isRecording ? 'var(--danger)' : 'var(--gold)' }} aria-hidden="true" />
              Uncompressed WAV Recorder
            </h2>
            <p className="section-sub">Record your USB guitar, virtual amp tone, or full jam mix and export .WAV</p>
          </div>

          {isRecording && (
            <span
              className="status-pill active-rec"
              style={{ fontFamily: 'JetBrains Mono, monospace' }}
              aria-live="polite"
            >
              <span className="pulse-dot" aria-hidden="true" />
              REC {formatDuration(elapsedSec)}
            </span>
          )}
        </div>

        {/* Recording Source Mode */}
        <div style={{ marginBottom: '0.9rem' }}>
          <span className="control-label" style={{ marginBottom: '0.4rem' }}>
            Recording Signal Source
          </span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
            {(
              [
                { id: 'guitar-amp', label: 'Guitar + Amp', hint: 'Wet tube tone' },
                { id: 'guitar-di', label: 'Clean DI', hint: 'Raw USB guitar' },
                { id: 'full-mix', label: 'Full Jam Mix', hint: 'Guitar + Backing' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn ${recordMode === opt.id ? 'btn-active' : ''}`}
                aria-pressed={recordMode === opt.id}
                disabled={isRecording}
                onClick={() => setRecordMode(opt.id)}
                style={{ flexDirection: 'column', gap: '0.1rem', padding: '0.5rem 0.4rem', minHeight: '52px' }}
              >
                <span style={{ fontSize: '0.8rem' }}>{opt.label}</span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>{opt.hint}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Transport Controls */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`btn ${isRecording ? 'btn-danger' : 'btn-primary'}`}
            style={{ flex: 1, minHeight: '44px', fontSize: '0.92rem' }}
            onClick={handleToggleRecord}
          >
            {isRecording ? (
              <>
                <Square size={16} aria-hidden="true" /> Stop &amp; Save WAV Take
              </>
            ) : (
              <>
                <Circle size={16} fill="currentColor" aria-hidden="true" /> Start Recording
              </>
            )}
          </button>

          <button
            type="button"
            className={`btn ${rhythmState.isPlaying ? 'btn-active' : ''}`}
            style={{ minHeight: '44px' }}
            onClick={onToggleRhythm}
          >
            {rhythmState.isPlaying ? (
              <>
                <Square size={14} aria-hidden="true" /> Stop Groove
              </>
            ) : (
              <>
                <Play size={14} aria-hidden="true" /> Play Backing ({rhythmState.bpm} BPM)
              </>
            )}
          </button>
        </div>

        {/* Recorded Takes List */}
        <div>
          <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            Recorded Takes ({takes.length})
          </h3>

          {takes.length === 0 ? (
            <div
              style={{
                padding: '1.5rem 1rem',
                borderRadius: '12px',
                border: '1px dashed var(--border-strong)',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: '0.84rem',
              }}
            >
              No takes recorded yet. Hit <strong>Start Recording</strong> and play your USB guitar (or jam on the
              Fretboard / Backing Track) to capture a studio <code>.wav</code> file!
            </div>
          ) : (
            <ul className="takes-list">
              {takes.map((take) => (
                <li key={take.id} className="take-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{take.name}</strong>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {take.createdAt} · {formatDuration(take.durationSec)} · 16-bit WAV
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="btn btn-active"
                        style={{ minHeight: '30px', padding: '0.2rem 0.65rem', fontSize: '0.76rem' }}
                        onClick={() => handleDownloadTake(take)}
                      >
                        <Download size={13} aria-hidden="true" /> WAV
                      </button>
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Delete ${take.name}`}
                        style={{ minHeight: '30px', padding: '0.2rem 0.5rem' }}
                        onClick={() => handleDeleteTake(take.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Mini Waveform Bar Preview */}
                  <div className="mini-waveform" aria-hidden="true">
                    {take.waveformPeaks.map((p, i) => (
                      <span
                        key={i}
                        className="mini-bar"
                        style={{ height: `${Math.max(10, Math.round(p * 100))}%` }}
                      />
                    ))}
                  </div>

                  <audio controls src={take.blobUrl} style={{ width: '100%', height: '36px' }} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
