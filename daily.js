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
  var BRIDGE_PRESETS = [[4, 12, 44], [4, 20, 36], [4, 28, 28], [5, 20, 36], [5, 28, 28]];
  var KIND_WORD = {
    seal: 'a held seal', stair: 'a stair of stone', bridge: 'a wide gap', thorn: 'a bed of thorns',
    hop: 'a leap, then a seal', lift: 'a plate that raises a bridge', twin: 'two seals in a row', arrow: 'a hail of arrows'
  };
  var NAMES = {
    medium: ['Ash Latch', 'The Quiet Pair', 'Two Brands', 'A Short Vigil', 'Pale Latch', 'The Second Step'],
    hard: ['Three Brands', 'The Unkind Hall', 'Brand and Thorn', 'A Harsh Dawn', 'The Triple Seal', 'Iron Courtesy'],
    gauntlet: ['The Thorn Gauntlet', 'Arrow and Brand', 'No Safe Step', 'The Gauntlet Hall', 'All at Once', 'The Red Mile'],
    long: ['The Long Vigil', 'Four Kneels', 'The Day\'s Length', 'A Far Door', 'The Long Nave', 'Until the Arch'],
    setpiece: ['The Sunday Rite', 'Crown of Echoes', 'The Dressed Hall', 'Sunday Stone', 'The Week\'s Knot', 'One Sunday']
  };
  var FLAVOUR = {
    medium: 'A shorter hall. The stones are still particular.',
    hard: 'The citadel is not feeling kind today.',
    gauntlet: 'Everything the week has taught, and none of it labelled.',
    long: 'A long way between kneels. Dawn will not wait.',
    setpiece: 'Sunday. The hall dresses itself as one rite.'
  };
  var SUN = [
    ['thorn', 'twin', 'stair'],
    ['seal', 'thorn', 'stair', 'lift'],
    ['twin', 'bridge', 'stair'],
    ['hop', 'thorn', 'twin'],
    ['stair', 'twin', 'thorn', 'lift']
  ];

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

  function weekday(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return 0;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  }
  function tierOf(dateStr) {
    var wd = weekday(dateStr);
    if (wd === 1 || wd === 2) return { id: 'medium', n: 2, min: 21, max: 32, pool: ['seal', 'stair', 'bridge', 'hop', 'lift', 'thorn'] };
    if (wd === 3 || wd === 4) return { id: 'hard', n: 3, min: 26, max: 40, pool: ['seal', 'stair', 'bridge', 'hop', 'lift', 'thorn', 'twin'] };
    if (wd === 5) return { id: 'gauntlet', n: 4, min: 32, max: 48, pool: ['seal', 'bridge', 'thorn', 'hop', 'stair', 'lift'] };
    if (wd === 6) return { id: 'long', n: 4, min: 32, max: 50, pool: ['seal', 'stair', 'bridge', 'lift', 'hop', 'thorn', 'twin'] };
    return { id: 'setpiece', n: 4, min: 32, max: 48, pool: [] };
  }
  function echoesOf(chain) {
    var n = 0, i;
    for (i = 0; i < chain.length; i++) n += chain[i] === 'twin' ? 2 : chain[i] === 'arrow' ? 0 : 1;
    return n;
  }
  function pickChain(rng, tier) {
    var need = tier.id === 'medium' ? 2 : 3;
    var t, k, chain, twins, guard;
    if (tier.id === 'setpiece') return pick(rng, SUN).slice();
    for (t = 0; t < 24; t++) {
      chain = [];
      twins = 0;
      guard = 0;
      while (chain.length < tier.n && guard < 40) {
        guard++;
        k = pick(rng, tier.pool);
        if (k === 'twin' && twins) continue;
        if (k === 'twin') twins++;
        chain.push(k);
      }
      if ((tier.id === 'gauntlet' || tier.id === 'setpiece') && chain.indexOf('thorn') < 0 && chain.indexOf('bridge') < 0) chain[chain.length - 1] = 'thorn';
      if (echoesOf(chain) >= need && chain.length >= 2 && chain.length <= 4) return chain;
    }
    return tier.n >= 4 ? ['seal', 'bridge', 'stair', 'lift'] : (tier.n === 3 ? ['seal', 'bridge', 'stair'] : ['seal', 'bridge']);
  }
  function planSteps(chain, rng, x0) {
    var steps = [], x = x0, li = 0, mi = 1, preset, wall;
    chain.forEach(function (kind) {
      var step = { kind: kind, echoes: kind === 'twin' ? 2 : kind === 'arrow' ? 0 : 1 };
      if (kind === 'seal') {
        step.plate = x + 2;
        step.gate = x + 8;
        step.letter = li++;
        step.end = step.gate + 4;
      } else if (kind === 'bridge' || kind === 'thorn') {
        preset = pick(rng, BRIDGE_PRESETS);
        step.gap0 = x + 4;
        step.gw = preset[0];
        step.sacInto = preset[1];
        step.jumpBefore = preset[2];
        step.end = step.gap0 + step.gw + 4;
      } else if (kind === 'stair') {
        wall = x + 4;
        step.wall = wall;
        step.top = 12;
        step.end = wall + 8;
      } else if (kind === 'hop') {
        step.gap0 = x + 2;
        step.plate = x + 8;
        step.gate = x + 14;
        step.letter = li++;
        step.end = step.gate + 4;
      } else if (kind === 'lift') {
        step.plate = x + 2;
        step.gap0 = x + 9;
        step.gw = 6;
        step.letter = li++;
        step.mover = String(mi++);
        step.end = step.gap0 + step.gw + 3;
      } else if (kind === 'twin') {
        step.a = x + 2;
        step.ga = x + 8;
        step.b = x + 14;
        step.gb = x + 20;
        step.letter = li;
        li += 2;
        step.end = step.gb + 4;
      } else {
        step.hall0 = x + 2;
        step.hall1 = x + 12;
        step.end = step.hall1 + 4;
      }
      steps.push(step);
      x = step.end;
    });
    return { steps: steps, x: x, letters: li };
  }
  function drawChain(steps, w, exitX) {
    var G = grid(w, 17);
    var movers = {};
    var launchers = [];
    var letters = 'abcdef';
    G.rect(0, 15, w - 1, 16, '#');
    G.set(3, 14, 'P');
    steps.forEach(function (s) {
      var L;
      if (s.kind === 'seal' || s.kind === 'hop' || s.kind === 'lift') {
        L = letters[s.letter];
        G.set(s.plate, 14, L);
        if (s.kind !== 'lift') gateColumn(G, s.gate, L.toUpperCase());
      }
      if (s.kind === 'hop') G.rect(s.gap0, 15, s.gap0 + 1, 16, '.');
      if (s.kind === 'bridge' || s.kind === 'thorn' || s.kind === 'lift') {
        G.rect(s.gap0, 15, s.gap0 + s.gw - 1, 16, '.');
        if (s.kind === 'thorn') {
          var i;
          for (i = 0; i < s.gw; i++) G.set(s.gap0 + i, 16, '^');
        }
      }
      if (s.kind === 'lift') {
        movers[s.mover] = { at: [s.gap0, 17], dx: 0, dy: -2, speed: 1, plate: letters[s.letter], w: s.gw };
      }
      if (s.kind === 'stair') G.rect(s.wall, s.top, s.wall + 3, 14, '#');
      if (s.kind === 'twin') {
        var A = letters[s.letter], B = letters[s.letter + 1];
        G.set(s.a, 14, A);
        gateColumn(G, s.ga, A.toUpperCase());
        G.set(s.b, 14, B);
        gateColumn(G, s.gb, B.toUpperCase());
      }
      if (s.kind === 'arrow') {
        G.rect(s.hall0, 2, s.hall1, 11, '#');
        G.set(s.hall1, 13, '<');
        launchers.push({ period: 150, offset: 10, speed: 2.8 });
      }
    });
    G.set(exitX, 14, 'E');
    var tx;
    for (tx = 4; tx < w - 4; tx += 7) if (G.get(tx, 10) === '.' && G.get(tx, 14) === '.') G.set(tx, 10, 'T');
    return { map: G.rows(), movers: movers, launchers: launchers };
  }
  function assemble(date, pad, salt, chainOverride) {
    var rng = mulberry32(hashSeed('echorun-daily-v2|' + date + '|' + (salt || 0)));
    var tier = tierOf(date);
    var chain = chainOverride ? chainOverride.slice() : pickChain(rng, tier);
    var lead = 10 + pad * 4 + (dayNumber(date) % 6);
    var planned = planSteps(chain, rng, lead);
    var gap = 3 + pad;
    var x = lead, steps = [], i;
    for (i = 0; i < chain.length; i++) {
      var one = planSteps([chain[i]], rng, x);
      steps.push(one.steps[0]);
      x = one.steps[0].end + gap;
    }
    // planSteps consumes rng per segment when called one at a time, and the first planned call also consumed rng.
    // Rebuild from a fresh rng so pad does not change the chain, only the spacing.
    rng = mulberry32(hashSeed('echorun-daily-v2|' + date + '|' + (salt || 0)));
    if (!chainOverride) pickChain(rng, tier);
    x = lead;
    steps = [];
    for (i = 0; i < chain.length; i++) {
      one = planSteps([chain[i]], rng, x);
      steps.push(one.steps[0]);
      x = one.steps[0].end + gap;
    }
    var exitX = x + 2;
    var w = exitX + 4;
    var drawn = drawChain(steps, w, exitX);
    var theme = dayNumber(date) % THEMES.length;
    var hint = 'Left to right: ' + chain.map(function (k) { return KIND_WORD[k] || k; }).join(', then ') + '. Leave each Echo in that order.';
    var name = pick(rng, NAMES[tier.id]);
    return {
      name: name,
      wing: theme,
      theme: THEMES[theme],
      par: echoesOf(chain),
      parFrames: 1800,
      maxEchoes: Math.max(3, echoesOf(chain)),
      daily: true,
      dailyNumber: dayNumber(date),
      date: date,
      family: chain.join('+'),
      chain: chain.slice(),
      tier: tier.id,
      flavour: FLAVOUR[tier.id],
      guide: { steps: steps },
      intro: FLAVOUR[tier.id],
      hint: hint,
      tips: [],
      movers: drawn.movers,
      launchers: drawn.launchers.length ? drawn.launchers : undefined,
      map: drawn.map,
      _tierMin: tier.min,
      _tierMax: tier.max
    };
  }
  function activeIndex(steps, used) {
    var c = 0, i;
    for (i = 0; i < steps.length; i++) {
      if (!steps[i].echoes) continue;
      if (used < c + steps[i].echoes) return i;
      c += steps[i].echoes;
    }
    return -1;
  }
  function echoInto(steps, index, used) {
    var c = 0, i;
    for (i = 0; i < index; i++) c += steps[i].echoes || 0;
    return used - c;
  }
  function hallHot(w, step) {
    var left = step.hall0 * 16, right = step.hall1 * 16, i, a;
    for (i = 0; i < w.arrows.length; i++) {
      a = w.arrows[i];
      if (a.x < right + 24 && a.x + a.w > left - 36) return true;
    }
    return false;
  }
  function policyFor(def) {
    var steps = (def.guide && def.guide.steps) || [];
    var jumps = steps.map(function () { return holdJump(); });
    function zone(jump, p, on) {
      if (!on) { jump(p, false); return null; }
      return { right: true, jump: jump(p, true) };
    }
    return function (w) {
      var p = w.p, used = w.echoesUsed, cx = p.x + 6;
      var ai = activeIndex(steps, used);
      var into = ai < 0 ? 99 : echoInto(steps, ai, used);
      var i, s, left, right, on, cmd;
      for (i = 0; i < steps.length; i++) {
        s = steps[i];
        if (s.kind === 'arrow' && p.x + 14 < s.hall0 * 16 && hallHot(w, s)) return {};
      }
      if (ai >= 0) {
        s = steps[ai];
        if ((s.kind === 'seal' || s.kind === 'lift') && into === 0 && Math.abs(cx - (s.plate * 16 + 8)) <= 7 && p.grounded) return { sac: true };
        if (s.kind === 'hop' && into === 0 && p.x > (s.gap0 + 2) * 16 && Math.abs(cx - (s.plate * 16 + 8)) <= 7 && p.grounded) return { sac: true };
        if (s.kind === 'stair' && into === 0 && p.grounded && p.x + 12 >= s.wall * 16 - 1 && p.x < s.wall * 16 + 16) return { sac: true };
        if (s.kind === 'twin') {
          var plate = (into === 0 ? s.a : s.b) * 16 + 8;
          if (Math.abs(cx - plate) <= 7 && p.grounded) return { sac: true };
          if (cx < plate - 8) { /* run, after jumps */ }
          else if (cx > plate + 10) return { left: true };
        }
        if ((s.kind === 'bridge' || s.kind === 'thorn') && into === 0) {
          left = s.gap0 * 16;
          right = left + s.gw * 16;
          if (!p.grounded && p.x >= left + s.sacInto && p.y < 200 && p.x < right + 12) return { right: true, sac: true };
        }
      }
      for (i = 0; i < steps.length; i++) {
        s = steps[i];
        var done = ai < 0 || i < ai || (i === ai && into >= s.echoes);
        var doing = i === ai;
        if (s.kind === 'bridge' || s.kind === 'thorn') {
          left = s.gap0 * 16;
          right = left + s.gw * 16;
          if (doing && into === 0) on = p.x >= left - s.jumpBefore && p.x < right + 8;
          else if (done) on = p.x >= left - 28 && p.x < right + 48;
          else on = false;
          cmd = zone(jumps[i], p, on);
          if (cmd && on) return cmd;
        } else if (s.kind === 'stair') {
          on = (done || (doing && into >= 1)) && p.x > s.wall * 16 - 64 && p.x < (s.wall + 5) * 16;
          cmd = zone(jumps[i], p, on);
          if (cmd && on) return cmd;
        } else if (s.kind === 'hop') {
          left = s.gap0 * 16;
          on = p.x > left - 48 && p.x < left + 40;
          cmd = zone(jumps[i], p, on);
          if (cmd && on) return cmd;
        }
      }
      if (ai >= 0 && steps[ai].kind === 'twin') {
        var target = (into === 0 ? steps[ai].a : steps[ai].b) * 16 + 8;
        if (cx < target) return { right: true };
        return { left: true };
      }
      if (ai >= 0 && (steps[ai].kind === 'seal' || steps[ai].kind === 'lift' || steps[ai].kind === 'hop') && into === 0) {
        var pp = steps[ai].plate * 16 + 8;
        if (cx < pp) return { right: true };
        return { left: true };
      }
      return { right: true };
    };
  }
  function verify(def, limit) {
    if (!SIM) return { won: false, hits: 1, frames: 0, used: 0 };
    var world = new SIM.World(def);
    var policy = policyFor(def);
    var hits = 0;
    var cap = limit || 5200;
    var i;
    for (i = 0; i < cap && !world.won; i++) {
      if (world.dead || world.ended) {
        if (world.dead) hits++;
        world.commitEcho(world.endCause());
        world.newAttempt();
      }
      var inp = policy(world) || {};
      world.step({ left: !!inp.left, right: !!inp.right, jump: !!inp.jump, sac: !!inp.sac });
    }
    return { won: !!world.won, hits: hits, frames: world.totalFrames, used: world.echoesUsed };
  }
  function finish(built, proof) {
    built.par = proof.used;
    built.parFrames = proof.frames + proof.used * 50 + 90;
    built.solveFrames = proof.frames;
    return built;
  }
  function chamberForDate(date) {
    date = String(date || '');
    var tier = tierOf(date);
    var best = null, bestRank = 1e9, pad, salt, built, proof, secs, mid, rank;
    mid = (tier.min + tier.max) / 2;
    for (salt = 0; salt < 8; salt++) {
      var grew = false;
      for (pad = 0; pad < 10; pad++) {
        built = assemble(date, pad, salt);
        proof = verify(built, 5600);
        if (!proof.won || proof.hits || proof.used < 2 || (built.chain || []).length < 2) continue;
        secs = proof.frames / 60;
        finish(built, proof);
        if (secs >= tier.min && secs <= tier.max) return built;
        rank = (secs >= 20 ? 0 : 50) + Math.abs(secs - mid);
        if (secs >= 12 && rank < bestRank) { best = built; bestRank = rank; grew = true; }
        if (secs > tier.max && grew) break;
      }
    }
    if (best) return best;
    var fallback = tier.n <= 2 ? ['stair', 'seal'] : ['stair', 'seal', 'bridge', 'lift'];
    for (pad = 1; pad < 9; pad++) {
      built = assemble(date, pad, 90, fallback);
      proof = verify(built, 5600);
      if (proof.won && !proof.hits && proof.used >= 2 && proof.frames >= 12 * 60) return finish(built, proof);
    }
    return assemble(date, 4, 90, fallback);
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
    var timeBonus = Math.max(0, 14000 - (frames | 0) * 4);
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
