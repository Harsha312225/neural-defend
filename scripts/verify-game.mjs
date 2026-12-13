import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

// Load browser globals cleanly in Node
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: (k) => storageMap.delete(k)
};

require('../js/track-blueprints.js');
require('../js/audio-synth.js');
require('../js/storage.js');
require('../js/qr-code.js');
require('../js/demo-page.js');
require('../js/game-engine.js');

const { Blueprints, Synth, Storage, QRCode, GameEngine } = globalThis.NeuroBeat;
const { validateDemoPayload } = globalThis.NeuroCallDemo;

console.log('=== 1. Verifying Tracks & Local FLAC Files ===');
assert.equal(Blueprints.TRACKS.length, 4, 'Must have 4 playable tracks');
const genres = new Set(Blueprints.TRACKS.map((t) => t.genre));
for (const reqGenre of ['EDM', 'Synthwave', 'Phonk', 'Electronic']) {
  assert.ok(genres.has(reqGenre), `Missing genre: ${reqGenre}`);
}

for (const track of Blueprints.TRACKS) {
  const audioPath = path.join(ROOT, track.audioUrl);
  assert.ok(fs.existsSync(audioPath), `Missing audio file: ${track.audioUrl}`);
  const st = fs.statSync(audioPath);
  assert.ok(st.size > 100000, `Audio file unexpectedly small: ${track.audioUrl}`);

  // Verify synthesis engine produces finite stereo PCM without clipping or NaN
  const pcm = Synth.renderTrackPCM(track, 22050);
  assert.equal(pcm.left.length, pcm.right.length);
  let maxPeak = 0;
  for (let i = 0; i < pcm.left.length; i += 32) {
    assert.ok(Number.isFinite(pcm.left[i]), 'NaN/Inf in left channel');
    assert.ok(Number.isFinite(pcm.right[i]), 'NaN/Inf in right channel');
    maxPeak = Math.max(maxPeak, Math.abs(pcm.left[i]), Math.abs(pcm.right[i]));
  }
  assert.ok(maxPeak > 0.3 && maxPeak <= 1.0, `Unexpected PCM peak ${maxPeak} for ${track.id}`);
  console.log(`  [PASS] ${track.id}: FLAC ${(st.size / 1e6).toFixed(2)} MB, synth peak ${maxPeak.toFixed(3)}`);
}

console.log('=== 2. Verifying Predefined Beatmaps & Fairness Constraints ===');
for (const track of Blueprints.TRACKS) {
  const stepSec = 60 / track.bpm / 4;
  const playableEnd = Blueprints.getPlayableEndSec(track);

  for (const diffId of Object.keys(Blueprints.DIFFICULTIES)) {
    const diff = Blueprints.DIFFICULTIES[diffId];
    const map = Blueprints.compileBeatmap(track, diffId);
    assert.ok(map.length >= 60, `Too few notes on ${track.id} ${diffId}`);

    const scammers = map.filter((t) => t.type === 'scammer');
    const normals = map.filter((t) => t.type === 'normal');
    assert.ok(scammers.length >= 8, `Too few scammer tiles on ${track.id} ${diffId}`);
    assert.ok(normals.length >= 80, `Too few normal tiles on ${track.id} ${diffId}`);

    // Verify beat sync (every tile aligns to an integer 16th step) and lane fairness
    for (let i = 0; i < map.length; i++) {
      const tile = map[i];
      assert.ok(tile.lane >= 0 && tile.lane <= 3, 'Lane out of bounds');
      assert.ok(tile.time >= 4 * stepSec * 4 - 0.001, 'Tile spawned before Bar 1');
      assert.ok(tile.time <= playableEnd, 'Tile spawned past track end');

      const exactStep = Math.round(tile.time / stepSec);
      assert.ok(Math.abs(tile.time - exactStep * stepSec) < 1e-6, 'Tile not locked to musical step grid');

      // Check same-lane gap vs later tiles
      for (let j = i + 1; j < map.length; j++) {
        const next = map[j];
        const dt = next.time - tile.time;
        if (dt > 0.6) break;
        if (next.lane === tile.lane) {
          assert.ok(dt >= diff.minLaneGap - 1e-6, `Lane gap violation (${dt}) on ${track.id} ${diffId}`);
          if (tile.type === 'scammer' || next.type === 'scammer') {
            assert.ok(dt >= 0.34 - 1e-6, `Scammer clearance violation (${dt}) on ${track.id} ${diffId}`);
          }
        }
      }
    }
  }
  console.log(`  [PASS] ${track.id}: all 4 difficulties beat-synced and collision-verified`);
}

