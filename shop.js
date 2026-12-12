/* Echo Run style shop, Embers, and the free season pass.
   Visual only: nothing here changes the climb.
   Embers are earned in this game. They are not for sale.
   No loot boxes: every price and every tier reward is fixed before you choose.
   The featured row is the same for every knight on a London date.
   Saves: echorun.embers.v1, echorun.shop.v1, echorun.season.v1.
   echorun.fourfold.v1 is the Played-all-4 crest. Ordinary play never writes it.
   A parent frame may post { type: 'arcade-fourfold', value: true }. That sets
   the flag to "1" and the crest can be worn. This file never sends data out. */
(function (root) {
  'use strict';
  var EMBER_KEY = 'echorun.embers.v1';
  var SHOP_KEY = 'echorun.shop.v1';
  var SEASON_KEY = 'echorun.season.v1';
  var FOURFOLD_KEY = 'echorun.fourfold.v1';
  var RAR = {
    common: { n: 'Common', c: '#9fb3c8', p: 400 },
    rare: { n: 'Rare', c: '#4dabf7', p: 1200 },
    epic: { n: 'Epic', c: '#c77dff', p: 3500 },
    legendary: { n: 'Legendary', c: '#ffb703', p: 9000 }
  };
  var TIERS = 24;
  var XP_TIER = 120;
  var DAILY_N = 4;
  var DAILY_OFF = 0.25;
  var GRANT_CLEAR = 80;
  var GRANT_STAR = 45;
  var GRANT_DAILY_CLEAR = 100;
  var GRANT_DAILY_STAR = 40;
  var XP_STAR = 40;
  var XP_DAILY_CLEAR = 60;
  var XP_DAILY_STAR = 20;
  var XP_STREAK = 25;
  var STREAK_PAY = [
    { n: 3, embers: 120 },
    { n: 7, embers: 200 },
    { n: 14, embers: 320 },
    { n: 30, embers: 500 }
  ];
  var CATS = {
    knight: { n: 'Cloak', icon: 'cloak' },
    trail: { n: 'Wake', icon: 'wake' },
    crest: { n: 'Crest', icon: 'crest' },
    frame: { n: 'Frame', icon: 'frame' }
  };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function knight(id, name, r, tint, cape, blurb, extra) {
    return Object.assign({ id: id, cat: 'knight', name: name, r: r, tint: tint, cape: cape, blurb: blurb }, extra || {});
  }
  function wake(id, name, r, trail, style, blurb, extra) {
    return Object.assign({ id: id, cat: 'trail', name: name, r: r, trail: trail, style: style, blurb: blurb }, extra || {});
  }
  function crest(id, name, r, style, blurb, extra) {
    return Object.assign({ id: id, cat: 'crest', name: name, r: r, style: style, blurb: blurb }, extra || {});
  }
  function frame(id, name, r, style, blurb, extra) {
    return Object.assign({ id: id, cat: 'frame', name: name, r: r, style: style, blurb: blurb }, extra || {});
  }

  var CATALOG = [
    knight('ashmail', 'Ashen Mail', 'common', 0xc8c4bc, 0x4a463e, 'Mail the colour of cold ash.'),
    knight('nightbloom', 'Nightbloom', 'common', 0xd4c4ff, 0x3a2060, 'A cloak that keeps the chapel dark.'),
    knight('brine', 'Brine Cloak', 'rare', 0xa8d4e8, 0x1a4060, 'Salt and wellwater in the cloth.'),
    knight('pall', 'Saint\'s Pall', 'rare', 0xf4f0e4, 0xc8c0a0, 'Pale cloth, for a pale saint.'),
    knight('bloodvine', 'Bloodvine', 'epic', 0xff9090, 0x6a0820, 'Thorns that never quite dried.'),
    knight('mooncloth', 'Mooncloth', 'epic', 0xe8e0ff, 0x6a58a0, 'Woven where the moonwell shines.'),
    knight('crownfire', 'Crownfire', 'legendary', 0xffe0a0, 0xff8a20, 'The crown, still burning, cut into a cloak.'),
    knight('voidwake', 'Voidwake Cloak', 'legendary', 0xb8a0ff, 0x180820, 'A dark that remembers your shape.'),

    wake('ashdrift', 'Ash Drift', 'common', 0xb8b0a4, 'dust', 'Echoes shed a little ash.'),
    wake('chapmist', 'Chapel Mist', 'common', 0xc8b8ff, 'mist', 'A soft violet left in the aisle.'),
    wake('thornspark', 'Thorn Sparks', 'rare', 0xff6070, 'sparks', 'The brand throws sparks when you move.'),
    wake('wellglass', 'Wellglass', 'rare', 0x80ffe0, 'glass', 'Echoes like panes of the moonwell.'),
    wake('bellwake', 'Bellwake', 'epic', 0xe8d8a0, 'rings', 'A ring of the drowned bell in your wake.'),
    wake('saintfire', 'Saintfire', 'epic', 0xfff0c0, 'fire', 'The pale saint\'s candle, following.'),
    wake('palecrown', 'Pale Crown', 'legendary', 0xfff6d0, 'crown', 'Gold motes, as if the crown were near.'),
    wake('drowned', 'Drowned Light', 'legendary', 0x60e8ff, 'drown', 'Light that sinks, then rises.'),

    crest('thornbrand', 'Thorn Brand', 'common', 'thorn', 'The brand, small enough for a helm.'),
    crest('wellsigil', 'Well Sigil', 'rare', 'well', 'A drop of the moonwell.'),
    crest('bellemblem', 'Bell Emblem', 'epic', 'bell', 'The drowned bell, at rest.'),
    crest('palesaint', 'Pale Saint', 'legendary', 'saint', 'Her mark. She does not walk any faster.'),

    frame('navearch', 'Nave Arch', 'common', 'arch', 'The church arch, around your name.'),
    frame('forgeiron', 'Forge Iron', 'rare', 'iron', 'Riveted iron from the rune forge.'),
    frame('spirefil', 'Spire Filigree', 'epic', 'filigree', 'The spire\'s iron lace.'),
    frame('wellring', 'Moonwell Ring', 'legendary', 'ring', 'A ring of well-light around the title.'),

    knight('vigilsash', 'Vigil Ash', 'common', 0xd8d0c8, 0x3a342c, 'The first cloth of a new month.', { pass: 1 }),
    knight('choirgrey', 'Choir Grey', 'common', 0xc8d0dc, 0x2a3448, 'What the empty choir left behind.', { pass: 2 }),
    knight('rosevigil', 'Rose Vigil', 'common', 0xffc0c8, 0x6a2040, 'A dawn colour, not a wound.', { pass: 3 }),
    knight('ivywatch', 'Ivy Watch', 'common', 0xc8e8c0, 0x1e4028, 'Ivy from the sunken nave.', { pass: 4 }),
    knight('lantern', 'Lantern Cloth', 'common', 0xffe0b0, 0x8a5010, 'Forge-light, folded small.', { pass: 5 }),
    knight('drownedpall', 'Drowned Pall', 'common', 0xb0e0e8, 0x103040, 'Cloth that has been under the bell.', { pass: 6 }),
    wake('candle', 'Candle Wake', 'rare', 0xffc878, 'mist', 'A candle that is not really there.', { pass: 7 }),
    wake('navedust', 'Nave Dust', 'rare', 0xd0c8b8, 'dust', 'Dust from a long aisle.', { pass: 8 }),
    wake('pollen', 'Thorn Pollen', 'rare', 0xff88a0, 'sparks', 'The brand, ground fine.', { pass: 9 }),
    wake('ripple', 'Well Ripple', 'rare', 0x88ffe0, 'glass', 'One ripple, kept.', { pass: 10 }),
    wake('bellecho', 'Bell Echo', 'rare', 0xf0e0a8, 'rings', 'The bell, heard and not seen.', { pass: 11 }),
    wake('breath', 'Saint\'s Breath', 'rare', 0xfff6e0, 'fire', 'Warm, and gone.', { pass: 12 }),
    crest('quietbrand', 'Quiet Brand', 'epic', 'thorn', 'A brand that does not burn.', { pass: 13 }),
    crest('moonsigil', 'Moon Sigil', 'epic', 'well', 'The well, seen from above.', { pass: 14 }),
    crest('hourbell', 'Hour Bell', 'epic', 'bell', 'It marks the month, not the fight.', { pass: 15 }),
    crest('palecrest', 'Pale Crest', 'epic', 'saint', 'Her crest, lent for the month.', { pass: 16 }),
    crest('twinbrand', 'Twin Brand', 'epic', 'twin', 'Two marks. One knight.', { pass: 17 }),
    crest('crownshard', 'Crown Shard', 'epic', 'crown', 'A splinter of the crown.', { pass: 18 }),
    frame('asharch', 'Ash Arch', 'legendary', 'arch', 'An arch dusted with ash.', { pass: 19 }),
    frame('thornborder', 'Thorn Border', 'legendary', 'thorn', 'Thorns around the title, and nowhere else.', { pass: 20 }),
    frame('wellcircle', 'Well Circle', 'legendary', 'well', 'The moonwell, drawn as a frame.', { pass: 21 }),
    frame('spirepts', 'Spire Points', 'legendary', 'points', 'The spire, reduced to four points.', { pass: 22 }),
    frame('bellwindow', 'Bell Window', 'legendary', 'bell', 'A window the bell once filled.', { pass: 23 }),
    frame('reliquary', 'Crown Reliquary', 'legendary', 'reliquary', 'The month\'s last frame. The climb is the same.', { pass: 24 }),

    crest('fourfold', 'Fourfold Vigil', 'legendary', 'four', 'A mark for a knight who has walked all four games. It waits.', { badge: true })
  ];

  function dailyApi() {
    if (root.EchoDaily) return root.EchoDaily;
    if (typeof require !== 'undefined') {
      try { return require('./daily.js'); } catch (e) {}
    }
    return null;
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
  function readJSON(storage, key) {
    try {
      var raw = storeOf(storage).getItem(key);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
      return d;
    } catch (e) { return null; }
  }
  function writeJSON(storage, key, data) {
    try { storeOf(storage).setItem(key, JSON.stringify(data)); } catch (e) {}
  }
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function londonStamp(now) {
    var fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/London',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    });
    var o = { year: '1970', month: '01', day: '01', hour: '00', minute: '00', second: '00' };
    fmt.formatToParts(now instanceof Date ? now : new Date(now)).forEach(function (p) {
      if (Object.prototype.hasOwnProperty.call(o, p.type)) o[p.type] = p.value;
    });
    if (o.hour === '24') o.hour = '00';
    return o;
  }
  function londonDate(now) {
    var o = londonStamp(now || new Date());
    return o.year + '-' + o.month + '-' + o.day;
  }
  function londonMonth(now) {
    var o = londonStamp(now || new Date());
    return o.year + '-' + o.month;
  }
  function monthName(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
    if (!m) return 'This month';
    return MONTHS[(+m[2] - 1)] + ' ' + m[1];
  }
  function daysLeft(now) {
    var o = londonStamp(now || new Date());
    var dim = new Date(Date.UTC(+o.year, +o.month, 0)).getUTCDate();
    return Math.max(0, dim - (+o.day));
  }
  function msUntilMidnight(now) {
    var o = londonStamp(now || new Date());
    var sec = (+o.hour) * 3600 + (+o.minute) * 60 + (+o.second);
    if (sec < 0) sec = 0;
    if (sec > 86400) sec = 86400;
    return (86400 - sec) * 1000;
  }
  function find(id) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i];
    return null;
  }
  function copyItem(it) {
    var o = {};
    for (var k in it) o[k] = it[k];
    return o;
  }
  function sellable(it) {
    return !!(it && RAR[it.r] && !it.pass && !it.badge);
  }
  function mapOf(v) {
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  }
  function num(v) {
    v = +v;
    return (isFinite(v) && v > 0) ? v : 0;
  }

  function defaultEmbers() {
    return { v: 1, balance: 0, clear: {}, stars: {}, dailyClear: {}, dailyStars: {}, streakPaid: 0 };
  }
  function loadEmbers(storage) {
    var data = defaultEmbers();
    var d = readJSON(storage, EMBER_KEY);
    if (!d) return data;
    var b = +d.balance;
    data.balance = (isFinite(b) && b > 0) ? Math.floor(b) : 0;
    data.clear = mapOf(d.clear);
    data.stars = mapOf(d.stars);
    data.dailyClear = mapOf(d.dailyClear);
    data.dailyStars = mapOf(d.dailyStars);
    data.streakPaid = num(d.streakPaid);
    return data;
  }
  function saveEmbers(data, storage) {
    writeJSON(storage, EMBER_KEY, {
      v: 1,
      balance: data.balance | 0,
      clear: data.clear || {},
      stars: data.stars || {},
      dailyClear: data.dailyClear || {},
      dailyStars: data.dailyStars || {},
      streakPaid: data.streakPaid | 0
    });
  }
  function defaultShop() {
    return { v: 1, own: [], eq: { knight: null, trail: null, crest: null, frame: null } };
  }
  function loadShop(storage) {
    var data = defaultShop();
    var d = readJSON(storage, SHOP_KEY);
    if (!d) return data;
    var own = [];
    if (Array.isArray(d.own)) {
      for (var i = 0; i < d.own.length; i++) {
        var id = d.own[i];
        var it = find(id);
        if (it && !it.badge && own.indexOf(id) < 0) own.push(id);
      }
    }
    data.own = own;
    var eq = d.eq && typeof d.eq === 'object' ? d.eq : {};
    ['knight', 'trail', 'crest', 'frame'].forEach(function (cat) {
      var id = eq[cat];
      if (id === 'fourfold' && cat === 'crest') data.eq.crest = 'fourfold';
      else if (id && own.indexOf(id) >= 0 && find(id) && find(id).cat === cat) data.eq[cat] = id;
    });
    return data;
  }
  function saveShop(data, storage) {
    writeJSON(storage, SHOP_KEY, { v: 1, own: data.own.slice(), eq: {
      knight: data.eq.knight || null,
      trail: data.eq.trail || null,
      crest: data.eq.crest || null,
      frame: data.eq.frame || null
    } });
  }
  function owned(id, storage) {
    if (id === 'fourfold') return fourfoldLit(storage);
    return loadShop(storage).own.indexOf(id) >= 0;
  }
  function ownedInCat(cat, storage) {
    var shop = loadShop(storage);
    var n = 0;
    for (var i = 0; i < shop.own.length; i++) {
      var it = find(shop.own[i]);
      if (it && it.cat === cat && it.r !== 'free') n++;
    }
    return n;
  }
  function priceOf(item, daily, storage) {
    if (!item || !RAR[item.r]) return 0;
    var n = ownedInCat(item.cat, storage);
    var p = RAR[item.r].p * (1 + 0.12 * n) * (daily ? (1 - DAILY_OFF) : 1);
    return Math.round(p / 50) * 50;
  }
  function featured(dateStr) {
    var R = rng(hash('echorun' + String(dateStr || '')));
    var pool = CATALOG.filter(sellable);
    var out = [];
    var want = ['legendary', 'epic', 'rare', 'rare'];
    var r, cand, i;
    for (r = 0; r < want.length; r++) {
      cand = pool.filter(function (it) { return it.r === want[r] && out.indexOf(it) < 0; });
      if (cand.length) out.push(cand[Math.floor(R() * cand.length)]);
    }
    var guard = 0;
    while (out.length < DAILY_N && guard < 40) {
      guard++;
      i = pool[Math.floor(R() * pool.length)];
      if (out.indexOf(i) < 0) out.push(i);
    }
    return out.map(copyItem);
  }
  function featuredOn(now) { return featured(londonDate(now)); }
  function isFeatured(id, dateStr) {
    var list = featured(dateStr);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return true;
    return false;
  }
  function quote(id, dateStr, storage) {
    var item = find(id);
    if (!item) return { ok: false, reason: 'missing' };
    var daily = isFeatured(id, dateStr);
    var blocked = !!(item.pass || item.badge || (item.r === 'legendary' && !daily) || !sellable(item));
    var have = owned(id, storage);
    var price = blocked ? 0 : priceOf(item, daily, storage);
    var balance = loadEmbers(storage).balance;
    return {
      ok: true,
      item: copyItem(item),
      daily: daily,
      blocked: blocked,
      owned: have,
      price: price,
      full: blocked ? 0 : priceOf(item, false, storage),
      balance: balance,
      short: (!blocked && !have && balance < price) ? (price - balance) : 0
    };
  }
  function buy(id, dateStr, storage) {
    var st = storeOf(storage);
    var q = quote(id, dateStr, st);
    if (!q.item) return { ok: false, reason: 'missing' };
    if (q.owned) return { ok: false, reason: 'owned', item: q.item };
    if (q.blocked) return { ok: false, reason: 'locked', item: q.item };
    if (q.short > 0) return { ok: false, reason: 'poor', item: q.item, price: q.price, balance: q.balance, short: q.short };
    var em = loadEmbers(st);
    var shop = loadShop(st);
    em.balance -= q.price;
    if (shop.own.indexOf(id) < 0) shop.own.push(id);
    shop.eq[q.item.cat] = id;
    saveEmbers(em, st);
    saveShop(shop, st);
    return { ok: true, item: q.item, price: q.price, balance: em.balance, equipped: id };
  }
  function grantItem(id, storage) {
    var it = find(id);
    if (!it || it.badge) return false;
    var st = storeOf(storage);
    var shop = loadShop(st);
    if (shop.own.indexOf(id) >= 0) return false;
    shop.own.push(id);
    saveShop(shop, st);
    return true;
  }
  function equip(id, storage) {
    var it = find(id);
    if (!it) return { ok: false, reason: 'missing' };
    var st = storeOf(storage);
    if (it.badge) {
      if (!fourfoldLit(st)) return { ok: false, reason: 'locked' };
    } else if (loadShop(st).own.indexOf(id) < 0) return { ok: false, reason: 'owned' };
    var shop = loadShop(st);
    var wearing = shop.eq[it.cat] === id;
    shop.eq[it.cat] = wearing ? null : id;
    saveShop(shop, st);
    return { ok: true, equipped: shop.eq[it.cat] === id, id: id };
  }
  function clearSlot(cat, storage) {
    var st = storeOf(storage);
    var shop = loadShop(st);
    if (!shop.eq[cat]) return;
    shop.eq[cat] = null;
    saveShop(shop, st);
  }
  function fourfoldLit(storage) {
    try { return storeOf(storage).getItem(FOURFOLD_KEY) === '1'; } catch (e) { return false; }
  }
  function acceptFourfoldMessage(data, storage) {
    if (!data || typeof data !== 'object') return false;
    if (data.type !== 'arcade-fourfold' || data.value !== true) return false;
    try { storeOf(storage).setItem(FOURFOLD_KEY, '1'); } catch (e) { return false; }
    return true;
  }
  function installFourfoldListener(target, storage, onChange) {
    var win = target || (typeof window !== 'undefined' ? window : null);
    if (!win || typeof win.addEventListener !== 'function') return function () {};
    function onMsg(ev) {
      var parent = win.parent || null;
      var source = ev && ev.source;
      if (source && source !== win && source !== parent) return;
      if (acceptFourfoldMessage(ev && ev.data, storage)) {
        if (typeof onChange === 'function') onChange();
      }
    }
    win.addEventListener('message', onMsg);
    return function () {
      try { win.removeEventListener('message', onMsg); } catch (e) {}
    };
  }
  function clampStars(n) {
    n = n | 0;
    if (n < 0) return 0;
    if (n > 3) return 3;
    return n;
  }
  function reconcile(campaign, dailyState, storage, now) {
    var st = storeOf(storage);
    var em = loadEmbers(st);
    var gained = 0;
    var lines = [];
    var stars = (campaign && campaign.stars && typeof campaign.stars === 'object') ? campaign.stars : {};
    var id, n, prev;
    for (id in stars) {
      if (!Object.prototype.hasOwnProperty.call(stars, id)) continue;
      n = clampStars(stars[id]);
      if (n <= 0) continue;
      if (!em.clear[id]) {
        em.clear[id] = 1;
        gained += GRANT_CLEAR;
        lines.push({ reason: 'clear', id: String(id), embers: GRANT_CLEAR });
      }
      prev = clampStars(em.stars[id]);
      if (n > prev) {
        var add = (n - prev) * GRANT_STAR;
        em.stars[id] = n;
        gained += add;
        lines.push({ reason: 'star', id: String(id), embers: add, stars: n });
      }
    }
    var days = (dailyState && dailyState.days && typeof dailyState.days === 'object') ? dailyState.days : {};
    var date, day, ds, pd, dadd;
    for (date in days) {
      if (!Object.prototype.hasOwnProperty.call(days, date)) continue;
      day = days[date];
      if (!day || !day.cleared) continue;
      ds = clampStars(day.stars);
      if (!em.dailyClear[date]) {
        em.dailyClear[date] = 1;
        gained += GRANT_DAILY_CLEAR;
        lines.push({ reason: 'daily', id: String(date), embers: GRANT_DAILY_CLEAR });
      }
      pd = clampStars(em.dailyStars[date]);
      if (ds > pd) {
        dadd = (ds - pd) * GRANT_DAILY_STAR;
        em.dailyStars[date] = ds;
        gained += dadd;
        lines.push({ reason: 'daily-star', id: String(date), embers: dadd, stars: ds });
      }
    }
    var streak = 0;
    var D = dailyApi();
    if (D && dailyState) streak = D.streak(dailyState, D.londonDate ? D.londonDate(now || new Date()) : londonDate(now));
    var s, pay;
    for (s = 0; s < STREAK_PAY.length; s++) {
      pay = STREAK_PAY[s];
      if (streak >= pay.n && em.streakPaid < pay.n) {
        em.streakPaid = pay.n;
        gained += pay.embers;
        lines.push({ reason: 'streak', id: String(pay.n), embers: pay.embers });
      }
    }
    if (gained > 0) {
      em.balance += gained;
      saveEmbers(em, st);
    } else if (lines.length) saveEmbers(em, st);
    return { gained: gained, balance: em.balance, lines: lines };
  }
  function balance(storage) { return loadEmbers(storage).balance; }

  function emptyNoted() { return { chambers: {}, daily: {}, streak: 0 }; }
  function defaultSeason(month) {
    return { v: 1, month: month, xp: 0, claimed: [], banner: false, noted: emptyNoted() };
  }
  function loadSeason(storage, now) {
    var cur = londonMonth(now || new Date());
    var d = readJSON(storage, SEASON_KEY);
    if (!d || d.month !== cur) {
      var fresh = defaultSeason(cur);
      if (d && d.month && d.month !== cur) fresh.banner = true;
      if (d && d.month && d.month !== cur) saveSeason(fresh, storage);
      else if (!d) { /* first season: do not write until something changes */ }
      return fresh;
    }
    var data = defaultSeason(cur);
    var xp = +d.xp;
    data.xp = (isFinite(xp) && xp > 0) ? Math.floor(xp) : 0;
    data.banner = !!d.banner;
    if (Array.isArray(d.claimed)) {
      d.claimed.forEach(function (t) {
        t = t | 0;
        if (t >= 1 && t <= TIERS && data.claimed.indexOf(t) < 0) data.claimed.push(t);
      });
    }
    var noted = d.noted && typeof d.noted === 'object' ? d.noted : {};
    data.noted.chambers = mapOf(noted.chambers);
    data.noted.daily = mapOf(noted.daily);
    data.noted.streak = num(noted.streak);
    return data;
  }
  function saveSeason(data, storage) {
    writeJSON(storage, SEASON_KEY, {
      v: 1,
      month: data.month,
      xp: data.xp | 0,
      claimed: data.claimed.slice(),
      banner: !!data.banner,
      noted: {
        chambers: data.noted.chambers || {},
        daily: data.noted.daily || {},
        streak: data.noted.streak | 0
      }
    });
  }
  function tierOf(xp) {
    return Math.min(TIERS, Math.floor(Math.max(0, xp) / XP_TIER));
  }
  function tierReward(t) {
    t = t | 0;
    var it = null;
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].pass === t) it = CATALOG[i];
    if (!it) return null;
    return { tier: t, item: copyItem(it), keep: 40 + t * 10 };
  }
  function pass(storage, now) {
    var data = loadSeason(storage, now);
    var tier = tierOf(data.xp);
    var into = data.xp - tier * XP_TIER;
    return {
      month: data.month,
      name: monthName(data.month),
      xp: data.xp,
      tier: tier,
      tiers: TIERS,
      into: tier >= TIERS ? XP_TIER : into,
      need: XP_TIER,
      claimed: data.claimed.slice(),
      banner: !!data.banner,
      days: daysLeft(now),
      maxed: tier >= TIERS
    };
  }
  function dismissBanner(storage, now) {
    var data = loadSeason(storage, now);
    data.banner = false;
    saveSeason(data, storage);
    return pass(storage, now);
  }
  function noteProgress(ev, storage, now) {
    ev = ev || {};
    var st = storeOf(storage);
    var had = readJSON(st, SEASON_KEY);
    var data = loadSeason(st, now);
    var gain = 0;
    var id, prev, next, date, ds, pd, streak, sprev;
    if (ev.chamber != null) {
      id = String(ev.chamber);
      prev = clampStars(data.noted.chambers[id]);
      next = Math.max(prev, clampStars(ev.stars));
      if (next > prev) {
        gain += (next - prev) * XP_STAR;
        data.noted.chambers[id] = next;
      }
    }
    if (ev.daily) {
      date = String(ev.daily);
      ds = clampStars(ev.stars);
      if (data.noted.daily[date] == null) {
        data.noted.daily[date] = 0;
        gain += XP_DAILY_CLEAR;
      }
      pd = clampStars(data.noted.daily[date]);
      if (ds > pd) {
        gain += (ds - pd) * XP_DAILY_STAR;
        data.noted.daily[date] = ds;
      }
    }
    if (ev.streak != null) {
      streak = ev.streak | 0;
      if (streak < 0) streak = 0;
      sprev = data.noted.streak | 0;
      if (streak < sprev) data.noted.streak = streak;
      else if (streak > sprev) {
        gain += (streak - sprev) * XP_STREAK;
        data.noted.streak = streak;
      }
    }
    var before = tierOf(data.xp);
    if (gain > 0) data.xp += gain;
    if (gain > 0 || data.banner || !had || (had && had.month !== data.month)) saveSeason(data, st);
    var after = tierOf(data.xp);
    return { gained: gain, xp: data.xp, before: before, after: after, tierUp: after > before, month: data.month };
  }
  function claim(tier, storage, now) {
    tier = tier | 0;
    var reward = tierReward(tier);
    if (!reward) return { ok: false, reason: 'range' };
    var st = storeOf(storage);
    var data = loadSeason(st, now);
    if (tierOf(data.xp) < tier) return { ok: false, reason: 'locked', tier: tier };
    if (data.claimed.indexOf(tier) >= 0) return { ok: false, reason: 'claimed', tier: tier };
    data.claimed.push(tier);
    var already = owned(reward.item.id, st);
    var embers = 0;
    if (!already) grantItem(reward.item.id, st);
    else {
      embers = reward.keep;
      var em = loadEmbers(st);
      em.balance += embers;
      saveEmbers(em, st);
    }
    saveSeason(data, st);
    return { ok: true, tier: tier, item: reward.item, duplicate: already, embers: embers, balance: loadEmbers(st).balance };
  }
  function claimable(storage, now) {
    var data = loadSeason(storage, now);
    var t = tierOf(data.xp);
    var n = 0;
    for (var k = 1; k <= t; k++) if (data.claimed.indexOf(k) < 0) n++;
    return n;
  }
  function present(base, storage) {
    base = base || { knight: 'ash', trail: 'pale', crest: false, tint: null, cape: null, trailTint: null };
    var shop = loadShop(storage);
    var out = {
      knight: base.knight || 'ash',
      trail: base.trail || 'pale',
      crest: !!base.crest,
      tint: base.tint || null,
      cape: base.cape || null,
      trailTint: base.trailTint || null,
      trailStyle: null,
      crestStyle: base.crest ? 'streak' : null,
      crestId: base.crest ? 'streak' : null,
      frame: null,
      frameStyle: null
    };
    var k = shop.eq.knight && find(shop.eq.knight);
    if (k && shop.own.indexOf(k.id) >= 0) {
      out.knight = k.id;
      out.tint = k.tint || null;
      out.cape = k.cape || null;
    }
    var tr = shop.eq.trail && find(shop.eq.trail);
    if (tr && shop.own.indexOf(tr.id) >= 0) {
      out.trail = tr.id;
      out.trailTint = tr.trail || null;
      out.trailStyle = tr.style || null;
    }
    var cr = shop.eq.crest && find(shop.eq.crest);
    if (cr && cr.id === 'fourfold' && fourfoldLit(storage)) {
      out.crest = true;
      out.crestStyle = cr.style || 'four';
      out.crestId = cr.id;
    } else if (cr && shop.own.indexOf(cr.id) >= 0) {
      out.crest = true;
      out.crestStyle = cr.style || 'thorn';
      out.crestId = cr.id;
    }
    var fr = shop.eq.frame && find(shop.eq.frame);
    if (fr && shop.own.indexOf(fr.id) >= 0) {
      out.frame = fr.id;
      out.frameStyle = fr.style || 'arch';
    }
    return out;
  }
  function items() { return CATALOG.filter(function (it) { return !it.badge; }).map(copyItem); }
  function shopItems(cat) {
    return CATALOG.filter(function (it) { return sellable(it) && (!cat || it.cat === cat); }).map(copyItem);
  }
  function fmt(n) {
    n = Math.round(+n || 0);
    var sign = n < 0 ? '-' : '';
    var s = String(Math.abs(n));
    var out = '';
    while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
    return sign + s + out;
  }

  var api = {
    EMBER_KEY: EMBER_KEY, SHOP_KEY: SHOP_KEY, SEASON_KEY: SEASON_KEY, FOURFOLD_KEY: FOURFOLD_KEY,
    RAR: RAR, CATS: CATS, TIERS: TIERS, XP_TIER: XP_TIER, DAILY_OFF: DAILY_OFF,
    GRANT_CLEAR: GRANT_CLEAR, GRANT_STAR: GRANT_STAR,
    GRANT_DAILY_CLEAR: GRANT_DAILY_CLEAR, GRANT_DAILY_STAR: GRANT_DAILY_STAR,
    XP_STAR: XP_STAR, XP_DAILY_CLEAR: XP_DAILY_CLEAR, XP_DAILY_STAR: XP_DAILY_STAR, XP_STREAK: XP_STREAK,
    STREAK_PAY: STREAK_PAY,
    londonDate: londonDate, londonMonth: londonMonth, monthName: monthName, daysLeft: daysLeft, msUntilMidnight: msUntilMidnight,
    items: items, shopItems: shopItems, find: find, sellable: sellable,
    loadEmbers: loadEmbers, loadShop: loadShop, balance: balance, owned: owned, priceOf: priceOf,
    featured: featured, featuredOn: featuredOn, quote: quote, buy: buy, grantItem: grantItem,
    equip: equip, clearSlot: clearSlot, fourfoldLit: fourfoldLit,
    acceptFourfoldMessage: acceptFourfoldMessage, installFourfoldListener: installFourfoldListener,
    reconcile: reconcile,
    pass: pass, dismissBanner: dismissBanner, noteProgress: noteProgress, claim: claim, claimable: claimable,
    tierReward: tierReward, tierOf: tierOf, present: present, fmt: fmt
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.EchoShop = api;
})(typeof window !== 'undefined' ? window : globalThis);
