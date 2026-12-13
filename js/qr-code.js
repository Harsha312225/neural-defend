(function (global) {
  'use strict';

  const NeuroBeat = (global.NeuroBeat = global.NeuroBeat || {});

  // GF(256) log/exp tables with primitive polynomial 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecCount) {
    let poly = [1];
    for (let i = 0; i < ecCount; i++) {
      const factor = [1, GF_EXP[i]];
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        for (let k = 0; k < 2; k++) {
          next[j + k] ^= gfMul(poly[j], factor[k]);
        }
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // QR Error Correction Level M parameters for Versions 1..8
  const VERSION_SPECS_M = [
    null,
    { version: 1, dataBytes: 16, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, align: [] },
    { version: 2, dataBytes: 28, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, align: [6, 18] },
    { version: 3, dataBytes: 44, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, align: [6, 22] },
    { version: 4, dataBytes: 64, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, align: [6, 26] },
    { version: 5, dataBytes: 86, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, align: [6, 30] },
    { version: 6, dataBytes: 108, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, align: [6, 34] },
    { version: 7, dataBytes: 124, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, align: [6, 22, 38] },
    { version: 8, dataBytes: 154, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, align: [6, 24, 42] }
  ];

  function encodeUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      out.push(str.charCodeAt(i) & 0xff);
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v < VERSION_SPECS_M.length; v++) {
      // Byte mode header = 4-bit mode + 8-bit length (for V1..V9) + 4-bit terminator
      const maxPayload = VERSION_SPECS_M[v].dataBytes - 2;
      if (byteLen <= maxPayload) return VERSION_SPECS_M[v];
    }
    return VERSION_SPECS_M[VERSION_SPECS_M.length - 1];
  }

  function buildDataCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, count) => {
      for (let i = count - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };

    const maxBytes = spec.dataBytes - 2;
    const payload = bytes.slice(0, maxBytes);

    // Byte mode indicator (0100) + 8-bit char count
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (let i = 0; i < payload.length; i++) {
      pushBits(payload[i], 8);
    }

    // Terminator up to 4 zero bits
    const maxBits = spec.dataBytes * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < termLen; i++) bits.push(0);

    // Byte-align
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      codewords.push(b);
    }

    // Pad alternating 0xEC, 0x11
    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (codewords.length < spec.dataBytes) {
      codewords.push(pads[pIdx % 2]);
      pIdx++;
    }
    return new Uint8Array(codewords);
  }

  function interleaveBlocks(dataCodewords, spec) {
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < spec.g1Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + spec.g1Data);
      offset += spec.g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, spec.ecPerBlock));
    }
    for (let i = 0; i < spec.g2Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + spec.g2Data);
      offset += spec.g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, spec.ecPerBlock));
    }

    const out = [];
    const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
    for (let col = 0; col < maxDataLen; col++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (col < dataBlocks[b].length) out.push(dataBlocks[b][col]);
      }
    }
    for (let col = 0; col < spec.ecPerBlock; col++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out.push(ecBlocks[b][col]);
      }
    }
    return out;
  }

  function computeFormatBits(maskPattern) {
    // Error correction level M = 00
    const data = maskPattern & 7;
    let rem = data << 10;
    const gen = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) {
        rem ^= gen << (i - 10);
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function computeVersionBits(version) {
    let rem = version << 12;
    const gen = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) {
        rem ^= gen << (i - 12);
      }
    }
    return (version << 12) | rem;
  }

  function createMatrix(size) {
    const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));
    return { size, modules, reserved };
  }

  function setFunctionModule(mat, r, c, val) {
    if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) return;
    mat.modules[r][c] = val ? 1 : 0;
    mat.reserved[r][c] = 1;
  }

  function placeFinder(mat, topR, leftC) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const onInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunctionModule(mat, r, c, inBox && (onOuter || onInner));
      }
    }
  }

  function placeAlignment(mat, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const onBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2;
        const center = dr === 0 && dc === 0;
        setFunctionModule(mat, cr + dr, cc + dc, onBorder || center);
      }
    }
  }

  function placeFunctionPatterns(mat, spec) {
    const n = mat.size;
    placeFinder(mat, 0, 0);
    placeFinder(mat, 0, n - 7);
    placeFinder(mat, n - 7, 0);

    // Alignment patterns
    const centers = spec.align;
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const cr = centers[i];
        const cc = centers[j];
        if (mat.reserved[cr][cc]) continue;
        placeAlignment(mat, cr, cc);
      }
    }

    // Timing patterns
    for (let i = 8; i < n - 8; i++) {
      const dark = i % 2 === 0;
      if (!mat.reserved[6][i]) setFunctionModule(mat, 6, i, dark);
      if (!mat.reserved[i][6]) setFunctionModule(mat, i, 6, dark);
    }

    // Dark module + reserve format areas
    setFunctionModule(mat, n - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (!mat.reserved[8][i]) mat.reserved[8][i] = 1;
      if (!mat.reserved[i][8]) mat.reserved[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      if (!mat.reserved[8][n - 1 - i]) mat.reserved[8][n - 1 - i] = 1;
      if (!mat.reserved[n - 1 - i][8]) mat.reserved[n - 1 - i][8] = 1;
    }

    // Version info for v >= 7
    if (spec.version >= 7) {
      const vBits = computeVersionBits(spec.version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >>> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = n - 11 + (i % 3);
        setFunctionModule(mat, a, b, bit);
        setFunctionModule(mat, b, a, bit);
      }
    }
  }

  function placeDataBits(mat, codewords) {
    const n = mat.size;
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let up = true;

    for (let rightCol = n - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5; // Skip vertical timing column
      for (let step = 0; step < n; step++) {
        const r = up ? n - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = rightCol - dx;
          if (mat.reserved[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          mat.modules[r][c] = bit;
        }
      }
      up = !up;
    }
  }

  function maskCondition(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function applyFormatBits(mat, mask) {
    const fmt = computeFormatBits(mask);
    const n = mat.size;
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      // Vertical copy near top-left + bottom-left
      if (i < 6) mat.modules[i][8] = bit;
      else if (i < 8) mat.modules[i + 1][8] = bit;
      else mat.modules[n - 15 + i][8] = bit;

      // Horizontal copy near top-right + top-left
      if (i < 8) mat.modules[8][n - 1 - i] = bit;
      else if (i === 8) mat.modules[8][7] = bit;
      else mat.modules[8][14 - i] = bit;
    }
  }

  function scoreMaskPenalty(modules, n) {
    let penalty = 0;
    // Rule 1: 5+ adjacent same-color modules
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (modules[r][c] === modules[r][c - 1]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (modules[r][c] === modules[r - 1][c]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }
    return penalty;
  }

  function generateMatrix(text) {
    const bytes = encodeUtf8Bytes(String(text));
    const spec = pickVersion(bytes.length);
    const size = spec.version * 4 + 17;
    const dataCw = buildDataCodewords(bytes, spec);
    const finalCw = interleaveBlocks(dataCw, spec);

    const base = createMatrix(size);
    placeFunctionPatterns(base, spec);
    placeDataBits(base, finalCw);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestModules = null;

    for (let m = 0; m < 8; m++) {
      const candidate = {
        size,
        modules: base.modules.map((row) => new Int8Array(row)),
        reserved: base.reserved
      };
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!candidate.reserved[r][c] && maskCondition(m, r, c)) {
            candidate.modules[r][c] ^= 1;
          }
        }
      }
      applyFormatBits(candidate, m);
      const penalty = scoreMaskPenalty(candidate.modules, size);
      if (penalty < bestScore) {
        bestScore = penalty;
        bestMask = m;
        bestModules = candidate.modules;
      }
    }

    return {
      version: spec.version,
      size,
      mask: bestMask,
      modules: bestModules
    };
  }

  function renderToCanvas(canvas, text, options = {}) {
    if (!canvas) return null;
    const qr = generateMatrix(text);
    const quiet = options.quietZone !== undefined ? options.quietZone : 3;
    const targetPx = options.size || 132;
    const totalModules = qr.size + quiet * 2;
    const cell = Math.max(2, Math.floor(targetPx / totalModules));
    const dim = totalModules * cell;

    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = options.lightColor || '#ffffff';
    ctx.fillRect(0, 0, dim, dim);

    ctx.fillStyle = options.darkColor || '#070a14';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c] === 1) {
          ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    }
    return qr;
  }

  NeuroBeat.QRCode = {
    generateMatrix,
    renderToCanvas
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NeuroBeat.QRCode;
  }
})(typeof window !== 'undefined' ? window : globalThis);
