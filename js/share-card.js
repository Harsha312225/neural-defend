(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  function roundRectPath(ctx, x, y, w, h, r) {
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

  /**
   * Renders a 960x540 futuristic neon arcade score card onto an offscreen canvas
   * and returns its PNG data URL.
   */
  function generateScoreCardDataUrl(summary) {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');

    const isScammer = summary.deathReason === 'scammer';
    const isWin = summary.cleared;
    const primary = isScammer ? '#ff2a55' : isWin ? '#06b6d4' : '#ff7a18';
    const secondary = isScammer ? '#ff7a18' : '#a855f7';

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 960, 540);
    bgGrad.addColorStop(0, '#07080f');
    bgGrad.addColorStop(0.5, '#0e1120');
    bgGrad.addColorStop(1, '#080912');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 960, 540);

    // Subtle cyber grid
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.09)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 960; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 540);
      ctx.stroke();
    }
    for (let y = 0; y <= 540; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(960, y);
      ctx.stroke();
    }

    // Radial neon glow
    const rad = ctx.createRadialGradient(740, 140, 20, 740, 140, 420);
    rad.addColorStop(0, isScammer ? 'rgba(255,42,85,0.28)' : 'rgba(6,182,212,0.26)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 960, 540);

    // Outer frame
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3;
    roundRectPath(ctx, 24, 24, 912, 492, 22);
    ctx.stroke();

    // Header: NEUROBEAT + powered by NeuroCall
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillText('NEUROBEAT', 56, 78);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('FOLLOW THE BEAT. AVOID THE FAKE.', 56, 102);

    // NeuroCall pill right
    ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
    roundRectPath(ctx, 710, 48, 196, 36, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText('POWERED BY NEUROCALL', 728, 71);

    // Status Banner
    ctx.fillStyle = primary;
    ctx.font = '900 40px system-ui, -apple-system, sans-serif';
    const headline = isScammer
      ? 'YOU SELECTED A SCAMMER!'
      : isWin
        ? 'SIGNAL VERIFIED // TRACK CLEARED'
        : 'CONNECTION DROPPED';
    ctx.fillText(headline, 56, 168);

    // Funny caption / subtitle
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    const subline = isScammer
      ? `"${summary.caption || 'BRO TRUSTED THE WRONG BEAT.'}"`
      : `${summary.trackTitle} • ${summary.difficulty.toUpperCase()} • ${summary.mode.toUpperCase()}`;
    ctx.fillText(subline, 56, 204);

    if (summary.titleBadge) {
      ctx.fillStyle = secondary;
      ctx.font = '800 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(`RANK TITLE: ${summary.titleBadge}`, 56, 236);
    }

    // Stat cards row
    const stats = [
      { label: 'SCORE', value: summary.score.toLocaleString() },
      { label: 'MAX COMBO', value: `${summary.maxCombo}x` },
      { label: 'ACCURACY', value: `${summary.accuracy.toFixed(1)}%` },
      { label: isScammer ? 'SURVIVED' : 'GRADE', value: isScammer ? `${Math.round(summary.progress * 100)}%` : summary.grade }
    ];

    for (let i = 0; i < stats.length; i++) {
      const bx = 56 + i * 214;
      const by = 278;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      roundRectPath(ctx, bx, by, 198, 128, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(stats[i].label, bx + 20, by + 38);

      ctx.fillStyle = i === 0 ? primary : '#ffffff';
      ctx.font = '900 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(stats[i].value, bx + 20, by + 92);
    }

    // Footer metadata
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `PLAYER: ${summary.playerName || 'PLAYER_1'}   |   TRACK: ${summary.trackTitle} (${summary.difficulty.toUpperCase()})`,
      56,
      468
    );

    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('NEUROBEAT ARCADE', 738, 468);

    return canvas.toDataURL('image/png');
  }

  function buildShareText(summary) {
    if (summary.deathReason === 'scammer') {
      return `🚨 NEUROBEAT: YOU SELECTED A SCAMMER! ("${summary.caption}")\nTrack: ${summary.trackTitle} [${summary.difficulty.toUpperCase()}]\nScore: ${summary.score.toLocaleString()} | Max Combo: ${summary.maxCombo}x | Title: ${summary.titleBadge}\nFollow the beat. Avoid the fake. #NEUROBEAT #NeuroCall`;
    }
    return `🎵 NEUROBEAT: ${summary.cleared ? 'SIGNAL VERIFIED!' : 'RUN COMPLETE'}\nTrack: ${summary.trackTitle} [${summary.difficulty.toUpperCase()}] • Grade ${summary.grade}\nScore: ${summary.score.toLocaleString()} | Max Combo: ${summary.maxCombo}x | Accuracy: ${summary.accuracy.toFixed(1)}%\nFollow the beat. Avoid the fake. #NEUROBEAT #NeuroCall`;
  }

  NeuroBeat.ShareCard = {
    generateScoreCardDataUrl,
    buildShareText
  };
})(typeof window !== 'undefined' ? window : globalThis);
