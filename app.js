/*
 * app.js — Panini Stamp Swap
 *
 * A no-backend collection tracker. Each sticker number has one of three states:
 *   0 = need (missing), 1 = have (single), 2 = swap (duplicate to trade).
 *
 * The whole collection encodes into a compact, URL-safe payload that fits in a
 * QR code, so a user can share their swap list just by showing the QR. Scanning
 * it (with any phone camera) opens this app with the friend's data in the URL
 * fragment, and we instantly compute a two-way swap match against the local
 * collection.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'panini-swap-v1';
  var STATE_NEED = 0, STATE_HAVE = 1, STATE_SWAP = 2;

  // ---- Application state ----------------------------------------------------
  var state = {
    name: '',
    album: '',
    total: 100,
    stamps: []   // array of length `total`, each 0/1/2
  };

  function defaultStamps(total) {
    var arr = new Array(total);
    for (var i = 0; i < total; i++) arr[i] = STATE_NEED;
    return arr;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        state.name = parsed.name || '';
        state.album = parsed.album || '';
        state.total = parsed.total || 100;
        state.stamps = Array.isArray(parsed.stamps) ? parsed.stamps : defaultStamps(state.total);
      } else {
        state.stamps = defaultStamps(state.total);
      }
    } catch (e) {
      state.stamps = defaultStamps(state.total);
    }
    // keep stamps length in sync with total
    resizeStamps(state.total);
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { /* storage may be full or blocked; non-fatal */ }
  }

  function resizeStamps(total) {
    var arr = state.stamps.slice(0, total);
    while (arr.length < total) arr.push(STATE_NEED);
    state.stamps = arr;
    state.total = total;
  }

  // ---- Compact payload codec (base64url) ------------------------------------
  // Layout: [ver=1][nameLen][name UTF-8][total hi][total lo][needs bits][swaps bits]
  function encodeBytes(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeBytes(str) {
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var out = new Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function buildPayload() {
    var nameBytes = QRCode._internal.toUTF8Bytes(state.name.slice(0, 40));
    var total = state.total;
    var bitLen = Math.ceil(total / 8);
    var bytes = [];
    bytes.push(1);                       // format version
    bytes.push(nameBytes.length & 0xff); // name length
    for (var i = 0; i < nameBytes.length; i++) bytes.push(nameBytes[i]);
    bytes.push((total >> 8) & 0xff, total & 0xff);

    var needs = new Array(bitLen).fill(0);
    var swaps = new Array(bitLen).fill(0);
    for (var s = 0; s < total; s++) {
      var st = state.stamps[s];
      if (st === STATE_NEED) needs[s >> 3] |= (1 << (s & 7));
      else if (st === STATE_SWAP) swaps[s >> 3] |= (1 << (s & 7));
    }
    return encodeBytes(bytes.concat(needs, swaps));
  }

  function parsePayload(payloadStr) {
    var bytes = decodeBytes(payloadStr);
    var p = 0;
    var ver = bytes[p++];
    if (ver !== 1) throw new Error('Unsupported link version');
    var nameLen = bytes[p++];
    var nameBytes = bytes.slice(p, p + nameLen); p += nameLen;
    var name = utf8Decode(nameBytes);
    var total = (bytes[p++] << 8) | bytes[p++];
    var bitLen = Math.ceil(total / 8);
    var needsBytes = bytes.slice(p, p + bitLen); p += bitLen;
    var swapsBytes = bytes.slice(p, p + bitLen); p += bitLen;
    var needs = [], swaps = [];
    for (var i = 0; i < total; i++) {
      needs.push(!!(needsBytes[i >> 3] & (1 << (i & 7))));
      swaps.push(!!(swapsBytes[i >> 3] & (1 << (i & 7))));
    }
    return { name: name, total: total, needs: needs, swaps: swaps };
  }

  function utf8Decode(bytes) {
    try { return decodeURIComponent(escape(String.fromCharCode.apply(null, bytes))); }
    catch (e) { return String.fromCharCode.apply(null, bytes); }
  }

  function shareLink() {
    var base = location.origin + location.pathname;
    return base + '#m=' + buildPayload();
  }

  // ---- DOM helpers ----------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  // ---- Tabs -----------------------------------------------------------------
  function setupTabs() {
    var tabs = document.querySelectorAll('.tab');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        showTab(tab.dataset.tab);
      });
    });
  }
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === name);
    });
    document.querySelectorAll('.panel').forEach(function (p) {
      p.classList.toggle('active', p.id === name);
    });
    if (name === 'share') renderShare();
  }

  // ---- Collection rendering -------------------------------------------------
  var grid;
  function renderGrid() {
    grid = $('grid');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < state.total; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell ' + stateClass(state.stamps[i]);
      cell.textContent = (i + 1);
      cell.dataset.index = i;
      frag.appendChild(cell);
    }
    grid.innerHTML = '';
    grid.appendChild(frag);
    renderStats();
  }

  function stateClass(st) {
    return st === STATE_NEED ? 'need' : st === STATE_HAVE ? 'have' : 'swap';
  }

  function renderStats() {
    var need = 0, have = 0, swap = 0;
    for (var i = 0; i < state.total; i++) {
      if (state.stamps[i] === STATE_NEED) need++;
      else if (state.stamps[i] === STATE_HAVE) have++;
      else swap++;
    }
    var collected = have + swap;
    var pct = state.total ? Math.round((collected / state.total) * 100) : 0;
    $('stats').innerHTML =
      stat(collected + '/' + state.total, 'Collected (' + pct + '%)') +
      stat(need, 'Still need') +
      stat(swap, 'Doubles to swap');
  }
  function stat(value, label) {
    return '<div class="stat"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function setupGrid() {
    $('grid').addEventListener('click', function (e) {
      var cell = e.target.closest('.cell');
      if (!cell) return;
      var idx = parseInt(cell.dataset.index, 10);
      state.stamps[idx] = (state.stamps[idx] + 1) % 3;
      cell.className = 'cell ' + stateClass(state.stamps[idx]);
      renderStats();
      save();
    });

    $('jumpTo').addEventListener('change', function () {
      var n = parseInt(this.value, 10);
      if (!n || n < 1 || n > state.total) return;
      var cell = grid.querySelector('[data-index="' + (n - 1) + '"]');
      if (cell) {
        cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
        cell.classList.add('flash');
        setTimeout(function () { cell.classList.remove('flash'); }, 1200);
      }
    });

    $('markAllNeed').addEventListener('click', function () {
      if (!confirm('Reset every sticker back to “Need”? This clears your album.')) return;
      state.stamps = defaultStamps(state.total);
      renderGrid();
      save();
      toast('Album reset');
    });
  }

  function setupSetupFields() {
    $('albumName').value = state.name;
    $('albumTitle').value = state.album;
    $('albumTotal').value = state.total;

    $('albumName').addEventListener('input', function () {
      state.name = this.value; save();
    });
    $('albumTitle').addEventListener('input', function () {
      state.album = this.value; save();
    });
    $('albumTotal').addEventListener('change', function () {
      var n = parseInt(this.value, 10);
      if (!n || n < 1) n = 1;
      if (n > 2000) { n = 2000; this.value = 2000; }
      if (n === state.total) return;   // no change → don't rebuild (would eat the next tap)
      resizeStamps(n);
      renderGrid();
      save();
    });
  }

  // ---- Share / QR -----------------------------------------------------------
  function renderShare() {
    var link = shareLink();
    $('shareLink').value = link;
    var wrap = $('qrWrap');
    wrap.innerHTML = '';
    try {
      var qr = QRCode.encode(link, { ecLevel: 'M' });
      wrap.appendChild(renderQRCanvas(qr, 6));
      $('qrMeta').textContent =
        'QR version ' + qr.version + ' · ' + state.total + ' stickers · ' +
        (state.name ? state.name : 'unnamed');
    } catch (e) {
      // Fall back to lower EC for very large albums.
      try {
        var qr2 = QRCode.encode(link, { ecLevel: 'L' });
        wrap.appendChild(renderQRCanvas(qr2, 6));
        $('qrMeta').textContent = 'QR version ' + qr2.version + ' (large album)';
      } catch (e2) {
        wrap.innerHTML = '<p style="color:#b00;padding:20px;max-width:240px">' +
          'This album is too large to fit in a single QR. You can still copy the ' +
          'share link below.</p>';
        $('qrMeta').textContent = '';
      }
    }
  }

  function renderQRCanvas(qr, scale) {
    var quiet = 4;
    var dim = (qr.size + quiet * 2) * scale;
    var canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    canvas._qr = qr;
    return canvas;
  }

  function setupShareActions() {
    $('copyLink').addEventListener('click', function () {
      var link = shareLink();
      copyText(link);
    });
    $('downloadQr').addEventListener('click', function () {
      var canvas = $('qrWrap').querySelector('canvas');
      if (!canvas) { toast('No QR to download'); return; }
      var a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = (state.name || 'panini') + '-swap-qr.png';
      a.click();
    });

    if (navigator.share) {
      var btn = $('shareNative');
      btn.classList.remove('hidden');
      btn.addEventListener('click', function () {
        navigator.share({
          title: 'My Panini swap list',
          text: 'Here are the stickers I can swap:',
          url: shareLink()
        }).catch(function () {});
      });
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { toast('Link copied!'); },
        function () { fallbackCopy(text); }
      );
    } else {
      fallbackCopy(text);
    }
  }
  function fallbackCopy(text) {
    var ta = $('shareLink');
    ta.value = text;
    ta.select();
    try { document.execCommand('copy'); toast('Link copied!'); }
    catch (e) { toast('Copy failed — select the link manually'); }
  }

  // ---- Swap match -----------------------------------------------------------
  function setupMatch() {
    $('loadFriend').addEventListener('click', function () {
      var val = $('friendLink').value.trim();
      if (!val) { toast('Paste a link first'); return; }
      var payload = extractPayload(val);
      if (!payload) { toast('That doesn’t look like a swap link'); return; }
      doMatch(payload);
    });
  }

  function extractPayload(str) {
    var idx = str.indexOf('#m=');
    if (idx >= 0) return str.slice(idx + 3);
    // also accept a bare payload
    if (/^[A-Za-z0-9\-_]+$/.test(str)) return str;
    return null;
  }

  function doMatch(payloadStr) {
    var result = $('matchResult');
    var friend;
    try { friend = parsePayload(payloadStr); }
    catch (e) { result.innerHTML = '<p class="empty-note">Could not read that link.</p>'; return; }

    var max = Math.max(friend.total, state.total);
    var theyGiveMe = [];  // friend has a double that I need
    var iGiveThem = [];   // I have a double that they need
    for (var i = 0; i < max; i++) {
      var iNeed = state.stamps[i] === STATE_NEED;
      var iSwap = state.stamps[i] === STATE_SWAP;
      var theyNeed = friend.needs[i];
      var theySwap = friend.swaps[i];
      if (theySwap && iNeed) theyGiveMe.push(i + 1);
      if (iSwap && theyNeed) iGiveThem.push(i + 1);
    }

    var friendName = friend.name || 'Your friend';
    var html = '';
    html += '<div class="friend-summary">Matching against <b>' +
      escapeHtml(friendName) + '</b>’s album (' + friend.total + ' stickers).</div>';

    html += matchBlock(
      friendName + ' can give you',
      theyGiveMe, 'get',
      'No overlap yet — none of their doubles are on your need list.');

    html += matchBlock(
      'You can give ' + friendName,
      iGiveThem, 'give',
      'None of your doubles match their needs right now.');

    if (theyGiveMe.length && iGiveThem.length) {
      var pairs = Math.min(theyGiveMe.length, iGiveThem.length);
      html = '<div class="friend-summary">🎉 <b>' + pairs +
        '</b> straight swap' + (pairs === 1 ? '' : 's') + ' possible with ' +
        escapeHtml(friendName) + '!</div>' + html;
    }

    result.innerHTML = html;
  }

  function matchBlock(title, numbers, kind, emptyMsg) {
    var html = '<div class="match-block"><h3>' + escapeHtml(title) +
      '<span class="count">' + numbers.length + '</span></h3>';
    if (!numbers.length) {
      html += '<p class="empty-note">' + emptyMsg + '</p>';
    } else {
      html += '<div class="chips">';
      for (var i = 0; i < numbers.length; i++) {
        html += '<span class="chip ' + kind + '">#' + numbers[i] + '</span>';
      }
      html += '</div>';
    }
    return html + '</div>';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- Incoming link handling ----------------------------------------------
  function handleIncomingHash() {
    var hash = location.hash || '';
    if (hash.indexOf('#m=') === 0) {
      var payload = hash.slice(3);
      $('friendLink').value = payload;
      showTab('match');
      doMatch(payload);
      return true;
    }
    return false;
  }

  // ---- Boot -----------------------------------------------------------------
  function init() {
    load();
    setupTabs();
    setupSetupFields();
    setupGrid();
    setupShareActions();
    setupMatch();
    renderGrid();

    // If opened via a friend's QR/link, jump straight to the match.
    if (!handleIncomingHash()) {
      showTab('collection');
    }
    window.addEventListener('hashchange', handleIncomingHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
