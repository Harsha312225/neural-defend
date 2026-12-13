(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.analyser = null;
      this.freqData = null;

      this.bufferCache = new Map();
      this.loadingPromises = new Map();

      this.activeSource = null;
      this.activeGain = null;
      this.previewSource = null;
      this.previewGain = null;
      this.previewTrackId = null;
      this.previewTimer = null;

      this.isPlaying = false;
      this.isPaused = false;
      this.startCtxTime = 0;
      this.startOffset = 0;
      this.pausedAt = 0;
      this.currentTrack = null;

      this.volume = 0.85;
      this.sfxVolume = 0.9;
      this.muted = false;
      this.calibrationMs = 0;

      // Endless chained buffer tracking
      this.endlessSources = [];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });

        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.72;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.musicGain.connect(this.analyser);
        this.analyser.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this._applyVolumes();
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const mVol = this.muted ? 0 : this.volume;
      this.masterGain.gain.setTargetAtTime(mVol, now, 0.015);
      this.musicGain.gain.setTargetAtTime(0.92, now, 0.015);
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.015);
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      this._applyVolumes();
    }

    setSfxVolume(val) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(val)));
      this._applyVolumes();
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._applyVolumes();
    }

    setCalibrationMs(ms) {
      this.calibrationMs = Math.max(-200, Math.min(200, Number(ms) || 0));
    }

    /**
     * Loads local .flac audio via fetch + decodeAudioData, seamlessly falling back
     * to deterministic pure-JS PCM synthesis when opened over file:// CORS.
     */
    async loadTrackBuffer(track) {
      this.ensureContext();
      if (this.bufferCache.has(track.id)) {
        return this.bufferCache.get(track.id);
      }
      if (this.loadingPromises.has(track.id)) {
        return this.loadingPromises.get(track.id);
      }

      const promise = (async () => {
        try {
          if (global.location && global.location.protocol !== 'file:') {
            const resp = await fetch(track.audioUrl);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const arrayBuf = await resp.arrayBuffer();
            const decoded = await this.ctx.decodeAudioData(arrayBuf);
            this.bufferCache.set(track.id, decoded);
            return decoded;
          }
        } catch (_err) {
          // Fallback cleanly to deterministic in-memory synthesis
        }

        const synthBuf = NeuroBeat.Synth.createAudioBuffer(this.ctx, track);
        this.bufferCache.set(track.id, synthBuf);
        return synthBuf;
      })();

      this.loadingPromises.set(track.id, promise);
      try {
        return await promise;
      } finally {
        this.loadingPromises.delete(track.id);
      }
    }

    async preloadAll(tracks) {
      for (let i = 0; i < tracks.length; i++) {
        await this.loadTrackBuffer(tracks[i]);
      }
    }

    async playPreview(track, onStateChange) {
      this.ensureContext();
      this.stopPreview();
      this.previewTrackId = track.id;
      if (onStateChange) onStateChange(track.id, 'loading');

      const buffer = await this.loadTrackBuffer(track);
      if (this.previewTrackId !== track.id || this.isPlaying) {
        if (onStateChange && this.previewTrackId !== track.id) onStateChange(null, 'stopped');
        return;
      }

      const beatSec = 60 / track.bpm;
      const startSec = Math.min(
        Math.max(0, (track.previewStartBar || 8) * 4 * beatSec),
        Math.max(0, buffer.duration - 10)
      );
      const previewDur = Math.min((track.previewBars || 6) * 4 * beatSec, buffer.duration - startSec);

      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = startSec;
      src.loopEnd = startSec + previewDur;

      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.78, now + 0.35);

      src.connect(gain);
      gain.connect(this.musicGain);
      src.start(now, startSec);

      this.previewSource = src;
      this.previewGain = gain;
      if (onStateChange) onStateChange(track.id, 'playing');
    }

    stopPreview() {
      if (this.previewTimer) {
        clearTimeout(this.previewTimer);
        this.previewTimer = null;
      }
      if (this.previewSource) {
        try {
          const now = this.ctx ? this.ctx.currentTime : 0;
          if (this.previewGain && this.ctx) {
            this.previewGain.gain.cancelScheduledValues(now);
            this.previewGain.gain.setTargetAtTime(0.0001, now, 0.04);
          }
          this.previewSource.stop(now + 0.12);
        } catch (_e) {}
        this.previewSource = null;
        this.previewGain = null;
      }
      this.previewTrackId = null;
    }

    async startGameAudio(track, offsetSec = 0, globalSongTime = offsetSec) {
      this.ensureContext();
      this.stopPreview();
      this.stopGameAudio();

      this.currentTrack = track;
      const buffer = await this.loadTrackBuffer(track);

      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buffer;

      const lookahead = 0.045;
      const now = this.ctx.currentTime;
      const scheduledStart = now + lookahead;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(1.0, scheduledStart + 0.02);

      src.connect(gain);
      gain.connect(this.musicGain);
      src.start(scheduledStart, Math.max(0, Math.min(buffer.duration - 0.05, offsetSec)));

      this.activeSource = src;
      this.activeGain = gain;
      this.startCtxTime = scheduledStart;
      this.startOffset = globalSongTime;
      this.pausedAt = globalSongTime;
      this.isPlaying = true;
      this.isPaused = false;
      this.endlessSources = [{ src, gain, startAt: scheduledStart }];

      return scheduledStart;
    }

    /**
     * Schedules an upcoming track seamlessly at an exact Web Audio context timestamp
     * for Endless Survival Mode without losing beat synchronization.
     */
    async scheduleEndlessTrackAt(track, targetSongTime) {
      if (!this.ctx || !this.isPlaying) return;
      const buffer = await this.loadTrackBuffer(track);
      if (!this.isPlaying) return;

      const exactCtxTime = this.startCtxTime + (targetSongTime - this.startOffset);
      const safeTime = Math.max(this.ctx.currentTime + 0.02, exactCtxTime);

      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buffer;
      gain.gain.setValueAtTime(1.0, safeTime);

      src.connect(gain);
      gain.connect(this.musicGain);
      src.start(safeTime, 0);

      this.endlessSources.push({ src, gain, startAt: safeTime });
      // Prune finished sources
      const now = this.ctx.currentTime;
      this.endlessSources = this.endlessSources.filter((item) => {
        if (item.src.buffer && item.startAt + item.src.buffer.duration < now - 1) {
          try { item.src.disconnect(); } catch (_e) {}
          return false;
        }
        return true;
      });
    }

    pauseGameAudio() {
      if (!this.isPlaying || this.isPaused || !this.ctx) return;
      this.pausedAt = this.getRawSongTime();
      this.isPaused = true;
      this.isPlaying = false;
      this._stopAllActiveSources();
    }

    async resumeGameAudio() {
      if (!this.isPaused || !this.currentTrack) return;
      await this.startGameAudio(this.currentTrack, this.pausedAt);
    }

    _stopAllActiveSources() {
      const all = this.endlessSources.slice();
      if (this.activeSource && !all.some((x) => x.src === this.activeSource)) {
        all.push({ src: this.activeSource, gain: this.activeGain });
      }
      for (let i = 0; i < all.length; i++) {
        try {
          all[i].src.stop();
          all[i].src.disconnect();
        } catch (_e) {}
      }
      this.endlessSources = [];
      this.activeSource = null;
      this.activeGain = null;
    }

    stopGameAudio() {
      this.isPlaying = false;
      this.isPaused = false;
      this._stopAllActiveSources();
    }

    /**
     * Plays a dramatic vinyl/tape crash slowdown on active music + glitch scammer alarm!
     */
    triggerScammerCrash() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.isPlaying = false;
      this.isPaused = false;

      // Tape-stop warp on currently playing music sources
      const all = this.endlessSources.slice();
      if (this.activeSource && !all.some((x) => x.src === this.activeSource)) {
        all.push({ src: this.activeSource, gain: this.activeGain });
      }
      for (let i = 0; i < all.length; i++) {
        const { src, gain } = all[i];
        try {
          src.playbackRate.setValueAtTime(1.0, now);
          src.playbackRate.exponentialRampToValueAtTime(0.14, now + 0.42);
          if (gain) {
            gain.gain.setValueAtTime(1.0, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
          }
          src.stop(now + 0.5);
        } catch (_e) {}
      }
      this.endlessSources = [];
      this.activeSource = null;
      this.activeGain = null;

      this.playScammerAlarm();
    }

    getRawSongTime() {
      if (!this.ctx) return 0;
      if (this.isPaused) return this.pausedAt;
      if (!this.isPlaying) return this.pausedAt;
      return this.ctx.currentTime - this.startCtxTime + this.startOffset;
    }

    /**
     * Calibrated song time used for falling-tile alignment & hit evaluation.
     * Negative calibration delays visuals relative to audio; positive advances.
     */
    getCalibratedSongTime() {
      return this.getRawSongTime() - this.calibrationMs / 1000;
    }

    getBassEnergy() {
      if (!this.analyser || !this.freqData || !this.isPlaying) return 0;
      this.analyser.getByteFrequencyData(this.freqData);
      // Bins 0..3 correspond to ~0 - 680Hz sub/low-bass punch
      let sum = 0;
      for (let i = 0; i < 4; i++) sum += this.freqData[i];
      return Math.min(1, sum / (4 * 230));
    }

    getSpectrumBars(count = 16) {
      const out = new Array(count).fill(0);
      if (!this.analyser || !this.freqData) return out;
      this.analyser.getByteFrequencyData(this.freqData);
      const usable = Math.min(48, this.freqData.length);
      for (let i = 0; i < count; i++) {
        const bin = Math.floor((i / count) * usable);
        out[i] = this.freqData[bin] / 255;
      }
      return out;
    }

    // === TACTILE WEB AUDIO SFX ===

    playTileHit(lane, judgement, track) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      // Subtle harmonic pentatonic pitch ascending across lanes 0..3
      const baseMidi = track && track.id === 'phantom-drift' ? 61 : track && track.id === 'cyber-horizon' ? 69 : 65;
      const offsets = [0, 3, 7, 12];
      const freq = NeuroBeat.Blueprints.midiToFreq(baseMidi + (offsets[lane] || 0));

      const osc = this.ctx.createOscillator();
      const harmonic = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.99, now + 0.08);

      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(freq * 2, now);

      const vol = judgement === 'PERFECT' ? 0.22 : 0.15;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + (judgement === 'PERFECT' ? 0.13 : 0.09));

      const harmGain = this.ctx.createGain();
      harmGain.gain.setValueAtTime(judgement === 'PERFECT' ? 0.35 : 0.12, now);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 0.15);
      harmonic.stop(now + 0.15);
    }

    playSignalCollect() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = [659.25, 987.77, 1318.51]; // E5 -> B5 -> E6 verified pulse
      for (let i = 0; i < notes.length; i++) {
        const t = now + i * 0.045;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    }

    playMiss() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.12);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playScammerAlarm() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;

      // 1. Harsh distorted glitch buzzer descending
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const shaper = this.ctx.createWaveShaper();
      const g = this.ctx.createGain();

      // Soft-harsh clipping curve
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * 5);
      }
      shaper.curve = curve;

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(340, now);
      osc1.frequency.setValueAtTime(220, now + 0.1);
      osc1.frequency.setValueAtTime(290, now + 0.18);
      osc1.frequency.exponentialRampToValueAtTime(75, now + 0.65);

      osc2.type = 'square';
      osc2.frequency.setValueAtTime(359, now);
      osc2.frequency.exponentialRampToValueAtTime(62, now + 0.65);

      g.gain.setValueAtTime(0.32, now);
      g.gain.setValueAtTime(0.28, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      osc1.connect(shaper);
      osc2.connect(shaper);
      shaper.connect(g);
      g.connect(this.sfxGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.75);
      osc2.stop(now + 0.75);

      // 2. Funny robo-dialtone "nope!" chirp
      const beepTimes = [0.05, 0.17, 0.29];
      const beepFreqs = [920, 680, 420];
      for (let i = 0; i < beepTimes.length; i++) {
        const t = now + beepTimes[i];
        const b = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        b.type = 'square';
        b.frequency.setValueAtTime(beepFreqs[i], t);
        bg.gain.setValueAtTime(0.11, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        b.connect(bg);
        bg.connect(this.sfxGain);
        b.start(t);
        b.stop(t + 0.1);
      }
    }

    playUiClick(pitch = 680) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.035);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    playCalibrationTick(accent = false) {
      this.ensureContext();
      if (this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  NeuroBeat.AudioEngine = AudioEngine;
})(typeof window !== 'undefined' ? window : globalThis);
