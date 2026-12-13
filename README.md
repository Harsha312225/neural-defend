# NEUROBEAT

**Follow the beat. Avoid the fake.**  
*Subtly powered by NeuroCall*

A 4-lane browser rhythm arcade game built with HTML, CSS, JavaScript, Canvas (`requestAnimationFrame`), and Web Audio API.

## Gameplay

- **Tap musical tiles** in sync with the track (`D`, `F`, `J`, `K`, `1–4`, or tap lanes directly on touch/mobile).
- **Avoid red `AI SCAM` tiles** — tapping one immediately triggers a glitch crash and ends the run.
- **Collect `NC SIGNAL` nodes** for bonus points and Signal Integrity recovery.
- **Modes & Difficulties:** Easy, Normal, Hard, Insane, Daily Song Challenge, and Endless Survival Mode.
- **Extras:** Song previews, interactive 120 BPM latency calibration, unlockable tile skins, achievement badges, local leaderboard, downloadable PNG score cards, and an optional NeuroCall demo-booking flow (`neurocall-demo.html`).

## Included Tracks (CC0-1.0)

- **NEON OVERDRIVE** — EDM (128 BPM)
- **CYBER HORIZON** — Synthwave (116 BPM)
- **PHANTOM DRIFT** — Phonk (136 BPM)
- **QUANTUM PULSE** — Electronic (140 BPM)

See [`audio/AUDIO_LICENSE.md`](audio/AUDIO_LICENSE.md) for license details.

## Running Locally

```bash
python3 -m http.server 8765
```

Then open `http://localhost:8765` in your browser.

## Verification

```bash
node scripts/verify-game.mjs
```