console.log('=== 3. Verifying Gameplay Engine: Hit, Combo, Health, Scammer Elimination, Victory ===');
let mockSongTime = 0;
const mockAudio = {
  ensureContext() {},
  stopPreview() {},
  stopGameAudio() {},
  pauseGameAudio() {},
  async resumeGameAudio() {},
  async startGameAudio() { return 0; },
  async scheduleEndlessTrackAt() {},
  getRawSongTime: () => mockSongTime,
  getCalibratedSongTime: () => mockSongTime,
  getBassEnergy: () => 0.4,
  getSpectrumBars: (n) => new Array(n).fill(0.3),
  playTileHit() {},
  playSignalCollect() {},
  playMiss() {},
  triggerScammerCrash() { mockAudio._crashed = true; },
  _crashed: false
};

const mockCanvas = {
  width: 480,
  height: 760,
  parentElement: { getBoundingClientRect: () => ({ width: 480, height: 760 }) },
  getContext: () => ({
    setTransform() {}, translate() {}, scale() {}, save() {}, restore() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {},
    arc() {}, fill() {}, stroke() {}, fillText() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }),
  addEventListener() {},
  removeEventListener() {}
};

// Suppress requestAnimationFrame loop in headless test; we step update() manually
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

let runEndPayload = null;
const engine = new GameEngine(mockCanvas, mockAudio, {
  onRunEnd: (res) => { runEndPayload = res; }
});

const testTrack = Blueprints.TRACKS[0];
await engine.startRun({
  track: testTrack,
  difficultyId: 'normal',
  mode: 'standard',
  skin: Storage.getSkinById('cyber-pulse'),
  dailySeed: 0,
  showKeyHints: true
});

// Test hitting the first 12 normal/signal tiles accurately -> builds combo >= 10 -> 2x multiplier
const nonScamTiles = engine.tiles.filter((t) => t.type !== 'scammer');
for (let i = 0; i < 12; i++) {
  const target = nonScamTiles[i];
  mockSongTime = target.time + 0.01; // Within PERFECT window
  engine.handleKeyDown(target.lane);
  assert.equal(target.hit, true, `Tile ${i} should have been hit`);
}
assert.equal(engine.combo, 12, 'Combo should equal 12');
assert.equal(engine.getMultiplier(), 2, 'Multiplier at 12 combo should be 2x');
assert.ok(engine.score > 3000, 'Score should increase properly');

// Test missing a tile drops combo & reduces health
const missedTile = nonScamTiles[12];
mockSongTime = missedTile.time + 0.25;
engine.update(0.016);
assert.equal(missedTile.missed, true, 'Late normal tile should mark missed');
assert.equal(engine.combo, 0, 'Miss should reset combo');
assert.ok(engine.health < 100, 'Miss should decrease health');

// Test tapping a Scammer tile triggers instant freeze ('dying') -> audio crash -> scammer elimination!
const scamTile = engine.tiles.find((t) => t.type === 'scammer' && !t.dodged && t.time > mockSongTime);
assert.ok(scamTile, 'Should find upcoming scammer tile');
mockSongTime = scamTile.time;
engine.handleKeyDown(scamTile.lane);
assert.equal(engine.state, 'dying', 'Tapping scammer tile must immediately freeze into dying state');
assert.equal(mockAudio._crashed, true, 'Scammer tap must trigger audio crash');

