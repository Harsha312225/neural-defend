(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  const SCAMMER_CAPTIONS = [
    'BRO TRUSTED THE WRONG BEAT.',
    'YOUR EARS PASSED. YOUR FINGERS FAILED.',
    'THAT TILE WAS NOT YOUR FRIEND.',
    'NEUROCALL WOULD LIKE TO HAVE A WORD.'
  ];

  const SCAMMER_TITLES = [
    'CERTIFIED CLICKBAIT VICTIM',
    'PHISHED ON THE DROP',
    'ROBOCALL GROOVE CASUALTY',
    'SPAM-CLICKED IN 4K',
    'GULLIBLE BEAT RUNNER',
    'ZERO FIREWALL REFLEX'
  ];

  const SCAMMER_SPEECHES = [
    'FREE 999x COMBO?!',
    'CLAIM UR BEAT PRIZE!',
    'TOTALLY REAL TILE!!',
    'CLICK ME TRUST BRO',
    'URGENT: UR COMBO EXPIRED'
  ];

  const KEY_TO_LANE = {
    KeyD: 0,
    KeyF: 1,
    KeyJ: 2,
    KeyK: 3,
    Digit1: 0,
    Digit2: 1,
    Digit3: 2,
    Digit4: 3
  };

  function boot() {
    const Blueprints = NeuroBeat.Blueprints;
    const Storage = NeuroBeat.Storage;
    const ShareCard = NeuroBeat.ShareCard;

    let save = Storage.loadState();
    const audio = new NeuroBeat.AudioEngine();
    audio.setVolume(save.settings.volume);
    audio.setSfxVolume(save.settings.sfxVolume);
    audio.setMuted(save.settings.muted);
    audio.setCalibrationMs(save.settings.calibrationMs);

    let selectedDifficulty = 'normal';
    let selectedMode = 'standard'; // 'standard' | 'endless'
    let currentRunConfig = null;
    let lastShareSummary = null;
    let previewingId = null;
    let isLaunching = false;
    let eqAnimId = null;

    // Calibration tester state
    let calTimer = null;
    let calBeatTimes = [];
    let calOffsets = [];
    let calLastBeatTs = 0;

    // DOM refs
    const screens = {
      home: document.getElementById('screen-home'),
      game: document.getElementById('screen-game')
    };

    const canvas = document.getElementById('game-canvas');
    const wingEq = document.getElementById('wing-eq');
    for (let i = 0; i < 16; i++) {
      wingEq.appendChild(document.createElement('span'));
    }

    const engine = new NeuroBeat.GameEngine(canvas, audio, {
      onHudUpdate: updateHud,
      onRunEnd: handleRunEnd
    });

    // ==================== NAVIGATION & TOASTS ====================
    function showScreen(name) {
      Object.keys(screens).forEach((k) => {
        screens[k].classList.toggle('screen-active', k === name);
      });
      if (name === 'game') {
        engine.resize();
        startEqAnimation();
      } else {
        stopEqAnimation();
      }
    }

    function openModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.remove('hidden');
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
      if (id === 'modal-settings') stopCalibrationTest();
    }

    function closeAllModals() {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      stopCalibrationTest();
    }

    function showToast(badge, title, subtitle) {
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      toast.className = 'toast';
      toast.innerHTML = `
        <span class="toast-badge">${badge}</span>
        <div class="toast-body">
          <strong>${title}</strong>
          <span>${subtitle}</span>
        </div>
      `;
      container.appendChild(toast);
      setTimeout(() => {
        toast.remove();
      }, 3800);
    }

    // ==================== HOME SCREEN RENDERING ====================
    function renderHome() {
      renderDailyCard();
      renderHomeStats();
      renderTrackGrid();
      syncMuteIcons();
    }

    function renderDailyCard() {
      const daily = Storage.getDailyChallenge();
      const done = Boolean(save.dailyCompleted[daily.dateKey]);
      document.getElementById('daily-date-label').textContent = daily.dateKey;
      document.getElementById('daily-track-name').textContent = daily.track.title;
      document.getElementById('daily-meta').textContent =
        `${daily.track.genre.toUpperCase()} • ${daily.difficulty.toUpperCase()} • TARGET ${daily.targetScore.toLocaleString()}`;
      const badge = document.getElementById('daily-status-badge');
      badge.textContent = done ? 'COMPLETED ✓' : 'DAILY BONUS';
      badge.classList.toggle('done', done);
    }

    function renderHomeStats() {
      document.getElementById('home-stat-cleared').textContent = save.stats.songsCleared;
      document.getElementById('home-stat-combo').textContent = `${save.stats.maxComboEver}x`;
      document.getElementById('home-stat-dodged').textContent = save.stats.scammersDodgedTotal;
      document.getElementById('home-stat-endless').textContent =
        save.stats.endlessBestWave > 0 ? `W${save.stats.endlessBestWave}` : '—';
    }

    function formatDuration(sec) {
      const m = Math.floor(sec / 60);
      const s = Math.round(sec % 60);
      return `${m}:${String(s).padStart(2, '0')}`;
    }

    function renderTrackGrid() {
      const grid = document.getElementById('track-grid');
      grid.innerHTML = '';

      Blueprints.TRACKS.forEach((track) => {
        const recKey = Storage.getRecordKey(track.id, selectedDifficulty);
        const rec = save.records[recKey];
        const dur = formatDuration(Blueprints.getTrackDurationSec(track));
        const isPrev = previewingId === track.id;

        const card = document.createElement('article');
        card.className = `track-card${isPrev ? ' previewing' : ''}`;
        card.style.setProperty('--track-accent', track.accentColor);
        card.style.setProperty('--track-secondary', track.secondaryColor);

        card.innerHTML = `
          <div class="track-card-top">
            <span class="genre-badge">${track.genre} • ${track.difficultyTag}</span>
            <span class="track-bpm">${track.bpm} BPM • ${dur}</span>
          </div>
          <div>
            <h3 class="track-title">${track.title}</h3>
            <div class="track-artist">${track.artist} • ${track.license}</div>
          </div>
          <p class="track-desc">${track.description}</p>
          <div class="track-record-row">
            <div class="track-record-left">
              <span>BEST: <strong>${rec ? rec.score.toLocaleString() : '—'}</strong></span>
              <span>COMBO: <strong>${rec ? rec.maxCombo + 'x' : '—'}</strong></span>
            </div>
            <span class="record-grade">${rec ? (rec.cleared ? rec.grade + ' ✓' : rec.grade) : 'NEW'}</span>
          </div>
          <div class="track-actions">
            <button class="btn-preview ${isPrev ? 'playing' : ''}" data-preview="${track.id}">
              <span class="mini-eq"><i></i><i></i><i></i></span>
              <span>${isPrev ? 'STOP' : 'PREVIEW'}</span>
            </button>
            <button class="btn btn-primary btn-play-track" data-play="${track.id}">
              ${selectedMode === 'endless' ? 'START ENDLESS ∞' : 'PLAY TRACK'}
            </button>
          </div>
        `;

        grid.appendChild(card);
      });

      grid.querySelectorAll('[data-preview]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-preview');
          audio.ensureContext();
          audio.playUiClick(740);
          if (previewingId === id) {
            audio.stopPreview();
            previewingId = null;
            renderTrackGrid();
            return;
          }
          const track = Blueprints.TRACKS.find((t) => t.id === id);
          if (!track) return;
          previewingId = id;
          renderTrackGrid();
          await audio.playPreview(track, (activeId, state) => {
            if (state === 'stopped') {
              previewingId = null;
              renderTrackGrid();
            }
          });
        });
      });

      grid.querySelectorAll('[data-play]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-play');
          const track = Blueprints.TRACKS.find((t) => t.id === id);
          if (!track) return;
          launchGame({
            track,
            difficultyId: selectedDifficulty,
            mode: selectedMode,
            dailySeed: 0
          });
        });
      });
    }

    // ==================== GAME LAUNCH & HUD ====================
    async function launchGame(config) {
      if (isLaunching) return;
      isLaunching = true;
      try {
        audio.ensureContext();
        audio.stopPreview();
        previewingId = null;
        closeAllModals();
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }

        currentRunConfig = config;
        const skin = Storage.getSkinById(save.settings.activeSkin);

        document.getElementById('hud-track-title').textContent = config.track.title;
        document.getElementById('hud-diff-tag').textContent =
          config.mode === 'endless'
            ? `${config.difficultyId.toUpperCase()} • ENDLESS`
            : config.mode === 'daily'
              ? `${config.difficultyId.toUpperCase()} • DAILY`
              : config.difficultyId.toUpperCase();

        showScreen('game');
        await engine.startRun({
          track: config.track,
          difficultyId: config.difficultyId,
          mode: config.mode,
          skin,
          dailySeed: config.dailySeed || 0,
          showKeyHints: save.settings.showKeyHints
        });
      } finally {
        isLaunching = false;
      }
    }

    function updateHud(hud) {
      document.getElementById('hud-score').textContent = hud.score.toLocaleString();
      document.getElementById('hud-accuracy').textContent = `${hud.accuracy.toFixed(1)}%`;
      document.getElementById('hud-track-title').textContent = hud.trackTitle;
      document.getElementById('hud-section-pill').textContent =
        currentRunConfig && currentRunConfig.mode === 'endless'
          ? `WAVE ${hud.wave} • ${hud.section}`
          : hud.section;

      const hp = Math.round(hud.health);
      const hpBar = document.getElementById('hud-health-bar');
      hpBar.style.width = `${hp}%`;
      hpBar.classList.toggle('warn', hp <= 50 && hp > 25);
      hpBar.classList.toggle('critical', hp <= 25);
      document.getElementById('hud-health-val').textContent = `${hp}%`;

      document.getElementById('wing-combo').textContent = `${hud.combo}x`;
      document.getElementById('wing-mult').textContent = `${hud.multiplier}x MULTIPLIER`;
      document.getElementById('wing-progress-fill').style.width = `${Math.round(hud.progress * 100)}%`;
      document.getElementById('wing-wave-label').textContent =
        currentRunConfig && currentRunConfig.mode === 'endless'
          ? `WAVE ${hud.wave} • ${Math.round(hud.progress * 100)}%`
          : `${Math.round(hud.progress * 100)}% COMPLETE`;

      document.getElementById('wing-dodged').textContent = engine.scammersDodged;
      document.getElementById('wing-signals').textContent = engine.signalsCollected;

      const mobileCombo = document.getElementById('highway-combo-float');
      if (hud.combo >= 5) {
        mobileCombo.textContent = `${hud.combo}x`;
        mobileCombo.style.opacity = '1';
      } else {
        mobileCombo.style.opacity = '0';
      }
    }

    function startEqAnimation() {
      stopEqAnimation();
      const bars = wingEq.querySelectorAll('span');
      const loop = () => {
        if (!screens.game.classList.contains('screen-active')) return;
        const spec = audio.getSpectrumBars(bars.length);
        for (let i = 0; i < bars.length; i++) {
          const h = Math.max(5, Math.round(spec[i] * 70));
          bars[i].style.height = `${h}px`;
        }
        eqAnimId = requestAnimationFrame(loop);
      };
      eqAnimId = requestAnimationFrame(loop);
    }

    function stopEqAnimation() {
      if (eqAnimId) {
        cancelAnimationFrame(eqAnimId);
        eqAnimId = null;
      }
    }

    function buildPersonalizedScammerMessage(result, baseCaption) {
      const pct = Math.round(result.progress * 100);
      if (result.maxCombo >= 40) {
        return `${result.maxCombo}x combo wiped out by one shady ringtone. ${baseCaption}`;
      }
      if (result.mode !== 'endless' && pct < 15) {
        return `Eliminated at ${pct}%—a scammer-trap speedrun! ${baseCaption}`;
      }
      if (result.accuracy >= 94) {
        return `${result.accuracy.toFixed(1)}% accuracy on the music, 0% immunity to bait. ${baseCaption}`;
      }
      if (result.scammersDodged >= 6) {
        return `Dodged ${result.scammersDodged} fake tiles, then clicked #${result.scammersDodged + 1}. ${baseCaption}`;
      }
      return `Caught on ${result.trackTitle} at ${pct}%. ${baseCaption}`;
    }

    function getDemoPageUrl() {
      try {
        return new URL('neurocall-demo.html', global.location.href).href;
      } catch (_e) {
        return 'neurocall-demo.html';
      }
    }

    // ==================== RUN END & FUNNY SCAMMER ELIMINATION ====================
    function handleRunEnd(result) {
      const outcome = Storage.recordRunResult(save, result);

      // Show unlock toasts
      outcome.newlyUnlockedAchievements.forEach((a) => {
        showToast(a.badge, `Badge Unlocked: ${a.name}`, a.desc);
      });
      outcome.newlyUnlockedSkins.forEach((s) => {
        showToast('SKIN', `Skin Unlocked: ${s.name}`, s.desc);
      });

      const unlockHtml = buildUnlocksHtml(outcome);

      if (result.deathReason === 'scammer') {
        const baseCaption = SCAMMER_CAPTIONS[Math.floor(Math.random() * SCAMMER_CAPTIONS.length)];
        const caption = buildPersonalizedScammerMessage(result, baseCaption);
        const titleBadge = SCAMMER_TITLES[Math.floor(Math.random() * SCAMMER_TITLES.length)];
        const speech = SCAMMER_SPEECHES[Math.floor(Math.random() * SCAMMER_SPEECHES.length)];

        document.getElementById('scammer-speech').textContent = speech;
        document.getElementById('scammer-caption').textContent = caption;
        document.getElementById('scammer-title-badge').textContent = `TITLE: ${titleBadge}`;
        document.getElementById('scammer-score').textContent = result.score.toLocaleString();
        document.getElementById('scammer-accuracy').textContent = `${result.accuracy.toFixed(1)}%`;
        document.getElementById('scammer-combo').textContent = `${result.maxCombo}x`;
        document.getElementById('scammer-progress').textContent =
          result.mode === 'endless' ? `W${result.wave}` : `${Math.round(result.progress * 100)}%`;

        const unlockEl = document.getElementById('scammer-unlocks');
        unlockEl.innerHTML = unlockHtml;
        unlockEl.classList.toggle('hidden', !unlockHtml);

        lastShareSummary = Object.assign({}, result, {
          caption: baseCaption,
          titleBadge,
          grade: outcome.grade,
          playerName: save.settings.playerName
        });

        openModal('modal-scammer');
      } else {
        const kicker = document.getElementById('result-kicker');
        const headline = document.getElementById('result-headline');
        const gradeEl = document.getElementById('result-grade');
        const ncMsg = document.getElementById('result-neurocall-msg');
        const lossDiscovery = document.getElementById('result-loss-discovery');
        const victoryFoot = document.getElementById('result-neurocall-foot');

        if (result.cleared) {
          kicker.textContent = 'SIGNAL VERIFIED // TRACK COMPLETE';
          kicker.style.color = '#34d399';
          headline.textContent = result.mode === 'daily' ? 'DAILY CHALLENGE CLEARED!' : 'TRACK SURVIVED!';
          ncMsg.textContent = `You cleared ${result.trackTitle} and avoided ${result.scammersDodged} scammer tiles. Explore how NeuroCall helps organisations address business call security.`;

          lossDiscovery.classList.add('hidden');
          victoryFoot.classList.remove('hidden');

          const demoUrl = getDemoPageUrl();
          document.getElementById('result-demo-link').href = demoUrl;
          if (NeuroBeat.QRCode) {
            NeuroBeat.QRCode.renderToCanvas(document.getElementById('result-demo-qr'), demoUrl, {
              size: 112,
              quietZone: 2
            });
          }
        } else {
          kicker.textContent = 'SIGNAL LOST // CONNECTION DROPPED';
          kicker.style.color = '#fb923c';
          headline.textContent = result.mode === 'endless' ? `ENDED ON WAVE ${result.wave}` : 'SIGNAL OVERLOADED';

          lossDiscovery.classList.remove('hidden');
          victoryFoot.classList.add('hidden');
        }

        document.getElementById('result-track-meta').textContent =
          `${result.trackTitle} • ${result.difficulty.toUpperCase()} • ${result.mode.toUpperCase()}`;
        gradeEl.textContent = outcome.grade;
        document.getElementById('result-new-best').classList.toggle('hidden', !outcome.isNewBest);

        document.getElementById('result-score').textContent = result.score.toLocaleString();
        document.getElementById('result-combo').textContent = `${result.maxCombo}x`;
        document.getElementById('result-accuracy').textContent = `${result.accuracy.toFixed(1)}%`;
        document.getElementById('result-dodged').textContent = result.scammersDodged;

        document.getElementById('res-perfect').textContent = result.perfectCount;
        document.getElementById('res-good').textContent = result.goodCount;
        document.getElementById('res-miss').textContent = result.missCount;
        document.getElementById('res-signals').textContent = result.signalsCollected;

        const unlockEl = document.getElementById('result-unlocks');
        unlockEl.innerHTML = unlockHtml;
        unlockEl.classList.toggle('hidden', !unlockHtml);

        lastShareSummary = Object.assign({}, result, {
          grade: outcome.grade,
          playerName: save.settings.playerName
        });

        openModal('modal-result');
      }

      renderHome();
    }

    function buildUnlocksHtml(outcome) {
      const parts = [];
      outcome.newlyUnlockedAchievements.forEach((a) => {
        parts.push(`<div>★ <strong>Badge Unlocked:</strong> ${a.name} — ${a.desc}</div>`);
      });
      outcome.newlyUnlockedSkins.forEach((s) => {
        parts.push(`<div>◆ <strong>Tile Skin Unlocked:</strong> ${s.name}</div>`);
      });
      return parts.join('');
    }

    // ==================== MODALS: SHARE, SKINS, ACHIEVEMENTS, LEADERBOARD, SETTINGS ====================
    function openShareModal() {
      if (!lastShareSummary) return;
      const dataUrl = ShareCard.generateScoreCardDataUrl(lastShareSummary);
      document.getElementById('share-card-img').src = dataUrl;
      openModal('modal-share');
    }

    function renderSkinsModal() {
      const list = document.getElementById('skins-list');
      list.innerHTML = '';
      Storage.SKINS.forEach((skin) => {
        const unlocked = save.unlockedSkins.includes(skin.id);
        const equipped = save.settings.activeSkin === skin.id;

        const card = document.createElement('div');
        card.className = `skin-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;
        card.innerHTML = `
          <div class="skin-swatches">
            ${skin.laneColors.map((c) => `<span class="skin-swatch" style="background:${c}"></span>`).join('')}
          </div>
          <strong>${skin.name}</strong>
          <span style="font-size:12px;color:#94a3b8">${skin.desc}</span>
          <span style="font-size:11px;color:${unlocked ? '#34d399' : '#fbbf24'}">
            ${unlocked ? (equipped ? 'EQUIPPED' : 'UNLOCKED') : 'LOCKED: ' + skin.unlockText}
          </span>
          <button class="btn btn-sm ${equipped ? 'btn-secondary' : 'btn-primary'}" ${unlocked ? '' : 'disabled'}>
            ${equipped ? 'ACTIVE SKIN' : unlocked ? 'EQUIP SKIN' : 'LOCKED'}
          </button>
        `;

        if (unlocked && !equipped) {
          card.querySelector('button').addEventListener('click', () => {
            audio.playUiClick(820);
            save.settings.activeSkin = skin.id;
            Storage.saveState(save);
            engine.setSkin(skin);
            renderSkinsModal();
          });
        }
        list.appendChild(card);
      });
    }

    function renderAchievementsModal() {
      const list = document.getElementById('achievements-list');
      list.innerHTML = '';
      Storage.ACHIEVEMENTS.forEach((ach) => {
        const unlocked = save.unlockedAchievements.includes(ach.id);
        const card = document.createElement('div');
        card.className = `ach-card${ach.neurocall ? ' neurocall' : ''}${unlocked ? '' : ' locked'}`;
        card.innerHTML = `
          <div class="ach-badge">${unlocked ? ach.badge : '?'}</div>
          <div class="ach-meta">
            <strong>${ach.name}</strong>
            <span>${ach.desc}</span>
            ${ach.neurocall ? '<span class="ach-nc-tag">NEUROCALL BADGE</span>' : ''}
          </div>
        `;
        list.appendChild(card);
      });
    }

    let currentLbFilter = 'all';
    function renderLeaderboardModal() {
      const wrap = document.getElementById('leaderboard-table-wrap');
      const rows = save.leaderboard.filter((entry) => {
        if (currentLbFilter === 'endless') return entry.mode === 'endless';
        if (currentLbFilter === 'daily') return entry.mode === 'daily';
        return true;
      });

      if (!rows.length) {
        wrap.innerHTML = '<p style="padding:20px;text-align:center;color:#94a3b8">No runs recorded in this category yet.</p>';
        return;
      }

      const tableRows = rows
        .slice(0, 20)
        .map((r, idx) => `
          <tr class="${r.isNpc ? '' : 'is-player'}">
            <td>#${idx + 1}</td>
            <td><strong>${escapeHtml(r.player)}</strong>${r.isNpc ? ' <small style="color:#64748b">(ARCADE)</small>' : ''}</td>
            <td>${escapeHtml(r.trackTitle)}</td>
            <td>${r.difficulty.toUpperCase()}${r.mode !== 'standard' ? ' · ' + r.mode.toUpperCase() : ''}</td>
            <td><strong>${r.score.toLocaleString()}</strong></td>
            <td>${r.maxCombo}x</td>
            <td>${r.grade}</td>
          </tr>
        `)
        .join('');

      wrap.innerHTML = `
        <table class="lb-table">
          <thead>
            <tr>
              <th>#</th>
              <th>PLAYER</th>
              <th>TRACK</th>
              <th>DIFF / MODE</th>
              <th>SCORE</th>
              <th>COMBO</th>
              <th>GRADE</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      `;
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[ch]);
    }

    // ==================== CALIBRATION & SETTINGS ====================
    function syncSettingsUI() {
      const volPct = Math.round(save.settings.volume * 100);
      const sfxPct = Math.round(save.settings.sfxVolume * 100);
      document.getElementById('set-volume').value = volPct;
      document.getElementById('set-volume-val').textContent = `${volPct}%`;
      document.getElementById('pause-volume').value = volPct;
      document.getElementById('pause-volume-val').textContent = `${volPct}%`;

      document.getElementById('set-sfx-volume').value = sfxPct;
      document.getElementById('set-sfx-volume-val').textContent = `${sfxPct}%`;
      document.getElementById('set-key-hints').checked = save.settings.showKeyHints;
      document.getElementById('set-calibration').value = save.settings.calibrationMs;
      document.getElementById('cal-offset-val').textContent = `${save.settings.calibrationMs} ms`;
      document.getElementById('input-player-name').value = save.settings.playerName;
      syncMuteIcons();
    }

    function syncMuteIcons() {
      const icon = save.settings.muted ? '🔇' : '🔊';
      document.getElementById('btn-home-mute').textContent = icon;
      document.getElementById('btn-game-mute').textContent = icon;
    }

    function toggleMute() {
      audio.ensureContext();
      save.settings.muted = !save.settings.muted;
      audio.setMuted(save.settings.muted);
      Storage.saveState(save);
      syncMuteIcons();
    }

    function startCalibrationTest() {
      stopCalibrationTest();
      audio.ensureContext();
      calBeatTimes = [];
      calOffsets = [];
      const ring = document.getElementById('cal-pulse-ring');
      const tapBtn = document.getElementById('btn-cal-tap');
      const toggleBtn = document.getElementById('btn-cal-toggle');
      const statusText = document.getElementById('cal-status-text');
      const subText = document.getElementById('cal-sub-text');

      tapBtn.disabled = false;
      toggleBtn.textContent = 'STOP TEST';
      statusText.textContent = 'Tap on every pulse (0/6 samples)';
      subText.textContent = 'Listen closely and press TAP BEAT or Spacebar in rhythm.';

      let beatIndex = 0;
      const fireBeat = () => {
        const now = performance.now();
        calLastBeatTs = now;
        calBeatTimes.push(now);
        if (calBeatTimes.length > 8) calBeatTimes.shift();

        audio.playCalibrationTick(beatIndex % 4 === 0);
        ring.classList.add('beat');
        setTimeout(() => ring.classList.remove('beat'), 110);
        beatIndex++;
      };

      fireBeat();
      calTimer = setInterval(fireBeat, 500); // 120 BPM
    }

    function stopCalibrationTest() {
      if (calTimer) {
        clearInterval(calTimer);
        calTimer = null;
      }
      document.getElementById('btn-cal-tap').disabled = true;
      document.getElementById('btn-cal-toggle').textContent = 'START TEST';
      document.getElementById('cal-pulse-ring').classList.remove('beat');
    }

    function recordCalibrationTap() {
      if (!calTimer || calBeatTimes.length === 0) return;
      const now = performance.now();
      // Find nearest beat timestamp (either last or upcoming predicted +500ms)
      const nextBeat = calLastBeatTs + 500;
      const dLast = now - calLastBeatTs;
      const dNext = now - nextBeat;
      const delta = Math.abs(dLast) <= Math.abs(dNext) ? dLast : dNext;
      if (Math.abs(delta) > 220) return;

      calOffsets.push(delta);
      const count = calOffsets.length;
      document.getElementById('cal-status-text').textContent = `Measured ${count}/6 taps`;

      if (count >= 6) {
        const sorted = calOffsets.slice().sort((a, b) => a - b);
        const median = (sorted[2] + sorted[3]) / 2;
        const rounded = Math.max(-150, Math.min(150, Math.round(median / 5) * 5));
        save.settings.calibrationMs = rounded;
        audio.setCalibrationMs(rounded);
        Storage.saveState(save);
        syncSettingsUI();
        document.getElementById('cal-status-text').textContent = `Calibrated to ${rounded} ms!`;
        document.getElementById('cal-sub-text').textContent = 'Saved automatically to your profile.';
        stopCalibrationTest();
      }
    }

    // ==================== EVENT WIRING ====================
    // Difficulty & Mode buttons
    document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.ensureContext();
        audio.playUiClick(640);
        selectedDifficulty = btn.getAttribute('data-diff');
        document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderTrackGrid();
      });
    });

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.ensureContext();
        audio.playUiClick(700);
        selectedMode = btn.getAttribute('data-mode');
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderTrackGrid();
      });
    });

    document.getElementById('btn-play-daily').addEventListener('click', () => {
      const daily = Storage.getDailyChallenge();
      launchGame({
        track: daily.track,
        difficultyId: daily.difficulty,
        mode: 'daily',
        dailySeed: daily.seed
      });
    });

    // Top bar modal openers
    document.getElementById('btn-open-skins').addEventListener('click', () => {
      audio.ensureContext();
      audio.playUiClick();
      renderSkinsModal();
      openModal('modal-skins');
    });

    document.getElementById('btn-open-achievements').addEventListener('click', () => {
      audio.ensureContext();
      audio.playUiClick();
      renderAchievementsModal();
      openModal('modal-achievements');
    });

    document.getElementById('btn-open-leaderboard').addEventListener('click', () => {
      audio.ensureContext();
      audio.playUiClick();
      renderLeaderboardModal();
      openModal('modal-leaderboard');
    });

    document.getElementById('btn-open-settings').addEventListener('click', () => {
      audio.ensureContext();
      audio.playUiClick();
      syncSettingsUI();
      openModal('modal-settings');
    });

    document.getElementById('btn-home-mute').addEventListener('click', toggleMute);
    document.getElementById('btn-game-mute').addEventListener('click', toggleMute);

    // Close modal buttons
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close'));
      });
    });

    // Gameplay controls
    document.getElementById('btn-game-pause').addEventListener('click', () => {
      if (engine.state === 'playing') {
        engine.pause();
        syncSettingsUI();
        openModal('modal-pause');
      }
    });

    document.getElementById('btn-game-restart').addEventListener('click', () => {
      if (currentRunConfig) launchGame(currentRunConfig);
    });

    document.getElementById('btn-resume').addEventListener('click', async () => {
      closeModal('modal-pause');
      await engine.resume();
    });

    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      if (currentRunConfig) launchGame(currentRunConfig);
    });

    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      syncSettingsUI();
      openModal('modal-settings');
    });

    document.getElementById('btn-pause-quit').addEventListener('click', () => {
      engine.abort();
      closeAllModals();
      showScreen('home');
      renderHome();
    });

    // Scammer & Result action buttons
    document.getElementById('btn-scammer-retry').addEventListener('click', () => {
      if (currentRunConfig) launchGame(currentRunConfig);
    });
    document.getElementById('btn-scammer-share').addEventListener('click', openShareModal);
    document.getElementById('btn-scammer-home').addEventListener('click', () => {
      closeAllModals();
      showScreen('home');
      renderHome();
    });

    document.getElementById('btn-result-retry').addEventListener('click', () => {
      if (currentRunConfig) launchGame(currentRunConfig);
    });
    document.getElementById('btn-result-share').addEventListener('click', openShareModal);
    document.getElementById('btn-result-home').addEventListener('click', () => {
      closeAllModals();
      showScreen('home');
      renderHome();
    });

    document.getElementById('btn-copy-demo-link').addEventListener('click', async () => {
      const demoUrl = getDemoPageUrl();
      try {
        await navigator.clipboard.writeText(demoUrl);
        showToast('LINK', 'Demo Link Copied', 'Shareable NeuroCall demo URL copied to clipboard.');
      } catch (_e) {
        showToast('LINK', 'Demo Page Ready', demoUrl);
      }
    });

    // Share Card download / copy
    document.getElementById('btn-download-card').addEventListener('click', () => {
      const img = document.getElementById('share-card-img');
      if (!img.src) return;
      const a = document.createElement('a');
      a.href = img.src;
      a.download = `neurobeat-${Date.now()}.png`;
      a.click();
    });

    document.getElementById('btn-copy-share').addEventListener('click', async () => {
      if (!lastShareSummary) return;
      const text = ShareCard.buildShareText(lastShareSummary);
      try {
        await navigator.clipboard.writeText(text);
        showToast('COPY', 'Score Summary Copied', 'Ready to paste and flex your run!');
      } catch (_e) {
        showToast('INFO', 'Download Card Ready', 'Use Download PNG Card to save your score card.');
      }
    });

    // Leaderboard tabs & callsign
    document.querySelectorAll('.lb-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        currentLbFilter = tab.getAttribute('data-filter');
        document.querySelectorAll('.lb-tab').forEach((t) => t.classList.toggle('active', t === tab));
        renderLeaderboardModal();
      });
    });

    document.getElementById('input-player-name').addEventListener('input', (e) => {
      const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 14);
      save.settings.playerName = clean || 'PLAYER_1';
      Storage.saveState(save);
    });

    // Settings sliders
    const updateMasterVol = (val) => {
      const v = Math.max(0, Math.min(1, Number(val) / 100));
      save.settings.volume = v;
      if (v > 0 && save.settings.muted) {
        save.settings.muted = false;
        audio.setMuted(false);
      }
      audio.setVolume(v);
      Storage.saveState(save);
      syncSettingsUI();
    };

    document.getElementById('set-volume').addEventListener('input', (e) => updateMasterVol(e.target.value));
    document.getElementById('pause-volume').addEventListener('input', (e) => updateMasterVol(e.target.value));

    document.getElementById('set-sfx-volume').addEventListener('input', (e) => {
      const v = Math.max(0, Math.min(1, Number(e.target.value) / 100));
      save.settings.sfxVolume = v;
      audio.setSfxVolume(v);
      Storage.saveState(save);
      document.getElementById('set-sfx-volume-val').textContent = `${Math.round(v * 100)}%`;
    });

    document.getElementById('set-key-hints').addEventListener('change', (e) => {
      save.settings.showKeyHints = e.target.checked;
      engine.setKeyHints(e.target.checked);
      Storage.saveState(save);
    });

    document.getElementById('set-calibration').addEventListener('input', (e) => {
      const ms = Number(e.target.value) || 0;
      save.settings.calibrationMs = ms;
      audio.setCalibrationMs(ms);
      Storage.saveState(save);
      document.getElementById('cal-offset-val').textContent = `${ms} ms`;
    });

    document.getElementById('btn-cal-reset').addEventListener('click', () => {
      save.settings.calibrationMs = 0;
      audio.setCalibrationMs(0);
      Storage.saveState(save);
      syncSettingsUI();
    });

    document.getElementById('btn-cal-toggle').addEventListener('click', () => {
      if (calTimer) stopCalibrationTest();
      else startCalibrationTest();
    });

    document.getElementById('btn-cal-tap').addEventListener('click', recordCalibrationTap);

    // Keyboard controls for gameplay & shortcuts
    global.addEventListener('keydown', (e) => {
      if (calTimer && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        recordCalibrationTap();
        return;
      }

      if (e.repeat) return;

      const lane = KEY_TO_LANE[e.code];
      if (lane !== undefined && screens.game.classList.contains('screen-active') && engine.state === 'playing') {
        e.preventDefault();
        engine.handleKeyDown(lane);
        return;
      }

      if (e.code === 'Escape') {
        if (!document.getElementById('modal-settings').classList.contains('hidden')) {
          closeModal('modal-settings');
          return;
        }
        if (screens.game.classList.contains('screen-active')) {
          if (engine.state === 'playing') {
            engine.pause();
            syncSettingsUI();
            openModal('modal-pause');
          } else if (engine.state === 'paused') {
            closeModal('modal-pause');
            engine.resume();
          }
        }
        return;
      }

      if (e.code === 'KeyM' && document.activeElement.tagName !== 'INPUT') {
        toggleMute();
        return;
      }

      if (e.code === 'KeyR' && screens.game.classList.contains('screen-active') && document.activeElement.tagName !== 'INPUT') {
        if (engine.state === 'playing' || engine.state === 'paused') {
          if (currentRunConfig) launchGame(currentRunConfig);
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      const lane = KEY_TO_LANE[e.code];
      if (lane !== undefined) {
        engine.handleKeyUp(lane);
      }
    });

    // Initial render
    syncSettingsUI();
    renderHome();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
