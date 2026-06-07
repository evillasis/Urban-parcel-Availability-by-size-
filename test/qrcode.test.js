/* Verification suite for the self-contained QR encoder.
 * Run: node test/qrcode.test.js
 *
 * Since no external QR decoder is available offline, correctness is verified by
 * a set of independent invariants:
 *   1. EC block tables agree with an independent data-codeword-count table and
 *      with the fixed total-codeword-count per version.
 *   2. Reed–Solomon: the full message polynomial is divisible by the generator
 *      (remainder is all zero), which is the defining property of valid EC.
 *   3. Format-info bit strings match the canonical 32-entry reference table.
 *   4. Full round-trip: encode -> matrix -> (re-read codewords by reversing the
 *      mask + zigzag) recovers the exact interleaved codeword stream, proving
 *      module placement, masking and reserved-area handling are consistent.
 */
var QRCode = require('../qrcode.js');
var I = QRCode._internal;

var failures = 0;
function ok(cond, msg) {
  if (cond) { console.log('  ok  - ' + msg); }
  else { console.log('  FAIL- ' + msg); failures++; }
}

// Fixed total codewords per version (1-15).
var TOTAL_CODEWORDS = {
  1:26,2:44,3:70,4:100,5:134,6:172,7:196,8:242,9:292,10:346,
  11:404,12:466,13:532,14:581,15:655
};
var LEVELS = ['L','M','Q','H'];

console.log('1) EC block table consistency');
for (var v = 1; v <= 15; v++) {
  for (var li = 0; li < 4; li++) {
    var level = LEVELS[li];
    var info = I.EC_BLOCKS[v][li];
    var ecPerBlock = info[0];
    var groups = info[1];
    var dataSum = 0, numBlocks = 0;
    for (var g = 0; g < groups.length; g++) {
      dataSum += groups[g][0] * groups[g][1];
      numBlocks += groups[g][0];
    }
    var expectedData = I.DATA_CODEWORDS[v][li];
    var totalCw = dataSum + numBlocks * ecPerBlock;
    if (dataSum !== expectedData || totalCw !== TOTAL_CODEWORDS[v]) {
      ok(false, 'v' + v + level + ' data=' + dataSum + '(exp ' + expectedData +
         ') total=' + totalCw + '(exp ' + TOTAL_CODEWORDS[v] + ')');
    }
  }
}
ok(failures === 0, 'all 60 version/level entries consistent');