// Advance freeze timer to complete elimination
for (let k = 0; k < 40; k++) {
  engine.update(0.02);
  if (runEndPayload) break;
}
assert.ok(runEndPayload, 'Run should end after scammer freeze animation');
assert.equal(runEndPayload.cleared, false);
assert.equal(runEndPayload.deathReason, 'scammer');
const scammerRunResult = runEndPayload;
console.log(`  [PASS] Gameplay hit/combo/miss/scammer elimination verified (score=${runEndPayload.score}, maxCombo=${runEndPayload.maxCombo})`);

// Test full-song survival victory + NeuroCall signal collection
runEndPayload = null;
mockSongTime = 0;
await engine.startRun({
  track: Blueprints.TRACKS[1],
  difficultyId: 'easy',
  mode: 'standard',
  skin: Storage.getSkinById('cyber-pulse'),
  dailySeed: 0,
  showKeyHints: true
});
for (const tile of engine.tiles) {
  mockSongTime = tile.time;
  if (tile.type !== 'scammer') {
    engine.handleKeyDown(tile.lane);
  }
  engine.update(0.016);
}
mockSongTime = Blueprints.getTrackDurationSec(Blueprints.TRACKS[1]);
engine.update(0.016);
assert.ok(runEndPayload && runEndPayload.cleared === true, 'Full survival should end with cleared=true');
assert.ok(runEndPayload.signalsCollected >= 1, 'Should collect NeuroCall signals');
assert.ok(runEndPayload.scammersDodged >= 8, 'Should dodge scammer tiles');
console.log(`  [PASS] Full-song victory verified (score=${runEndPayload.score}, signals=${runEndPayload.signalsCollected}, dodged=${runEndPayload.scammersDodged})`);

// Test Endless Mode Wave 2 scheduling & transition
runEndPayload = null;
mockSongTime = 0;
await engine.startRun({
  track: Blueprints.TRACKS[0],
  difficultyId: 'normal',
  mode: 'endless',
  skin: Storage.getSkinById('cyber-pulse'),
  dailySeed: 0,
  showKeyHints: true
});
const wave1End = Blueprints.getPlayableEndSec(Blueprints.TRACKS[0]);
// Hit notes while stepping into wave 2 so health stays alive
for (const tile of engine.tiles.slice()) {
  if (tile.time > wave1End + 2) break;
  mockSongTime = tile.time;
  if (tile.type !== 'scammer') engine.handleKeyDown(tile.lane);
  engine.update(0.016);
}
mockSongTime = wave1End + 0.5;
engine.update(0.016);
assert.equal(engine.wave, 2, 'Endless mode should smoothly transition to Wave 2');
assert.equal(engine.track.id, Blueprints.TRACKS[1].id, 'Endless Wave 2 should rotate to track 2');
console.log(`  [PASS] Endless Mode Wave 2 transition verified (wave=${engine.wave}, track=${engine.track.title})`);

// Test Health depletion game-over
runEndPayload = null;
mockSongTime = 0;
await engine.startRun({
  track: Blueprints.TRACKS[0],
  difficultyId: 'insane',
  mode: 'standard',
  skin: Storage.getSkinById('cyber-pulse'),
  dailySeed: 0,
  showKeyHints: true
});
for (let step = 0; step < 300; step++) {
  mockSongTime += 0.25;
  engine.update(0.016);
  if (runEndPayload) break;
}
assert.ok(runEndPayload && runEndPayload.deathReason === 'health', 'Missing too many notes should drop health to 0');
console.log('  [PASS] Health depletion failure verified');

console.log('=== 4. Verifying Storage, Daily Challenge, Unlocks, and Leaderboard ===');
const save = Storage.loadState();
const daily = Storage.getDailyChallenge();
assert.ok(daily.track && daily.difficulty && daily.targetScore > 0);

const outcome1 = Storage.recordRunResult(save, scammerRunResult);
assert.ok(
  outcome1.newlyUnlockedAchievements.some((a) => a.id === 'baited-early'),
  'Scammer death should unlock Instant Phish badge'
);

