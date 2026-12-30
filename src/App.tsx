import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cable, Circle, Drum, Guitar, Mic, MicOff, Play, Radio, Square } from 'lucide-react';
import { AMP_PRESETS, AmpSettings } from './audio/guitarEngine';
import { BeatEvent, rhythmEngine, RhythmState } from './audio/metronomeAndBacking';
import { AudioInputDeviceInfo, inputAndRecorder } from './audio/inputAndRecorder';
import { PitchReading } from './audio/pitchDetector';
import { SCALES, ScaleDefinition, TUNINGS, TuningDefinition } from './theory/musicTheory';
import { AmpRack } from './components/AmpRack';
import { InteractiveFretboard } from './components/InteractiveFretboard';
import { TunerPanel } from './components/TunerPanel';
import { MetronomePanel } from './components/MetronomePanel';
import { RecordingStudioPanel } from './components/RecordingStudioPanel';

type StudioTab = 'fretboard' | 'tuner' | 'metronome' | 'studio';

const TABS: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'fretboard', label: 'Scales & Fretboard', icon: Guitar },
  { id: 'tuner', label: 'Tuner', icon: Radio },
  { id: 'metronome', label: 'Metronome & Jam', icon: Drum },
  { id: 'studio', label: 'USB Recording', icon: Cable },
];

