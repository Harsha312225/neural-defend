(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});
  const Blueprints =
    NeuroBeat.Blueprints ||
    (typeof require === 'function' ? require('./track-blueprints.js') : null);

  /**
   * Deterministic white-noise generator for reproducible drums & sweeps.
   */
  function createNoiseGen(seed) {
    let s = (seed || 987654321) >>> 0;
    return function () {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return (s / 2147483648) - 1;
    };
  }

  /**
   * Renders a full stereo track buffer [left, right] at the requested sampleRate
   * strictly aligned to the track's BPM and predefined sections/chords/melodies.
   */
  function renderTrackPCM(track, sampleRate = 44100) {
    const durationSec = Blueprints.getTrackDurationSec(track);
    const totalSamples = Math.ceil(durationSec * sampleRate);
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);
    // Stereo wet FX send buffer (delay + reverb)
    const fxL = new Float32Array(totalSamples);
    const fxR = new Float32Array(totalSamples);

    const stepSec = 60 / track.bpm / 4;
    const beatSec = 60 / track.bpm;
    const profile = track.synthProfile;
    const rand = createNoiseGen(track.bpm * 1009 + track.bars * 37);

    // Helper to mix a mono or stereo sample cleanly
    function addStereo(idx, valL, valR, wet = 0) {
      if (idx < 0 || idx >= totalSamples) return;
      left[idx] += valL;
      right[idx] += valR;
      if (wet > 0) {
        fxL[idx] += valL * wet;
        fxR[idx] += valR * wet;
      }
    }

    // 1. KICK DRUMS
    function renderKick(startTime, style, gain = 0.85) {
      const startIdx = Math.floor(startTime * sampleRate);
      const dur = style === '808' ? 0.52 : style === 'retro' ? 0.34 : 0.3;
      const len = Math.floor(dur * sampleRate);
      let phase = 0;

      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        let freq, amp, drive;
        if (style === '808') {
          freq = 40 + 105 * Math.exp(-t / 0.024);
          amp = Math.exp(-t / 0.24) * (1 - Math.exp(-t / 0.002));
          drive = 1.9;
        } else if (style === 'retro') {
          freq = 50 + 115 * Math.exp(-t / 0.026);
          amp = Math.exp(-t / 0.13) * (1 - Math.exp(-t / 0.002));
          drive = 1.3;
        } else {
          freq = 47 + 135 * Math.exp(-t / 0.02);
          amp = Math.exp(-t / 0.12) * (1 - Math.exp(-t / 0.0015));
          drive = 1.5;
        }
        phase += (2 * Math.PI * freq) / sampleRate;
        const click = t < 0.006 ? Math.sin(2 * Math.PI * 1650 * t) * (1 - t / 0.006) * 0.32 : 0;
        const body = Math.tanh((Math.sin(phase) + click) * drive) * amp * gain;
        addStereo(idx, body, body, 0);
      }
    }

    // 2. SNARE / CLAP / GATED SNARE
    function renderSnare(startTime, style, gain = 0.52) {
      const startIdx = Math.floor(startTime * sampleRate);
      const dur = style === 'gated' ? 0.34 : style === 'clap' ? 0.24 : 0.18;
      const len = Math.floor(dur * sampleRate);
      let phase = 0;
      let lp = 0;
      let hpPrev = 0;

      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const n = rand();
        hpPrev = n - hpPrev * 0.65;
        lp = lp + 0.38 * (n - lp);

        let valL = 0;
        let valR = 0;
        if (style === 'clap') {
          const burst1 = Math.exp(-t / 0.018);
          const burst2 = t > 0.011 ? Math.exp(-(t - 0.011) / 0.02) : 0;
          const burst3 = t > 0.022 ? Math.exp(-(t - 0.022) / 0.065) : 0;
          const env = (burst1 * 0.6 + burst2 * 0.6 + burst3 * 0.9);
          phase += (2 * Math.PI * (195 - 50 * Math.min(1, t * 20))) / sampleRate;
          const tone = Math.sin(phase) * Math.exp(-t / 0.045) * 0.28;
          valL = (hpPrev * 0.55 * env + tone) * gain;
          valR = (rand() * 0.35 * env + hpPrev * 0.22 * env + tone) * gain;
        } else if (style === 'gated') {
          const gateEnv = t < 0.22 ? Math.exp(-t / 0.16) : Math.exp(-(t - 0.22) / 0.018) * 0.25;
          phase += (2 * Math.PI * (175 - 55 * Math.min(1, t * 18))) / sampleRate;
          const body = Math.sin(phase) * Math.exp(-t / 0.07) * 0.45;
          const noise = (hpPrev * 0.55 + lp * 0.35) * gateEnv;
          valL = (body + noise) * gain;
          valR = (body + (rand() * 0.45 + lp * 0.35) * gateEnv) * gain;
        } else {
          phase += (2 * Math.PI * (205 - 75 * Math.min(1, t * 25))) / sampleRate;
          const snap = Math.sin(phase) * Math.exp(-t / 0.04) * 0.55;
          const crisp = hpPrev * Math.exp(-t / 0.065) * 0.65;
          valL = (snap + crisp) * gain;
          valR = (snap + (crisp * 0.85 + rand() * Math.exp(-t / 0.065) * 0.15)) * gain;
        }
        addStereo(idx, valL, valR, style === 'gated' ? 0.38 : 0.24);
      }
    }

    // 3. HI-HAT / CRASH
    function renderHat(startTime, open = false, gain = 0.22, pan = 0) {
      const startIdx = Math.floor(startTime * sampleRate);
      const dur = open ? 0.26 : 0.055;
      const len = Math.floor(dur * sampleRate);
      const panL = Math.cos(((pan + 1) * Math.PI) / 4);
      const panR = Math.sin(((pan + 1) * Math.PI) / 4);
      let prev1 = 0, prev2 = 0;

      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const n = rand();
        // Steep 2-stage highpass for crisp metallic shimmer
        const hp1 = n - prev1 * 0.88;
        prev1 = n;
        const hp2 = hp1 - prev2 * 0.82;
        prev2 = hp1;
        // Metallic harmonic cluster
        const metal =
          (Math.sin(t * 2120) > 0 ? 0.2 : -0.2) +
          (Math.sin(t * 3190) > 0 ? 0.18 : -0.18) +
          (Math.sin(t * 4870) > 0 ? 0.15 : -0.15);
        const env = Math.exp(-t / (open ? 0.09 : 0.016)) * (1 - Math.exp(-t / 0.001));
        const s = (hp2 * 0.65 + metal * 0.25) * env * gain;
        addStereo(idx, s * panL, s * panR, open ? 0.25 : 0.08);
      }
    }

    function renderCrash(startTime, gain = 0.28) {
      const startIdx = Math.floor(startTime * sampleRate);
      const len = Math.floor(1.3 * sampleRate);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const n = rand();
        const hp = n - prev * 0.85;
        prev = n;
        const env = Math.exp(-t / 0.42) * (1 - Math.exp(-t / 0.004));
        const val = hp * env * gain;
        addStereo(idx, val * 0.92, val * 1.04, 0.35);
      }
    }

    // 4. RISER SWEEP
    function renderRiser(startTime, durSec, gain = 0.24) {
      const startIdx = Math.floor(startTime * sampleRate);
      const len = Math.floor(durSec * sampleRate);
      let bp = 0, lp = 0;
      let sweepPhase = 0;
      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const p = i / len;
        const cutoff = 0.03 + p * p * 0.55;
        const n = rand();
        lp = lp + cutoff * (n - lp);
        bp = bp + cutoff * (n - bp - lp * 0.85);
        const pitch = 140 + p * p * 780;
        sweepPhase += (2 * Math.PI * pitch) / sampleRate;
        const tone = Math.sin(sweepPhase) * 0.18;
        const env = Math.pow(p, 1.8) * (1 - Math.max(0, (p - 0.96) * 25));
        const val = (bp * 0.85 + tone) * env * gain;
        addStereo(idx, val, val * 0.95, 0.42);
      }
    }

    // 5. BASS NOTE (with sidechain ducking option)
    function renderBassNote(startTime, durSec, freq, style, gain = 0.38, sidechain = true) {
      const startIdx = Math.floor(startTime * sampleRate);
      const len = Math.floor((durSec + 0.03) * sampleRate);
      let p1 = 0, p2 = 0, pSub = 0, lp = 0;

      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const globalT = startTime + t;
        const attack = 1 - Math.exp(-t / 0.006);
        const release = t > durSec ? Math.exp(-(t - durSec) / 0.018) : 1;

        // Sidechain pump synced to quarter-note kicks
        let sc = 1;
        if (sidechain) {
          const beatPos = (globalT % beatSec) / beatSec;
          sc = 0.22 + 0.78 * Math.min(1, beatPos / 0.38);
        }

        let sig = 0;
        if (style === '808_sub') {
          const glideFreq = freq * (1 + 0.35 * Math.exp(-t / 0.02));
          pSub += (2 * Math.PI * glideFreq) / sampleRate;
          const sub = Math.sin(pSub);
          sig = Math.tanh(sub * 2.2) * 0.85;
        } else if (style === 'fm_bass') {
          p1 = (p1 + freq / sampleRate) % 1;
          p2 += (2 * Math.PI * freq * 2) / sampleRate;
          const fmMod = Math.sin(p2) * (1.8 * Math.exp(-t / 0.11) + 0.4);
          sig = Math.sin(2 * Math.PI * p1 + fmMod) * 0.75 + Math.sin(2 * Math.PI * p1) * 0.35;
        } else {
          // Warm dual-detuned saw + sub sine
          p1 = (p1 + freq / sampleRate) % 1;
          p2 = (p2 + (freq * 1.005) / sampleRate) % 1;
          pSub += (2 * Math.PI * freq) / sampleRate;
          const saw = ((p1 * 2 - 1) + (p2 * 2 - 1)) * 0.42;
          const cutoff = 0.08 + 0.26 * Math.exp(-t / 0.14);
          lp = lp + cutoff * (saw - lp);
          sig = lp * 0.78 + Math.sin(pSub) * 0.55;
        }

        const out = sig * attack * release * sc * gain;
        addStereo(idx, out, out, 0.04);
      }
    }

    // 6. CHORD / PAD / SUPERSAW
    function renderChord(startTime, durSec, noteNames, style, gain = 0.24, sidechain = true) {
      const startIdx = Math.floor(startTime * sampleRate);
      const releaseDur = style === 'warm_pad' ? 0.24 : 0.1;
      const len = Math.floor((durSec + releaseDur) * sampleRate);
      const freqs = noteNames.map(Blueprints.noteToFreq);
      const voices = [];
      for (let f = 0; f < freqs.length; f++) {
        // 3 detuned voices per chord note spread in stereo
        voices.push({ freq: freqs[f] * 0.994, p: (f * 0.17) % 1, panL: 0.85, panR: 0.45 });
        voices.push({ freq: freqs[f], p: (f * 0.31) % 1, panL: 0.7, panR: 0.7 });
        voices.push({ freq: freqs[f] * 1.006, p: (f * 0.53) % 1, panL: 0.45, panR: 0.85 });
      }
      let lpL = 0, lpR = 0;
      const voiceScale = 1 / Math.max(1, freqs.length * 1.4);

      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const globalT = startTime + t;
        const attack = style === 'warm_pad' ? (1 - Math.exp(-t / 0.12)) : (1 - Math.exp(-t / 0.015));
        const release = t > durSec ? Math.exp(-(t - durSec) / (releaseDur * 0.45)) : 1;

        let sc = 1;
        if (sidechain) {
          const beatPos = (globalT % beatSec) / beatSec;
          sc = 0.32 + 0.68 * Math.min(1, beatPos / 0.35);
        }

        let sumL = 0, sumR = 0;
        for (let v = 0; v < voices.length; v++) {
          const vo = voices[v];
          vo.p = (vo.p + vo.freq / sampleRate) % 1;
          const wave = vo.p * 2 - 1;
          sumL += wave * vo.panL;
          sumR += wave * vo.panR;
        }
        const cutoff = style === 'warm_pad' ? 0.14 : style === 'dark_pad' ? 0.11 : 0.32;
        lpL = lpL + cutoff * (sumL * voiceScale - lpL);
        lpR = lpR + cutoff * (sumR * voiceScale - lpR);
        const env = attack * release * sc * gain;
        addStereo(idx, lpL * env, lpR * env, 0.32);
      }
    }

    // 7. LEAD SYNTH / MEMPHIS COWBELL / ARP PLUCK
    function renderLeadNote(startTime, durSec, freq, style, gain = 0.25, pan = 0) {
      const startIdx = Math.floor(startTime * sampleRate);
      const tail = style === 'cowbell_lead' ? 0.18 : 0.14;
      const len = Math.floor((durSec + tail) * sampleRate);
      const panL = Math.cos(((pan + 1) * Math.PI) / 4);
      const panR = Math.sin(((pan + 1) * Math.PI) / 4);

      let p1 = 0, p2 = 0, p3 = 0, lp = 0;
      for (let i = 0; i < len; i++) {
        const idx = startIdx + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;

        let sig = 0;
        let env = 1;
        if (style === 'cowbell_lead') {
          // Classic TR-808 pitched cowbell ratio 1 : 1.481
          p1 = (p1 + freq / sampleRate) % 1;
          p2 = (p2 + (freq * 1.481) / sampleRate) % 1;
          const sq1 = p1 < 0.5 ? 1 : -1;
          const sq2 = p2 < 0.5 ? 1 : -1;
          const raw = (sq1 * 0.6 + sq2 * 0.55);
          // Resonant smoothing + overdrive
          lp = lp + 0.28 * (raw - lp);
          const clickEnv = Math.exp(-t / 0.015) * 0.4;
          const bodyEnv = Math.exp(-t / 0.13);
          sig = Math.tanh((lp * 1.6) + raw * clickEnv);
          env = (1 - Math.exp(-t / 0.0015)) * bodyEnv;
        } else if (style === 'pluck' || style === 'crystal' || style === 'dark_pluck' || style === 'retro_arp') {
          p1 = (p1 + freq / sampleRate) % 1;
          p2 = (p2 + (freq * 2.003) / sampleRate) % 1;
          const saw = (p1 * 2 - 1) * 0.7 + (p2 < 0.5 ? 0.25 : -0.25);
          const cutoff = 0.06 + 0.52 * Math.exp(-t / 0.07);
          lp = lp + cutoff * (saw - lp);
          env = (1 - Math.exp(-t / 0.002)) * Math.exp(-t / Math.max(0.08, durSec * 0.9));
          sig = lp;
        } else {
          // Expressive supersaw / analog brass lead with subtle vibrato
          const vib = 1 + 0.0035 * Math.sin(2 * Math.PI * 5.6 * t) * Math.min(1, t / 0.12);
          p1 = (p1 + (freq * vib) / sampleRate) % 1;
          p2 = (p2 + (freq * 1.006 * vib) / sampleRate) % 1;
          p3 = (p3 + (freq * 0.994 * vib) / sampleRate) % 1;
          const saw = ((p1 * 2 - 1) + (p2 * 2 - 1) * 0.7 + (p3 * 2 - 1) * 0.7) * 0.45;
          const cutoff = style === 'analog_brass'
            ? 0.18 + 0.35 * (1 - Math.exp(-t / 0.045))
            : 0.42 + 0.25 * Math.exp(-t / 0.1);
          lp = lp + cutoff * (saw - lp);
          const attack = 1 - Math.exp(-t / 0.008);
          const release = t > durSec ? Math.exp(-(t - durSec) / 0.07) : 1;
          env = attack * release;
          sig = lp;
        }

        const out = sig * env * gain;
        addStereo(idx, out * panL, out * panR, style === 'cowbell_lead' ? 0.36 : 0.44);
      }
    }

    // === SCHEDULE TRACK ARRANGEMENT ===
    for (let bar = 0; bar < track.bars; bar++) {
      const section = Blueprints.getSectionForBar(track, bar);
      const chord = track.chords[bar % track.chords.length];
      const barStartSec = bar * 16 * stepSec;
      const barDurSec = 16 * stepSec;

      // Section transition crash & riser
      if (bar === section.startBar && section.intensity >= 0.95) {
        renderCrash(barStartSec, 0.28);
      }
      if (section.riser && bar === section.endBar - 2) {
        renderRiser(barStartSec, barDurSec * 2, 0.22);
      }

      // Chords / Pads
      if (section.chords) {
        const chordGain = section.chords === 'full' ? 0.23 : section.chords === 'soft' ? 0.16 : 0.18;
        const sc = section.chords === 'full' || section.chords === 'soft';
        renderChord(barStartSec, barDurSec * 0.96, chord.notes, profile.padStyle, chordGain, sc);
      }

      // Drums & Bass per 16th step
      for (let s = 0; s < 16; s++) {
        const t = barStartSec + s * stepSec;
        const isFinalBuildBar = section.riser && bar === section.endBar - 1;

        // Kicks
        if (section.drums === 'intro' || section.drums === 'retro_intro' || section.drums === 'phonk_intro') {
          if (s % 4 === 0) renderKick(t, profile.kickStyle, 0.65);
        } else if (section.drums === 'half' || section.drums === 'phonk_half') {
          if (s === 0 || s === 10) renderKick(t, profile.kickStyle, 0.78);
        } else if (section.drums === 'phonk_main' || section.drums === 'phonk_drop' || section.drums === 'phonk_climax') {
          if (s === 0 || s === 6 || s === 10 || (section.drums === 'phonk_climax' && s === 14)) {
            renderKick(t, profile.kickStyle, 0.88);
          }
        } else if (section.drums === 'breakbeat') {
          if (s === 0 || s === 3 || s === 6 || s === 10) {
            renderKick(t, profile.kickStyle, 0.85);
          }
        } else {
          // Driving 4-on-the-floor
          if (s % 4 === 0) renderKick(t, profile.kickStyle, 0.88);
        }

        // Snares / Claps
        if (isFinalBuildBar) {
          // Snare roll rising into the drop!
          if (s % 2 === 0 || s >= 12) {
            renderSnare(t, profile.snareStyle, 0.25 + (s / 16) * 0.35);
          }
        } else if (section.drums === 'phonk_main' || section.drums === 'phonk_drop' || section.drums === 'phonk_climax' || section.drums === 'phonk_half') {
          if (s === 8) renderSnare(t, profile.snareStyle, 0.56);
        } else if (section.drums !== 'intro' && section.drums !== 'retro_intro' && section.drums !== 'phonk_intro') {
          if (s === 4 || s === 12) renderSnare(t, profile.snareStyle, 0.52);
        }

        // Hi-Hats
        if (section.drums === 'intro' || section.drums === 'retro_intro') {
          if (s % 4 === 2) renderHat(t, false, 0.14, 0.15);
        } else if (section.drums === 'phonk_drop' || section.drums === 'phonk_climax') {
          // Crispy trap hats + triplet rolls on beat 4
          if (s % 2 === 0 || s >= 12) renderHat(t, false, 0.19, (s % 4 === 0 ? -0.25 : 0.25));
          if (s === 14) renderHat(t + stepSec * 0.5, false, 0.14, 0.35);
        } else if (section.drums === 'climax') {
          renderHat(t, s % 4 === 2, s % 2 === 0 ? 0.15 : 0.2, s % 2 === 0 ? -0.2 : 0.2);
        } else if (section.drums !== 'phonk_intro') {
          if (s % 4 === 2) renderHat(t, section.intensity >= 0.95, 0.21, 0.15);
          else if (s % 2 === 1 && section.intensity >= 0.65) renderHat(t, false, 0.12, -0.2);
        }

        // Basslines
        const rootFreq = Blueprints.noteToFreq(chord.root);
        if (section.bass === 'pulse') {
          if (s % 4 === 0) renderBassNote(t, stepSec * 2.5, rootFreq, profile.bassStyle, 0.32, true);
        } else if (section.bass === 'offbeat') {
          if (s % 4 === 2) renderBassNote(t, stepSec * 1.8, rootFreq, profile.bassStyle, 0.36, true);
        } else if (section.bass === 'pump') {
          if (s % 2 === 0) renderBassNote(t, stepSec * 1.7, s % 4 === 2 ? rootFreq * 2 : rootFreq, profile.bassStyle, 0.39, true);
        } else if (section.bass === 'analog16') {
          const oct = (s % 4 === 2 || s % 4 === 3) ? 2 : 1;
          renderBassNote(t, stepSec * 0.85, rootFreq * oct, profile.bassStyle, 0.34, true);
        } else if (section.bass === '808') {
          if (s === 0 || s === 6 || s === 10) {
            const slideMult = s === 10 && bar % 2 === 1 ? 1.5 : 1;
            renderBassNote(t, stepSec * 3.8, rootFreq * slideMult, '808_sub', 0.44, false);
          }
        } else if (section.bass === 'fm_bounce') {
          if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
            const oct = s === 6 || s === 14 ? 2 : 1;
            renderBassNote(t, stepSec * 1.4, rootFreq * oct, 'fm_bass', 0.37, true);
          }
        } else if (section.bass === 'sustained') {
          if (s === 0) renderBassNote(t, barDurSec * 0.95, rootFreq, profile.bassStyle, 0.3, false);
        } else if (section.bass === 'sub_sparse') {
          if (s === 0 || s === 8) renderBassNote(t, stepSec * 4, rootFreq, '808_sub', 0.34, false);
        }

        // Arpeggio Plucks
        if (section.arp && s % 2 === 0) {
          const runStep = section.arp === 'hyper' || (s % 4 === 0 || section.arp === 'drive');
          if (runStep) {
            const arpNote = chord.notes[(s / 2) % chord.notes.length];
            const arpFreq = Blueprints.noteToFreq(arpNote) * (s >= 8 ? 2 : 1);
            const arpGain = section.arp === 'soft' ? 0.1 : section.arp === 'hyper' ? 0.15 : 0.13;
            renderLeadNote(t, stepSec * 1.4, arpFreq, profile.arpStyle, arpGain, (s % 4 === 0 ? -0.35 : 0.35));
          }
        }
      }

      // Lead Melody / Cowbell (every 4-bar phrase)
      if (section.lead && bar % 4 === 0) {
        const mel = track.melodies[section.lead];
        if (mel) {
          for (let m = 0; m < mel.length; m++) {
            const [stepOff, noteName, durSteps] = mel[m];
            const globalStep = bar * 16 + stepOff;
            if (globalStep >= track.bars * 16) continue;
            const noteTime = globalStep * stepSec;
            const noteFreq = Blueprints.noteToFreq(noteName);
            const noteGain = profile.leadStyle === 'cowbell_lead' ? 0.25 : 0.24;
            renderLeadNote(noteTime, durSteps * stepSec, noteFreq, profile.leadStyle, noteGain, (m % 2 === 0 ? -0.15 : 0.15));
          }
        }
      }
    }

    // === MASTERING: STEREO PING-PONG DELAY + ROOM REVERB + SOFT LIMITER ===
    const delaySamplesL = Math.floor(stepSec * 3 * sampleRate); // Dotted 8th
    const delaySamplesR = Math.floor(stepSec * 6 * sampleRate); // Dotted quarter
    const fb = profile.delayFeedback || 0.32;
    const revMix = profile.reverbMix || 0.25;

    // Simple multi-tap Schroeder-inspired stereo diffuser
    const tap1 = Math.floor(0.029 * sampleRate);
    const tap2 = Math.floor(0.047 * sampleRate);
    const tap3 = Math.floor(0.073 * sampleRate);

    for (let i = 0; i < totalSamples; i++) {
      if (i >= delaySamplesL) {
        fxL[i] += fxR[i - delaySamplesL] * fb;
      }
      if (i >= delaySamplesR) {
        fxR[i] += fxL[i - delaySamplesR] * fb;
      }
      let revL = 0;
      let revR = 0;
      if (i >= tap3) {
        revL = (fxL[i - tap1] * 0.45 + fxR[i - tap2] * 0.35 + fxL[i - tap3] * 0.25) * revMix;
        revR = (fxR[i - tap1] * 0.45 + fxL[i - tap2] * 0.35 + fxR[i - tap3] * 0.25) * revMix;
      }
      left[i] += fxL[i] * 0.55 + revL;
      right[i] += fxR[i] * 0.55 + revR;
    }

    // Peak scan & warm soft-limiting normalize to ~0.92
    let peak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const aL = Math.abs(left[i]);
      const aR = Math.abs(right[i]);
      if (aL > peak) peak = aL;
      if (aR > peak) peak = aR;
    }
    const preGain = peak > 0.001 ? Math.min(1.8, 1.05 / peak) : 1;
    for (let i = 0; i < totalSamples; i++) {
      left[i] = Math.tanh(left[i] * preGain) * 0.94;
      right[i] = Math.tanh(right[i] * preGain) * 0.94;
    }

    // Smooth 40ms fade-out at very end to guarantee zero click
    const fadeSamples = Math.min(totalSamples, Math.floor(0.05 * sampleRate));
    for (let i = 0; i < fadeSamples; i++) {
      const g = i / fadeSamples;
      const idx = totalSamples - 1 - i;
      left[idx] *= g;
      right[idx] *= g;
    }

    return { left, right, sampleRate, totalSamples, durationSec };
  }

  /**
   * Builds a Web Audio API AudioBuffer directly from renderTrackPCM (for file:// fallback).
   */
  function createAudioBuffer(audioCtx, track) {
    const sr = audioCtx.sampleRate || 44100;
    const pcm = renderTrackPCM(track, sr);
    const buffer = audioCtx.createBuffer(2, pcm.totalSamples, sr);
    buffer.copyToChannel(pcm.left, 0);
    buffer.copyToChannel(pcm.right, 1);
    return buffer;
  }

  NeuroBeat.Synth = {
    renderTrackPCM,
    createAudioBuffer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NeuroBeat.Synth;
  }
})(typeof window !== 'undefined' ? window : globalThis);
