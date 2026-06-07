/*
 * qrcode.js — self-contained QR Code encoder (byte mode), no dependencies.
 *
 * Implements the ISO/IEC 18004 QR encoding for versions 1–15, all four
 * error-correction levels. Produces a boolean module matrix that callers can
 * render however they like (canvas, SVG, ASCII).
 *
 * Exposed API (browser global `QRCode`, or CommonJS export):
 *   QRCode.encode(text, { ecLevel }) -> { version, size, modules }
 *     - text:    string to encode (UTF-8, byte mode)
 *     - ecLevel: 'L' | 'M' | 'Q' | 'H'  (default 'M')
 *     - modules: size×size array of booleans (true = dark)
 *
 * The encoder auto-selects the smallest version that fits the data.
 */
(function (root) {
  'use strict';

  // ---- Galois field GF(256) with primitive polynomial 0x11d ----------------
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  // Reed–Solomon generator polynomial for `degree` EC codewords.
  function rsGenerator(degree) {
    var poly = [1];
    for (var d = 0; d < degree; d++) {
      var next = new Array(poly.length + 1).fill(0);
      for (var i = 0; i < poly.length; i++) {
        next[i] ^= poly[i];
        next[i + 1] ^= gfMul(poly[i], EXP[d]);
      }
      poly = next;
    }
    return poly;
  }

  // Compute EC codewords for a data block.
  function rsEncode(data, ecCount) {
    var gen = rsGenerator(ecCount);
    var res = new Array(ecCount).fill(0);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (var j = 0; j < gen.length - 1; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // ---- Capacity / error-correction block tables (versions 1–15) ------------
  // Per [version][ecLevelIndex]: [ecCodewordsPerBlock, [ [numBlocks, dataPerBlock], ... ] ]
  // ecLevel order: L=0, M=1, Q=2, H=3
  var EC_BLOCKS = {
    1:  [[7,[[1,19]]],            [10,[[1,16]]],            [13,[[1,13]]],            [17,[[1,9]]]],
    2:  [[10,[[1,34]]],           [16,[[1,28]]],            [22,[[1,22]]],            [28,[[1,16]]]],
    3:  [[15,[[1,55]]],           [26,[[1,44]]],            [18,[[2,17]]],            [22,[[2,13]]]],
    4:  [[20,[[1,80]]],           [18,[[2,32]]],            [26,[[2,24]]],            [16,[[4,9]]]],
    5:  [[26,[[1,108]]],          [24,[[2,43]]],            [18,[[2,15],[2,16]]],     [22,[[2,11],[2,12]]]],
    6:  [[18,[[2,68]]],           [16,[[4,27]]],            [24,[[4,19]]],            [28,[[4,15]]]],
    7:  [[20,[[2,78]]],           [18,[[4,31]]],            [18,[[2,14],[4,15]]],     [26,[[4,13],[1,14]]]],
    8:  [[24,[[2,97]]],           [22,[[2,38],[2,39]]],     [22,[[4,18],[2,19]]],     [26,[[4,14],[2,15]]]],
    9:  [[30,[[2,116]]],          [22,[[3,36],[2,37]]],     [20,[[4,16],[4,17]]],     [24,[[4,12],[4,13]]]],
    10: [[18,[[2,68],[2,69]]],    [26,[[4,43],[1,44]]],     [24,[[6,19],[2,20]]],     [28,[[6,15],[2,16]]]],
    11: [[20,[[4,81]]],           [30,[[1,50],[4,51]]],     [28,[[4,22],[4,23]]],     [24,[[3,12],[8,13]]]],
    12: [[24,[[2,92],[2,93]]],    [22,[[6,36],[2,37]]],     [26,[[4,20],[6,21]]],     [28,[[7,14],[4,15]]]],
    13: [[26,[[4,107]]],          [22,[[8,37],[1,38]]],     [24,[[8,20],[4,21]]],     [22,[[12,11],[4,12]]]],
    14: [[30,[[3,115],[1,116]]],  [24,[[4,40],[5,41]]],     [20,[[11,16],[5,17]]],    [24,[[11,12],[5,13]]]],
    15: [[22,[[5,87],[1,88]]],    [24,[[5,41],[5,42]]],     [30,[[5,24],[7,25]]],     [24,[[11,12],[7,13]]]]
  };

  // Independent checksums: total data codewords per [version][level].
  var DATA_CODEWORDS = {
    1:[19,16,13,9], 2:[34,28,22,16], 3:[55,44,34,26], 4:[80,64,48,36],
    5:[108,86,62,46], 6:[136,108,76,60], 7:[156,124,88,66], 8:[194,154,110,86],
    9:[232,182,132,100], 10:[274,216,154,122], 11:[324,254,180,140],
    12:[370,290,206,158], 13:[428,334,244,180], 14:[461,365,261,197],
    15:[523,415,295,223]
  };

  // Alignment pattern center coordinates per version.
  var ALIGN_POS = {
    1:[], 2:[6,18], 3:[6,22], 4:[6,26], 5:[6,30], 6:[6,34],
    7:[6,22,38], 8:[6,24,42], 9:[6,26,46], 10:[6,28,50],
    11:[6,30,54], 12:[6,32,58], 13:[6,34,62], 14:[6,26,46,66], 15:[6,26,48,70]
  };

  var EC_LEVEL_INDEX = { L: 0, M: 1, Q: 2, H: 3 };
  // Format-info 2-bit indicator per EC level (note: not the same as table order).
  var EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  function versionInfo(version, ecLevel) {
    return EC_BLOCKS[version][EC_LEVEL_INDEX[ecLevel]];
  }

  function totalDataCodewords(version, ecLevel) {
    return DATA_CODEWORDS[version][EC_LEVEL_INDEX[ecLevel]];
  }

  // ---- Bit buffer ----------------------------------------------------------
  function BitBuffer() { this.bits = []; }
  BitBuffer.prototype.put = function (value, length) {
    for (var i = length - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  };
  BitBuffer.prototype.length = function () { return this.bits.length; };

  // ---- UTF-8 encoding ------------------------------------------------------
  function toUTF8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff) {
        // surrogate pair
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f),
                 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  // ---- Data codeword assembly ----------------------------------------------
  function buildDataCodewords(bytes, version, ecLevel) {
    var capacity = totalDataCodewords(version, ecLevel);
    var buf = new BitBuffer();
    buf.put(0x4, 4); // byte mode indicator
    var countBits = version < 10 ? 8 : 16;
    buf.put(bytes.length, countBits);
    for (var i = 0; i < bytes.length; i++) buf.put(bytes[i], 8);

    var capBits = capacity * 8;
    // terminator (up to 4 zero bits)
    var term = Math.min(4, capBits - buf.length());
    if (term > 0) buf.put(0, term);
    // pad to byte boundary
    while (buf.length() % 8 !== 0) buf.bits.push(0);
    // convert to bytes
    var codewords = [];
    for (var b = 0; b < buf.bits.length; b += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | buf.bits[b + k];
      codewords.push(v);
    }
    // pad bytes
    var padBytes = [0xec, 0x11];
    var p = 0;
    while (codewords.length < capacity) codewords.push(padBytes[p++ % 2]);
    return codewords;
  }

  // Split into blocks, compute EC, interleave.
  function buildFinalCodewords(dataCodewords, version, ecLevel) {
    var info = versionInfo(version, ecLevel);
    var ecPerBlock = info[0];
    var groups = info[1];

    var dataBlocks = [];
    var ecBlocks = [];
    var pos = 0;
    for (var g = 0; g < groups.length; g++) {
      var numBlocks = groups[g][0];
      var dataLen = groups[g][1];
      for (var b = 0; b < numBlocks; b++) {
        var block = dataCodewords.slice(pos, pos + dataLen);
        pos += dataLen;
        dataBlocks.push(block);
        ecBlocks.push(rsEncode(block, ecPerBlock));
      }
    }

    var result = [];
    var maxData = 0;
    for (var i = 0; i < dataBlocks.length; i++) {
      maxData = Math.max(maxData, dataBlocks[i].length);
    }
    for (var c = 0; c < maxData; c++) {
      for (var d = 0; d < dataBlocks.length; d++) {
        if (c < dataBlocks[d].length) result.push(dataBlocks[d][c]);
      }
    }
    for (var e = 0; e < ecPerBlock; e++) {
      for (var f = 0; f < ecBlocks.length; f++) {
        result.push(ecBlocks[f][e]);
      }
    }
    return result;
  }

  // ---- Matrix construction --------------------------------------------------
  function createMatrix(version) {
    var size = version * 4 + 17;
    var modules = [];
    var reserved = [];
    for (var r = 0; r < size; r++) {
      modules.push(new Array(size).fill(null));
      reserved.push(new Array(size).fill(false));
    }
    return { size: size, modules: modules, reserved: reserved };
  }

  function setModule(m, r, c, dark, reserve) {
    m.modules[r][c] = dark;
    if (reserve) m.reserved[r][c] = true;
  }

  function placeFinder(m, row, col) {
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var rr = row + r, cc = col + c;
        if (rr < 0 || rr >= m.size || cc < 0 || cc >= m.size) continue;
        var dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
                   (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
                   (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        setModule(m, rr, cc, dark, true);
      }
    }
  }

  function placeAlignment(m, version) {
    var pos = ALIGN_POS[version];
    for (var i = 0; i < pos.length; i++) {
      for (var j = 0; j < pos.length; j++) {
        var row = pos[i], col = pos[j];
        // skip those overlapping finder patterns
        if ((row === 6 && col === 6) ||
            (row === 6 && col === pos[pos.length - 1]) ||
            (row === pos[pos.length - 1] && col === 6)) continue;
        for (var r = -2; r <= 2; r++) {
          for (var c = -2; c <= 2; c++) {
            var dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
            setModule(m, row + r, col + c, dark, true);
          }
        }
      }
    }
  }

  function placeTiming(m) {
    for (var i = 8; i < m.size - 8; i++) {
      var dark = i % 2 === 0;
      if (m.modules[6][i] === null) setModule(m, 6, i, dark, true);
      if (m.modules[i][6] === null) setModule(m, i, 6, dark, true);
    }
  }

  function reserveFormatAreas(m) {
    var size = m.size;
    // around top-left finder
    for (var i = 0; i <= 8; i++) {
      if (m.modules[8][i] === null) { m.modules[8][i] = false; }
      m.reserved[8][i] = true;
      if (m.modules[i][8] === null) { m.modules[i][8] = false; }
      m.reserved[i][8] = true;
    }
    // top-right & bottom-left strips
    for (var j = 0; j < 8; j++) {
      m.reserved[8][size - 1 - j] = true;
      if (m.modules[8][size - 1 - j] === null) m.modules[8][size - 1 - j] = false;
      m.reserved[size - 1 - j][8] = true;
      if (m.modules[size - 1 - j][8] === null) m.modules[size - 1 - j][8] = false;
    }
    // dark module
    setModule(m, size - 8, 8, true, true);
  }

  function reserveVersionAreas(m, version) {
    if (version < 7) return;
    var size = m.size;
    for (var i = 0; i < 6; i++) {
      for (var j = 0; j < 3; j++) {
        m.reserved[i][size - 11 + j] = true;
        m.reserved[size - 11 + j][i] = true;
      }
    }
  }

  // Zigzag data placement.
  function placeData(m, codewords) {
    var size = m.size;
    var bitIndex = 0;
    var totalBits = codewords.length * 8;
    function getBit(idx) {
      if (idx >= totalBits) return 0;
      var byte = codewords[idx >> 3];
      return (byte >> (7 - (idx & 7))) & 1;
    }
    var upward = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--; // skip vertical timing column
      for (var i = 0; i < size; i++) {
        var row = upward ? size - 1 - i : i;
        for (var c = 0; c < 2; c++) {
          var cc = col - c;
          if (m.reserved[row][cc]) continue;
          if (m.modules[row][cc] !== null) continue;
          var dark = getBit(bitIndex) === 1;
          bitIndex++;
          m.modules[row][cc] = dark;
        }
      }
      upward = !upward;
    }
  }

  // ---- Masking --------------------------------------------------------------
  function maskCondition(pattern, row, col) {
    switch (pattern) {
      case 0: return (row + col) % 2 === 0;
      case 1: return row % 2 === 0;
      case 2: return col % 3 === 0;
      case 3: return (row + col) % 3 === 0;
      case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
      case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
      case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
      case 7: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    }
    return false;
  }

  function applyMask(m, pattern) {
    var out = { size: m.size, modules: [], reserved: m.reserved };
    for (var r = 0; r < m.size; r++) {
      out.modules.push(m.modules[r].slice());
      for (var c = 0; c < m.size; c++) {
        if (!m.reserved[r][c] && maskCondition(pattern, r, c)) {
          out.modules[r][c] = !out.modules[r][c];
        }
      }
    }
    return out;
  }

  // ---- Format & version information ----------------------------------------
  function bchFormat(data) {
    var g = 0x537;
    var d = data << 10;
    for (var i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= g << (i - 10);
    }
    return ((data << 10) | (d & 0x3ff)) ^ 0x5412;
  }

  function bchVersion(version) {
    var g = 0x1f25;
    var d = version << 12;
    for (var i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= g << (i - 12);
    }
    return (version << 12) | (d & 0xfff);
  }

  function placeFormatInfo(m, ecLevel, maskPattern) {
    var size = m.size;
    var data = (EC_FORMAT_BITS[ecLevel] << 3) | maskPattern;
    var bits = bchFormat(data); // 15 bits
    // bit i (0 = MSB? we treat bit 0 as LSB). Standard: bits numbered 14..0.
    function b(i) { return (bits >> i) & 1; }

    // Top-left: place 15 bits
    // Around top-left finder (vertical then horizontal)
    for (var i = 0; i <= 5; i++) m.modules[i][8] = b(i) === 1;
    m.modules[7][8] = b(6) === 1;
    m.modules[8][8] = b(7) === 1;
    m.modules[8][7] = b(8) === 1;
    for (var j = 9; j <= 14; j++) m.modules[8][14 - j] = b(j) === 1;

    // Top-right and bottom-left
    for (var k = 0; k <= 7; k++) m.modules[8][size - 1 - k] = b(k) === 1;
    for (var l = 8; l <= 14; l++) m.modules[size - 15 + l][8] = b(l) === 1;
    // dark module
    m.modules[size - 8][8] = true;
  }

  function placeVersionInfo(m, version) {
    if (version < 7) return;
    var size = m.size;
    var bits = bchVersion(version);
    for (var i = 0; i < 18; i++) {
      var bit = (bits >> i) & 1;
      var row = Math.floor(i / 3);
      var col = i % 3;
      m.modules[row][size - 11 + col] = bit === 1;
      m.modules[size - 11 + col][row] = bit === 1;
    }
  }

  // ---- Penalty scoring ------------------------------------------------------
  function penalty(m) {
    var size = m.size;
    var score = 0;
    var mod = m.modules;
    // Rule 1: runs of 5+ same color in rows and columns
    for (var r = 0; r < size; r++) {
      var runColor = mod[r][0], runLen = 1;
      for (var c = 1; c < size; c++) {
        if (mod[r][c] === runColor) { runLen++; }
        else { if (runLen >= 5) score += runLen - 2; runColor = mod[r][c]; runLen = 1; }
      }
      if (runLen >= 5) score += runLen - 2;
    }
    for (var c2 = 0; c2 < size; c2++) {
      var rc = mod[0][c2], rl = 1;
      for (var r2 = 1; r2 < size; r2++) {
        if (mod[r2][c2] === rc) { rl++; }
        else { if (rl >= 5) score += rl - 2; rc = mod[r2][c2]; rl = 1; }
      }
      if (rl >= 5) score += rl - 2;
    }
    // Rule 2: 2x2 blocks of same color
    for (var r3 = 0; r3 < size - 1; r3++) {
      for (var c3 = 0; c3 < size - 1; c3++) {
        var v = mod[r3][c3];
        if (v === mod[r3][c3 + 1] && v === mod[r3 + 1][c3] && v === mod[r3 + 1][c3 + 1]) score += 3;
      }
    }
    // Rule 3: finder-like patterns 1011101 with 4 light on a side
    var pat1 = [true, false, true, true, true, false, true, false, false, false, false];
    var pat2 = [false, false, false, false, true, false, true, true, true, false, true];
    function matches(arr, pat) {
      for (var i = 0; i < pat.length; i++) if (arr[i] !== pat[i]) return false;
      return true;
    }
    for (var r4 = 0; r4 < size; r4++) {
      for (var c4 = 0; c4 <= size - 11; c4++) {
        var rowArr = [];
        for (var x = 0; x < 11; x++) rowArr.push(mod[r4][c4 + x]);
        if (matches(rowArr, pat1) || matches(rowArr, pat2)) score += 40;
      }
    }
    for (var c5 = 0; c5 < size; c5++) {
      for (var r5 = 0; r5 <= size - 11; r5++) {
        var colArr = [];
        for (var y = 0; y < 11; y++) colArr.push(mod[r5 + y][c5]);
        if (matches(colArr, pat1) || matches(colArr, pat2)) score += 40;
      }
    }
    // Rule 4: proportion of dark modules
    var dark = 0;
    for (var r6 = 0; r6 < size; r6++)
      for (var c6 = 0; c6 < size; c6++) if (mod[r6][c6]) dark++;
    var percent = (dark * 100) / (size * size);
    var prev = Math.floor(percent / 5) * 5;
    var next = prev + 5;
    score += Math.min(Math.abs(prev - 50), Math.abs(next - 50)) / 5 * 10;
    return score;
  }

  // ---- Top-level encode -----------------------------------------------------
  function chooseVersion(byteLen, ecLevel) {
    for (var v = 1; v <= 15; v++) {
      var capacity = totalDataCodewords(v, ecLevel);
      var countBits = v < 10 ? 8 : 16;
      var needed = Math.ceil((4 + countBits + byteLen * 8) / 8);
      if (needed <= capacity) return v;
    }
    return -1;
  }

  function encode(text, options) {
    options = options || {};
    var ecLevel = options.ecLevel || 'M';
    if (!EC_LEVEL_INDEX.hasOwnProperty(ecLevel)) ecLevel = 'M';
    var bytes = toUTF8Bytes(text);

    var version = options.version || chooseVersion(bytes.length, ecLevel);
    if (version < 1) {
      // try lower EC levels to fit larger payloads
      var fallback = ['L'];
      for (var i = 0; i < fallback.length; i++) {
        var v = chooseVersion(bytes.length, fallback[i]);
        if (v > 0) { version = v; ecLevel = fallback[i]; break; }
      }
      if (version < 1) throw new Error('Data too large for supported QR versions');
    }

    var dataCodewords = buildDataCodewords(bytes, version, ecLevel);
    var finalCodewords = buildFinalCodewords(dataCodewords, version, ecLevel);

    var base = createMatrix(version);
    placeFinder(base, 0, 0);
    placeFinder(base, 0, base.size - 7);
    placeFinder(base, base.size - 7, 0);
    placeAlignment(base, version);
    placeTiming(base);
    reserveFormatAreas(base);
    reserveVersionAreas(base, version);
    placeData(base, finalCodewords);

    // choose best mask
    var best = null, bestScore = Infinity, bestPattern = 0;
    for (var p = 0; p < 8; p++) {
      var masked = applyMask(base, p);
      placeFormatInfo(masked, ecLevel, p);
      placeVersionInfo(masked, version);
      var s = penalty(masked);
      if (s < bestScore) { bestScore = s; best = masked; bestPattern = p; }
    }

    return {
      version: version,
      ecLevel: ecLevel,
      size: best.size,
      maskPattern: bestPattern,
      modules: best.modules
    };
  }

  var QRCode = {
    encode: encode,
    // exposed for testing
    _internal: {
      rsEncode: rsEncode, rsGenerator: rsGenerator, gfMul: gfMul,
      buildDataCodewords: buildDataCodewords, buildFinalCodewords: buildFinalCodewords,
      EC_BLOCKS: EC_BLOCKS, DATA_CODEWORDS: DATA_CODEWORDS,
      bchFormat: bchFormat, bchVersion: bchVersion, chooseVersion: chooseVersion,
      toUTF8Bytes: toUTF8Bytes
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = QRCode;
  else root.QRCode = QRCode;
})(typeof window !== 'undefined' ? window : this);
