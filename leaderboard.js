/* Shared Deadspan Arcade leaderboard. Nicknames are two words from the word list.
   There is no text field. Game id is echorun. If the server rejects that id, the
   run still ends and the best score stays on the device. */
(function (root) {
  'use strict';
  var DEFAULT_URL = 'https://deadspan-arcade.curtis-robert-rc.workers.dev';
  var GAME_ID = 'echorun';
  var NICK_KEY = 'echorun_nick_v1';
  var MAX_SCORE = 99999999;
  var AVATARS = ['🦊', '🦉', '🐢', '🦌', '🐝', '🌟', '🍀', '🌙', '🐦', '🐰'];
  var WORD_RE = /^[\p{L}][\p{L}'-]{0,20}$/u;
  var FALLBACK_ADJECTIVES = ['Amber', 'Bold', 'Brave', 'Bright', 'Calm', 'Cloudy', 'Cosy', 'Cosmic', 'Dusty', 'Gentle', 'Golden', 'Happy', 'Kind', 'Lucky', 'Lunar', 'Merry', 'Misty', 'Nimble', 'Plucky', 'Quiet', 'Rapid', 'Rusty', 'Silver', 'Starry', 'Sunny', 'Swift', 'Tiny', 'Velvet', 'Warm', 'Wild'];
  var FALLBACK_NOUNS = ['Badger', 'Beacon', 'Birch', 'Bunny', 'Clover', 'Comet', 'Deer', 'Duck', 'Finch', 'Fox', 'Frog', 'Heron', 'Lantern', 'Maple', 'Marble', 'Mole', 'Moth', 'Mouse', 'Newt', 'Otter', 'Pebble', 'Pigeon', 'Pippin', 'Robin', 'Sparrow', 'Squirrel', 'Starling', 'Turtle', 'Willow', 'Wren'];

  function cleanWordList(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var w = String(list[i] == null ? '' : list[i]).trim();
      if (!WORD_RE.test(w) || out.indexOf(w) >= 0) continue;
      out.push(w);
      if (out.length >= 80) break;
    }
    return out;
  }
  function listsFromPayload(data) {
    function pair(a, b) {
      var A = cleanWordList(a), B = cleanWordList(b);
      return A.length && B.length ? [A, B] : [];
    }
    if (!data) return [];
    if (Array.isArray(data)) {
      if (data.length >= 2 && data.every(function (x) { return Array.isArray(x); })) return pair(data[0], data[1]);
      return [];
    }
    if (typeof data !== 'object') return [];
    if (Array.isArray(data.lists) && data.lists.length >= 2) return pair(data.lists[0], data.lists[1]);
    var words = data.words && typeof data.words === 'object' ? data.words : data;
    var adj = words.adjectives || words.adjs || words.left;
    var noun = words.nouns || words.right;
    if (Array.isArray(adj) && Array.isArray(noun)) return pair(adj, noun);
    return [];
  }
  function fallbackLists() { return [FALLBACK_ADJECTIVES.slice(), FALLBACK_NOUNS.slice()]; }
  function nicknameFromLists(lists, current, rng) {
    rng = rng || Math.random;
    var pair = lists && lists.length >= 2 ? lists : fallbackLists();
    var a = pair[0], b = pair[1];
    if (!a.length || !b.length) return { nickname: 'Brave Finch', avatar: AVATARS[0] };
    var nickname = '', avatar = AVATARS[0];
    for (var i = 0; i < 12 && (!nickname || nickname === current); i++) {
      nickname = a[Math.floor(rng() * a.length)] + ' ' + b[Math.floor(rng() * b.length)];
      avatar = AVATARS[Math.floor(rng() * AVATARS.length)];
    }
    return { nickname: nickname, avatar: avatar };
  }
  function isListedNickname(name, lists) {
    if (typeof name !== 'string') return false;
    var parts = name.split(' ');
    if (parts.length !== 2) return false;
    var pair = lists && lists.length >= 2 ? lists : [];
    return !!pair[0] && pair[0].indexOf(parts[0]) >= 0 && !!pair[1] && pair[1].indexOf(parts[1]) >= 0;
  }
  function memoryStore() {
    var m = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); } };
  }
  function nickStore(storage) {
    if (storage) return storage;
    try {
      var k = '__echorun_probe__';
      root.localStorage.setItem(k, '1');
      root.localStorage.removeItem(k);
      return root.localStorage;
    } catch (e) { return memoryStore(); }
  }
  function readNick(storage) {
    try {
      var raw = nickStore(storage).getItem(NICK_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o.nickname !== 'string') return null;
      return { nickname: o.nickname, avatar: AVATARS.indexOf(o.avatar) >= 0 ? o.avatar : '' };
    } catch (e) { return null; }
  }
  function writeNick(storage, nick) {
    try { nickStore(storage).setItem(NICK_KEY, JSON.stringify({ nickname: nick.nickname, avatar: nick.avatar || '' })); } catch (e) {}
  }
  function platformFrom(opts) {
    opts = opts || {};
    var host = opts.host || '', referrer = opts.referrer || '', search = opts.search || '';
    var ancestors = opts.ancestors || [];
    var blob = [host, referrer].concat(ancestors).join(' ').toLowerCase();
    var q = new URLSearchParams(search.charAt(0) === '?' ? search.slice(1) : search);
    if (q.get('arcade') === '1' || blob.indexOf('deadspan-arcade') >= 0) return 'arcade';
    if (opts.portal === 'y8' || blob.indexOf('y8.com') >= 0) return 'y8';
    if (opts.inTelegram || blob.indexOf('telegram') >= 0 || blob.indexOf('t.me') >= 0) return 'telegram';
    if (blob.indexOf('itch.io') >= 0 || blob.indexOf('itch.zone') >= 0) return 'itch';
    return 'web';
  }
  function arcadeFrame(opts) {
    opts = opts || {};
    if (!opts.inFrame) return false;
    if (platformFrom(opts) === 'arcade') return true;
    var origins = (opts.ancestors || []).join(' ').toLowerCase();
    if (origins.indexOf('deadspan-arcade') >= 0) return true;
    if (String(opts.referrer || '').toLowerCase().indexOf('deadspan-arcade') >= 0) return true;
    var q = new URLSearchParams(String(opts.search || '').replace(/^\?/, ''));
    return q.get('arcade') === '1';
  }
  function buildScoreBody(fields) {
    var body = {
      game: GAME_ID,
      nickname: String(fields.nickname || ''),
      score: Math.max(0, Math.min(MAX_SCORE, fields.score | 0)),
      platform: fields.platform || 'web',
      runMs: Math.max(0, Math.min(24 * 60 * 60 * 1000, fields.runMs | 0))
    };
    if (AVATARS.indexOf(fields.avatar) >= 0) body.avatar = fields.avatar;
    if (fields.period === 'day') {
      var date = String(fields.date || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        body.period = 'day';
        body.date = date;
      }
    }
    return body;
  }
  function normalizeBoard(data) {
    var entries = data && Array.isArray(data.entries) ? data.entries : [];
    var clean = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e || typeof e !== 'object') continue;
      var score = Math.floor(Number(e.score));
      if (!isFinite(score)) continue;
      clean.push({
        nickname: String(e.nickname || 'Player').slice(0, 48),
        avatar: e.avatar == null ? '' : String(e.avatar).slice(0, 64),
        score: score,
        platform: String(e.platform || '').slice(0, 16),
        at: e.at == null ? '' : String(e.at).slice(0, 40)
      });
    }
    clean.sort(function (a, b) { return b.score - a.score; });
    return { entries: clean.slice(0, 20), weekKey: data && data.weekKey ? String(data.weekKey).slice(0, 24) : '' };
  }
  function fetchJson(url, opts, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    var init = {};
    if (opts) for (var k in opts) init[k] = opts[k];
    if (ctrl) init.signal = ctrl.signal;
    return fetch(url, init).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) return res.json().catch(function () { return {}; }).then(function (data) { return { ok: false, status: res.status, data: data }; });
      return res.json().then(function (data) { return { ok: true, status: res.status, data: data }; });
    }).catch(function () { clearTimeout(timer); return { ok: false, status: 0, data: null }; });
  }
  function createBoard(baseUrl) {
    var base = String(baseUrl || DEFAULT_URL).replace(/\/+$/, '');
    var lists = fallbackLists();
    return {
      base: base,
      lists: function () { return lists; },
      loadWords: function () {
        return fetchJson(base + '/api/nickname-words', { cache: 'no-store' }, 4000).then(function (r) {
          var next = r.ok ? listsFromPayload(r.data) : [];
          if (next.length === 2) lists = next;
          return lists;
        });
      },
      scores: function (period, date) {
        var p = period === 'all' ? 'all' : period === 'day' ? 'day' : 'week';
        var url = base + '/api/scores?game=' + GAME_ID + '&period=' + p + '&limit=20';
        if (p === 'day') {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
            return Promise.resolve({ ok: false, rejected: true, status: 0, entries: [], weekKey: '' });
          }
          url += '&date=' + date;
        }
        return fetchJson(url, { cache: 'no-store' }, 4000).then(function (r) {
          if (!r.ok) return { ok: false, rejected: r.status === 400, status: r.status, entries: [], weekKey: '' };
          var board = normalizeBoard(r.data);
          board.ok = true;
          board.rejected = false;
          return board;
        });
      },
      submit: function (fields) {
        fields = fields || {};
        if (fields.period === 'day' && !/^\d{4}-\d{2}-\d{2}$/.test(String(fields.date || ''))) {
          return Promise.resolve({ ok: false, rejected: false, local: true });
        }
        var body = buildScoreBody(fields);
        if (!isListedNickname(body.nickname, lists) || body.score <= 0) return Promise.resolve({ ok: false, rejected: false, local: true });
        return fetchJson(base + '/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }, 4000).then(function (r) {
          return { ok: !!r.ok, rejected: r.status === 400, status: r.status };
        });
      }
    };
  }
  function postArcadeScore(score) {
    if (typeof root === 'undefined' || !root.parent || root.parent === root) return false;
    try {
      root.parent.postMessage({ type: 'deadspan-arcade:score', score: score | 0 }, '*');
      return true;
    } catch (e) { return false; }
  }
  function detectPlatform() {
    var ancestors = [];
    try {
      var f = root;
      while (f.parent && f.parent !== f) { f = f.parent; if (f.location) ancestors.push(String(f.location.href)); }
    } catch (e) { ancestors.push('deadspan-arcade'); }
    var tg = root.Telegram && root.Telegram.WebApp;
    return platformFrom({
      host: root.location ? root.location.host : '',
      referrer: typeof document !== 'undefined' ? document.referrer : '',
      ancestors: ancestors,
      search: root.location ? root.location.search : '',
      portal: root.PORTAL || '',
      inTelegram: !!(tg && tg.initData)
    });
  }
  var api = {
    GAME_ID: GAME_ID, DEFAULT_URL: DEFAULT_URL, AVATARS: AVATARS,
    listsFromPayload: listsFromPayload, nicknameFromLists: nicknameFromLists, isListedNickname: isListedNickname,
    fallbackLists: fallbackLists, readNick: readNick, writeNick: writeNick, platformFrom: platformFrom,
    arcadeFrame: arcadeFrame, buildScoreBody: buildScoreBody, normalizeBoard: normalizeBoard,
    createBoard: createBoard, postArcadeScore: postArcadeScore, detectPlatform: detectPlatform
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EchoBoard = api;
})(typeof window !== 'undefined' ? window : globalThis);
