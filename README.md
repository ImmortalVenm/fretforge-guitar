# FretForge Studio — Electric Guitar Trainer, Tuner, Metronome & USB Recorder

A Gibson/Zoundio-inspired electric guitar practice web app built with React, TypeScript, Vite, and the Web Audio API.

## Features

- **Real Electric Guitar & Virtual Tube Amp**: Recorded electric guitar notes (open and muted, two takes each) played through a modelled amp: pickup voicing, three tube stages, tone stack, power amp, 4×12 or 2×12 speaker cabinet, delay, and reverb.
- **Blues, Metal & Essential Scales**: 12 scales across all 12 keys and 6 tunings (`E Standard`, `Drop D`, `Eb Standard`, `D Standard`, `Drop C`, `Open G`), CAGED box positions, playable scale demo, playable Blues & Metal riffs, and live mic/USB pitch highlighting.
- **Precision Chromatic Tuner**: YIN pitch detector supporting Drop C (65 Hz) up to 24th fret, string lock, and ear-reference tones.
- **Metronome & Backing Tracks**: Sample-accurate lookahead metronome (`40–240 BPM`, Tap Tempo, odd time signatures) + 12-Bar Blues Shuffle, Slow Minor Blues, Heavy Metal Double-Kick Chug, and Thrash Gallop grooves synced to your root key.
- **USB Guitar Interface & WAV Recording Studio**: Raw guitar input (`echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`), live virtual amp monitoring, recording through the amp even with monitoring off, oscilloscope waveform, peak/clip meter, and 16-bit uncompressed `.wav` export.

## Try It Online

https://fretforge.immortalvenm.workers.dev

## Running on Your Computer

Install [Node.js](https://nodejs.org/) (LTS version). On Windows, double-click **Start FretForge.bat**. On anything else, run:

```bash
npm install
npm run dev
```

Then open the local URL printed in the terminal (default `http://localhost:5173`).

You do **not** need to copy `node_modules/` or `dist/` to another computer. `npm install` recreates them.

## Cloudflare

`wrangler.jsonc` describes the site for Cloudflare Workers. Build command: `npm run build`. Deploy command: `npx wrangler deploy`.

## Credits

Guitar recordings: *Black And Green Guitars* by [Karoryfer Samples](https://github.com/sfzinstruments/karoryfer.black-and-green-guitars), released as CC0 (public domain). See `public/samples/guitar/CREDITS.txt`.
