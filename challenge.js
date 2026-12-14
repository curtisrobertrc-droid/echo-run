/* Challenge-a-friend links.
   Names shown for a challenge come only from the shared leaderboard word lists,
   plus a fixed emoji mark when that mark is one of ours.
   Nothing here reads or draws free text from the address bar. */
(function (root) {
  'use strict';
  var FALLBACK_ORIGIN = 'https://deadspan-arcade.curtis-robert-rc.workers.dev';
  var WORD_RE = /^[\p{L}][\p{L}'-]{0,20}$/u;
  var launch = null;

  function clampScore(n) {
    var v = Math.floor(Number(n));
    if (!isFinite(v) || v < 0) return 0;
    return v > 999999999 ? 999999999 : v;
  }
  function formatScore(n) {
    return String(clampScore(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function asWords(words) {
    if (!words) return null;
    if (Array.isArray(words) && words.length >= 2 && Array.isArray(words[0]) && Array.isArray(words[1])) {
      return { adjectives: words[0], nouns: words[1] };
    }
    if (typeof words === 'object' && Array.isArray(words.adjectives) && Array.isArray(words.nouns)) {
      return { adjectives: words.adjectives, nouns: words.nouns };
    }
    return null;
  }
  function wordOk(part, list) {
    return typeof part === 'string' && part.length <= 32 && WORD_RE.test(part) && list.indexOf(part) >= 0;
  }
  function avatarOf(mark, avatars) {
    if (!mark || !Array.isArray(avatars)) return '';
    return avatars.indexOf(mark) >= 0 ? mark : '';
  }
  // A nickname is safe to show only when it is exactly two words from the loaded lists.
  // A leading emoji is kept only when it is one of the fixed marks.
  function parseListedNick(name, words, avatars) {
    var lists = asWords(words);
    if (!lists || typeof name !== 'string') return null;
    var raw = name.trim();
    if (!raw || raw.length > 64) return null;
    var parts = raw.split(/\s+/);
    var avatar = '';
    if (parts.length === 3) {
      avatar = avatarOf(parts[0], avatars);
      if (!avatar) return null;
      parts = parts.slice(1);
    }
    if (parts.length !== 2) return null;
    if (!wordOk(parts[0], lists.adjectives) || !wordOk(parts[1], lists.nouns)) return null;
    return { avatar: avatar, nickname: parts[0] + ' ' + parts[1] };
  }
  function isListNickname(name, words, avatars) {
    return !!parseListedNick(name, words, avatars);
  }
  function safeName(name, words, avatars) {
    var parsed = parseListedNick(name, words, avatars);
    if (!parsed) return 'Someone';
    return parsed.avatar ? parsed.avatar + ' ' + parsed.nickname : parsed.nickname;
  }
  function bannerText(score, name, words, avatars) {
    return safeName(name, words, avatars) + ' scored ' + formatScore(score) + " on today's Echo Run, beat it.";
  }
  function resolveDate(raw, today) {
    var day = String(today || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) day = '2026-01-01';
    var s = String(raw || '').trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return day;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return day;
    if (s > day) return day;
    return s;
  }
  function readLaunch(search, today, words, avatars) {
    var raw = String(search || '');
    if (raw.charAt(0) === '?') raw = raw.slice(1);
    var q = new URLSearchParams(raw);
    if (!q.has('score')) return null;
    var nick = q.get('nick');
    return {
      date: resolveDate(q.get('date'), today),
      score: clampScore(q.get('score')),
      nick: typeof nick === 'string' ? nick.slice(0, 64) : '',
      name: safeName(nick, words, avatars)
    };
  }
  // The Y8 zip only sets window.PORTAL. It never navigates away, so a challenge
  // there copies the link and does not call navigator.share.
  function shareOutbound(portal) {
    return String(portal || '') !== 'y8';
  }
  function shareBase(loc) {
    loc = loc || {};
    var protocol = String(loc.protocol || '');
    var origin = String(loc.origin || '');
    var path = String(loc.pathname || '');
    if (!path) path = '/';
    if (path.charAt(0) !== '/') path = '/' + path;
    var http = protocol === 'http:' || protocol === 'https:';
    if (http && /^https?:\/\/[^/?#]+$/i.test(origin) && !/netlify\.app/i.test(origin)) return origin + path;
    return FALLBACK_ORIGIN;
  }
  function buildLink(env) {
    env = env || {};
    var q = new URLSearchParams();
    q.set('date', resolveDate(env.date, env.today || env.date));
    q.set('score', String(clampScore(env.score)));
    var parsed = parseListedNick(env.nick, env.lists, env.avatars);
    if (parsed) q.set('nick', parsed.avatar ? parsed.avatar + ' ' + parsed.nickname : parsed.nickname);
    return shareBase(env) + '?' + q.toString();
  }
  function fallbackCopy(link) {
    try {
      if (typeof document === 'undefined') return false;
      var el = document.createElement('textarea');
      el.value = link;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      var ok = document.execCommand('copy');
      el.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  function writeText(link, nav, custom) {
    function via(fn) {
      try {
        return Promise.resolve(fn(link)).then(function () { return true; }, function () { return fallbackCopy(link); });
      } catch (e) { return Promise.resolve(fallbackCopy(link)); }
    }
    if (typeof custom === 'function') return via(custom);
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') return via(function (s) { return nav.clipboard.writeText(s); });
    return Promise.resolve(fallbackCopy(link));
  }
  function shareChallenge(env) {
    env = env || {};
    var link = buildLink(env);
    var text = bannerText(env.score, env.nick, env.lists, env.avatars);
    var nav = env.navigator || null;
    function copied() {
      return writeText(link, nav, env.writeText).then(function (ok) {
        return { method: 'copy', ok: !!ok, link: link };
      });
    }
    if (!shareOutbound(env.portal) || !nav || typeof nav.share !== 'function') return copied();
    var pending;
    try { pending = nav.share({ title: 'Echo Run', text: text, url: link }); }
    catch (e) { return copied(); }
    return Promise.resolve(pending).then(function () {
      return { method: 'share', ok: true, link: link };
    }, function (err) {
      if (err && err.name === 'AbortError') return { method: 'share', ok: false, aborted: true, link: link };
      return copied();
    });
  }
  function prepare(search, today, words, avatars) {
    launch = readLaunch(search, today, words, avatars);
    return launch;
  }
  function current() { return launch; }

  var api = {
    FALLBACK_ORIGIN: FALLBACK_ORIGIN,
    clampScore: clampScore,
    formatScore: formatScore,
    isListNickname: isListNickname,
    parseListedNick: parseListedNick,
    safeName: safeName,
    bannerText: bannerText,
    resolveDate: resolveDate,
    readLaunch: readLaunch,
    shareOutbound: shareOutbound,
    shareBase: shareBase,
    buildLink: buildLink,
    shareChallenge: shareChallenge,
    prepare: prepare,
    current: current,
    onChange: null
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EchoChallenge = api;
  if (typeof window !== 'undefined') window.EchoChallenge = api;
})(typeof window !== 'undefined' ? window : globalThis);
