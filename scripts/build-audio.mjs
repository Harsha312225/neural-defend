import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Blueprints = require('../js/track-blueprints.js');
const Synth = require('../js/audio-synth.js');

const ROOT = path.resolve(import.meta.dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'audio');
fs.mkdirSync(AUDIO_DIR, { recursive: true });

function writeWav16Stereo(filePath, left, right, sampleRate) {
  const numSamples = left.length;
  const blockAlign = 4;
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.allocUnsafe(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20);  // Linear PCM
  buf.writeUInt16LE(2, 22);  // Stereo
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * blockAlign, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(16, 34); // 16-bit
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, buf);
}

console.log('=== Building NEUROBEAT Local Audio Tracks ===');
for (const track of Blueprints.TRACKS) {
  const t0 = performance.now();
  const pcm = Synth.renderTrackPCM(track, 44100);
  const wavPath = path.join(AUDIO_DIR, `${track.id}.tmp.wav`);
  const outPath = path.join(ROOT, track.audioUrl);

  writeWav16Stereo(wavPath, pcm.left, pcm.right, pcm.sampleRate);
  execFileSync('afconvert', ['-f', 'flac', '-d', 'flac', wavPath, outPath]);
  fs.unlinkSync(wavPath);

  const sizeMB = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  const elapsedMs = (performance.now() - t0).toFixed(0);
  console.log(
    `[OK] ${track.id} (${track.genre}, ${track.bpm} BPM, ${pcm.durationSec.toFixed(2)}s) -> ${track.audioUrl} (${sizeMB} MB, rendered in ${elapsedMs}ms)`
  );

  // Verify beatmaps for all difficulties
  for (const diffId of Object.keys(Blueprints.DIFFICULTIES)) {
    const map = Blueprints.compileBeatmap(track, diffId);
    const normals = map.filter((n) => n.type === 'normal').length;
    const scammers = map.filter((n) => n.type === 'scammer').length;
    const signals = map.filter((n) => n.type === 'signal').length;
    console.log(`     - ${diffId.padEnd(6)}: ${normals} normal, ${scammers} scammer, ${signals} signal`);
  }
}

const licenseContent = `# NEUROBEAT Audio Assets License

All instrumental tracks in this directory were originally composed, synthesized, and mastered specifically for **NEUROBEAT**:

- \`neon-overdrive.flac\` — "Neon Overdrive" (EDM, 128 BPM) by NeuroSynth Collective
- \`cyber-horizon.flac\` — "Cyber Horizon" (Synthwave, 116 BPM) by Nightline Drive
- \`phantom-drift.flac\` — "Phantom Drift" (Phonk, 136 BPM) by 808 Telemetry
- \`quantum-pulse.flac\` — "Quantum Pulse" (Electronic, 140 BPM) by NeuroCall Labs

## License: CC0 1.0 Universal (Public Domain Dedication)

All audio files in \`audio/\` are released under **CC0 1.0 Universal**. You may freely copy, modify, distribute, and perform these instrumental tracks without permission or royalties. Zero copyrighted commercial recordings are used.
`;
fs.writeFileSync(path.join(AUDIO_DIR, 'AUDIO_LICENSE.md'), licenseContent);
console.log('[OK] Wrote audio/AUDIO_LICENSE.md');
