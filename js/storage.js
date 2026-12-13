(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});
  const STORAGE_KEY = 'neurobeat_save_v1';

  const SKINS = [
    {
      id: 'cyber-pulse',
      name: 'Cyber Pulse',
      desc: 'Default Electric Purple & Cyan neon tiles',
      unlockText: 'Unlocked by default',
      colors: ['#a855f7', '#06b6d4'],
      laneColors: ['#06b6d4', '#a855f7', '#8b5cf6', '#22d3ee'],
      glow: '#06b6d4'
    },
    {
      id: 'solar-flare',
      name: 'Solar Flare',
      desc: 'High-voltage Amber & Orange arcade plasma',
      unlockText: 'Reach 25x combo or 15,000 total score',
      colors: ['#ff7a18', '#fbbf24'],
      laneColors: ['#ff7a18', '#fb923c', '#f59e0b', '#fbbf24'],
      glow: '#ff7a18'
    },
    {
      id: 'hyper-violet',
      name: 'Hyper Violet',
      desc: 'Synthwave Magenta & Ultraviolet chrome',
      unlockText: 'Survive and clear any song',
      colors: ['#ec4899', '#8b5cf6'],
      laneColors: ['#ec4899', '#d946ef', '#a855f7', '#6366f1'],
      glow: '#ec4899'
    },
    {
      id: 'neurocall-matrix',
      name: 'NeuroCall Matrix',
      desc: 'Signature NeuroCall Emerald & Signal Cyan',
      unlockText: 'Collect 5 NeuroCall Signals or hit 50x combo',
      colors: ['#10b981', '#06b6d4'],
      laneColors: ['#10b981', '#34d399', '#06b6d4', '#2dd4bf'],
      glow: '#10b981'
    },
    {
      id: 'phantom-chrome',
      name: 'Phantom Chrome',
      desc: 'Stealth Platinum with Crimson-edge accents',
      unlockText: 'Clear any track on Hard or Insane',
      colors: ['#e2e8f0', '#a855f7'],
      laneColors: ['#f8fafc', '#94a3b8', '#c084fc', '#e2e8f0'],
      glow: '#e2e8f0'
    }
  ];

  const ACHIEVEMENTS = [
    { id: 'first-clear', name: 'Call Verified', desc: 'Survive your first complete song', badge: 'NC', neurocall: true },
    { id: 'combo-25', name: 'Rhythm Locked', desc: 'Hit a 25x combo streak', badge: '25X', neurocall: false },
    { id: 'combo-50', name: 'Zero-Trust Ears', desc: 'Hit a 50x combo streak', badge: '50X', neurocall: true },
    { id: 'combo-100', name: 'Untouchable Signal', desc: 'Hit a 100x combo streak', badge: '100', neurocall: true },
    { id: 'signal-collector', name: 'Signal Screener', desc: 'Collect 8 NeuroCall Signal nodes total', badge: 'SIG', neurocall: true },
    { id: 'scam-proof', name: 'Anti-Spoof Reflex', desc: 'Safely avoid 40 AI Scammer tiles total', badge: 'SHD', neurocall: true },
    { id: 'hard-survivor', name: 'Firewall Engaged', desc: 'Clear a song on Hard or Insane', badge: 'HRD', neurocall: true },
    { id: 'daily-victor', name: 'Daily Caller ID', desc: 'Complete a Daily Song Challenge', badge: 'DAY', neurocall: true },
    { id: 'endless-3', name: 'Infinite Loop', desc: 'Reach Wave 3 in Endless Survival', badge: 'INF', neurocall: false },
    { id: 'baited-early', name: 'Instant Phish', desc: 'Tap your first AI Scammer decoy', badge: 'FKE', neurocall: false }
  ];

  const SEED_LEADERBOARD = [
    { player: 'VEX_99', trackId: 'quantum-pulse', trackTitle: 'QUANTUM PULSE', difficulty: 'insane', mode: 'standard', score: 94200, maxCombo: 148, accuracy: 98.4, grade: 'S+', isNpc: true, ts: 1 },
    { player: 'NEURO_OP', trackId: 'neon-overdrive', trackTitle: 'NEON OVERDRIVE', difficulty: 'hard', mode: 'standard', score: 68500, maxCombo: 112, accuracy: 96.2, grade: 'S', isNpc: true, ts: 2 },
    { player: 'KAI_DRIFT', trackId: 'phantom-drift', trackTitle: 'PHANTOM DRIFT', difficulty: 'hard', mode: 'standard', score: 54800, maxCombo: 89, accuracy: 93.8, grade: 'A', isNpc: true, ts: 3 },
    { player: 'SYNTH_FOX', trackId: 'cyber-horizon', trackTitle: 'CYBER HORIZON', difficulty: 'normal', mode: 'standard', score: 38400, maxCombo: 74, accuracy: 95.1, grade: 'S', isNpc: true, ts: 4 },
    { player: 'ZERO_TRUST', trackId: 'neon-overdrive', trackTitle: 'NEON OVERDRIVE', difficulty: 'hard', mode: 'endless', score: 82100, maxCombo: 132, accuracy: 94.5, grade: 'S', isNpc: true, ts: 5 }
  ];

  function createDefaultState() {
    return {
      settings: {
        volume: 0.85,
        sfxVolume: 0.9,
        muted: false,
        calibrationMs: 0,
        activeSkin: 'cyber-pulse',
        showKeyHints: true,
        playerName: 'PLAYER_1'
      },
      stats: {
        totalScore: 0,
        gamesPlayed: 0,
        songsCleared: 0,
        maxComboEver: 0,
        scammersDodgedTotal: 0,
        signalsCollectedTotal: 0,
        scammerDeathsTotal: 0,
        endlessBestWave: 0,
        endlessBestScore: 0
      },
      records: {},
      unlockedSkins: ['cyber-pulse'],
      unlockedAchievements: [],
      dailyCompleted: {},
      leaderboard: SEED_LEADERBOARD.slice()
    };
  }

  function loadState() {
    const def = createDefaultState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return {
        settings: Object.assign({}, def.settings, parsed.settings || {}),
        stats: Object.assign({}, def.stats, parsed.stats || {}),
        records: parsed.records || {},
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length
          ? Array.from(new Set(['cyber-pulse', ...parsed.unlockedSkins]))
          : def.unlockedSkins,
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
        dailyCompleted: parsed.dailyCompleted || {},
        leaderboard: Array.isArray(parsed.leaderboard) && parsed.leaderboard.length
          ? parsed.leaderboard
          : def.leaderboard
      };
    } catch (_e) {
      return def;
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {}
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getDailyChallenge() {
    const dateKey = getTodayKey();
    let hash = 2166136261;
    for (let i = 0; i < dateKey.length; i++) {
      hash ^= dateKey.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const seed = hash >>> 0;
    const tracks = NeuroBeat.Blueprints.TRACKS;
    const track = tracks[seed % tracks.length];
    const diffList = ['normal', 'hard', 'hard', 'insane'];
    const difficulty = diffList[(seed >>> 3) % diffList.length];
    const targetScore = difficulty === 'insane' ? 42000 : difficulty === 'hard' ? 32000 : 22000;
    return {
      dateKey,
      seed,
      track,
      difficulty,
      targetScore
    };
  }

  function getRecordKey(trackId, difficulty) {
    return `${trackId}_${difficulty}`;
  }

  function getSkinById(id) {
    return SKINS.find((s) => s.id === id) || SKINS[0];
  }

  function computeGrade(accuracy, cleared) {
    if (!cleared) return 'F';
    if (accuracy >= 98) return 'S+';
    if (accuracy >= 93) return 'S';
    if (accuracy >= 85) return 'A';
    if (accuracy >= 72) return 'B';
    return 'C';
  }

  /**
   * Updates stats, personal bests, skin unlocks, achievements, daily status,
   * and leaderboard after a finished run. Returns newly unlocked items!
   */
  function recordRunResult(state, result) {
    const newlyUnlockedAchievements = [];
    const newlyUnlockedSkins = [];
    let isNewBest = false;

    state.stats.gamesPlayed += 1;
    state.stats.totalScore += result.score;
    state.stats.scammersDodgedTotal += result.scammersDodged || 0;
    state.stats.signalsCollectedTotal += result.signalsCollected || 0;

    if (result.maxCombo > state.stats.maxComboEver) {
      state.stats.maxComboEver = result.maxCombo;
    }

    if (result.cleared && result.mode !== 'endless') {
      state.stats.songsCleared += 1;
    }
    if (result.deathReason === 'scammer') {
      state.stats.scammerDeathsTotal += 1;
    }
    if (result.mode === 'endless') {
      if ((result.wave || 1) > state.stats.endlessBestWave) {
        state.stats.endlessBestWave = result.wave || 1;
      }
      if (result.score > state.stats.endlessBestScore) {
        state.stats.endlessBestScore = result.score;
        isNewBest = true;
      }
    }

    const grade = computeGrade(result.accuracy, result.cleared);

    // Personal best per track & difficulty
    if (result.mode !== 'endless') {
      const recKey = getRecordKey(result.trackId, result.difficulty);
      const prev = state.records[recKey];
      if (!prev || result.score > prev.score) {
        isNewBest = true;
      }
      state.records[recKey] = {
        score: Math.max(prev ? prev.score : 0, result.score),
        maxCombo: Math.max(prev ? prev.maxCombo : 0, result.maxCombo),
        accuracy: Math.max(prev ? prev.accuracy : 0, result.accuracy),
        grade: prev && !result.cleared ? prev.grade : (prev && prev.score > result.score && prev.cleared ? prev.grade : grade),
        cleared: Boolean((prev && prev.cleared) || result.cleared)
      };
    }

    // Daily completion
    if (result.mode === 'daily' && result.cleared) {
      const daily = getDailyChallenge();
      const prevDaily = state.dailyCompleted[daily.dateKey];
      state.dailyCompleted[daily.dateKey] = {
        score: Math.max(prevDaily ? prevDaily.score : 0, result.score),
        maxCombo: Math.max(prevDaily ? prevDaily.maxCombo : 0, result.maxCombo),
        completedAt: Date.now()
      };
    }

    // Check Achievement Unlocks
    const unlockAch = (id) => {
      if (!state.unlockedAchievements.includes(id)) {
        state.unlockedAchievements.push(id);
        const found = ACHIEVEMENTS.find((a) => a.id === id);
        if (found) newlyUnlockedAchievements.push(found);
      }
    };

    if (state.stats.songsCleared >= 1) unlockAch('first-clear');
    if (result.maxCombo >= 25 || state.stats.maxComboEver >= 25) unlockAch('combo-25');
    if (result.maxCombo >= 50 || state.stats.maxComboEver >= 50) unlockAch('combo-50');
    if (result.maxCombo >= 100 || state.stats.maxComboEver >= 100) unlockAch('combo-100');
    if (state.stats.signalsCollectedTotal >= 8) unlockAch('signal-collector');
    if (state.stats.scammersDodgedTotal >= 40) unlockAch('scam-proof');
    if (result.cleared && (result.difficulty === 'hard' || result.difficulty === 'insane')) {
      unlockAch('hard-survivor');
    }
    if (result.mode === 'daily' && result.cleared) unlockAch('daily-victor');
    if (result.mode === 'endless' && (result.wave || 1) >= 3) unlockAch('endless-3');
    if (result.deathReason === 'scammer') unlockAch('baited-early');

    // Check Skin Unlocks
    const unlockSkin = (id) => {
      if (!state.unlockedSkins.includes(id)) {
        state.unlockedSkins.push(id);
        const found = SKINS.find((s) => s.id === id);
        if (found) newlyUnlockedSkins.push(found);
      }
    };

    if (state.stats.maxComboEver >= 25 || state.stats.totalScore >= 15000) unlockSkin('solar-flare');
    if (state.stats.songsCleared >= 1) unlockSkin('hyper-violet');
    if (state.stats.signalsCollectedTotal >= 5 || state.stats.maxComboEver >= 50) unlockSkin('neurocall-matrix');
    if (result.cleared && (result.difficulty === 'hard' || result.difficulty === 'insane')) {
      unlockSkin('phantom-chrome');
    }

    // Add to Local Leaderboard if score > 0
    if (result.score > 0) {
      state.leaderboard.push({
        player: state.settings.playerName || 'PLAYER_1',
        trackId: result.trackId,
        trackTitle: result.trackTitle,
        difficulty: result.difficulty,
        mode: result.mode,
        score: result.score,
        maxCombo: result.maxCombo,
        accuracy: Number(result.accuracy.toFixed(1)),
        grade,
        isNpc: false,
        ts: Date.now()
      });
      state.leaderboard.sort((a, b) => b.score - a.score);
      if (state.leaderboard.length > 30) {
        state.leaderboard = state.leaderboard.slice(0, 30);
      }
    }

    saveState(state);

    return {
      grade,
      isNewBest,
      newlyUnlockedAchievements,
      newlyUnlockedSkins
    };
  }

  NeuroBeat.Storage = {
    SKINS,
    ACHIEVEMENTS,
    loadState,
    saveState,
    createDefaultState,
    getTodayKey,
    getDailyChallenge,
    getRecordKey,
    getSkinById,
    computeGrade,
    recordRunResult
  };
})(typeof window !== 'undefined' ? window : globalThis);
