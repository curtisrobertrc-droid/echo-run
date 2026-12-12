/* Star-earned cosmetics. Visual only: tints, echo-trail colours, a streak crest.
   Nothing is sold. Progress lives in echorun.cosmetics.v1, apart from the campaign save. */
(function (root) {
  'use strict';
  var CAMPAIGN_KEY = 'echorun.save.v1';
  var COSMETIC_KEY = 'echorun.cosmetics.v1';
  var ITEMS = [
    { id: 'ash', kind: 'knight', name: 'Citadel Ash', stars: 0, blurb: 'The knight as the citadel found them.' },
    { id: 'thorn', kind: 'knight', name: 'Thorn Cloak', stars: 3, tint: 0xffb0a8, cape: 0x9a1830, blurb: 'Cloak dyed the colour of the brand.' },
    { id: 'well', kind: 'knight', name: 'Wellwater', stars: 8, tint: 0xb7fff0, cape: 0x14685c, blurb: 'Mail washed pale in the moonwell.' },
    { id: 'ember', kind: 'knight', name: 'Ember Cloak', stars: 14, tint: 0xffc090, cape: 0xc24112, blurb: 'Forge-light caught in the cloth.' },
    { id: 'pale', kind: 'trail', name: 'Pale Wake', stars: 0, blurb: 'The usual cyan ghost-light.' },
    { id: 'violet', kind: 'trail', name: 'Violet Wake', stars: 5, trail: 0xc79bff, blurb: 'Echoes trail a chapel violet.' },
    { id: 'gild', kind: 'trail', name: 'Gilded Wake', stars: 11, trail: 0xffd27a, blurb: 'A gold ghost in your wake.' },
    { id: 'crest', kind: 'crest', name: 'Streak Crest', streak: 3, blurb: 'Three dawns in a row. A crest for the helm.' }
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
  function defaultCampaign() {
    return { unlocked: 1, stars: {}, best: {}, music: true, sfx: true, shake: true, seenHow: false, seenCoach: false, volume: 0.85, muted: false, seen: {} };
  }
  function loadCampaign(storage) {
    var data = defaultCampaign();
    try {
      var raw = storeOf(storage).getItem(CAMPAIGN_KEY);
      if (!raw) return data;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d)) return data;
      for (var k in d) data[k] = d[k];
    } catch (e) {}
    return data;
  }
  function saveCampaign(data, storage) {
    try { storeOf(storage).setItem(CAMPAIGN_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function campaignStars(data) {
    var t = 0, s = data && data.stars;
    if (!s || typeof s !== 'object') return 0;
    for (var k in s) t += s[k] || 0;
    return t;
  }
  function defaultCosmetics() {
    return { v: 1, knight: 'ash', trail: 'pale', crest: false, crestUnlocked: false, seen: {} };
  }
  function loadCosmetics(storage) {
    var data = defaultCosmetics();
    try {
      var raw = storeOf(storage).getItem(COSMETIC_KEY);
      if (!raw) return data;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d)) return data;
      if (d.knight) data.knight = d.knight;
      if (d.trail) data.trail = d.trail;
      data.crest = !!d.crest;
      data.crestUnlocked = !!d.crestUnlocked;
      if (d.seen && typeof d.seen === 'object') data.seen = d.seen;
    } catch (e) {}
    return data;
  }
  function saveCosmetics(data, storage) {
    try { storeOf(storage).setItem(COSMETIC_KEY, JSON.stringify(data)); } catch (e) {}
  }
  function find(id) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i];
    return null;
  }
  function earned(campaign, storage) {
    var camp = campaign || loadCampaign(storage);
    var D = dailyApi();
    return campaignStars(camp) + (D ? D.starSum(D.loadState(storage)) : 0);
  }
  function crestOn(data, storage) {
    if (data && data.crestUnlocked) return true;
    var D = dailyApi();
    return !!(D && D.streak(D.loadState(storage)) >= 3);
  }
  function isUnlocked(item, stars, crest) {
    if (!item) return false;
    if (item.streak) return !!crest;
    return stars >= (item.stars || 0);
  }
  function items() { return ITEMS.map(function (it) { var o = {}; for (var k in it) o[k] = it[k]; return o; }); }
  function look(storage) {
    var data = loadCosmetics(storage);
    var knight = find(data.knight) || find('ash');
    var trail = find(data.trail) || find('pale');
    if (!isUnlocked(knight, earned(null, storage), crestOn(data, storage))) knight = find('ash');
    if (!isUnlocked(trail, earned(null, storage), crestOn(data, storage))) trail = find('pale');
    var crest = !!(data.crest && (data.crestUnlocked || crestOn(data, storage)));
    return {
      knight: knight.id, trail: trail.id, crest: crest,
      tint: knight.tint || null, cape: knight.cape || null, trailTint: trail.trail || null
    };
  }
  function equip(id, storage) {
    var st = storeOf(storage);
    var data = loadCosmetics(st);
    var item = find(id);
    var stars = earned(loadCampaign(st), st);
    var crest = crestOn(data, st);
    if (crest && !data.crestUnlocked && item && item.kind === 'crest') data.crestUnlocked = true;
    if (!item || !isUnlocked(item, stars, crest || data.crestUnlocked)) return data;
    if (item.kind === 'knight') data.knight = id;
    else if (item.kind === 'trail') data.trail = id;
    else if (item.kind === 'crest') data.crest = !data.crest;
    saveCosmetics(data, st);
    return data;
  }
  function freshUnlocks(stars, crest, data) {
    var out = [];
    for (var i = 0; i < ITEMS.length; i++) {
      var item = ITEMS[i];
      if (!item.stars && !item.streak) continue;
      if (isUnlocked(item, stars, crest) && !(data.seen && data.seen[item.id])) out.push(item);
    }
    return out;
  }
  function pending(storage) {
    var st = storeOf(storage);
    var data = loadCosmetics(st);
    var crest = crestOn(data, st);
    if (crest) data.crestUnlocked = true;
    return freshUnlocks(earned(loadCampaign(st), st), crest || data.crestUnlocked, data);
  }
  function claimUnlocks(stars, streakNow, storage) {
    var st = storeOf(storage);
    var data = loadCosmetics(st);
    if (streakNow >= 3) data.crestUnlocked = true;
    var crest = !!(data.crestUnlocked || streakNow >= 3);
    var fresh = freshUnlocks(stars, crest, data);
    for (var i = 0; i < fresh.length; i++) data.seen[fresh[i].id] = 1;
    saveCosmetics(data, st);
    return fresh.map(function (item) { return { id: item.id, name: item.name, kind: item.kind, blurb: item.blurb, tint: item.tint || null, cape: item.cape || null, trail: item.trail || null }; });
  }
  function acknowledge(storage) {
    var st = storeOf(storage);
    var data = loadCosmetics(st);
    var crest = crestOn(data, st);
    if (crest) data.crestUnlocked = true;
    var stars = earned(loadCampaign(st), st);
    var fresh = freshUnlocks(stars, crest || data.crestUnlocked, data);
    for (var i = 0; i < fresh.length; i++) data.seen[fresh[i].id] = 1;
    saveCosmetics(data, st);
  }

  var api = {
    CAMPAIGN_KEY: CAMPAIGN_KEY, COSMETIC_KEY: COSMETIC_KEY,
    items: items, find: find,
    loadCampaign: loadCampaign, saveCampaign: saveCampaign, campaignStars: campaignStars,
    loadCosmetics: loadCosmetics, saveCosmetics: saveCosmetics,
    earned: earned, look: look, equip: equip, pending: pending,
    claimUnlocks: claimUnlocks, acknowledge: acknowledge, isUnlocked: isUnlocked
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.EchoCosmetics = api;
})(typeof window !== 'undefined' ? window : globalThis);