const winOutcome = Storage.recordRunResult(save, {
  cleared: true,
  deathReason: null,
  trackId: 'neon-overdrive',
  trackTitle: 'NEON OVERDRIVE',
  difficulty: 'hard',
  mode: 'daily',
  wave: 1,
  score: 52000,
  maxCombo: 64,
  accuracy: 96.8,
  perfectCount: 190,
  goodCount: 22,
  missCount: 2,
  scammersDodged: 15,
  signalsCollected: 6,
  progress: 1
});
assert.equal(winOutcome.grade, 'S');
assert.ok(winOutcome.newlyUnlockedSkins.some((s) => s.id === 'neurocall-matrix'));
assert.ok(winOutcome.newlyUnlockedSkins.some((s) => s.id === 'phantom-chrome'));
assert.ok(winOutcome.newlyUnlockedAchievements.some((a) => a.id === 'daily-victor'));
assert.ok(save.leaderboard.some((r) => !r.isNpc && r.score === 52000));
console.log('  [PASS] Daily challenge, achievements, unlockable skins, and leaderboard verified');

console.log('=== 5. Verifying Offline QR Code Generator, Demo Validation & DOM Wiring ===');
for (const sampleUrl of [
  'http://127.0.0.1:8765/neurocall-demo.html',
  'https://neurocall.example.com/demos/neurocall-demo.html?source=neurobeat'
]) {
  const qr = QRCode.generateMatrix(sampleUrl);
  assert.ok(qr.version >= 1 && qr.version <= 8);
  assert.equal(qr.modules.length, qr.size);
  // Check top-left finder outer border (row 0, cols 0..6 = 1) and dark module
  for (let c = 0; c < 7; c++) assert.equal(qr.modules[0][c], 1, 'Top-left finder top edge');
  assert.equal(qr.modules[qr.size - 8][8], 1, 'QR dark module must be 1');
  // Check timing pattern row 6 alternating
  for (let c = 8; c < qr.size - 8; c++) {
    assert.equal(qr.modules[6][c], c % 2 === 0 ? 1 : 0, 'Timing pattern mismatch');
  }
  console.log(`  [PASS] QR matrix v${qr.version} (${qr.size}x${qr.size}, mask ${qr.mask}) valid for ${sampleUrl}`);
}

assert.ok(validateDemoPayload({ fullName: '', workEmail: 'a@b.com', companyName: 'Acme', jobRole: 'CTO', preferredDate: '2026-12-20' }));
assert.ok(validateDemoPayload({ fullName: 'Alex', workEmail: 'invalid-email', companyName: 'Acme', jobRole: 'CTO', preferredDate: '2026-12-20' }));
assert.equal(
  validateDemoPayload({
    fullName: 'Alex Morgan',
    workEmail: 'alex@acme.io',
    companyName: 'Acme Corp',
    jobRole: 'VP Security',
    preferredDate: '2026-12-20',
    challenges: ''
  }),
  null,
  'Valid demo payload with empty optional challenges should pass'
);
console.log('  [PASS] NeuroCall demo form validation verified');

// Verify DOM IDs and exact copy in index.html and neurocall-demo.html
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const demoHtml = fs.readFileSync(path.join(ROOT, 'neurocall-demo.html'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const demoJs = fs.readFileSync(path.join(ROOT, 'js/demo-page.js'), 'utf8');

for (const m of appJs.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(indexHtml.includes(`id="${m[1]}"`), `Missing ID in index.html: ${m[1]}`);
}
for (const m of demoJs.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(demoHtml.includes(`id="${m[1]}"`), `Missing ID in neurocall-demo.html: ${m[1]}`);
}
assert.ok(indexHtml.includes('Curious how NeuroCall works?'));
assert.ok(indexHtml.includes('In the game, you spotted the scammer too late. What about real business calls?'));
assert.ok(indexHtml.includes('AI-powered voice impersonation and fraudulent calls can create serious risks for businesses. Discover how NeuroCall helps organisations address call security.'));
assert.ok(indexHtml.includes('BOOK A NEUROCALL DEMO'));
assert.ok(demoHtml.includes('Submit Request'));
console.log('  [PASS] Conversion UI copy, links, and all DOM element IDs verified');

console.log('\nALL NEUROBEAT VERIFICATION TESTS PASSED!');
