/* Daily chamber. Same London date => same layout for everyone.
   Daily #1 is 2026-01-01. A seeded PRNG picks a template; the solver has to clear it
   with no deaths, or the next deterministic candidate is used. */
(function (root) {
  'use strict';
  var SIM = root.EchoSim;
  if (!SIM && typeof require !== 'undefined') {
    try { SIM = require('./sim.js'); } catch (e) {}
  }
  var DAILY_KEY = 'echorun.daily.v1';
  var EPOCH = Date.UTC(2026, 0, 1);
  var THEMES = ['nave', 'forge', 'spire', 'well'];
  var FAMILIES = ['seal', 'stair', 'bridge', 'twin', 'lift', 'hop'];
  var BRIDGES = [[12, 4, 12, 44], [12, 4, 20, 36], [12, 5, 20, 36], [13, 4, 12, 44], [13, 4, 20, 36], [13, 5, 12, 44], [13, 5, 20, 36], [14, 4, 12, 44], [14, 4, 20, 36], [14, 5, 12, 44], [14, 5, 20, 36], [15, 4, 12, 44], [15, 4, 20, 36], [15, 5, 12, 44], [15, 5, 20, 36], [16, 4, 12, 44], [16, 4, 20, 36], [17, 4, 12, 44], [17, 4, 20, 36], [17, 5, 20, 36], [18, 4, 12, 44], [18, 4, 20, 36], [18, 5, 12, 44], [18, 5, 20, 36]];
  var NAMES = {
    seal: ['The Quiet Seal', 'Ash Latch', 'The Kneeling Door', 'Brand and Bar', 'The Held Gate', 'A Warden\'s Rest'],
    stair: ['One Kneel', 'The Low Stair', 'Echo\'s Riser', 'The Knee Wall', 'Pale Ascent', 'A Single Step'],
    bridge: ['Hung Breath', 'The Air Bridge', 'Still Span', 'Midair Vow', 'The Gap Remembers', 'A Leap of Self'],
    twin: ['Twin Seals', 'The Second Kneel', 'Both Doors', 'A Pair of Plates', 'Double Brand', 'Two Latches'],
    lift: ['The Hoist', 'Risen Span', 'Plate and Bridge', 'Held Aloft', 'The Crank Seal', 'Bridge of Bone'],
    hop: ['The Split Nave', 'Thorn Gap', 'Across, Then Kneel', 'The Broken Floor', 'Leap and Latch', 'Nave and Seal']
  };
  var HINTS = {
    seal: 'The gate stays shut unless the plate is held. Sacrifice on the plate, then walk through.',
    stair: 'That ledge is too high to jump. Sacrifice against the wall, then jump from your Echo.',
    bridge: 'The gap is too wide. Jump and Sacrifice near the top of the jump. Your Echo hangs there as a step.',
    twin: 'Each gate wants its own Echo. Sacrifice on the first plate, then on the second.',
    lift: 'The bridge rises only while the plate is held. Sacrifice on the plate so your Echo keeps it up.',
    hop: 'Jump the narrow gap, then Sacrifice on the plate so the gate stays open.'
  };
  var TIPS = {
    seal: 'Sacrifice on the seal.',
    stair: 'Sacrifice at the wall,\nthen climb your Echo.',
    bridge: 'Sacrifice in the air\nover the gap.',
    twin: 'One Echo for each seal.',
    lift: 'An Echo on the plate\nholds the bridge.',
    hop: 'Leap the gap, then kneel\non the plate.'
  };

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function irand(rng, n) { return Math.floor(rng() * n); }
  function pick(rng, list) { return list[irand(rng, list.length)]; }

  function londonDate(now) {
    var fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'
    });
    return fmt.format(now instanceof Date ? now : new Date(now));
  }
  function dayNumber(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return 1;
    var utc = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Math.round((utc - EPOCH) / 86400000) + 1;
  }
  function shiftDate(dateStr, delta) {
    var t = EPOCH + (dayNumber(dateStr) - 1 + delta) * 86400000;
    var d = new Date(t);
    var y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (da < 10 ? '0' : '') + da;
  }

  function grid(w, h) {
    var g = [], y, x;
    for (y = 0; y < h; y++) {
      var row = [];
      for (x = 0; x < w; x++) row.push('.');
      g.push(row);
    }
    function set(x0, y0, c) { if (y0 >= 0 && y0 < h && x0 >= 0 && x0 < w) g[y0][x0] = c; }
    function get(x0, y0) { return (y0 >= 0 && y0 < h && x0 >= 0 && x0 < w) ? g[y0][x0] : '#'; }
    function rect(x0, y0, x1, y1, c) {
      c = c || '#';
      var yy, xx;
      for (yy = y0; yy <= y1; yy++) for (xx = x0; xx <= x1; xx++) set(xx, yy, c);
    }
    rect(0, 0, w - 1, 0);
    rect(0, 0, 0, h - 1);
    rect(w - 1, 0, w - 1, h - 1);
    return { w: w, h: h, set: set, get: get, rect: rect, rows: function () { return g.map(function (r) { return r.join(''); }); } };
  }
  function holdJump() {
    var held = false;
    return function (p, takeoff) {
      if (p.grounded && !takeoff) held = false;
      else if (!p.grounded && p.vy > 1.2) held = false;
      else if (takeoff && (p.grounded || p.coyote > 0 || held)) held = true;
      return held;
    };
  }
  function dress(G, rng) {
    var x = 3 + irand(rng, Math.max(1, G.w - 8));
    var y = 2 + irand(rng, 2);
    var yy, xx;
    for (yy = y; yy < y + 2; yy++) for (xx = x; xx < x + 3; xx++) if (G.get(xx, yy) === '.') G.set(xx, yy, '#');
    var spots = [];
    for (xx = 2; xx < G.w - 2; xx++) if (G.get(xx, 12) === '.' && G.get(xx, 13) === '.' && G.get(xx, 14) === '.') spots.push(xx);
    for (var i = spots.length - 1; i > 0; i--) {
      var j = irand(rng, i + 1);
      var tmp = spots[i]; spots[i] = spots[j]; spots[j] = tmp;
    }
    var n = Math.min(spots.length, 2 + irand(rng, 2));
    for (i = 0; i < n; i++) G.set(spots[i], 12, 'T');
  }
  function gateColumn(G, x, letter) {
    G.rect(x, 1, x, 10, '#');
    G.rect(x, 11, x, 14, letter);
  }

  function specFor(kind, rng) {
    if (kind === 'seal') {
      var plate = 6 + irand(rng, 7);
      var w = pick(rng, [34, 38, 42]);
      return { plate: plate, gate: plate + 4 + irand(rng, 5), ex: w - 4, w: w };
    }
    if (kind === 'stair') {
      var wall = 16 + irand(rng, 9);
      var width = pick(rng, [34, 38]);
      return { wall: wall, rise: 3 + irand(rng, 2), ex: Math.min(width - 3, wall + 6), w: width };
    }
    if (kind === 'bridge') {
      var b = pick(rng, BRIDGES);
      return { gap0: b[0], gw: b[1], sacInto: b[2], jumpBefore: b[3], ex: 36, w: 40 };
    }
    if (kind === 'twin') {
      var a = 6 + irand(rng, 4);
      var ga = a + 5 + irand(rng, 4);
      var bb = ga + 4 + irand(rng, 4);
      return { a: a, ga: ga, b: bb, gb: bb + 5 + irand(rng, 3), ex: 40, w: 44 };
    }
    if (kind === 'lift') {
      var lp = 4 + irand(rng, 4);
      return { plate: lp, gap0: lp + 4 + irand(rng, 4), gw: 5 + irand(rng, 2), ex: 36, w: 40 };
    }
    var gap0 = 8 + irand(rng, 5);
    var hp = gap0 + 4 + irand(rng, 5);
    return { gap0: gap0, plate: hp, gate: hp + 5 + irand(rng, 4), ex: 38, w: 42 };
  }

  function assemble(date, kind, spec, rng) {
    var G = grid(spec.w, 17);
    G.rect(0, 15, spec.w - 1, 16, '#');
    var tipX = 8;
    if (kind === 'seal') {
      G.set(3, 14, 'P');
      G.set(spec.plate, 14, 'a');
      gateColumn(G, spec.gate, 'A');
      G.set(spec.ex, 14, 'E');
      tipX = spec.plate;
    } else if (kind === 'stair') {
      var top = 15 - spec.rise;
      G.rect(spec.wall, top, spec.w - 1, 16, '#');
      G.set(3, 14, 'P');
      G.set(spec.ex, top - 1, 'E');
      tipX = spec.wall - 2;
    } else if (kind === 'bridge') {
      G.rect(spec.gap0, 15, spec.gap0 + spec.gw - 1, 16, '.');
      G.set(3, 14, 'P');
      G.set(spec.ex, 14, 'E');
      tipX = spec.gap0 + 1;
    } else if (kind === 'twin') {
      G.set(3, 14, 'P');
      G.set(spec.a, 14, 'a');
      gateColumn(G, spec.ga, 'A');
      G.set(spec.b, 14, 'b');
      gateColumn(G, spec.gb, 'B');
      G.set(spec.ex, 14, 'E');
      tipX = spec.a;
    } else if (kind === 'lift') {
      G.rect(spec.gap0, 15, spec.gap0 + spec.gw - 1, 16, '.');
      G.set(2, 14, 'P');
      G.set(spec.plate, 14, 'a');
      G.set(spec.ex, 14, 'E');
      tipX = spec.plate;
    } else {
      G.rect(spec.gap0, 15, spec.gap0 + 1, 16, '.');
      G.set(3, 14, 'P');
      G.set(spec.plate, 14, 'a');
      gateColumn(G, spec.gate, 'A');
      G.set(spec.ex, 14, 'E');
      tipX = spec.gap0;
    }
    dress(G, rng);
    var theme = irand(rng, THEMES.length);
    var guide = { kind: kind };
    var k;
    for (k in spec) guide[k] = spec[k];
    return {
      name: pick(rng, NAMES[kind]),
      wing: theme,
      theme: THEMES[theme],
      par: 1,
      parFrames: 1200,
      maxEchoes: 3,
      daily: true,
      dailyNumber: dayNumber(date),
      date: date,
      family: kind,
      guide: guide,
      intro: 'The citadel sets one rite each dawn. Everyone faces this chamber today.',
      hint: HINTS[kind],
      tips: [{ x: tipX, y: 10, text: TIPS[kind] }],
      movers: kind === 'lift' ? { 1: { at: [spec.gap0, 17], dx: 0, dy: -2, speed: 1, plate: 'a', w: spec.gw } } : undefined,
      map: G.rows()
    };
  }

  function policyFor(def) {
    var g = def.guide || {};
    var kind = g.kind || def.family;
    if (kind === 'seal' || kind === 'lift') {
      var platePx = g.plate * 16 + 8;
      return function (w) {
        var p = w.p, cx = p.x + 6;
        if (w.echoesUsed < 1) {
          if (Math.abs(cx - platePx) <= 7 && p.grounded) return { sac: true };
          if (cx < platePx) return { right: true };
          return { left: true };
        }
        return { right: true };
      };
    }
    if (kind === 'stair') {
      var wallPx = g.wall * 16;
      var jump = holdJump();
      return function (w) {
        var p = w.p;
        if (w.echoesUsed < 1) {
          if (p.x + 12 >= wallPx - 1 && p.grounded) return { sac: true };
          return { right: true };
        }
        return { right: true, jump: jump(p, p.x > wallPx - 70) };
      };
    }
    if (kind === 'bridge') {
      var gapLeft = g.gap0 * 16;
      var sacX = gapLeft + g.sacInto;
      var jumpX = gapLeft - g.jumpBefore;
      var jumpB = holdJump();
      return function (w) {
        var p = w.p;
        if (w.echoesUsed < 1) {
          if (!p.grounded && p.x >= sacX && p.y < 200) return { right: true, sac: true };
          return { right: true, jump: jumpB(p, p.x >= jumpX) };
        }
        return { right: true, jump: jumpB(p, p.x >= gapLeft - 20) };
      };
    }
    if (kind === 'twin') {
      var targets = [g.a * 16 + 8, g.b * 16 + 8];
      return function (w) {
        var p = w.p, cx = p.x + 6;
        if (w.echoesUsed >= 2) return { right: true };
        var platePx = targets[w.echoesUsed];
        if (Math.abs(cx - platePx) <= 7 && p.grounded) return { sac: true };
        if (cx < platePx) return { right: true };
        return { left: true };
      };
    }
    var gapLeftH = g.gap0 * 16;
    var plateH = g.plate * 16 + 8;
    var jumpH = holdJump();
    return function (w) {
      var p = w.p, cx = p.x + 6;
      if (p.x < gapLeftH + 36) return { right: true, jump: jumpH(p, p.x >= gapLeftH - 40) };
      if (w.echoesUsed < 1) {
        if (Math.abs(cx - plateH) <= 7 && p.grounded) return { sac: true };
        if (cx < plateH) return { right: true };
        return { left: true };
      }
      return { right: true };
    };
  }

  function verify(def, limit) {
    if (!SIM) return { won: false, hits: 1, frames: 0, used: 0 };
    var w = new SIM.World(def);
    var policy = policyFor(def);
    var hits = 0;
    var cap = limit || 2800;
    var i;
    for (i = 0; i < cap && !w.won; i++) {
      if (w.dead || w.ended) {
        if (w.dead) hits++;
        w.commitEcho(w.endCause());
        w.newAttempt();
      }
      var inp = policy(w) || {};
      w.step({ left: !!inp.left, right: !!inp.right, jump: !!inp.jump, sac: !!inp.sac });
    }
    return { won: !!w.won, hits: hits, frames: w.totalFrames, used: w.echoesUsed };
  }

  function chamberForDate(date) {
    date = String(date || '');
    var rng = mulberry32(hashSeed('echorun-daily-v1|' + date));
    var families = FAMILIES.slice();
    var i, j, tmp, n, kind, spec, built, proof;
    for (i = families.length - 1; i > 0; i--) {
      j = irand(rng, i + 1);
      tmp = families[i]; families[i] = families[j]; families[j] = tmp;
    }
    for (n = 0; n < 12; n++) {
      kind = families[n % families.length];
      spec = specFor(kind, rng);
      built = assemble(date, kind, spec, rng);
      proof = verify(built);
      if (proof.won && proof.hits === 0) {
        built.par = proof.used;
        built.parFrames = Math.max(900, Math.round(proof.frames * 2.5));
        return built;
      }
    }
    built = assemble(date, 'seal', { plate: 8, gate: 14, ex: 34, w: 38 }, rng);
    proof = verify(built);
    built.par = proof.used || 1;
    built.parFrames = Math.max(900, proof.won ? Math.round(proof.frames * 2.5) : 1500);
    return built;
  }

  function structure(def) {
    return JSON.stringify({
      map: (def.map || []).map(function (row) { return row.replace(/T/g, '.'); }),
      movers: def.movers || null
    });
  }

  function starsForRun(frames, hits, parFrames) {
    var swift = frames <= parFrames ? 1 : 0;
    var untouched = hits ? 0 : 1;
    return { stars: 1 + swift + untouched, clear: 1, swift: swift, untouched: untouched };
  }
  function scoreRun(stars, frames) {
    var timeBonus = Math.max(0, 6000 - (frames | 0) * 4);
    return (stars | 0) * 10000 + timeBonus;
  }

  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); }
    };
  }
  function storeOf(storage) {
    if (storage) return storage;
    try {
      var k = '__echorun_probe__';
      root.localStorage.setItem(k, '1');
      root.localStorage.removeItem(k);
      return root.localStorage;
    } catch (e) { return memoryStore(); }
  }
  function loadState(storage) {
    var state = { v: 1, days: {} };
    try {
      var raw = storeOf(storage).getItem(DAILY_KEY);
      if (!raw) return state;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d)) return state;
      if (d.days && typeof d.days === 'object') state.days = d.days;
    } catch (e) {}
    return state;
  }
  function saveState(state, storage) {
    try { storeOf(storage).setItem(DAILY_KEY, JSON.stringify({ v: 1, days: state.days || {} })); } catch (e) {}
  }
  function dayRec(state, date) { return (state.days && state.days[date]) || {}; }
  function peek(date, storage) {
    var day = dayRec(loadState(storage), date);
    return { consumed: !!day.consumed, posted: !!day.posted, cleared: !!day.cleared, stars: day.stars | 0 };
  }
  function beginScored(date, storage) {
    var st = storeOf(storage);
    var state = loadState(st);
    var day = dayRec(state, date);
    if (day.consumed) return { practice: true };
    day.consumed = true;
    state.days[date] = day;
    saveState(state, st);
    return { practice: false };
  }
  function recordClear(date, info, storage) {
    info = info || {};
    var st = storeOf(storage);
    var state = loadState(st);
    var day = dayRec(state, date);
    var prev = day.stars | 0;
    day.stars = Math.max(prev, info.stars | 0);
    if (!day.bestFrames || info.frames < day.bestFrames) day.bestFrames = info.frames | 0;
    day.cleared = true;
    if (!info.practice && !day.posted) {
      day.posted = true;
      day.score = info.score | 0;
    }
    state.days[date] = day;
    saveState(state, st);
    return { stars: day.stars, prev: prev };
  }
  function starSum(state) {
    state = state || loadState();
    var t = 0, days = state.days || {}, k;
    for (k in days) t += Math.max(0, Math.min(3, days[k] && days[k].stars | 0));
    return t;
  }
  function streak(state, today) {
    state = state || loadState();
    today = today || londonDate(new Date());
    var days = state.days || {};
    var cursor = today;
    if (!days[cursor] || !days[cursor].cleared) cursor = shiftDate(today, -1);
    var n = 0;
    while (days[cursor] && days[cursor].cleared && n < 4000) {
      n++;
      cursor = shiftDate(cursor, -1);
    }
    return n;
  }

  var api = {
    DAILY_KEY: DAILY_KEY,
    londonDate: londonDate, dayNumber: dayNumber, shiftDate: shiftDate, hashSeed: hashSeed,
    chamberForDate: chamberForDate, verify: verify, policyFor: policyFor, structure: structure,
    starsForRun: starsForRun, scoreRun: scoreRun,
    loadState: loadState, saveState: saveState, peek: peek, beginScored: beginScored,
    recordClear: recordClear, starSum: starSum, streak: streak
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EchoDaily = api;
  if (typeof window !== 'undefined') window.EchoDaily = api;
})(typeof window !== 'undefined' ? window : globalThis);