export function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>('fretboard');

  // Shared musical state
  const [tuning, setTuning] = useState<TuningDefinition>(TUNINGS[0]);
  const [rootPitchClass, setRootPitchClass] = useState<number>(4); // E (classic electric guitar key)
  const [selectedScale, setSelectedScale] = useState<ScaleDefinition>(SCALES[0]); // Minor Blues
  const [ampSettings, setAmpSettings] = useState<AmpSettings>({ ...AMP_PRESETS['blues-crunch'].settings });
  const [palmMute, setPalmMute] = useState(false);

  // Metronome & Backing Track state
  const [rhythmState, setRhythmState] = useState<RhythmState>(() => rhythmEngine.getState());
  const [lastBeat, setLastBeat] = useState<BeatEvent | null>(null);

  // Live USB Interface / Mic & Pitch state
  const [micActive, setMicActive] = useState(false);
  const [devices, setDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [micError, setMicError] = useState<string | null>(null);
  const [livePitch, setLivePitch] = useState<PitchReading | null>(null);
  const [inputPeak, setInputPeak] = useState<number>(0);
  const [liveWaveform, setLiveWaveform] = useState<Float32Array | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const rafRef = useRef<number | null>(null);

  // Update document title on tab switch (Accessibility best practice)
  useEffect(() => {
    const tabName = TABS.find((t) => t.id === activeTab)?.label ?? 'Studio';
    document.title = `${tabName} | FretForge Electric Guitar Studio`;
  }, [activeTab]);

  // Subscribe to metronome / backing track beat events
  useEffect(() => {
    const unsub = rhythmEngine.subscribe((ev) => setLastBeat(ev));
    return () => {
      unsub();
      rhythmEngine.stop();
    };
  }, []);

  // Load initial audio input device list
  const refreshDevices = useCallback(async () => {
    try {
      const list = await inputAndRecorder.listInputDevices();
      setDevices(list);
    } catch {
      // Browser may block device listing before permission
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  // Real-time pitch detection & waveform polling when mic / USB interface is active
  useEffect(() => {
    if (!micActive) {
      setLivePitch(null);
      setInputPeak(0);
      setLiveWaveform(null);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    let lastUpdate = 0;
    const tick = (now: number) => {
      if (now - lastUpdate >= 35) {
        lastUpdate = now;
        const sample = inputAndRecorder.sampleLiveAudio(0.011);
        setLivePitch(sample.pitch);
        setInputPeak(sample.peak);
        setLiveWaveform(new Float32Array(sample.waveform));
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [micActive]);

  const handleToggleMic = useCallback(async () => {
    setMicError(null);
    if (micActive) {
      inputAndRecorder.stopInput();
      setMicActive(false);
      setIsRecording(false);
      return;
    }
    try {
      const list = await inputAndRecorder.startInput(selectedDeviceId);
      setDevices(list);
      setMicActive(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access microphone or USB audio interface. Check browser audio permissions.';
      setMicError(msg);
      setMicActive(false);
    }
  }, [micActive, selectedDeviceId]);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      setMicError(null);
      if (micActive) {
        try {
          const list = await inputAndRecorder.startInput(deviceId);
          setDevices(list);
        } catch (err) {
          setMicError(err instanceof Error ? err.message : 'Failed to switch audio input device.');
        }
      }
    },
    [micActive]
  );

  const handleUpdateRhythm = useCallback((partial: Partial<RhythmState>) => {
    rhythmEngine.updateState(partial);
    setRhythmState(rhythmEngine.getState());
  }, []);

  const handleToggleRhythm = useCallback(() => {
    rhythmEngine.toggle();
    setRhythmState(rhythmEngine.getState());
  }, []);

  const handleChangeRoot = useCallback((pc: number) => {
    setRootPitchClass(pc);
    rhythmEngine.updateState({ rootPitchClass: pc });
    setRhythmState(rhythmEngine.getState());
  }, []);

  // Keyboard arrow navigation for ARIA tablist
  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  return (
    <div className="app-shell">
      <a href="#main-workspace" className="skip-link visually-hidden">
        Skip to guitar workspace
      </a>

      <header className="app-header">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Guitar size={24} strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="brand-title">FretForge Studio</h1>
            <p className="brand-subtitle">Electric Guitar Scales · Tube Amp · Tuner · USB Recorder</p>
          </div>
        </div>

        <nav className="studio-nav" aria-label="Primary studio sections" role="tablist">
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                className="nav-tab"
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="header-status-group">
          <button
            type="button"
            className={`status-pill ${rhythmState.isPlaying ? 'btn-active' : ''}`}
            onClick={handleToggleRhythm}
            aria-pressed={rhythmState.isPlaying}
          >
            {rhythmState.isPlaying ? <Square size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{rhythmState.bpm} BPM</span>
          </button>

          <button
            type="button"
            className={`status-pill ${micActive ? 'active-mic' : ''}`}
            onClick={handleToggleMic}
            aria-pressed={micActive}
          >
            {micActive ? (
              <>
                <span className="pulse-dot" aria-hidden="true" />
                <Mic size={13} aria-hidden="true" />
                <span>USB / Mic Live</span>
              </>
            ) : (
              <>
                <MicOff size={13} aria-hidden="true" />
                <span>Input Off</span>
              </>
            )}
          </button>

          {isRecording && (
            <button
              type="button"
              className="status-pill active-rec"
              onClick={() => setActiveTab('studio')}
            >
              <Circle size={11} fill="currentColor" aria-hidden="true" />
              <span>Recording…</span>
            </button>
          )}
        </div>
      </header>

      {/* Always-accessible Tube Amp & 4x12 Cab Head */}
      <AmpRack
        settings={ampSettings}
        palmMute={palmMute}
        onChangeSettings={setAmpSettings}
        onTogglePalmMute={() => setPalmMute((p) => !p)}
        rootPitchClass={rootPitchClass}
      />

      <main id="main-workspace" tabIndex={-1}>
        {activeTab === 'fretboard' && (
          <div role="tabpanel" id="panel-fretboard" aria-labelledby="tab-fretboard">
            <InteractiveFretboard
              tuning={tuning}
              onChangeTuning={setTuning}
              rootPitchClass={rootPitchClass}
              onChangeRoot={handleChangeRoot}
              selectedScale={selectedScale}
              onChangeScale={setSelectedScale}
              palmMute={palmMute}
              bpm={rhythmState.bpm}
              onApplyAmpPreset={setAmpSettings}
              micActive={micActive}
              onToggleMic={handleToggleMic}
              livePitch={livePitch}
            />
          </div>
        )}

        {activeTab === 'tuner' && (
          <div role="tabpanel" id="panel-tuner" aria-labelledby="tab-tuner">
            <TunerPanel
              tuning={tuning}
              onChangeTuning={setTuning}
              micActive={micActive}
              onToggleMic={handleToggleMic}
              devices={devices}
              selectedDeviceId={selectedDeviceId}
              onSelectDevice={handleSelectDevice}
              livePitch={livePitch}
              micError={micError}
            />
          </div>
        )}

        {activeTab === 'metronome' && (
          <div role="tabpanel" id="panel-metronome" aria-labelledby="tab-metronome">
            <MetronomePanel
              rhythmState={rhythmState}
              lastBeat={lastBeat}
              onUpdateRhythm={handleUpdateRhythm}
              onTogglePlay={handleToggleRhythm}
              onChangeRoot={handleChangeRoot}
            />
          </div>
        )}

        {activeTab === 'studio' && (
          <div role="tabpanel" id="panel-studio" aria-labelledby="tab-studio">
            <RecordingStudioPanel
              micActive={micActive}
              onToggleMic={handleToggleMic}
              devices={devices}
              selectedDeviceId={selectedDeviceId}
              onSelectDevice={handleSelectDevice}
              onRefreshDevices={refreshDevices}
              inputPeak={inputPeak}
              liveWaveform={liveWaveform}
              micError={micError}
              rhythmState={rhythmState}
              onToggleRhythm={handleToggleRhythm}
              isRecording={isRecording}
              onRecordingStateChange={setIsRecording}
            />
          </div>
        )}
      </main>

      <footer className="app-footer">
        FretForge Studio · Extended Waveguide Electric Guitar + Dual-Stage Tube Amp + 4×12 Cabinet IR · Ready for USB
        Interfaces &amp; Future ElevenLabs AI Coach
      </footer>
    </div>
  );
}

export default App;
