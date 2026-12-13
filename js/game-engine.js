(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  class GameEngine {
    constructor(canvas, audioEngine, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.audio = audioEngine;
      this.cb = callbacks || {};

      this.width = 480;
      this.height = 760;
      this.dpr = 1;

      this.state = 'idle'; // 'idle' | 'playing' | 'paused' | 'dying' | 'ended'
      this.rafId = null;
      this.lastFrameTs = 0;

      // Active run parameters
      this.track = null;
      this.difficulty = null;
      this.mode = 'standard'; // 'standard' | 'daily' | 'endless'
      this.skin = NeuroBeat.Storage.getSkinById('cyber-pulse');
      this.showKeyHints = true;
      this.dailySeed = 0;

      // Beatmap & Endless state
      this.tiles = [];
      this.beatGrid = [];
      this.nextTileIdx = 0;
      this.wave = 1;
      this.endlessCursorSec = 0;
      this.endlessTrackIdx = 0;
      this.endlessTrackBoundaries = [];
      this.scheduledNextWave = false;

      // Score & Gameplay counters
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.health = 100;
      this.perfectCount = 0;
      this.goodCount = 0;
      this.missCount = 0;
      this.judgedTotal = 0;
      this.accuracyWeightSum = 0;
      this.scammersDodged = 0;
      this.signalsCollected = 0;
      this.currentSection = '';
      this.totalPlayableDuration = 60;

      // Visual state
      this.lanePressed = [false, false, false, false];
      this.activePointers = new Map();
      this.laneFlash = [0, 0, 0, 0];
      this.laneHitGlow = [0, 0, 0, 0];
      this.laneHitColor = ['#06b6d4', '#a855f7', '#8b5cf6', '#22d3ee'];
      this.particles = [];
      this.floatingTexts = [];
      this.glitchSlices = [];
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.beatFlash = 0;
      this.lastBeatTriggered = -1;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.scammerFreezeTimer = 0;
      this.scammerImpactInfo = null;
      this.frozenSongTime = 0;

      this._bindEvents();
      this.resize();
    }

    _bindEvents() {
      this._onResize = () => this.resize();
      global.addEventListener('resize', this._onResize);

      this._onPointerDown = (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const layout = this._getLayout();
        if (x < layout.hwLeft || x > layout.hwLeft + layout.hwWidth) return;
        const lane = Math.max(0, Math.min(3, Math.floor((x - layout.hwLeft) / layout.laneW)));
        this.activePointers.set(e.pointerId, lane);
        this._handlePointerLaneTap(lane, x, y, layout);
      };

      this._onPointerUp = (e) => {
        if (this.activePointers.has(e.pointerId)) {
          const releasedLane = this.activePointers.get(e.pointerId);
          this.activePointers.delete(e.pointerId);
          let stillHeld = false;
          for (const lane of this.activePointers.values()) {
            if (lane === releasedLane) {
              stillHeld = true;
              break;
            }
          }
          if (!stillHeld) this.lanePressed[releasedLane] = false;
        }
      };

      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      global.addEventListener('pointerup', this._onPointerUp);
      global.addEventListener('pointercancel', this._onPointerUp);
    }

    destroy() {
      this.stopLoop();
      global.removeEventListener('resize', this._onResize);
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      global.removeEventListener('pointerup', this._onPointerUp);
      global.removeEventListener('pointercancel', this._onPointerUp);
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      this.width = Math.max(280, Math.floor(rect.width));
      this.height = Math.max(420, Math.floor(rect.height));
      this.dpr = Math.min(2, global.devicePixelRatio || 1);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setSkin(skin) {
      this.skin = skin || NeuroBeat.Storage.getSkinById('cyber-pulse');
    }

    setKeyHints(show) {
      this.showKeyHints = Boolean(show);
    }

    _getLayout() {
      const hwWidth = Math.min(this.width, 500);
      const hwLeft = (this.width - hwWidth) / 2;
      const laneW = hwWidth / 4;
      const hitY = this.height * 0.82;
      const tileH = Math.max(50, Math.min(76, this.height * 0.088));
      const tileW = laneW - 14;
      const spawnY = -tileH * 0.65;
      return { hwWidth, hwLeft, laneW, hitY, tileH, tileW, spawnY };
    }

    async startRun({ track, difficultyId, mode, skin, dailySeed, showKeyHints }) {
      this.stopLoop();
      this.resize();

      this.track = track;
      this.initialTrack = track;
      this.difficulty = NeuroBeat.Blueprints.DIFFICULTIES[difficultyId] || NeuroBeat.Blueprints.DIFFICULTIES.normal;
      this.mode = mode || 'standard';
      this.skin = skin || this.skin;
      this.dailySeed = dailySeed || 0;
      this.showKeyHints = showKeyHints !== undefined ? showKeyHints : this.showKeyHints;

      this.wave = 1;
      const tracks = NeuroBeat.Blueprints.TRACKS;
      this.endlessTrackIdx = Math.max(0, tracks.findIndex((t) => t.id === track.id));
      const playableEnd = NeuroBeat.Blueprints.getPlayableEndSec(track);
      this.endlessCursorSec = playableEnd;
      this.endlessTrackBoundaries = [{ startSec: 0, endSec: playableEnd, track, wave: 1 }];
      this.scheduledNextWave = false;

      this.tiles = NeuroBeat.Blueprints.compileBeatmap(track, this.difficulty.id, {
        wave: 1,
        timeOffset: 0,
        dailySeed: this.dailySeed
      });
      this.beatGrid = NeuroBeat.Blueprints.getBeatGrid(track, 0);
      this.totalPlayableDuration = NeuroBeat.Blueprints.getTrackDurationSec(track);

      // Reset gameplay state
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.health = 100;
      this.perfectCount = 0;
      this.goodCount = 0;
      this.missCount = 0;
      this.judgedTotal = 0;
      this.accuracyWeightSum = 0;
      this.scammersDodged = 0;
      this.signalsCollected = 0;
      this.currentSection = track.sections[0].name;

      this.particles = [];
      this.floatingTexts = [];
      this.glitchSlices = [];
      this.lanePressed = [false, false, false, false];
      this.activePointers = new Map();
      this.laneFlash = [0, 0, 0, 0];
      this.laneHitGlow = [0, 0, 0, 0];
      this.shakeTimer = 0;
      this.beatFlash = 0;
      this.lastBeatTriggered = -1;
      this.scammerImpactInfo = null;
      this.scammerFreezeTimer = 0;
      this.bannerText = this.mode === 'daily' ? 'DAILY CHALLENGE' : this.mode === 'endless' ? 'WAVE 1 // ENDLESS' : track.title;
      this.bannerTimer = 2.0;

      await this.audio.startGameAudio(track, 0);

      this.state = 'playing';
      this.lastFrameTs = performance.now();
      this._emitHud();
      this.startLoop();
    }

    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.audio.pauseGameAudio();
      this.stopLoop();
      this.render(this.audio.getCalibratedSongTime());
    }

    async resume() {
      if (this.state !== 'paused') return;
      if (this.mode === 'endless') {
        const pausedGlobal = this.audio.pausedAt || 0;
        const activeBound =
          this.endlessTrackBoundaries.find((b) => pausedGlobal >= b.startSec && pausedGlobal < b.endSec) ||
          this.endlessTrackBoundaries[this.endlessTrackBoundaries.length - 1];
        const localOff = Math.max(0, pausedGlobal - activeBound.startSec);
        await this.audio.startGameAudio(activeBound.track, localOff, pausedGlobal);
        if (pausedGlobal < this.endlessCursorSec - 0.3) {
          this.scheduledNextWave = false;
        }
      } else {
        await this.audio.resumeGameAudio();
      }
      this.state = 'playing';
      this.lastFrameTs = performance.now();
      this.startLoop();
    }

    abort() {
      this.state = 'idle';
      this.audio.stopGameAudio();
      this.stopLoop();
    }

    startLoop() {
      if (this.rafId) return;
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTs) / 1000));
        this.lastFrameTs = now;
        this.update(dt);
        if (this.state === 'playing' || this.state === 'dying') {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.rafId = null;
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    getCurrentScrollTime() {
      const base = this.difficulty ? this.difficulty.scrollTime : 1.2;
      if (this.mode !== 'endless') return base;
      const speedMult = 1 + Math.min(0.55, (this.wave - 1) * 0.075);
      return Math.max(0.58, base / speedMult);
    }

    getMultiplier() {
      if (this.combo >= 50) return 4;
      if (this.combo >= 25) return 3;
      if (this.combo >= 10) return 2;
      return 1;
    }

    getAccuracy() {
      if (this.judgedTotal === 0) return 100;
      return Math.max(0, Math.min(100, (this.accuracyWeightSum / this.judgedTotal) * 100));
    }

    handleKeyDown(lane) {
      if (this.state !== 'playing') return;
      this.lanePressed[lane] = true;
      this._judgeLanePress(lane);
    }

    handleKeyUp(lane) {
      this.lanePressed[lane] = false;
    }

    _handlePointerLaneTap(lane, x, y, layout) {
      this.lanePressed[lane] = true;
      const songTime = this.audio.getCalibratedSongTime();
      const scrollTime = this.getCurrentScrollTime();

      // Check direct tap on any falling Scammer tile in this lane
      for (let i = 0; i < this.tiles.length; i++) {
        const tile = this.tiles[i];
        if (tile.hit || tile.missed || tile.dodged || tile.lane !== lane) continue;
        const progress = 1 - (tile.time - songTime) / scrollTime;
        if (progress < -0.1 || progress > 1.2) continue;
        const cy = layout.spawnY + progress * (layout.hitY - layout.spawnY);
        const top = cy - layout.tileH / 2 - 6;
        const bot = cy + layout.tileH / 2 + 6;
        if (tile.type === 'scammer' && y >= top && y <= bot) {
          this._triggerScammerHit(tile, lane, layout);
          return;
        }
      }

      this._judgeLanePress(lane);
    }

    _judgeLanePress(lane) {
      const songTime = this.audio.getCalibratedSongTime();
      const diff = this.difficulty;
      this.laneFlash[lane] = 1.0;

      let bestNormal = null;
      let bestNormalDt = Infinity;
      let bestScammer = null;
      let bestScammerDt = Infinity;
      let earlyCandidate = null;

      for (let i = 0; i < this.tiles.length; i++) {
        const tile = this.tiles[i];
        if (tile.hit || tile.missed || tile.dodged || tile.lane !== lane) continue;
        const absDt = Math.abs(tile.time - songTime);

        if (tile.type === 'scammer') {
          if (absDt <= 0.145 && absDt < bestScammerDt) {
            bestScammer = tile;
            bestScammerDt = absDt;
          }
        } else {
          const hitWin = tile.type === 'signal' ? diff.goodWindow * 1.15 : diff.goodWindow;
          if (absDt <= hitWin && absDt < bestNormalDt) {
            bestNormal = tile;
            bestNormalDt = absDt;
          } else if (tile.time - songTime > hitWin && tile.time - songTime <= hitWin + 0.065) {
            if (!earlyCandidate || tile.time < earlyCandidate.time) {
              earlyCandidate = tile;
            }
          }
        }
      }

      // If a scammer tile is closer to the hit line than any valid normal tile -> caught!
      if (bestScammer && (!bestNormal || bestScammerDt < bestNormalDt)) {
        this._triggerScammerHit(bestScammer, lane, this._getLayout());
        return;
      }

      if (bestNormal) {
        bestNormal.hit = true;
        this.combo += 1;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        const mult = this.getMultiplier();
        const layout = this._getLayout();
        const cx = layout.hwLeft + lane * layout.laneW + layout.laneW / 2;

        if (bestNormal.type === 'signal') {
          bestNormal.judgement = 'SIGNAL';
          const pts = Math.round(500 * mult * diff.scoreMult);
          this.score += pts;
          this.signalsCollected += 1;
          this.perfectCount += 1;
          this.judgedTotal += 1;
          this.accuracyWeightSum += 1.0;
          this.health = Math.min(100, this.health + 10);

          this.audio.playSignalCollect();
          this.laneHitGlow[lane] = 1.0;
          this.laneHitColor[lane] = '#10b981';
          this._spawnParticles(cx, layout.hitY, '#10b981', 22, 1.3);
          this._spawnFloatingText(cx, layout.hitY - 26, `SIGNAL +${pts}`, '#34d399', 16);
        } else {
          const isPerfect = bestNormalDt <= diff.perfectWindow;
          const judgement = isPerfect ? 'PERFECT' : 'GOOD';
          bestNormal.judgement = judgement;

          const basePts = isPerfect ? 300 : 150;
          const pts = Math.round(basePts * mult * diff.scoreMult);
          this.score += pts;

          if (isPerfect) {
            this.perfectCount += 1;
            this.accuracyWeightSum += 1.0;
            this.health = Math.min(100, this.health + 1.2);
          } else {
            this.goodCount += 1;
            this.accuracyWeightSum += 0.65;
            this.health = Math.min(100, this.health + 0.5);
          }
          this.judgedTotal += 1;

          this.audio.playTileHit(lane, judgement, this.track);
          const color = isPerfect ? this.skin.laneColors[lane] : '#fbbf24';
          this.laneHitGlow[lane] = isPerfect ? 1.0 : 0.7;
          this.laneHitColor[lane] = color;
          this._spawnParticles(cx, layout.hitY, color, isPerfect ? 16 : 9, isPerfect ? 1.0 : 0.7);
          this._spawnFloatingText(
            cx,
            layout.hitY - 24,
            isPerfect ? (mult > 1 ? `PERFECT x${mult}` : 'PERFECT') : 'GOOD',
            isPerfect ? '#22d3ee' : '#fbbf24',
            isPerfect ? 15 : 13
          );
        }

        this._emitHud();
        return;
      }

      // Slightly early mistap on an approaching normal note
      if (earlyCandidate) {
        earlyCandidate.missed = true;
        earlyCandidate.judgement = 'MISS';
        this._registerMiss(lane, 'EARLY MISS');
      }
    }

    _registerMiss(lane, label = 'MISS') {
      this.combo = 0;
      this.missCount += 1;
      this.judgedTotal += 1;
      this.health = Math.max(0, this.health - this.difficulty.missPenalty);
      this.audio.playMiss();

      const layout = this._getLayout();
      const cx = layout.hwLeft + lane * layout.laneW + layout.laneW / 2;
      this.laneHitGlow[lane] = 0.75;
      this.laneHitColor[lane] = '#ff2a55';
      this._spawnFloatingText(cx, layout.hitY - 18, label, '#ff2a55', 14);
      this.shakeTimer = 0.14;
      this.shakeIntensity = 4;

      this._emitHud();

      if (this.health <= 0) {
        this._endRun(false, 'health');
      }
    }

    _triggerScammerHit(tile, lane, layout) {
      if (this.state !== 'playing') return;
      tile.hit = true;
      this.state = 'dying';
      this.frozenSongTime = this.audio.getCalibratedSongTime();
      this.audio.triggerScammerCrash();

      const cx = layout.hwLeft + lane * layout.laneW + layout.laneW / 2;
      const scrollTime = this.getCurrentScrollTime();
      const progress = 1 - (tile.time - this.frozenSongTime) / scrollTime;
      const cy = Math.min(layout.hitY, Math.max(40, layout.spawnY + progress * (layout.hitY - layout.spawnY)));

      // Big glitch explosion particles & slice tears
      this._spawnParticles(cx, cy, '#ff2a55', 42, 1.8);
      this._spawnParticles(cx, cy, '#ff7a18', 28, 1.5);
      this._spawnParticles(cx, cy, '#06b6d4', 18, 1.3);
      this._spawnFloatingText(cx, cy - 28, 'SCAM DETECTED!', '#ff2a55', 20);

      this.glitchSlices = [];
      for (let i = 0; i < 14; i++) {
        this.glitchSlices.push({
          y: Math.random() * this.height,
          h: 8 + Math.random() * 26,
          offset: (Math.random() - 0.5) * 48,
          color: i % 3 === 0 ? 'rgba(255,42,85,0.45)' : i % 3 === 1 ? 'rgba(6,182,212,0.35)' : 'rgba(255,122,24,0.35)'
        });
      }

      this.shakeTimer = 0.55;
      this.shakeIntensity = 14;
      this.scammerFreezeTimer = 0.52;
      this.scammerImpactInfo = { lane, cx, cy };
    }

    _endRun(cleared, deathReason) {
      if (this.state === 'ended') return;
      this.state = 'ended';
      this.audio.stopGameAudio();
      this.stopLoop();

      const progress = Math.min(
        1,
        Math.max(0, this.audio.getRawSongTime() / Math.max(1, this.totalPlayableDuration))
      );

      if (this.cb.onRunEnd) {
        this.cb.onRunEnd({
          cleared,
          deathReason,
          trackId: this.track.id,
          trackTitle: this.track.title,
          difficulty: this.difficulty.id,
          mode: this.mode,
          wave: this.wave,
          score: this.score,
          maxCombo: this.maxCombo,
          accuracy: this.getAccuracy(),
          perfectCount: this.perfectCount,
          goodCount: this.goodCount,
          missCount: this.missCount,
          scammersDodged: this.scammersDodged,
          signalsCollected: this.signalsCollected,
          progress
        });
      }
    }

    _spawnParticles(x, y, color, count, speedScale = 1) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (65 + Math.random() * 230) * speedScale;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 2.5 + Math.random() * 4.5,
          life: 1.0,
          decay: 1.6 + Math.random() * 1.4,
          color
        });
      }
    }

    _spawnFloatingText(x, y, text, color, size = 15) {
      this.floatingTexts.push({
        x,
        y,
        vy: -54,
        text,
        color,
        size,
        life: 1.0
      });
    }

    _emitHud() {
      if (!this.cb.onHudUpdate) return;
      const rawT = this.state === 'dying' ? this.frozenSongTime : this.audio.getRawSongTime();
      const progress = this.mode === 'endless'
        ? ((rawT % Math.max(1, NeuroBeat.Blueprints.getPlayableEndSec(this.track))) / Math.max(1, NeuroBeat.Blueprints.getPlayableEndSec(this.track)))
        : Math.min(1, Math.max(0, rawT / Math.max(1, this.totalPlayableDuration)));

      this.cb.onHudUpdate({
        score: this.score,
        combo: this.combo,
        maxCombo: this.maxCombo,
        multiplier: this.getMultiplier(),
        accuracy: this.getAccuracy(),
        health: this.health,
        section: this.currentSection,
        wave: this.wave,
        progress,
        trackTitle: this.track ? this.track.title : ''
      });
    }

    update(dt) {
      // Decay visual flashes & particles in both 'playing' and 'dying'
      for (let i = 0; i < 4; i++) {
        this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 5.2);
        this.laneHitGlow[i] = Math.max(0, this.laneHitGlow[i] - dt * 4.2);
      }
      this.beatFlash = Math.max(0, this.beatFlash - dt * 4.0);
      if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt * 1.45;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      if (this.state === 'dying') {
        this.scammerFreezeTimer -= dt;
        // Jitter glitch slices
        for (let i = 0; i < this.glitchSlices.length; i++) {
          this.glitchSlices[i].offset = (Math.random() - 0.5) * 56;
        }
        this.render(this.frozenSongTime);
        if (this.scammerFreezeTimer <= 0) {
          this._endRun(false, 'scammer');
        }
        return;
      }

      if (this.state !== 'playing') return;

      const songTime = this.audio.getCalibratedSongTime();
      const rawTime = this.audio.getRawSongTime();
      const diff = this.difficulty;

      // Update active section & Endless wave boundary
      if (this.mode === 'endless') {
        const activeBound = this.endlessTrackBoundaries.find(
          (b) => rawTime >= b.startSec && rawTime < b.endSec
        );
        if (activeBound && activeBound.wave !== this.wave) {
          this.wave = activeBound.wave;
          this.track = activeBound.track;
          this.bannerText = `WAVE ${this.wave} // ${this.track.title}`;
          this.bannerTimer = 2.4;
          this.scheduledNextWave = false;
        }

        // Pre-schedule next seamless track 4s before current ends
        if (!this.scheduledNextWave && rawTime >= this.endlessCursorSec - 4.0) {
          this.scheduledNextWave = true;
          const tracks = NeuroBeat.Blueprints.TRACKS;
          this.endlessTrackIdx = (this.endlessTrackIdx + 1) % tracks.length;
          const nextTrack = tracks[this.endlessTrackIdx];
          const nextWave = this.wave + 1;
          const nextStart = this.endlessCursorSec;
          const nextEnd = nextStart + NeuroBeat.Blueprints.getPlayableEndSec(nextTrack);

          this.endlessTrackBoundaries.push({
            startSec: nextStart,
            endSec: nextEnd,
            track: nextTrack,
            wave: nextWave
          });

          const nextTiles = NeuroBeat.Blueprints.compileBeatmap(nextTrack, this.difficulty.id, {
            wave: nextWave,
            timeOffset: nextStart,
            dailySeed: this.dailySeed
          });
          this.tiles = this.tiles.concat(nextTiles);
          const nextBeats = NeuroBeat.Blueprints.getBeatGrid(nextTrack, nextStart);
          this.beatGrid = this.beatGrid.concat(nextBeats);
          this.endlessCursorSec = nextEnd;

          this.audio.scheduleEndlessTrackAt(nextTrack, nextStart);
        }
      }

      // Section display & beat pulses
      const trackLocalStart = this.mode === 'endless'
        ? (this.endlessTrackBoundaries.find((b) => rawTime >= b.startSec && rawTime < b.endSec)?.startSec || 0)
        : 0;
      const localSec = Math.max(0, songTime - trackLocalStart);
      const stepSec = 60 / this.track.bpm / 4;
      const curBar = Math.floor(localSec / (16 * stepSec));
      const secObj = NeuroBeat.Blueprints.getSectionForBar(this.track, Math.min(this.track.bars - 1, curBar));
      if (secObj && secObj.name !== this.currentSection) {
        this.currentSection = secObj.name;
        if (secObj.intensity >= 0.95 && curBar >= 4) {
          this.bannerText = secObj.name;
          this.bannerTimer = 1.8;
        }
      }

      // Beat pulse detection
      for (let b = this.lastBeatTriggered + 1; b < this.beatGrid.length; b++) {
        if (songTime >= this.beatGrid[b].time) {
          this.lastBeatTriggered = b;
          this.beatFlash = this.beatGrid[b].isDownbeat ? 1.0 : 0.55;
        } else {
          break;
        }
      }

      // Evaluate missed normal tiles & safely dodged scammer tiles
      for (let i = 0; i < this.tiles.length; i++) {
        const tile = this.tiles[i];
        if (tile.hit || tile.missed || tile.dodged) continue;

        if (tile.type === 'scammer') {
          if (songTime - tile.time > 0.16) {
            tile.dodged = true;
            this.scammersDodged += 1;
            this.score += Math.round(75 * diff.scoreMult);
            const layout = this._getLayout();
            const cx = layout.hwLeft + tile.lane * layout.laneW + layout.laneW / 2;
            this._spawnFloatingText(cx, layout.hitY - 12, 'AVOIDED +75', '#94a3b8', 11);
          }
        } else if (tile.type === 'signal') {
          if (songTime - tile.time > diff.goodWindow * 1.25) {
            tile.missed = true; // Bonus collectible simply expires without penalty
          }
        } else {
          if (songTime - tile.time > diff.goodWindow + 0.015) {
            tile.missed = true;
            tile.judgement = 'MISS';
            this._registerMiss(tile.lane, 'MISS');
            if (this.state !== 'playing') return;
          }
        }
      }

      this._emitHud();
      this.render(songTime);

      // Standard / Daily song completion check
      if (this.mode !== 'endless' && rawTime >= this.totalPlayableDuration - 0.15) {
        this._endRun(true, null);
      }
    }

    render(songTime) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const layout = this._getLayout();
      const scrollTime = this.getCurrentScrollTime();
      const bass = this.audio.getBassEnergy();
      const pulse = Math.max(bass, this.beatFlash * 0.7);

      ctx.save();

      // Screen shake on impact / miss
      if (this.shakeTimer > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.5);
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Clear background
      ctx.fillStyle = '#07080f';
      ctx.fillRect(0, 0, w, h);

      // Subtle radial bass backdrop inside highway
      const bgGlow = ctx.createRadialGradient(
        layout.hwLeft + layout.hwWidth / 2,
        layout.hitY,
        20,
        layout.hwLeft + layout.hwWidth / 2,
        layout.hitY,
        layout.hwWidth * 0.9
      );
      const accent = this.state === 'dying' ? '#ff2a55' : (this.track ? this.track.accentColor : '#a855f7');
      bgGlow.addColorStop(0, this._hexToRgba(accent, 0.12 + pulse * 0.18));
      bgGlow.addColorStop(1, 'rgba(7, 8, 15, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(layout.hwLeft, 0, layout.hwWidth, h);

      // Highway surface
      ctx.fillStyle = 'rgba(13, 16, 28, 0.88)';
      ctx.fillRect(layout.hwLeft, 0, layout.hwWidth, h);

      // Scrolling beat grid horizontal lines
      ctx.lineWidth = 1;
      for (let b = Math.max(0, this.lastBeatTriggered - 2); b < this.beatGrid.length; b++) {
        const beat = this.beatGrid[b];
        const progress = 1 - (beat.time - songTime) / scrollTime;
        if (progress < -0.05) break;
        if (progress > 1.2) continue;
        const by = layout.spawnY + progress * (layout.hitY - layout.spawnY);
        ctx.strokeStyle = beat.isDownbeat
          ? `rgba(168, 85, 247, ${0.24 + pulse * 0.22})`
          : 'rgba(148, 163, 184, 0.08)';
        ctx.beginPath();
        ctx.moveTo(layout.hwLeft, by);
        ctx.lineTo(layout.hwLeft + layout.hwWidth, by);
        ctx.stroke();
      }

      // 4 Lanes + press flash beams
      for (let lane = 0; lane < 4; lane++) {
        const lx = layout.hwLeft + lane * layout.laneW;
        const laneColor = this.skin.laneColors[lane];

        // Column press / flash beam
        const flashVal = Math.max(this.laneFlash[lane], this.lanePressed[lane] ? 0.5 : 0);
        if (flashVal > 0.01) {
          const beamGrad = ctx.createLinearGradient(0, layout.hitY, 0, layout.hitY - h * 0.65);
          beamGrad.addColorStop(0, this._hexToRgba(laneColor, 0.28 * flashVal));
          beamGrad.addColorStop(1, this._hexToRgba(laneColor, 0));
          ctx.fillStyle = beamGrad;
          ctx.fillRect(lx + 1, 0, layout.laneW - 2, layout.hitY);
        }

        // Lane divider line
        if (lane > 0) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(lx, 0);
          ctx.lineTo(lx, h);
          ctx.stroke();
        }
      }

      // Highway outer neon rails pulsing with bass
      ctx.strokeStyle = this._hexToRgba(accent, 0.45 + pulse * 0.55);
      ctx.lineWidth = 2.5 + pulse * 2;
      ctx.beginPath();
      ctx.moveTo(layout.hwLeft + 1, 0);
      ctx.lineTo(layout.hwLeft + 1, h);
      ctx.moveTo(layout.hwLeft + layout.hwWidth - 1, 0);
      ctx.lineTo(layout.hwLeft + layout.hwWidth - 1, h);
      ctx.stroke();

      // Hit Line Receptor Zone
      ctx.fillStyle = `rgba(6, 182, 212, ${0.12 + pulse * 0.14})`;
      ctx.fillRect(layout.hwLeft, layout.hitY - 10, layout.hwWidth, 20);

      ctx.strokeStyle = `rgba(34, 211, 238, ${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(layout.hwLeft, layout.hitY);
      ctx.lineTo(layout.hwLeft + layout.hwWidth, layout.hitY);
      ctx.stroke();

      // Bottom Receptor Pads (below Hit Line)
      const keyLabels = ['D', 'F', 'J', 'K'];
      const padY = layout.hitY + 14;
      const padH = Math.min(72, h - padY - 10);
      for (let lane = 0; lane < 4; lane++) {
        const lx = layout.hwLeft + lane * layout.laneW + 7;
        const pw = layout.laneW - 14;
        const active = this.lanePressed[lane] || this.laneHitGlow[lane] > 0.1;
        const color = this.laneHitGlow[lane] > 0.1 ? this.laneHitColor[lane] : this.skin.laneColors[lane];

        this._roundRect(ctx, lx, padY, pw, padH, 10);
        ctx.fillStyle = active ? this._hexToRgba(color, 0.3) : 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.lineWidth = active ? 2.5 : 1.5;
        ctx.strokeStyle = active ? color : 'rgba(255, 255, 255, 0.14)';
        ctx.stroke();

        // Hit receptor glowing ring at hitY
        const cx = layout.hwLeft + lane * layout.laneW + layout.laneW / 2;
        ctx.beginPath();
        ctx.arc(cx, layout.hitY, 8 + this.laneHitGlow[lane] * 10, 0, Math.PI * 2);
        ctx.fillStyle = this.laneHitGlow[lane] > 0.05
          ? this._hexToRgba(this.laneHitColor[lane], 0.85 * this.laneHitGlow[lane])
          : 'rgba(255, 255, 255, 0.2)';
        ctx.fill();

        if (this.showKeyHints && padH >= 36) {
          ctx.fillStyle = active ? '#ffffff' : 'rgba(226, 232, 240, 0.65)';
          ctx.font = '800 15px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(keyLabels[lane], lx + pw / 2, padY + padH / 2);
        }
      }

      // Falling Tiles
      for (let i = 0; i < this.tiles.length; i++) {
        const tile = this.tiles[i];
        if (tile.hit) continue;
        const progress = 1 - (tile.time - songTime) / scrollTime;
        if (progress < -0.18 || progress > 1.25) continue;

        const cy = layout.spawnY + progress * (layout.hitY - layout.spawnY);
        const tx = layout.hwLeft + tile.lane * layout.laneW + 7;
        const tw = layout.tileW;
        const th = layout.tileH;
        const ty = cy - th / 2;

        const alpha = tile.missed ? 0.3 : tile.dodged ? 0.25 : 1;
        ctx.save();
        ctx.globalAlpha = alpha;

        if (tile.type === 'scammer') {
          this._drawScammerTile(ctx, tx, ty, tw, th, songTime);
        } else if (tile.type === 'signal') {
          this._drawSignalTile(ctx, tx, ty, tw, th, songTime);
        } else {
          this._drawNormalTile(ctx, tx, ty, tw, th, tile.lane);
        }
        ctx.restore();
      }

      // Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating Feedback Texts
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.font = `900 ${ft.size}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      // Section / Wave Banner
      if (this.bannerTimer > 0 && this.bannerText) {
        const ba = Math.min(1, this.bannerTimer * 1.5);
        ctx.globalAlpha = ba;
        ctx.fillStyle = 'rgba(10, 14, 26, 0.82)';
        const bw = Math.min(layout.hwWidth - 36, 300);
        const bx = layout.hwLeft + (layout.hwWidth - bw) / 2;
        this._roundRect(ctx, bx, 64, bw, 34, 17);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.bannerText, layout.hwLeft + layout.hwWidth / 2, 81);
        ctx.globalAlpha = 1;
      }

      // Glitch scanline tears during Scammer Explosion freeze
      if (this.state === 'dying') {
        for (let i = 0; i < this.glitchSlices.length; i++) {
          const sl = this.glitchSlices[i];
          ctx.fillStyle = sl.color;
          ctx.fillRect(layout.hwLeft + sl.offset, sl.y, layout.hwWidth, sl.h);
        }
        ctx.fillStyle = 'rgba(255, 42, 85, 0.18)';
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    _drawNormalTile(ctx, x, y, w, h, lane) {
      const color = this.skin.laneColors[lane];
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, color);
      g.addColorStop(1, this._hexToRgba(color, 0.55));

      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      this._roundRect(ctx, x, y, w, h, 11);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Crisp inner highlight & beat bar
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      this._roundRect(ctx, x + w * 0.22, y + h * 0.43, w * 0.56, 4, 2);
      ctx.fill();
    }

    _drawScammerTile(ctx, x, y, w, h, songTime) {
      const jitterX = Math.sin(songTime * 48) > 0.75 ? (Math.random() - 0.5) * 4 : 0;
      const gx = x + jitterX;
      const pulse = 0.65 + 0.35 * Math.sin(songTime * 16);

      const grad = ctx.createLinearGradient(gx, y, gx, y + h);
      grad.addColorStop(0, '#ff2a55');
      grad.addColorStop(1, '#b91c1c');

      ctx.shadowColor = '#ff2a55';
      ctx.shadowBlur = 16 * pulse;
      this._roundRect(ctx, gx, y, w, h, 11);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Hazard dashed / glowing orange-red border
      ctx.strokeStyle = '#ff7a18';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Glitch scanline stripes
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(gx + 4, y + h * 0.26, w - 8, 3);
      ctx.fillRect(gx + 4, y + h * 0.72, w - 8, 2);

      // Corrupted Phone Icon + "SCAM" badge
      const cx = gx + w / 2;
      const cy = y + h * 0.42;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Warning exclamation / X
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AI SCAM', cx, y + h * 0.72);
    }

    _drawSignalTile(ctx, x, y, w, h, songTime) {
      const pulse = 0.7 + 0.3 * Math.sin(songTime * 10);
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#10b981');
      grad.addColorStop(1, '#06b6d4');

      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 16 * pulse;
      this._roundRect(ctx, x, y, w, h, 12);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 2;
      ctx.stroke();

      // NeuroCall Signal waves emblem
      const cx = x + w / 2;
      const cy = y + h * 0.42;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 10, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 10, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.font = '900 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NC SIGNAL', cx, y + h * 0.76);
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    _hexToRgba(hex, alpha) {
      if (!hex || hex[0] !== '#') return `rgba(6, 182, 212, ${alpha})`;
      const clean = hex.slice(1);
      const num = parseInt(clean, 16);
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  NeuroBeat.GameEngine = GameEngine;
})(typeof window !== 'undefined' ? window : globalThis);