console.log('2) Reed-Solomon divisibility');
(function () {
  var rsFails = 0;
  // For several versions/levels, build data, compute EC, verify message poly
  // is divisible by the generator polynomial (remainder all zeros).
  function polyMod(msg, gen) {
    var res = msg.slice();
    for (var i = 0; i < msg.length - (gen.length - 1); i++) {
      var coef = res[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          res[i + j] ^= I.gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(res.length - (gen.length - 1));
  }
  var trials = [[1,'L'],[5,'M'],[7,'Q'],[10,'H'],[15,'L']];
  trials.forEach(function (t) {
    var ver = t[0], level = t[1];
    var info = I.EC_BLOCKS[ver][LEVELS.indexOf(level)];
    var ecPerBlock = info[0];
    var dataLen = info[1][0][1];
    var data = [];
    for (var k = 0; k < dataLen; k++) data.push((k * 31 + 7) & 0xff);
    var ec = I.rsEncode(data, ecPerBlock);
    var gen = I.rsGenerator(ecPerBlock);
    var msg = data.concat(ec);
    var rem = polyMod(msg, gen);
    var allZero = rem.every(function (x) { return x === 0; });
    if (!allZero) rsFails++;
  });
  ok(rsFails === 0, 'EC codewords yield zero remainder for all trials');
})();

console.log('3) Format-info reference table');
(function () {
  // Canonical (ecLevel, mask) -> 15-bit format string. From ISO/IEC 18004.
  // Indexed by the 5-bit data value (ecFormatBits<<3 | mask).
  var REF = {
    0x00:0x5412,0x01:0x5125,0x02:0x5E7C,0x03:0x5B4B,
    0x04:0x45F9,0x05:0x40CE,0x06:0x4F97,0x07:0x4AA0,
    0x08:0x77C4,0x09:0x72F3,0x0A:0x7DAA,0x0B:0x789D,
    0x0C:0x662F,0x0D:0x6318,0x0E:0x6C41,0x0F:0x6976,
    0x10:0x1689,0x11:0x13BE,0x12:0x1CE7,0x13:0x19D0,
    0x14:0x0762,0x15:0x0255,0x16:0x0D0C,0x17:0x083B,
    0x18:0x355F,0x19:0x3068,0x1A:0x3F31,0x1B:0x3A06,
    0x1C:0x24B4,0x1D:0x2183,0x1E:0x2EDA,0x1F:0x2BED
  };
  var fmtFails = 0;
  for (var d = 0; d < 32; d++) {
    var got = I.bchFormat(d);
    if (got !== REF[d]) { fmtFails++; console.log('    data ' + d + ' got 0x' + got.toString(16) + ' exp 0x' + REF[d].toString(16)); }
  }
  ok(fmtFails === 0, 'all 32 format strings match reference');
})();

console.log('4) Full round-trip (placement + mask + reserved areas)');
(function () {
  // Re-read the interleaved codeword stream from a finished matrix and compare
  // to the bytes that were placed. This validates zigzag order, mask reversal,
  // and reserved-area skipping end-to-end.
  function reread(result, ecLevel) {
    var size = result.size;
    var version = result.version;
    var mask = result.maskPattern;

    // Rebuild reserved map exactly as the encoder does.
    var QRsrc = require('../qrcode.js');
    // We can't reach internal matrix builders for reserved easily, so
    // reconstruct reserved via the public encode path is not exposed.
    // Instead, reproduce reserved using same helper logic here:
    var reserved = buildReservedMap(version);

    // Undo mask on non-reserved modules.
    function maskCond(p, r, c) {
      switch (p) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r/2)+Math.floor(c/3))%2===0;
        case 5: return ((r*c)%2)+((r*c)%3)===0;
        case 6: return (((r*c)%2)+((r*c)%3))%2===0;
        case 7: return (((r+c)%2)+((r*c)%3))%2===0;
      }
    }
    var mod = [];
    for (var r = 0; r < size; r++) {
      mod.push(result.modules[r].slice());
      for (var c = 0; c < size; c++) {
        if (!reserved[r][c] && maskCond(mask, r, c)) mod[r][c] = !mod[r][c];
      }
    }

    // Reverse zigzag read.
    var bits = [];
    var upward = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var i = 0; i < size; i++) {
        var row = upward ? size - 1 - i : i;
        for (var cc = 0; cc < 2; cc++) {
          var ccc = col - cc;
          if (reserved[row][ccc]) continue;
          bits.push(mod[row][ccc] ? 1 : 0);
        }
      }
      upward = !upward;
    }
    var bytes = [];
    for (var b = 0; b + 8 <= bits.length; b += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | bits[b + k];
      bytes.push(v);
    }
    return bytes;
  }

  // Reproduce the reserved-module map (function patterns) for a version.
  function buildReservedMap(version) {
    var size = version * 4 + 17;
    var reserved = [];
    for (var r = 0; r < size; r++) reserved.push(new Array(size).fill(false));
    function mark(r, c) { if (r>=0&&r<size&&c>=0&&c<size) reserved[r][c] = true; }
    // finders + separators (8x8 areas in three corners)
    function finder(row, col) {
      for (var r = -1; r <= 7; r++) for (var c = -1; c <= 7; c++) mark(row+r, col+c);
    }
    finder(0,0); finder(0,size-7); finder(size-7,0);
    // alignment
    var ALIGN = {1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],
      8:[6,24,42],9:[6,26,46],10:[6,28,50],11:[6,30,54],12:[6,32,58],
      13:[6,34,62],14:[6,26,46,66],15:[6,26,48,70]}[version];
    for (var i = 0; i < ALIGN.length; i++) for (var j = 0; j < ALIGN.length; j++) {
      var row = ALIGN[i], col = ALIGN[j];
      if ((row===6&&col===6)||(row===6&&col===ALIGN[ALIGN.length-1])||(row===ALIGN[ALIGN.length-1]&&col===6)) continue;
      for (var r = -2; r <= 2; r++) for (var c = -2; c <= 2; c++) mark(row+r, col+c);
    }
    // timing
    for (var t = 8; t < size - 8; t++) { mark(6,t); mark(t,6); }
    // format areas
    for (var k = 0; k <= 8; k++) { mark(8,k); mark(k,8); }
    for (var j2 = 0; j2 < 8; j2++) { mark(8,size-1-j2); mark(size-1-j2,8); }
    mark(size-8,8);
    // version info
    if (version >= 7) {
      for (var a = 0; a < 6; a++) for (var bb = 0; bb < 3; bb++) {
        mark(a, size-11+bb); mark(size-11+bb, a);
      }
    }
    return reserved;
  }

  var rtFails = 0;
  var cases = [
    ['hello', 'M'],
    ['https://example.com/#m=AbCdEf', 'L'],
    ['The quick brown fox jumps over the lazy dog 1234567890', 'Q'],
  ];
  // A large payload that forces a higher version.
  var big = '';
  for (var n = 0; n < 200; n++) big += String.fromCharCode(65 + (n % 26));
  cases.push([big, 'L']);

  cases.forEach(function (cse) {
    var text = cse[0], level = cse[1];
    var result = QRCode.encode(text, { ecLevel: level });
    var expected = I.buildFinalCodewords(
      I.buildDataCodewords(I.toUTF8Bytes(text), result.version, result.ecLevel),
      result.version, result.ecLevel);
    var got = reread(result, result.ecLevel);
    // got may have a few trailing remainder bits; compare the codeword prefix.
    var match = true;
    for (var i = 0; i < expected.length; i++) {
      if (got[i] !== expected[i]) { match = false; break; }
    }
    if (!match) {
      rtFails++;
      console.log('    round-trip mismatch for "' + text.slice(0,20) +
        '..." v' + result.version + level);
    } else {
      console.log('    ok  - round-trip v' + result.version + level +
        ' (' + expected.length + ' codewords) "' + text.slice(0,16) + '"');
    }
  });
  ok(rtFails === 0, 'all round-trip cases recover exact codewords');
})();

console.log('5) Decode sanity (data echo)');
(function () {
  // Confirm encode does not throw and produces square matrix of right size.
  var r = QRCode.encode('PANINI-SWAP', { ecLevel: 'M' });
  ok(r.size === r.version * 4 + 17, 'matrix size matches version');
  ok(r.modules.length === r.size && r.modules[0].length === r.size, 'matrix is square');
  // finder pattern corners must be dark at (0,0)
  ok(r.modules[0][0] === true, 'top-left finder origin dark');
})();

console.log('');
if (failures === 0) { console.log('ALL TESTS PASSED'); process.exit(0); }
else { console.log(failures + ' TEST(S) FAILED'); process.exit(1); }
