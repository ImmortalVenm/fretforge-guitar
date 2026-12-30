# FretForge Studio — Electric Guitar Trainer, Tuner, Metronome & USB Recorder

A Gibson/Zoundio-inspired electric guitar practice web app built with React, TypeScript, Vite, and the Web Audio API.

## Features

- **Realistic Electric Guitar & Virtual Tube Amp**: Extended Karplus-Strong physical string waveguide with Neck/Middle/Bridge pickup modeling, Palm Mute, dual-stage tube overdrive, 3-band EQ, synthesized 4×12 cabinet IR, tape delay, and spring reverb.
- **Blues, Metal & Essential Scales**: 12 scales across all 12 keys and 6 tunings (`E Standard`, `Drop D`, `Eb Standard`, `D Standard`, `Drop C`, `Open G`), CAGED box positions, playable scale demo, playable Blues & Metal riffs, and live mic/USB pitch highlighting.
- **Precision Chromatic Tuner**: YIN pitch detector supporting Drop C (65 Hz) up to 24th fret, string lock, and ear-reference tones.
- **Metronome & Backing Tracks**: Sample-accurate lookahead metronome (`40–240 BPM`, Tap Tempo, odd time signatures) + 12-Bar Blues Shuffle, Slow Minor Blues, Heavy Metal Double-Kick Chug, and Thrash Gallop grooves synced to your root key.
- **USB Guitar Interface & WAV Recording Studio**: Raw guitar input (`echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`), live virtual amp monitoring, oscilloscope waveform, peak/clip meter, and 16-bit uncompressed `.wav` export.

## Running on Another Computer

Make sure [Node.js](https://nodejs.org/) (v18+ recommended) is installed, then run:

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal (default `http://localhost:5173`).

> **Note:** When copying this folder to another computer or uploading to GitHub, you do **not** need to copy `node_modules/` or `dist/` — `npm install` will recreate them cleanly.

## Pushing to a New GitHub Repository

```bash
git init
git add .
git commit -m "Initial commit: FretForge Studio guitar app"
git branch -M main
git remote add origin https://github.com/<your-username>/fretforge-guitar.git
git push -u origin main
```
