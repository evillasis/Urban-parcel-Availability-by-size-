/*
 * app.js — Panini Stamp Swap (World Cup edition)
 *
 * The album is defined in data.js as national teams, each with a list of player
 * stickers. We flatten that into a single indexed list; every sticker has one of
 * three states:
 *   0 = need (missing), 1 = have (single), 2 = swap (duplicate to trade).
 *
 * The whole collection encodes into a compact, URL-safe payload that fits in a
 * QR code, so a user can share their swap list just by showing the QR. Scanning
 * it (with any phone camera) opens this app with the friend's data in the URL
 * fragment, and we instantly compute a two-way swap match — by player name —
 * against the local collection.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'panini-swap-v2';
  var STATE_NEED = 0, STATE_HAVE = 1, STATE_SWAP = 2;

  var ALBUM = window.ALBUM;

  // ---- Flattened sticker list ----------------------------------------------
  // STICKERS[i] = { country, flag, name }; TEAMS keep their index ranges.
  var STICKERS = [];
  var TEAMS = [];
  (function buildAlbum() {
    var idx = 0;
    ALBUM.teams.forEach(function (team) {
      var start = idx;
      team.players.forEach(function (name) {
        STICKERS.push({ country: team.country, flag: team.flag, name: name });
        idx++;
      });
      TEAMS.push({ country: team.country, flag: team.flag, start: start, end: idx });
    });
  })();
  var TOTAL = STICKERS.length;

  // ---- Application state ----------------------------------------------------
  var state = {
    name: '',
    albumId: ALBUM.id,
    stamps: []   // length TOTAL, each 0/1/2
  };

  function defaultStamps() {
    var arr = new Array(TOTAL);
    for (var i = 0; i < TOTAL; i++) arr[i] = STATE_NEED;
    return arr;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        state.name = parsed.name || '';
        state.albumId = parsed.albumId || ALBUM.id;
        if (parsed.albumId === ALBUM.id && Array.isArray(parsed.stamps) &&
            parsed.stamps.length === TOTAL) {
          state.stamps = parsed.stamps;
        } else {
          // dataset changed since last visit — start fresh but keep the name.
          state.albumId = ALBUM.id;
          state.stamps = defaultStamps();
        }
      } else {
        state.stamps = defaultStamps();
      }
    } catch (e) {
      state.stamps = defaultStamps();
    }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { /* storage may be full or blocked; non-fatal */ }
  }

  // ---- Compact payload codec (base64url) ------------------------------------
  // Layout: [ver=2][idLen][id][nameLen][name][total hi][total lo][needs][swaps]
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
    var idBytes = QRCode._internal.toUTF8Bytes(state.albumId);
    var nameBytes = QRCode._internal.toUTF8Bytes(state.name.slice(0, 40));
    var bitLen = Math.ceil(TOTAL / 8);
    var bytes = [];
    bytes.push(2);                       // format version
    bytes.push(idBytes.length & 0xff);
    for (var a = 0; a < idBytes.length; a++) bytes.push(idBytes[a]);
    bytes.push(nameBytes.length & 0xff);
    for (var b = 0; b < nameBytes.length; b++) bytes.push(nameBytes[b]);
    bytes.push((TOTAL >> 8) & 0xff, TOTAL & 0xff);

    var needs = new Array(bitLen).fill(0);
    var swaps = new Array(bitLen).fill(0);
    for (var s = 0; s < TOTAL; s++) {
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
    if (ver !== 2) throw new Error('Unsupported link version');
    var idLen = bytes[p++];
    var albumId = utf8Decode(bytes.slice(p, p + idLen)); p += idLen;
    var nameLen = bytes[p++];
    var name = utf8Decode(bytes.slice(p, p + nameLen)); p += nameLen;
    var total = (bytes[p++] << 8) | bytes[p++];
    var bitLen = Math.ceil(total / 8);
    var needsBytes = bytes.slice(p, p + bitLen); p += bitLen;
    var swapsBytes = bytes.slice(p, p + bitLen); p += bitLen;
    var needs = [], swaps = [];
    for (var i = 0; i < total; i++) {
      needs.push(!!(needsBytes[i >> 3] & (1 << (i & 7))));
      swaps.push(!!(swapsBytes[i >> 3] & (1 << (i & 7))));
    }
    return { albumId: albumId, name: name, total: total, needs: needs, swaps: swaps };
  }

  function utf8Decode(bytes) {
    try { return decodeURIComponent(escape(String.fromCharCode.apply(null, bytes))); }
    catch (e) { return String.fromCharCode.apply(null, bytes); }
  }

  function shareLink() {
    return location.origin + location.pathname + '#m=' + buildPayload();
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
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- Tabs -----------------------------------------------------------------
  function setupTabs() {
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { showTab(tab.dataset.tab); });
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
  function stateClass(st) {
    return st === STATE_NEED ? 'need' : st === STATE_HAVE ? 'have' : 'swap';
  }

  function renderGrid() {
    var grid = $('grid');
    var html = '';
    TEAMS.forEach(function (team, ti) {
      html += '<div class="team" data-team="' + ti + '">';
      html += '<div class="team-head">' +
        '<span class="flag">' + team.flag + '</span>' +
        '<span class="team-name">' + escapeHtml(team.country) + '</span>' +
        '<span class="team-progress" data-team-progress="' + ti + '"></span>' +
        '</div>';
      html += '<div class="team-grid">';
      for (var i = team.start; i < team.end; i++) {
        html += '<div class="pcell ' + stateClass(state.stamps[i]) + '" data-index="' + i +
          '" data-search="' + escapeHtml((STICKERS[i].name + ' ' + team.country).toLowerCase()) + '">' +
          '<span class="pnum">' + (i + 1) + '</span>' +
          '<span class="pname">' + escapeHtml(STICKERS[i].name) + '</span>' +
          '</div>';
      }
      html += '</div></div>';
    });
    grid.innerHTML = html;
    renderStats();
    updateTeamProgress();
  }

  function updateTeamProgress() {
    TEAMS.forEach(function (team, ti) {
      var got = 0, count = team.end - team.start;
      for (var i = team.start; i < team.end; i++) {
        if (state.stamps[i] !== STATE_NEED) got++;
      }
      var el = document.querySelector('[data-team-progress="' + ti + '"]');
      if (el) {
        el.textContent = got + '/' + count;
        el.classList.toggle('complete', got === count);
      }
    });
  }

  function renderStats() {
    var need = 0, have = 0, swap = 0;
    for (var i = 0; i < TOTAL; i++) {
      if (state.stamps[i] === STATE_NEED) need++;
      else if (state.stamps[i] === STATE_HAVE) have++;
      else swap++;
    }
    var collected = have + swap;
    var pct = TOTAL ? Math.round((collected / TOTAL) * 100) : 0;
    $('stats').innerHTML =
      stat(collected + '/' + TOTAL, 'Collected (' + pct + '%)') +
      stat(need, 'Still need') +
      stat(swap, 'Doubles to swap');
  }
  function stat(value, label) {
    return '<div class="stat"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function setupGrid() {
    $('grid').addEventListener('click', function (e) {
      var cell = e.target.closest('.pcell');
      if (!cell) return;
      var idx = parseInt(cell.dataset.index, 10);
      state.stamps[idx] = (state.stamps[idx] + 1) % 3;
      cell.className = 'pcell ' + stateClass(state.stamps[idx]) +
        (cell.classList.contains('hidden') ? ' hidden' : '');
      renderStats();
      updateTeamProgress();
      save();
    });

    $('search').addEventListener('input', function () {
      var q = this.value.trim().toLowerCase();
      document.querySelectorAll('.team').forEach(function (teamEl) {
        var anyVisible = false;
        teamEl.querySelectorAll('.pcell').forEach(function (cell) {
          var match = !q || cell.dataset.search.indexOf(q) >= 0;
          cell.classList.toggle('hidden', !match);
          if (match) anyVisible = true;
        });
        teamEl.classList.toggle('hidden', !anyVisible);
      });
    });

    $('markAllNeed').addEventListener('click', function () {
      if (!confirm('Reset every sticker back to “Need”? This clears your album.')) return;
      state.stamps = defaultStamps();
      renderGrid();
      save();
      toast('Album reset');
    });
  }

  function setupSetupFields() {
    $('albumName').value = state.name;
    $('albumLabel').innerHTML = '<span class="trophy">🏆</span> ' +
      escapeHtml(ALBUM.name) + ' · <b>' + TOTAL + '</b> stickers · ' +
      ALBUM.teams.length + ' teams';
    $('albumName').addEventListener('input', function () {
      state.name = this.value; save();
    });
  }

  // ---- Share / QR -----------------------------------------------------------
  function renderShare() {
    var link = shareLink();
    $('shareLink').value = link;
    var wrap = $('qrWrap');
    wrap.innerHTML = '';
    var levels = ['M', 'L'];
    for (var i = 0; i < levels.length; i++) {
      try {
        var qr = QRCode.encode(link, { ecLevel: levels[i] });
        wrap.appendChild(renderQRCanvas(qr, 6));
        $('qrMeta').textContent =
          'QR version ' + qr.version + ' · ' + (state.name || 'unnamed') +
          ' · ' + ALBUM.name;
        return;
      } catch (e) { /* try next, lower EC level */ }
    }
    wrap.innerHTML = '<p style="color:#b00;padding:20px;max-width:240px">' +
      'This list is too large to fit in a single QR — copy the link below instead.</p>';
    $('qrMeta').textContent = '';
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
        if (qr.modules[r][c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
    return canvas;
  }

  function setupShareActions() {
    $('copyLink').addEventListener('click', function () { copyText(shareLink()); });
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
          title: 'My ' + ALBUM.name + ' swap list',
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
        function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  }
  function fallbackCopy(text) {
    var ta = $('shareLink');
    ta.value = text; ta.select();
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
    if (/^[A-Za-z0-9\-_]+$/.test(str)) return str;
    return null;
  }

  function stickerLabel(i) {
    var s = STICKERS[i];
    return s ? (s.flag + ' ' + s.name) : ('#' + (i + 1));
  }

  function doMatch(payloadStr) {
    var result = $('matchResult');
    var friend;
    try { friend = parsePayload(payloadStr); }
    catch (e) { result.innerHTML = '<p class="empty-note">Could not read that link.</p>'; return; }

    var friendName = friend.name || 'Your friend';
    var html = '';

    if (friend.albumId !== ALBUM.id) {
      html += '<div class="friend-summary warn">⚠️ This link is for a different album ' +
        '(“' + escapeHtml(friend.albumId) + '”). Matches may not line up.</div>';
    }

    var max = Math.min(friend.total, TOTAL);
    var theyGiveMe = [];  // friend's double that I need
    var iGiveThem = [];   // my double that they need
    for (var i = 0; i < max; i++) {
      var iNeed = state.stamps[i] === STATE_NEED;
      var iSwap = state.stamps[i] === STATE_SWAP;
      if (friend.swaps[i] && iNeed) theyGiveMe.push(i);
      if (iSwap && friend.needs[i]) iGiveThem.push(i);
    }

    html += '<div class="friend-summary">Matching against <b>' +
      escapeHtml(friendName) + '</b> · ' + friend.total + ' stickers.</div>';

    if (theyGiveMe.length && iGiveThem.length) {
      var pairs = Math.min(theyGiveMe.length, iGiveThem.length);
      html += '<div class="friend-summary big">🎉 <b>' + pairs +
        '</b> straight swap' + (pairs === 1 ? '' : 's') + ' possible with ' +
        escapeHtml(friendName) + '!</div>';
    }

    html += matchBlock(friendName + ' can give you', theyGiveMe, 'get',
      'None of their doubles are on your need list yet.');
    html += matchBlock('You can give ' + friendName, iGiveThem, 'give',
      'None of your doubles match their needs right now.');

    result.innerHTML = html;
  }

  function matchBlock(title, indices, kind, emptyMsg) {
    var html = '<div class="match-block"><h3>' + escapeHtml(title) +
      '<span class="count">' + indices.length + '</span></h3>';
    if (!indices.length) {
      html += '<p class="empty-note">' + emptyMsg + '</p>';
    } else {
      // group by country for readability
      var byCountry = {};
      indices.forEach(function (i) {
        var c = STICKERS[i].country;
        (byCountry[c] = byCountry[c] || []).push(i);
      });
      html += '<div class="chips">';
      Object.keys(byCountry).forEach(function (country) {
        byCountry[country].forEach(function (i) {
          html += '<span class="chip ' + kind + '" title="' + escapeHtml(country) + '">' +
            STICKERS[i].flag + ' ' + escapeHtml(STICKERS[i].name) + '</span>';
        });
      });
      html += '</div>';
    }
    return html + '</div>';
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
    if (!handleIncomingHash()) showTab('collection');
    window.addEventListener('hashchange', handleIncomingHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
