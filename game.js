/* Echo Run: The Thornbound Citadel. Rendering, UI and audio on top of sim.js (deterministic rules). */
(function () {
  'use strict';
  var VW = 960, VH = 540, ZOOM = 2, STEP = 1000 / 60;
  var UI = { portrait: false, touch: false, control: 0, zoom: 2, quality: 1 };
  function isCoarse() {
    try { return (navigator.maxTouchPoints || 0) > 0 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
    catch (e) { return false; }
  }
  // Landscape keeps the 960×540 stage the chambers were built for. Portrait gets a tall stage
  // with a thumb band under the playfield, so a phone does not have to turn sideways.
  function applyLayout() {
    var sw = Math.max(320, window.innerWidth || 960), sh = Math.max(320, window.innerHeight || 540);
    UI.portrait = sh > sw * 1.12;
    UI.touch = isCoarse() || UI.portrait;
    if (UI.portrait) {
      var aspect = sw / sh, h = 1000, w = Math.round(h * aspect / 2) * 2;
      w = Math.max(480, Math.min(640, w));
      h = Math.round(w / aspect / 2) * 2;
      h = Math.max(860, Math.min(1140, h));
      w = Math.round(h * aspect / 2) * 2;
      UI.control = 236; UI.zoom = 2.05;
      VW = w; VH = h; ZOOM = UI.zoom;
    } else {
      UI.control = 0; UI.zoom = 2; VW = 960; VH = 540; ZOOM = 2;
    }
    UI.w = VW; UI.h = VH;
  }
  applyLayout();
  window.EchoUI = UI;
  var SIM = window.EchoSim, LV = window.EchoLevels, LEVELS = LV.levels, WINGS = LV.wings, P = SIM.P;
  var GOLD = '#ffd27a', PALE = '#e9dcff', DIM = '#9d8cbf', CYAN = '#8ff3ff';
  var ECHO_STONE = 0x9fb6d2; // tint of an Echo once it has turned to stone
  var ROMAN = ['I', 'II', 'III', 'IV', 'V'];

  // ---------------- save ----------------
  var SAVE_KEY = 'echorun.save.v1';
  var Save = {
    data: { unlocked: 1, stars: {}, best: {}, music: true, sfx: true, shake: true, seenHow: false, seenCoach: false, volume: 0.85, muted: false, seen: {} },
    load: function () {
      if (window.EchoCosmetics) {
        var next = EchoCosmetics.loadCampaign();
        var k;
        for (k in this.data) delete this.data[k];
        for (k in next) this.data[k] = next[k];
      } else {
        try { var s = window.localStorage.getItem(SAVE_KEY); if (s) { var d = JSON.parse(s); for (var k2 in d) this.data[k2] = d[k2]; } } catch (e) {}
      }
    },
    save: function () {
      if (window.EchoCosmetics) EchoCosmetics.saveCampaign(this.data);
      else { try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {} }
    },
    totalStars: function () { var t = 0, s = this.data.stars; if (!s) return 0; for (var k in s) t += s[k]; return t; }
  };
  Save.load();
  window.EchoSave = Save;
  function earnedStars() {
    if (window.EchoCosmetics) return EchoCosmetics.earned(Save.data);
    return Save.totalStars();
  }
  function takeUnlocks() {
    if (!window.EchoCosmetics || !window.EchoDaily) return [];
    return EchoCosmetics.claimUnlocks(earnedStars(), EchoDaily.streak());
  }

  // ---------------- audio ----------------
  var Snd = {
    game: null, music: null, musicKey: null, muted: false,
    master: function () {
      if (Save.data.muted || this.muted) return 0;
      var v = Save.data.volume;
      return Math.max(0, Math.min(1, v == null ? 0.85 : v));
    },
    apply: function () { if (this.game) this.game.sound.volume = this.master(); },
    toggleMute: function () {
      Save.data.muted = !Save.data.muted; Save.save(); this.apply();
      try { if (window.EchoLayers) EchoLayers.setGain(this.master()); } catch (e) {}
    },
    play: function (key, vol, rate) {
      if (!Save.data.sfx || this.muted || Save.data.muted || !this.game) return;
      try { this.game.sound.play('sfx_' + key, { volume: vol == null ? 0.5 : vol, rate: rate || 1, detune: 0 }); } catch (e) {}
    },
    musicFor: function (key, scene) {
      var self = this;
      if (this.musicKey === key && this.music && this.music.isPlaying) return;
      if (this.music) { var old = this.music; this.music = null; if (scene) scene.tweens.add({ targets: old, volume: 0, duration: 600, onComplete: function () { old.stop(); old.destroy(); } }); else { old.stop(); old.destroy(); } }
      this.musicKey = key;
      if (!Save.data.music || !this.game) return;
      try {
        var m = this.music = this.game.sound.add(key, { loop: true, volume: 0 });
        m.play();
        if (scene) scene.tweens.add({ targets: m, volume: 0.42, duration: 1200 }); else m.setVolume(0.42);
      } catch (e) {}
    },
    refresh: function (scene) { var k = this.musicKey; if (!Save.data.music) { if (this.music) { this.music.stop(); this.music.destroy(); this.music = null; } } else { this.musicKey = null; this.musicFor(k || 'music_menu', scene); } },
    setMuted: function (m) { this.muted = !!m; if (this.game) this.game.sound.mute = false; this.apply(); }
  };
  window.Portal && (window.Portal.onMute = function (m) { Snd.setMuted(m); });

  function starsFor(def, used) { return used <= def.par ? 3 : (used <= def.par + 2 ? 2 : 1); }
  function chamberScore(stars, used, frames, par) {
    var timeBonus = Math.max(0, 80 - Math.floor(frames / 60));
    var echoBonus = Math.max(0, 40 - Math.max(0, used - par) * 10);
    return stars * 1000 + echoBonus + timeBonus;
  }
  function campaignScore() {
    var s = 0, d = Save.data;
    LEVELS.forEach(function (lv, i) {
      var st = d.stars[i] || 0; if (!st) return;
      var b = d.best[i] || { echoes: lv.par, frames: 0 };
      s += chamberScore(st, b.echoes, b.frames, lv.par);
    });
    return s;
  }
  function fmtTime(frames) { var s = Math.floor(frames / 60), m = Math.floor(s / 60); s = s % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function themeOf(i) { return WINGS[LEVELS[i].wing].theme; }
  var MUSIC = { nave: 'music_game', forge: 'music_inn', spire: 'music_menu', well: 'music_menu', menu: 'music_menu' };

  // ---------------- UI helpers ----------------
  function panel(scene, x, y, w, h, opts) {
    opts = opts || {};
    var g = scene.add.graphics();
    var fill = opts.fill == null ? 0x150f24 : opts.fill, a = opts.alpha == null ? 0.92 : opts.alpha;
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 5, w, h, 8);
    g.fillStyle(fill, a).fillRoundedRect(x - w / 2, y - h / 2, w, h, 8);
    g.lineStyle(2, opts.border || 0x8a5a1a, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 8);
    g.lineStyle(1, opts.inner || 0xd89a3a, 0.55).strokeRoundedRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8, 6);
    // corner studs
    g.fillStyle(0xffd27a, 0.9);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { g.fillRect(x + c[0] * (w / 2 - 7) - 2, y + c[1] * (h / 2 - 7) - 2, 4, 4); });
    return g;
  }
  function txt(scene, x, y, s, size, color, font, align) {
    var t = scene.add.text(x, y, s, { fontFamily: font || 'DotGothic', fontSize: (size || 18) + 'px', color: color || PALE, align: align || 'center', lineSpacing: 4 });
    t.setOrigin(0.5); t.setShadow(2, 2, '#05030a', 0, true, true);
    return t;
  }
  function button(scene, x, y, w, h, label, cb, opts) {
    opts = opts || {};
    var c = scene.add.container(x, y);
    var g = scene.add.graphics();
    function draw(hover) {
      g.clear();
      g.fillStyle(0x000000, 0.4).fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, 7);
      g.fillStyle(hover ? 0x3a2560 : (opts.fill || 0x22163a), 1).fillRoundedRect(-w / 2, -h / 2, w, h, 7);
      g.fillStyle(0xffffff, hover ? 0.08 : 0.04).fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h / 2 - 3, 5);
      g.lineStyle(2, hover ? 0xffd27a : 0xb07a2a, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 7);
    }
    draw(false);
    var t = txt(scene, 0, 0, label, opts.size || 22, opts.color || PALE, opts.font);
    c.add([g, t]);
    c.setSize(w, h);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', function () { draw(true); scene.tweens.add({ targets: c, scale: 1.04, duration: 90 }); Snd.play('uimove', 0.25); });
    c.on('pointerout', function () { draw(false); scene.tweens.add({ targets: c, scale: 1, duration: 90 }); });
    c.on('pointerdown', function () { scene.tweens.add({ targets: c, scale: 0.96, duration: 60, yoyo: true }); });
    c.on('pointerup', function () { Snd.play('uiselect', 0.5); cb && cb(); });
    c.label = t; c.redraw = draw;
    return c;
  }
  function starShape(g, x, y, r, filled) {
    var pts = [];
    for (var i = 0; i < 8; i++) { var a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? r * 0.42 : r; pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr }); }
    if (filled) { g.fillStyle(0xffd27a, 1).fillPoints(pts, true); g.fillStyle(0xfff3c4, 1).fillCircle(x - r * 0.12, y - r * 0.12, r * 0.18); g.lineStyle(2, 0x8a5a1a, 1).strokePoints(pts, true); }
    else { g.fillStyle(0x1a1230, 1).fillPoints(pts, true); g.lineStyle(2, 0x5a4a7a, 1).strokePoints(pts, true); }
  }
  function fadeTo(scene, key, data) {
    if (scene._leaving) return; scene._leaving = true;
    scene.cameras.main.fadeOut(260, 5, 3, 10);
    scene.cameras.main.once('camerafadeoutcomplete', function () { scene.scene.start(key, data); if (window.EchoNav) EchoNav.sync(); });
  }

  // ---------------- Boot ----------------
  var Boot = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Boot() { Phaser.Scene.call(this, { key: 'Boot' }); },
    preload: function () {
      var w = VW, h = VH, self = this;
      window.Portal && window.Portal.loadingStart();
      var bar = this.add.graphics(), t = txt(this, w / 2, h / 2 - 40, 'Summoning the citadel', 22, DIM);
      this.load.on('progress', function (p) {
        bar.clear(); bar.lineStyle(2, 0xb07a2a, 1).strokeRect(w / 2 - 160, h / 2, 320, 14);
        bar.fillStyle(0x8ff3ff, 1).fillRect(w / 2 - 157, h / 2 + 3, 314 * p, 8);
      });
      this.load.spritesheet('hero', 'hero.png', { frameWidth: 64, frameHeight: 64 });
      this.load.spritesheet('tiles', 'tiles16.png', { frameWidth: 16, frameHeight: 16 });
      this.load.spritesheet('props', 'props.png', { frameWidth: 16, frameHeight: 16 });
      this.load.spritesheet('ghost', 'ghost.png', { frameWidth: 64, frameHeight: 80 });
      ['arch', 'column', 'bgpanels', 'night_sky', 'night_clouds', 'night_mountains', 'glow', 'bigglow', 'pix', 'shaft', 'fog']
        .forEach(function (k) { self.load.image(k, k + '.png'); });
      ['jump', 'land', 'step1', 'step2', 'death', 'echo', 'sacrifice', 'plate', 'gate', 'arrow', 'thunk', 'exit', 'star', 'uimove', 'uiselect', 'fanfare', 'whoosh']
        .forEach(function (k) { self.load.audio('sfx_' + k, 'sfx_' + k + '.mp3'); });
      ['music_menu', 'music_game', 'music_inn'].forEach(function (k) { self.load.audio(k, k + '.mp3'); });
    },
    create: function () {
      Snd.game = this.game; Snd.apply();
      var a = this.anims;
      a.create({ key: 'h_idle', frames: a.generateFrameNumbers('hero', { start: 0, end: 3 }), frameRate: 7, repeat: -1 });
      a.create({ key: 'h_run', frames: a.generateFrameNumbers('hero', { start: 4, end: 15 }), frameRate: 16, repeat: -1 });
      a.create({ key: 'ghost', frames: a.generateFrameNumbers('ghost', { start: 0, end: 6 }), frameRate: 8, repeat: -1 });
      makeSkies(this);
      var v = this.textures.createCanvas('vignette', VW, VH), ctx = v.getContext();
      var gr = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.62);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(4,2,10,0.85)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH); v.refresh();
      var ts = this.textures.createCanvas('topshade', 8, 270), tc = ts.getContext(), tg = tc.createLinearGradient(0, 0, 0, 270);
      tg.addColorStop(0, 'rgba(4,2,10,0.85)'); tg.addColorStop(0.4, 'rgba(4,2,10,0.25)'); tg.addColorStop(1, 'rgba(4,2,10,0)');
      tc.fillStyle = tg; tc.fillRect(0, 0, 8, 270); ts.refresh();
      document.getElementById('boot') && document.getElementById('boot').remove();
      window.Portal && window.Portal.loadingStop();
      var start = (window.location.hash.match(/level=(\d+)/) || [])[1];
      if (start) this.scene.start('Game', { level: Math.max(0, Math.min(LEVELS.length - 1, (+start) - 1)) });
      else this.scene.start('Title');
    }
  });

  function makeSkies(scene) {
    var defs = { nave: ['#07050f', '#1a1230', '#2b1d47'], forge: ['#0a0506', '#2a120c', '#4a2214'], spire: ['#05060f', '#141a3a', '#2a2350'], well: ['#031016', '#0b3034', '#145048'] };
    Object.keys(defs).forEach(function (k) {
      var c = scene.textures.createCanvas('sky_' + k, 64, 270), ctx = c.getContext(), g = ctx.createLinearGradient(0, 0, 0, 270);
      g.addColorStop(0, defs[k][0]); g.addColorStop(0.55, defs[k][1]); g.addColorStop(1, defs[k][2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 270); c.refresh();
    });
  }

  // Parallax backdrop. Menus: screen space (L = null, pixel scale 2). Game: world space under a zoom-2 camera.
  // With camera zoom Z, an object with scrollFactor f is visible when x in [240(1-f) + visLeft*f, ...]; helpers below handle that.
  function backdrop(scene, theme, L) {
    var menu = !L, s = menu ? 2 : 1, vw = menu ? VW : VW / ZOOM, vh = menu ? VH : VH / ZOOM;
    var pw = L ? L.pw : VW, ph = L ? L.ph : VH;
    var HX = menu ? 0 : (VW - vw) / 2, HY = menu ? 0 : (VH - vh) / 2;
    function ox(f) { return HX * (1 - f); }
    function oy(f) { return HY * (1 - f); }
    function spanW(f) { return (pw - vw) * f + vw; }
    function spanH(f) { return (ph - vh) * f + vh; }
    var objs = { drift: [] };
    scene.add.image(ox(0) - 1, oy(0) - 1, 'sky_' + theme).setOrigin(0).setScrollFactor(0).setDisplaySize(vw + 2, vh + 2).setDepth(-100);
    if (theme === 'spire') {
      var st = scene.add.tileSprite(ox(0), oy(0), vw / s, 224, 'night_sky').setOrigin(0).setScrollFactor(0).setScale(s, vh / 224).setDepth(-99).setTint(0xb0a8ff).setAlpha(0.9);
      var cl = scene.add.tileSprite(ox(0), oy(0) + vh * 0.02, vw / s, 224, 'night_clouds').setOrigin(0).setScrollFactor(0).setScale(s, s * 0.9).setDepth(-98).setTint(0x9a90d0).setAlpha(0.6);
      var mo = scene.add.tileSprite(ox(0), oy(0) + vh - 224 * s * 0.9, vw / s, 224, 'night_mountains').setOrigin(0).setScrollFactor(0).setScale(s, s * 0.9).setDepth(-97).setTint(0x6a62a8);
      objs.drift.push({ o: cl, sp: 0.05, par: 0.06 }, { o: mo, sp: 0, par: 0.15 });
      for (var i = 0; i < 7; i++) {
        var cf = menu ? 0 : 0.35;
        scene.add.image(ox(cf) + (i * (menu ? 160 : 90) + 30), oy(cf) + spanH(cf) + 6, 'column').setOrigin(0.5, 1).setScrollFactor(cf)
          .setDepth(-96).setTint(0x15122c).setScale((menu ? 2 : 0.9) * (0.75 + (i % 3) * 0.18));
      }
    } else {
      var pf = menu ? 0 : 0.3;
      var ps = menu ? s : 1.5;
      var bp = scene.add.tileSprite(ox(pf) - 10, oy(pf) + spanH(pf) - 192 * ps - (menu ? 20 : 4), (spanW(pf) + 20) / ps, 192, 'bgpanels')
        .setOrigin(0).setScale(ps).setScrollFactor(pf).setDepth(-95).setTint(theme === 'forge' ? 0xc07850 : theme === 'well' ? 0x2a6a62 : 0x8a7cb8).setAlpha(0.85);
      objs.panels = bp;
      var colPf = menu ? 0 : 0.6, step = menu ? 330 : 200;
      for (var x = 40; x < spanW(colPf) + 120; x += step) {
        scene.add.image(ox(colPf) + x, oy(colPf) + spanH(colPf) + 12, 'column').setOrigin(0.5, 1).setScale(menu ? 2.6 : 1.25).setScrollFactor(colPf)
          .setDepth(-90).setTint(theme === 'forge' ? 0x4a2a22 : theme === 'well' ? 0x123832 : 0x2e2448).setAlpha(0.95);
      }
    }
    var shf = menu ? 0 : 0.7;
    for (var k = 0; k < 4; k++) {
      var sx = ox(shf) + (menu ? 120 + k * 230 : 40 + k * spanW(shf) / 4);
      var sh = scene.add.image(sx, oy(shf) - 10, 'shaft').setOrigin(0.5, 0).setScrollFactor(shf).setDepth(-80)
        .setBlendMode(Phaser.BlendModes.ADD).setAngle(14).setScale(menu ? 2.2 : 1.1, menu ? 2.4 : 1.25)
        .setTint(theme === 'forge' ? 0xffa060 : theme === 'well' ? 0x7ee0c8 : theme === 'spire' ? 0x9ab0ff : 0xb8a0ff).setAlpha(0.13);
      scene.tweens.add({ targets: sh, alpha: 0.05, duration: 2600 + k * 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (theme === 'nave') {
      var gf = menu ? 0 : 0.6;
      for (var gI = 0; gI < 2; gI++) {
        var gh = scene.add.sprite(ox(gf) + (menu ? 200 + gI * 500 : 60 + gI * 220), oy(gf) + (menu ? 200 + gI * 60 : 60 + gI * 40), 'ghost').play('ghost')
          .setScrollFactor(gf).setDepth(-85).setAlpha(0.1).setBlendMode(Phaser.BlendModes.ADD).setScale(menu ? 1.5 : 0.8).setTint(0xaee8ff);
        scene.tweens.add({ targets: gh, x: gh.x + (menu ? 160 : 90), y: gh.y - 16, duration: 9000 + gI * 3000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
          onYoyo: function (tw, t) { t.flipX = !t.flipX; }, onRepeat: function (tw, t) { t.flipX = !t.flipX; } });
      }
    }
    var moteTint = theme === 'forge' ? [0xffb060, 0xff7030] : theme === 'well' ? [0x9aefe0, 0x3ec8b0] : theme === 'spire' ? [0xc8d8ff, 0x8ff3ff] : [0xcdb8ff, 0x8ff3ff];
    var mz = scene.add.particles(0, 0, 'pix', {
      x: { min: 0, max: pw }, y: { min: menu ? VH * 0.3 : 0, max: ph },
      lifespan: 6000, speedY: theme === 'forge' ? { min: -22, max: -8 } : { min: -6, max: 4 }, speedX: { min: -6, max: 6 },
      scale: { start: menu ? 0.6 : 0.3, end: 0 }, alpha: { start: 0.7, end: 0 }, quantity: 1, frequency: (UI.quality > 1 ? (theme === 'forge' ? 70 : 120) : 240), maxParticles: UI.quality > 1 ? 36 : 16,
      tint: moteTint, blendMode: 'ADD'
    }).setDepth(-70);
    if (menu) mz.setScrollFactor(0);
    objs.motes = mz;
    if (window.EchoPresent) EchoPresent.dress(scene, theme, menu, L);
    return objs;
  }

  // ---------------- helpers for the level renderer ----------------
  function hsh(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; }
  var THEME_MUL = { nave: [0.82, 0.74, 1.12], forge: [1.22, 0.7, 0.48], spire: [0.66, 0.78, 1.22], well: [0.5, 1.0, 0.92] };
  function shade(v, theme) {
    var m = THEME_MUL[theme], r = Math.min(255, Math.round(255 * v * m[0])), g = Math.min(255, Math.round(255 * v * m[1])), b = Math.min(255, Math.round(255 * v * m[2]));
    return (r << 16) | (g << 8) | b;
  }
  // drain colour from an Echo sprite so it reads as carved stone (WebGL only; tint alone on canvas)
  function petrify(scene, spr, ms) {
    if (!spr.preFX || spr._stone) return;
    var cm = spr._stone = spr.preFX.addColorMatrix();
    if (!ms) { cm.grayscale(0.9); return; }
    var o = { k: 0 };
    scene.tweens.add({ targets: o, k: 0.9, duration: ms, onUpdate: function () { cm.grayscale(o.k); } });
  }
  function heroFrame(st, t) {
    switch (st) {
      case 'idle': return Math.floor(t / 10) % 4;
      case 'run': return 4 + Math.floor(t / 3) % 12;
      case 'rise': return t < 3 ? 16 : (t < 7 ? 17 : 18);
      case 'apex': return 19;
      case 'fall': return t < 4 ? 19 : 20;
      case 'kneel': return 24 + Math.min(2, Math.floor(t / 4));
      case 'dead': return 21 + Math.min(2, Math.floor(t / 4));
    }
    return 0;
  }
  function makeCape(scene, depth) {
    var nodes = [];
    for (var i = 0; i < 7; i++) nodes.push({ x: 0, y: 0, px: 0, py: 0 });
    return { nodes: nodes, g: scene.add.graphics().setDepth(depth) };
  }
  function stepCape(cape, ax, ay, wind, rest) {
    rest = rest || 3.6;
    var n = cape.nodes;
    n[0].x = ax; n[0].y = ay; n[0].px = ax; n[0].py = ay;
    for (var i = 1; i < n.length; i++) {
      var p = n[i];
      var vx = (p.x - p.px) * 0.82 + wind;
      var vy = (p.y - p.py) * 0.82 + rest * 0.06;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
      var prev = n[i - 1];
      var dx = p.x - prev.x, dy = p.y - prev.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      p.x -= dx / dist * (dist - rest);
      p.y -= dy / dist * (dist - rest);
    }
  }
  function drawCrest(g, x, y, s) {
    g.clear();
    g.fillStyle(0x4a1020, 1);
    g.fillTriangle(x, y - s, x - s * 0.85, y + s * 0.15, x, y + s * 0.45);
    g.fillTriangle(x, y - s, x + s * 0.85, y + s * 0.15, x, y + s * 0.45);
    g.fillStyle(0xffd27a, 1);
    g.fillCircle(x, y - s * 0.05, s * 0.28);
    g.fillStyle(0x6a1830, 1);
    g.fillCircle(x, y - s * 0.05, s * 0.12);
    g.lineStyle(1, 0xfff3c4, 0.9);
    g.strokeCircle(x, y - s * 0.05, s * 0.28);
  }
  function drawCape(cape, color, width) {
    width = width || 2.2;
    var g = cape.g, n = cape.nodes;
    g.clear();
    if (!n.length) return;
    g.fillStyle(color, 0.92);
    g.beginPath();
    g.moveTo(n[0].x, n[0].y - width);
    for (var i = 1; i < n.length; i++) g.lineTo(n[i].x - width * 0.15 * i, n[i].y);
    for (var j = n.length - 1; j >= 0; j--) g.lineTo(n[j].x + width + j * width * 0.18, n[j].y);
    g.closePath();
    g.fillPath();
  }
  function drawBell(g, z, state, t) {
    var cx = z.x + z.w / 2, base = z.y + z.h;
    var swing = state === 'live' ? 0.7 : state === 'warn' ? Math.sin(t / 45) * 0.45 : Math.sin(t / 480) * 0.08;
    var bx = cx + Math.sin(swing) * 22, by = z.y - 36;
    var hang = z.y - 58;
    g.lineStyle(2, 0x6a5c48, 1);
    var steps = 5;
    for (var s = 0; s < steps; s++) {
      var u = s / steps, px = cx + (bx - cx) * u, py = hang + (by - 12 - hang) * u;
      g.strokeCircle(px, py, 2.2);
    }
    g.fillStyle(0xe6d3a4, 1);
    g.fillEllipse(bx, by - 2, 16, 8);
    g.fillStyle(0xc4a56a, 1);
    g.beginPath();
    g.moveTo(bx - 7, by);
    g.lineTo(bx - 16, by + 20);
    g.lineTo(bx + 16, by + 20);
    g.lineTo(bx + 7, by);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x8a7048, 1);
    g.fillRect(bx - 16, by + 18, 32, 4);
    g.fillStyle(0xf4e6c0, 1);
    g.fillCircle(bx + Math.sin(swing) * 4, by + 26, 3);
    g.fillStyle(0x1a3a44, 1);
    g.fillRect(z.x + 4, base - 18, 6, 18);
    g.fillRect(z.x + z.w - 10, base - 20, 6, 20);
    g.fillStyle(0x12383e, 0.8);
    g.fillEllipse(cx, base - 4, z.w * 0.95, 14);
    g.lineStyle(1, 0x7ee0c8, 0.45);
    g.strokeEllipse(cx, base - 4, z.w * 0.55, 8);
    if (state === 'warn') {
      g.lineStyle(2, 0x9af0dc, 0.45 + 0.3 * Math.sin(t / 40));
      g.strokeEllipse(cx, base - 6, z.w * 0.7, 10);
      g.strokeEllipse(cx, base - 8, z.w * 1.05, 14);
    } else if (state === 'live') {
      g.fillStyle(0xe8fff8, 0.4);
      g.fillEllipse(cx, base - 2, z.w * 1.15, 20);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeEllipse(cx, base - 8, z.w * 0.85, 12);
      g.fillStyle(0xf4fffc, 0.85);
      for (var i = 0; i < 6; i++) g.fillEllipse(cx + (i - 2.5) * 14, base - 18 - (i % 3) * 6, 4, 10);
    }
  }

  // ---------------- Game ----------------
  var Game = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Game() { Phaser.Scene.call(this, { key: 'Game' }); },
    init: function (data) {
      data = data || {};
      this.levelIndex = data.level != null ? data.level : 0;
      this.bonusSlots = data.bonusSlots || 0;
      this.dailyMode = !!data.daily;
      this.practice = !!data.practice;
      this.keepScored = !!data.keepScored;
      this.dailyDate = data.date || '';
      this._enter = data;
      this._leaving = false;
    },
    create: function () {
      var self = this, def;
      if (this.dailyMode && window.EchoDaily) {
        if (!this.dailyDate) this.dailyDate = EchoDaily.londonDate(new Date());
        if (this.keepScored) this.practice = false;
        else if (!this.practice) {
          var gate = EchoDaily.beginScored(this.dailyDate);
          this.practice = !!gate.practice;
        }
        def = EchoDaily.chamberForDate(this.dailyDate);
        this.levelIndex = -1;
      } else {
        this.dailyMode = false;
        def = LEVELS[this.levelIndex];
      }
      this.def = def;
      this.theme = (def && def.theme) || themeOf(this.levelIndex);
      this.wear = window.EchoCosmetics ? EchoCosmetics.look() : null;
      this.hits = 0;
      this.world = new SIM.World(def);
      this.world.maxEchoes += this.bonusSlots;
      var L = this.L = this.world.L;
      var cam = this.cameras.main;
      if (UI.portrait && UI.control) cam.setViewport(0, 0, VW, VH - UI.control);
      cam.setZoom(ZOOM).setRoundPixels(true).setBackgroundColor('#07050d');
      // Portrait view is taller than a chamber. Extend the bounds upward so the sky fills
      // that space instead of a black band between the floor and the thumb controls.
      var viewH = cam.height / ZOOM, sky = Math.max(0, Math.ceil(viewH - L.ph + 4));
      cam.setBounds(-32, -sky, L.pw + 64, L.ph + sky);
      this.bg = backdrop(this, this.theme, L);
      if (this.dailyMode) {
        var wash = { nave: 0xb090ff, forge: 0xff7840, spire: 0x80a0ff, well: 0x3ce0c8 }[this.theme] || 0xb090ff;
        var wi;
        for (wi = 3; wi < L.W - 2; wi += 9) {
          this.add.image(wi * 16, 0, 'shaft').setOrigin(0.5, 0).setDepth(-1).setBlendMode(Phaser.BlendModes.ADD).setTint(wash).setAlpha(0.42).setScale(1.15, 1.85);
        }
      }
      this.buildTiles();
      this.buildEntities();
      this.buildFx();
      // player
      this.pl = this.add.sprite(0, 0, 'hero', 0).setOrigin(0.5, 60 / 64).setDepth(25);
      this.plGlow = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint((this.wear && this.wear.tint) || 0xffb070).setAlpha(0.18).setScale(1.3).setDepth(24);
      this.crestG = (this.wear && this.wear.crest) ? this.add.graphics().setDepth(26) : null;
      this.sq = { x: 1, y: 1 };
      this.echoViews = {};
      this.camT = this.add.zone(L.start.x, L.start.y, 1, 1);
      this.look = 0;
      this.trails = [];
      this.trailSpr = [];
      for (var ti = 0; ti < 4; ti++) this.trailSpr.push(this.add.image(0, 0, 'hero', 0).setOrigin(0.5, 60 / 64).setDepth(23).setAlpha(0).setTint(0x9ae8ff).setBlendMode(Phaser.BlendModes.ADD));
      this.cape = makeCape(this, 24);
      this.landT = 0;
      if (this.theme === 'well') {
        this.reflect = this.add.sprite(0, 0, 'hero', 0).setOrigin(0.5, 0).setDepth(22).setFlipY(true).setAlpha(0.2).setTint(0x7ee8d8);
      }
      // input
      this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,Z,X,K,SPACE,R,ESC,P,U,ENTER,H,M');
      this.input.keyboard.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
      this.touch = { left: false, right: false, jump: false, sac: false };
      this.acc = 0; this.mode = 'play'; this.modeT = 0; this.paused = false; this.hitstop = 0; this._cpu = { n: 0, sum: 0 };
      this.prevSac = false;
      this.syncAll(true);
      this.spawnFx(true);
      this.scene.launch('Hud', { gs: this });
      this.hud = this.scene.get('Hud');
      cam.fadeIn(400, 5, 3, 10);
      Snd.musicFor(MUSIC[this.theme] || 'music_game', this);
      if (window.EchoLayers) { EchoLayers.attach(this.game); EchoLayers.setMood(this.theme); }
      if (window.EchoPresent) EchoPresent.attach(this);
      this.openChamber(cam, this._enter);
      window.Portal && window.Portal.gameplayStart();
      this.events.once('shutdown', function () { window.Portal && window.Portal.gameplayStop(); });
      window.__echo = this; // test hook
      if (window.EchoNav) EchoNav.sync();
    },

    openChamber: function (cam, data) {
      var self = this, L = this.L;
      var seen = !this.dailyMode && Save.data.seen && Save.data.seen[this.levelIndex];
      var instant = data && data.instant;
      var follow = function () {
        cam.startFollow(self.camT, true, 0.1, 0.12);
        if (!self.dailyMode) {
          if (!Save.data.seen) Save.data.seen = {};
          Save.data.seen[self.levelIndex] = 1;
          Save.save();
        }
        if (self.mode === 'intro') self.mode = 'play';
      };
      if (instant || !L.exit) {
        cam.centerOn(L.start.x + 6, L.start.y);
        follow();
        return;
      }
      this.mode = 'intro';
      cam.stopFollow();
      cam.centerOn(L.exit.x + 8, L.exit.y - 16);
      var dur = seen ? 700 : 1300;
      this.time.delayedCall(seen ? 180 : 520, function () {
        if (!cam) return;
        cam.pan(L.start.x + 6, L.start.y - 8, dur, 'Sine.easeInOut', true, function (c, prog) {
          if (prog === 1) follow();
        });
      });
      this.time.delayedCall((seen ? 180 : 520) + dur + 80, function () { if (self.mode === 'intro') follow(); });
    },

    buildSetpiece: function () {
      var sp = this.def.setpiece, L = this.L;
      if (!sp) return;
      if (sp.kind === 'colossus') {
        var x = Math.max(120, Math.min((L.exit ? L.exit.x * 0.45 : L.pw * 0.4), L.pw * 0.42));
        this.colossus = this.add.sprite(x, (L.ph - 16), 'hero', 26).setOrigin(0.5, 1).setScale(2.5).setTint(0x7a8aa4).setDepth(2).setAlpha(0.92);
        this.add.image(x, L.ph - 90, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setAlpha(0.22).setScale(2.2).setDepth(1.5);
      } else if (sp.kind === 'crucible') {
        var cx = L.pw * 0.55, cy = L.ph - 70;
        this.crucible = this.add.image(cx, cy, 'bigglow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7020).setAlpha(0.45).setScale(0.8).setDepth(2);
        this.add.particles(cx, cy, 'pix', { lifespan: 900, speed: { min: 10, max: 40 }, scale: { start: 0.6, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: [0xffd27a, 0xff6020], blendMode: 'ADD', frequency: 80, maxParticles: 20 }).setDepth(3);
      } else if (sp.kind === 'crown' && L.exit) {
        var ex = L.exit.x + 8, ey = L.exit.y - 20;
        this.crown = [];
        for (var i = 0; i < 3; i++) {
          this.crown.push(this.add.sprite(ex, ey, 'ghost', 0).play('ghost').setDepth(3).setScale(0.55).setAlpha(0.55).setTint(0xc8d8ff));
        }
        this.add.image(ex, ey, 'bigglow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0c0).setAlpha(0.4).setScale(0.45).setDepth(2);
      }
    },
    bowColossus: function () {
      if (!this.colossus) return;
      this.tweens.add({ targets: this.colossus, scaleY: 2.5, duration: 280, yoyo: true, ease: 'Sine.easeInOut' });
    },
    buildTiles: function () {
      var L = this.L, th = this.theme, W = L.W, H = L.H, x, y;
      var solid = function (tx, ty) { if (tx < 0 || tx >= W || ty < 0 || ty >= H) return ty >= 0 ? true : true; return L.solid[ty][tx]; };
      // distance to open space (Chebyshev, capped)
      var dist = [];
      for (y = 0; y < H; y++) { dist.push([]); for (x = 0; x < W; x++) dist[y].push(L.solid[y][x] ? 9 : 0); }
      for (var pass = 1; pass <= 4; pass++) for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        if (dist[y][x] < pass) continue;
        var near = false;
        for (var dy = -1; dy <= 1 && !near; dy++) for (var dx = -1; dx <= 1; dx++) {
          var nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          if (dist[ny][nx] === pass - 1) { near = true; break; }
        }
        if (near) dist[y][x] = pass;
      }
      var rt = this.add.renderTexture(0, 0, L.pw, L.ph).setOrigin(0).setDepth(0);
      this.rt = rt;
      var lum = [1, 0.9, 0.6, 0.38, 0.26, 0.2];
      rt.beginDraw();
      var topVar = {};
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        if (!L.solid[y][x]) continue;
        var d = Math.min(5, dist[y][x]), above = y > 0 ? L.solid[y - 1][x] : true;
        var hv = hsh(x, y);
        if (!above && y > 0) {
          var v = hv % 9; topVar[x + ',' + y] = v;
          rt.batchDrawFrame('tiles', 13 + v, x * 16, y * 16, 1, shade(1, th));
        } else if (topVar[x + ',' + (y - 1)] != null) {
          rt.batchDrawFrame('tiles', 22 + topVar[x + ',' + (y - 1)], x * 16, y * 16, 1, shade(Math.max(0.7, lum[d]), th));
        } else {
          var bv = hsh(x >> 1, y >> 1) % 3, f = bv * 4 + (y % 2) * 2 + (x % 2);
          rt.batchDrawFrame('tiles', f, x * 16, y * 16, 1, shade(lum[d] * (0.92 + (hv % 9) / 100), th));
        }
      }
      rt.endDraw();
      // crisp edges
      var g = this.make.graphics({ x: 0, y: 0, add: false });
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        if (!L.solid[y][x]) continue;
        var X = x * 16, Y = y * 16;
        if (x > 0 && !L.solid[y][x - 1]) { g.fillStyle(0x0a0712, 1).fillRect(X, Y, 1, 16); g.fillStyle(0xffffff, 0.08).fillRect(X + 1, Y, 1, 16); }
        if (x < W - 1 && !L.solid[y][x + 1]) { g.fillStyle(0x0a0712, 1).fillRect(X + 15, Y, 1, 16); }
        if (y < H - 1 && !L.solid[y + 1][x]) { g.fillStyle(0x0a0712, 1).fillRect(X, Y + 15, 16, 1); g.fillStyle(0x000000, 0.3).fillRect(X, Y + 14, 16, 1); }
      }
      rt.draw(g); g.destroy();
      // ledges and spikes
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (L.oneway[y][x]) rt.stamp('props', 7, x * 16, y * 16, { originX: 0, originY: 0, tint: shade(1, th) });
      L.spikes.forEach(function (s) {
        if (s.up) rt.stamp('props', 0, s.x, s.y, { originX: 0, originY: 0 });
        else rt.stamp('props', 0, s.x + 8, s.y + 8, { scaleY: -1 });
      });
      // contact shadow under the play area edges
      this.rtShadow = null;
    },

    buildEntities: function () {
      var self = this, L = this.L;
      // exit
      if (L.exit) {
        var ex = L.exit.x + 8, ey = L.exit.y + 16;
        this.exitGlow = this.add.image(ex, ey - 26, 'bigglow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc870).setAlpha(0.35).setScale(0.35).setDepth(0.5);
        this.tweens.add({ targets: this.exitGlow, alpha: 0.18, scale: 0.3, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.exitArch = this.add.image(ex, ey, 'arch').setOrigin(0.5, 1).setDepth(1);
        this.exitLight = this.add.image(ex, ey - 22, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0c0).setScale(0.45, 0.8).setAlpha(0.6).setDepth(1.1);
        this.exitFx = this.add.particles(0, 0, 'pix', { x: { min: ex - 8, max: ex + 8 }, y: ey - 4, lifespan: 1400, speedY: { min: -30, max: -12 }, speedX: { min: -4, max: 4 },
          scale: { start: 0.4, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xffd27a, 0xfff3c4], blendMode: 'ADD', frequency: 120 }).setDepth(1.2);
      }
      // torches
      L.torches.forEach(function (t) {
        var g = self.add.graphics().setDepth(1);
        g.fillStyle(0x0a0712, 1).fillRect(t.x - 2, t.y + 1, 4, 7); g.fillStyle(0x8a5a1a, 1).fillRect(t.x - 3, t.y - 1, 6, 3); g.fillStyle(0xd89a3a, 1).fillRect(t.x - 3, t.y - 1, 6, 1);
        var gl = self.add.image(t.x, t.y - 4, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a40).setAlpha(0.4).setScale(1.5).setDepth(0.4);
        self.tweens.add({ targets: gl, alpha: { from: 0.32, to: 0.48 }, scale: { from: 1.4, to: 1.62 }, duration: 120 + (t.x % 7) * 30, yoyo: true, repeat: -1 });
        self.add.particles(t.x, t.y - 2, 'pix', { lifespan: { min: 280, max: 560 }, speedY: { min: -28, max: -12 }, speedX: { min: -4, max: 4 },
          scale: { start: 0.5, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: [0xfff0a0, 0xffb040, 0xff6020], blendMode: 'ADD', frequency: 110, maxParticles: 10 }).setDepth(1.3);
      });
      // tips (held back until the chamber card finishes, so they don't collide with it)
      this.tipTexts = [];
      (L.tips || []).forEach(function (tp) {
        var t = self.add.text(tp.x * 16, tp.y * 16, tp.text, { fontFamily: 'DotGothic', fontSize: '9px', color: '#d9c8f5', align: 'center', lineSpacing: 2 })
          .setOrigin(0.5).setResolution(4).setDepth(2).setAlpha(0);
        t.setShadow(1, 1, '#05030a', 0, true, true);
        self.tipTexts.push(t);
        t.x = Phaser.Math.Clamp(t.x, t.width / 2 + 20, L.pw - t.width / 2 - 20);
        self.tweens.add({ targets: t, y: t.y - 2, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      });
      // plates
      this.plateViews = L.plates.map(function (p) {
        var s = self.add.sprite(p.x + 8, p.y + 8, 'props', 1).setDepth(3);
        var gl = self.add.image(p.x + 8, p.y + 14, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8ff3ff).setAlpha(0).setScale(0.7, 0.35).setDepth(3.1);
        return { p: p, s: s, gl: gl };
      });
      // gates
      this.gateViews = Object.keys(L.gates).map(function (k) {
        var g = L.gates[k], c = self.add.container(g.x, g.y).setDepth(-1);
        var ts = self.add.tileSprite(0, 0, g.w, g.h - 16, 'props', 3).setOrigin(0);
        var tips = [];
        for (var i = 0; i < g.w / 16; i++) tips.push(self.add.image(i * 16, g.h - 16, 'props', 4).setOrigin(0));
        c.add([ts].concat(tips));
        var rune = self.add.image(g.x + g.w / 2, g.y - 8, 'props', 10).setDepth(2).setAlpha(0.35).setTint(g.invert ? 0xff8a8a : 0x8ff3ff);
        return { g: g, c: c, rune: rune };
      });
      // launchers
      this.launcherViews = L.launchers.map(function (l) {
        return self.add.sprite(l.x + 8, l.y + 8, 'props', 5).setFlipX(l.dir < 0).setDepth(2);
      });
      // movers
      this.moverViews = L.movers.map(function (m) {
        var c = self.add.container(m.x, m.y).setDepth(4);
        var parts = [];
        for (var i = 0; i < m.w / 16; i++) parts.push(self.add.image(i * 16, 0, 'props', i === 0 ? 8 : (i === m.w / 16 - 1 ? 9 : 8)).setOrigin(0));
        var gl = self.add.image(m.w / 2, 13, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc870).setAlpha(0.35).setScale(0.7, 0.25);
        c.add([gl].concat(parts));
        return { m: m, c: c };
      });
      this.arrowViews = [];
      this.buildSetpiece();
      if (this.world.boss) {
        var bz = this.world.boss.zones[0];
        this._bossSpr = this.add.sprite(bz.x + bz.w / 2, 78, 'ghost', 0).play('ghost').setDepth(8).setScale(1.35).setAlpha(0.8).setTint(0xd8fff4);
        this._bossZones = this.world.boss.zones.map(function () { return self.add.graphics().setDepth(7); });
      }
      if (this.world.wraith) {
        var wr0 = this.world.wraith;
        this._wraithSpr = this.add.sprite(wr0.x, wr0.y, 'ghost', 0).play('ghost').setDepth(26).setScale(0.72).setTint(0xbffcf2);
      }
    },

    buildFx: function () {
      var mk = function (scene, cfg) { return scene.add.particles(0, 0, 'pix', Object.assign({ emitting: false }, cfg)).setDepth(40); };
      this.fxDust = mk(this, { lifespan: { min: 300, max: 650 }, speed: { min: 8, max: 40 }, angle: { min: 200, max: 340 }, gravityY: 50,
        scale: { start: 0.55, end: 0 }, alpha: { start: 0.75, end: 0 }, tint: [0x9a8ab8, 0x6a5a88, 0xcdb8ff], maxParticles: 48 });
      this.fxSpark = mk(this, { lifespan: { min: 250, max: 600 }, speed: { min: 40, max: 130 }, gravityY: 220, scale: { start: 0.5, end: 0 }, alpha: { start: 1, end: 0 },
        tint: [0xffd27a, 0xffffff, 0xffa040], blendMode: 'ADD', maxParticles: 40 });
      this.fxSoul = mk(this, { lifespan: { min: 600, max: 1200 }, speed: { min: 20, max: 95 }, gravityY: -50, scale: { start: 0.8, end: 0 }, alpha: { start: 1, end: 0 },
        tint: [0x8ff3ff, 0xffffff, 0x3fb8d8], blendMode: 'ADD', maxParticles: 48 });
      this.fxShard = mk(this, { lifespan: { min: 450, max: 900 }, speed: { min: 60, max: 170 }, gravityY: 320, scale: { start: 0.8, end: 0.2 }, alpha: { start: 1, end: 0 },
        tint: [0xc0303f, 0x7a1424, 0xe9dcff, 0xffd27a], maxParticles: 40 });
      this.fxGold = mk(this, { lifespan: { min: 600, max: 1400 }, speed: { min: 30, max: 200 }, gravityY: -20, scale: { start: 0.8, end: 0 }, alpha: { start: 1, end: 0 },
        tint: [0xffd27a, 0xfff3c4, 0xffffff], blendMode: 'ADD', maxParticles: 48 });
      this.fxWisp = mk(this, { lifespan: { min: 500, max: 900 }, speedY: { min: -22, max: -8 }, speedX: { min: -6, max: 6 }, scale: { start: 0.45, end: 0 }, alpha: { start: 0.7, end: 0 },
        tint: [0x8ff3ff, 0x3fb8d8], blendMode: 'ADD', maxParticles: 24 });
      this.fxWisp.setDepth(21);
    },

    readInput: function () {
      var k = this.keys, t = this.touch;
      var left = k.LEFT.isDown || k.A.isDown || t.left, right = k.RIGHT.isDown || k.D.isDown || t.right;
      var jump = k.SPACE.isDown || k.UP.isDown || k.W.isDown || k.Z.isDown || t.jump;
      // X / K / the skull button sacrifice anywhere, even mid-jump. Down / S only kneel on the ground,
      // so a habitual "press down while falling" never throws away an attempt.
      var anyHeld = k.X.isDown || k.K.isDown || t.sac, downHeld = k.DOWN.isDown || k.S.isDown;
      var sac = (anyHeld && !this.prevSac) || (downHeld && !this.prevDown && this.world.p.grounded);
      this.prevSac = anyHeld; this.prevDown = downHeld;
      if (this.autoInput) return this.autoInput();
      return { left: left, right: right, jump: jump, sac: sac };
    },

    update: function (time, delta) {
      var cpu0 = performance.now();
      var k = this.keys;
      if (!this.paused && this.mode !== 'won') {
        if (Phaser.Input.Keyboard.JustDown(k.ESC) || Phaser.Input.Keyboard.JustDown(k.P)) { this.hud.togglePause(true); }
        else if (Phaser.Input.Keyboard.JustDown(k.R)) { this.restartChamber(); return; }
        else if (Phaser.Input.Keyboard.JustDown(k.U)) { this.releaseLast(); }
        else if (Phaser.Input.Keyboard.JustDown(k.H)) { this.hud.showHint(); }
        else if (Phaser.Input.Keyboard.JustDown(k.M)) { Snd.toggleMute(); if (this.hud) this.hud.syncMute(); }
      } else if (this.paused && (Phaser.Input.Keyboard.JustDown(k.ESC) || Phaser.Input.Keyboard.JustDown(k.P))) { this.hud.togglePause(false); }
      if (this.paused) return;
      this.acc += Math.min(delta, 100) * (this.timeScale || 1);
      var n = 0;
      while (this.acc >= STEP && n < 5) { this.acc -= STEP; this.fixedStep(); n++; }
      this.render(delta);
      this._cpu.sum += performance.now() - cpu0;
      this._cpu.n++;
      if (this._cpu.n >= 45) {
        var avg = this._cpu.sum / this._cpu.n;
        this._cpu.n = 0; this._cpu.sum = 0;
        if (!UI.qualityLock) {
          if (avg > 15 && UI.quality > 0) UI.quality--;
          else if (avg < 8 && UI.quality < 2) UI.quality++;
        }
      }
    },

    fixedStep: function () {
      var w = this.world;
      if (this.hitstop > 0) { this.hitstop--; return; }
      if (this.mode === 'play') {
        var inp = this.readInput();
        w.step(inp);
        this.handleEvents();
        if (w.won) this.beginWin();
        else if (w.dead) this.beginDeath();
        else if (w.ended) this.beginSacrifice();
      } else if (this.mode === 'dying' || this.mode === 'kneel') {
        this.modeT++;
        // world keeps ticking for ambience (arrows, movers) but the player is out
        w.step({}); this.handleEvents(true);
        if (this.modeT === (this.mode === 'dying' ? 10 : 4)) this.formEcho();
        var dur = this.mode === 'dying' ? 46 : 34;
        if (this.modeT >= dur) this.respawn();
      } else if (this.mode === 'won') {
        this.modeT++;
      }
    },

    handleEvents: function (quiet) {
      var self = this, w = this.world, ev = w.events; w.events = [];
      ev.forEach(function (e) {
        switch (e.type) {
          case 'jump': if (quiet) break; Snd.play('jump', 0.42, 0.96 + Math.random() * 0.12); Snd.play('whoosh', 0.16, 1.35);
            self.sq.x = 0.68; self.sq.y = 1.34; self.fxDust.explode(8, e.x, e.y); self.fxSoul.explode(3, e.x, e.y - 8);
            if (Save.data.shake) self.cameras.main.shake(50, 0.0014); break;
          case 'land': if (quiet) break; var im = Math.min(1, (e.v || 3) / 7); Snd.play('land', 0.28 + im * 0.35, 0.9 + im * 0.15); self.sq.x = 1.15 + 0.4 * im; self.sq.y = 0.72 - 0.2 * im;
            self.landT = 8; self.fxDust.explode(6 + Math.round(im * 8), e.x, e.y); if (im > 0.55 && Save.data.shake) self.cameras.main.shake(70 + im * 40, 0.002 + im * 0.002); break;
          case 'step': if (quiet) break; Snd.play(Math.random() < 0.5 ? 'step1' : 'step2', 0.12, 0.9 + Math.random() * 0.2); if (Math.random() < 0.5) self.fxDust.explode(1, e.x, e.y); break;
          case 'plate': Snd.play('plate', e.on ? 0.5 : 0.3, e.on ? 1 : 0.8); if (e.on) { self.fxSpark.explode(6, e.x, e.y); self.fxSoul.explode(4, e.x, e.y); } break;
          case 'gate': Snd.play('gate', 0.4, e.open ? 1.1 : 0.85); self.fxDust.explode(8, e.x, e.y); if (!e.open && Save.data.shake) self.cameras.main.shake(80, 0.002); break;
          case 'arrowFire': Snd.play('arrow', 0.22, 1.2); self.fxDust.explode(3, e.x, e.y); var lv = self.launcherViews.find(function (s) { return Math.abs(s.x - e.x) < 20 && Math.abs(s.y - e.y) < 4; });
            if (lv) self.tweens.add({ targets: lv, scaleX: 0.85, duration: 60, yoyo: true }); break;
          case 'arrowHit':
            if (e.how === 'blocked') { Snd.play('thunk', 0.35, 1.3); self.fxSoul.explode(8, e.x, e.y); self.fxSpark.explode(4, e.x, e.y); }
            else if (e.how === 'thunk') { Snd.play('thunk', 0.22); self.fxDust.explode(4, e.x, e.y); self.stuckArrow(e); }
            break;
          case 'death': self.deathFx(e); break;
          case 'sacrifice': self.sacFx(e); if (self.colossus) self.bowColossus(); break;
          case 'win': break;
          case 'bossWarn':
            Snd.play('whoosh', 0.35, 0.55);
            if (window.EchoLayers) { EchoLayers.pulseHit(); EchoLayers.setIntensity(0.75); }
            break;
          case 'bossSlam':
            Snd.play('thunk', 0.65, 0.38);
            Snd.play('gate', 0.28, 0.5);
            self.fxDust.explode(18, e.x, e.y);
            self.fxSpark.explode(10, e.x, e.y);
            if (Save.data.shake) self.cameras.main.shake(180, 0.009);
            if (window.EchoLayers) EchoLayers.setIntensity(1);
            break;
          case 'wraithBlock':
            Snd.play('thunk', 0.4, 1.35);
            self.fxSoul.explode(12, e.x, e.y);
            break;
        }
      });
    },

    stuckArrow: function (e) {
      var s = this.add.image(e.x - e.dir * 6, e.y, 'props', 6).setFlipX(e.dir < 0).setDepth(6);
      this.tweens.add({ targets: s, alpha: 0, delay: 700, duration: 500, onComplete: function () { s.destroy(); } });
    },

    deathFx: function (e) {
      Snd.play('death', 0.7);
      Snd.play('thunk', 0.35, 0.42);
      this.hitstop = 8;
      if (Save.data.shake) this.cameras.main.shake(240, 0.012);
      this.fxShard.explode(26, e.x, e.y);
      this.fxSoul.explode(20, e.x, e.y - 4);
      this.fxSpark.explode(8, e.x, e.y);
      this.pl.setTintFill(0xffffff);
      var self = this;
      this.time.delayedCall(90, function () { if (self.pl.active) { self.pl.clearTint(); self.pl.setTint(0xff9a9a); } });
      this.cameras.main.flash(160, 140, 24, 32);
      if (this.hud && this.hud.hitFlash) this.hud.hitFlash();
    },
    sacFx: function (e) {
      Snd.play('sacrifice', 0.55);
      this.fxSoul.explode(22, e.x, e.y);
      var ring = this.add.image(e.x, e.y + 15, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8ff3ff).setScale(0.2, 0.08).setDepth(22);
      this.tweens.add({ targets: ring, scaleX: 1.6, scaleY: 0.4, alpha: 0, duration: 650, onComplete: function () { ring.destroy(); } });
      if (Save.data.shake) this.cameras.main.shake(100, 0.003);
    },

    beginDeath: function () { this.hits = (this.hits || 0) + 1; this.mode = 'dying'; this.modeT = 0; this.world.p.state = 'dead'; },
    beginSacrifice: function () { this.mode = 'kneel'; this.modeT = 0; },

    // The Echo materialises at the spot the attempt ended (~0.4s), then turns to stone.
    formEcho: function () {
      var self = this, w = this.world, cause = w.endCause();
      if (cause === 'pit' || this.forming) return;
      var f = w.echoFrame(cause), es = SIM.STATES[f[2]] || 'idle', ef = heroFrame(es, f[4]);
      var x = Math.round(f[0] + P.w / 2), y = Math.round(f[1] + P.h), fl = !!f[3];
      var v = this.makeEchoView({ id: 'forming' }); this.forming = v;
      v.frozenShown = true; v.forming = true;
      v.spr.setFrame(ef).setFlipX(fl).setPosition(x, y).setTintFill(0xdffcff).setAlpha(0).setScale(0.3, 1.7);
      v.aura.setFrame(ef).setFlipX(fl).setPosition(x, y).setAlpha(0).setScale(2.2);
      v.glow.setPosition(x, y - 15).setAlpha(0);
      v.top.setPosition(x, f[1] + 0.5).setAlpha(0);
      v.rune.setPosition(x, y - 6).setAlpha(0);
      Snd.play('echo', 0.5, 1.15);
      // pillar of light + converging motes
      var col = this.add.image(x, y - 16, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8ff3ff).setScale(0.7, 2.6).setAlpha(0.95).setDepth(21);
      this.tweens.add({ targets: col, scaleX: 0.05, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: function () { col.destroy(); } });
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2 + Math.random() * 0.4, r = 26 + Math.random() * 14;
        var m = this.add.image(x + Math.cos(a) * r, y - 15 + Math.sin(a) * r * 1.2, 'pix').setBlendMode(Phaser.BlendModes.ADD).setTint(0xbffaff).setScale(2).setDepth(22);
        this.tweens.add({ targets: m, x: x, y: y - 15, scale: 0.5, duration: 300 + Math.random() * 80, ease: 'Quad.easeIn', onComplete: function (tw, t) { t[0].destroy(); } });
      }
      this.tweens.add({ targets: v.spr, scaleX: 1, scaleY: 1, alpha: 0.95, duration: 380, ease: 'Back.easeOut' });
      this.tweens.add({ targets: v.aura, scale: 1.08, alpha: 0.5, duration: 380, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: v.glow, alpha: 0.5, duration: 300 });
      this.time.delayedCall(400, function () {
        if (!v.spr.active) return;
        // petrify: the spectral light hardens into stone
        v.forming = false;
        v.spr.clearTint().setTint(ECHO_STONE); petrify(self, v.spr, 260);
        self.tweens.add({ targets: v.aura, alpha: 0.2, scale: { from: 1.35, to: 1.08 }, duration: 260 });
        v.top.setAlpha(0.9); v.rune.setAlpha(0.8);
        self.fxShard.explode(8, x, y - 14); self.fxDust.explode(10, x, y); self.fxSoul.explode(8, x, y - 16);
        Snd.play('thunk', 0.55, 0.55);
        Snd.play('whoosh', 0.2, 0.7);
        if (Save.data.shake) self.cameras.main.shake(140, 0.006);
        self.cameras.main.flash(90, 180, 240, 255);
        var ring = self.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8ff3ff).setScale(0.3, 0.1).setDepth(22);
        self.tweens.add({ targets: ring, scaleX: 1.5, scaleY: 0.35, alpha: 0, duration: 420, onComplete: function () { ring.destroy(); } });
      });
    },

    respawn: function () {
      var w = this.world, cause = w.endCause(), wasAir = w.sacAir;
      var removed = w.commitEcho(cause);
      var made = w.echoes[w.echoes.length - 1];
      if (this.forming) {
        if (made && made.cause === cause && !this.echoViews[made.id]) this.echoViews[made.id] = this.forming;
        else { var fv = this.forming; [fv.spr, fv.aura, fv.glow, fv.top, fv.rune].forEach(function (o) { o.destroy(); }); }
        this.forming = null;
      }
      w.newAttempt();
      this.mode = 'play'; this.modeT = 0; this.acc = 0;
      this.syncAll(true);
      this.spawnFx(false);
      this.cameras.main.flash(200, 60, 140, 170);
      var msg = cause === 'pit' || (made && made.gone) ? 'The abyss keeps no Echo' : (removed ? 'Your oldest Echo crumbles' : (wasAir ? 'Your Echo hangs in the air' : 'An Echo turns to stone'));
      this.hud.toast(msg);
      this.hud.refresh();
    },

    spawnFx: function (first) {
      var s = this.L.start, x = s.x + P.w / 2, y = s.y + P.h;
      this.fxSoul.explode(first ? 10 : 18, x, y - 14);
      var ring = this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(1.4, 0.3).setDepth(22).setAlpha(0.8);
      this.tweens.add({ targets: ring, scaleX: 0.2, alpha: 0, duration: 500, onComplete: function () { ring.destroy(); } });
      this.pl.setAlpha(0); this.tweens.add({ targets: this.pl, alpha: 1, duration: 260 });
      this.pl.clearTint();
      this.sq.x = 0.7; this.sq.y = 1.3;
    },

    beginWin: function () {
      if (this.dailyMode) { this.finishDaily(); return; }
      var self = this, w = this.world;
      this.mode = 'won'; this.modeT = 0;
      Snd.play('exit', 0.55);
      var ex = this.L.exit.x + 8, ey = this.L.exit.y - 8;
      this.fxGold.explode(40, ex, ey);
      this.cameras.main.flash(300, 255, 220, 150);
      this.tweens.add({ targets: this.pl, alpha: 0, scaleX: 0.4, scaleY: 1.4, duration: 420, ease: 'Quad.easeIn' });
      window.Portal && window.Portal.gameplayStop();
      var used = w.echoesUsed, stars = starsFor(this.def, used), id = this.levelIndex;
      var d = Save.data, prev = d.stars[id] || 0, best = d.best[id];
      d.stars[id] = Math.max(prev, stars);
      d.best[id] = { echoes: best ? Math.min(best.echoes, used) : used, frames: best ? Math.min(best.frames, w.totalFrames) : w.totalFrames };
      d.unlocked = Math.max(d.unlocked, Math.min(LEVELS.length, id + 2));
      Save.save();
      if (stars === 3) window.Portal && window.Portal.happytime();
      var payload = { stars: stars, used: used, par: self.def.par, frames: w.totalFrames, newBest: stars > prev, score: campaignScore(), runMs: Math.round(w.totalFrames * 1000 / 60), unlocks: takeUnlocks() };
      var reveal = function () { if (self.hud) self.hud.showComplete(payload); };
      if (window.BoardApi) BoardApi.submit(payload.score, payload.runMs);
      if (window.Portal && Portal.hasAds()) Portal.interstitial('chamber-clear').then(reveal, reveal);
      else this.time.delayedCall(700, reveal);
    },
    finishDaily: function () {
      var self = this, w = this.world;
      this.mode = 'won'; this.modeT = 0;
      Snd.play('exit', 0.55);
      var ex = this.L.exit.x + 8, ey = this.L.exit.y - 8;
      this.fxGold.explode(40, ex, ey);
      this.cameras.main.flash(300, 255, 220, 150);
      this.tweens.add({ targets: this.pl, alpha: 0, scaleX: 0.4, scaleY: 1.4, duration: 420, ease: 'Quad.easeIn' });
      window.Portal && window.Portal.gameplayStop();
      var parts = EchoDaily.starsForRun(w.totalFrames, this.hits || 0, this.def.parFrames || 900);
      var score = EchoDaily.scoreRun(parts.stars, w.totalFrames);
      var practice = !!this.practice;
      EchoDaily.recordClear(this.dailyDate, { stars: parts.stars, frames: w.totalFrames, score: score, practice: practice });
      var unlocks = takeUnlocks();
      if (parts.stars === 3) window.Portal && window.Portal.happytime();
      var payload = {
        daily: true, stars: parts.stars, parts: parts, used: w.echoesUsed, par: this.def.par,
        parFrames: this.def.parFrames, frames: w.totalFrames, score: score, practice: practice,
        date: this.dailyDate, number: this.def.dailyNumber, unlocks: unlocks, hintUsed: !!this.hintUsed,
        runMs: Math.round(w.totalFrames * 1000 / 60)
      };
      var reveal = function () { if (self.hud) self.hud.showComplete(payload); };
      if (!practice && window.BoardApi) BoardApi.submitDay(score, payload.runMs, this.dailyDate);
      else if (window.BoardApi) BoardApi.last = Promise.resolve({ practice: true });
      if (window.Portal && Portal.hasAds()) Portal.interstitial('chamber-clear').then(reveal, reveal);
      else this.time.delayedCall(700, reveal);
    },

    restartChamber: function () {
      if (this._leaving) return; this._leaving = true;
      var self = this;
      Snd.play('whoosh', 0.4);
      var data = { level: this.levelIndex, bonusSlots: this.bonusSlots, instant: true };
      if (this.dailyMode) {
        data.daily = true;
        data.date = this.dailyDate;
        data.practice = !!this.practice;
        data.keepScored = !this.practice;
      }
      this.cameras.main.fadeOut(220, 5, 3, 10);
      this.cameras.main.once('camerafadeoutcomplete', function () { self.scene.restart(data); });
    },
    releaseLast: function () {
      if (this.mode !== 'play' || !this.world.echoes.length) return;
      var e = this.world.echoes[this.world.echoes.length - 1], v = this.echoViews[e.id];
      if (v) this.fxSoul.explode(14, e.x + 6, e.y + 15);
      this.world.releaseLastEcho(); this.world.newAttempt(); this.acc = 0;
      this.syncAll(true); this.spawnFx(false); Snd.play('whoosh', 0.4);
      this.hud.toast('Echo released'); this.hud.refresh();
    },
    addSlot: function () { this.bonusSlots++; this.world.maxEchoes++; this.hud.refresh(); this.hud.toast('One more Echo may linger'); },
    goTo: function (key, data) { this.scene.stop('Hud'); fadeTo(this, key, data); },

    syncAll: function (reset) {
      var self = this, w = this.world, live = {};
      w.echoes.forEach(function (e) { live[e.id] = true; if (!self.echoViews[e.id]) self.echoViews[e.id] = self.makeEchoView(e); });
      Object.keys(this.echoViews).forEach(function (id) {
        if (!live[id]) { var v = self.echoViews[id]; [v.spr, v.aura, v.glow, v.top, v.rune].forEach(function (o) { o.destroy(); }); delete self.echoViews[id]; }
      });
      this.arrowViews.forEach(function (a) { a.setVisible(false); });
      if (reset) { this.look = 0; }
    },
    makeEchoView: function (e) {
      var trail = this.wear && this.wear.trailTint;
      var v = {
        glow: this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(trail || 0x3fb8d8).setAlpha(0.3).setScale(0.9, 1.1).setDepth(19),
        rune: this.add.image(0, 0, 'props', 10).setDepth(19.5).setAlpha(0).setScale(0.8),
        aura: this.add.sprite(0, 0, 'hero', 0).setOrigin(0.5, 60 / 64).setTintFill(trail || 0x8ff3ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.22).setScale(1.08).setDepth(20),
        spr: this.add.sprite(0, 0, 'hero', 0).setOrigin(0.5, 60 / 64).setTint(0x7fdcff).setAlpha(0.6).setDepth(20.5),
        top: this.add.image(0, 0, 'pix').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8ff3ff).setDisplaySize(P.echoTopW - 4, 1).setAlpha(0).setDepth(20.6),
        frozenShown: false
      };
      return v;
    },

    render: function (delta) {
      var self = this, w = this.world, p = w.p, t = this.time.now;
      // player
      var st = this.mode === 'dying' ? 'dead' : (this.mode === 'kneel' && !w.sacAir ? 'kneel' : p.state);
      var animArg = (st === 'dead' || st === 'kneel') ? this.modeT : p.animT;
      var fr = this.landT > 0 ? (this.landT > 4 ? 16 : 4) : heroFrame(st, animArg);
      if (this.landT > 0) this.landT--;
      this.pl.setFrame(fr).setFlipX(p.flip);
      var breathe = (st === 'idle' && this.landT === 0) ? 1 + Math.sin(t / 320) * 0.018 : 1;
      var lean = st === 'rise' ? -0.08 : st === 'fall' ? 0.1 : 0;
      this.pl.setAngle((p.flip ? -1 : 1) * lean * 40);
      this.sq.x += (1 - this.sq.x) * 0.2; this.sq.y += (1 - this.sq.y) * 0.2;
      if (this.mode !== 'won') this.pl.setScale(this.sq.x, this.sq.y * breathe);
      if (this.cape && UI.quality > 0) {
        var shoulder = p.flip ? 5 : -5;
        stepCape(this.cape, this.pl.x + shoulder, this.pl.y - 16, (p.flip ? 0.35 : -0.35) * (0.4 + Math.abs(p.vx)), 4.2);
        var capeColor = (this.wear && this.wear.cape) || (this.theme === 'forge' ? 0x8a2018 : this.theme === 'well' ? 0x204038 : 0x6a1020);
        drawCape(this.cape, capeColor, 2.4);
      } else if (this.cape) this.cape.g.clear();
      if (this.reflect && UI.quality > 0) {
        this.reflect.setVisible(true).setFrame(fr).setFlipX(p.flip).setPosition(this.pl.x + Math.sin(t / 180) * 1.5, this.pl.y + 22).setScale(this.sq.x, this.sq.y * 0.45).setAlpha(0.18);
      } else if (this.reflect) this.reflect.setVisible(false);
      this.pl.setPosition(Math.round(p.x + P.w / 2), Math.round(p.y + P.h));
      if (this.mode === 'dying' && this.modeT > 20) this.pl.setAlpha(Math.max(0, 1 - (this.modeT - 20) / 25));
      if (this.mode === 'kneel') { this.pl.setTint(Phaser.Display.Color.GetColor(255 - this.modeT * 4, 255, 255)); this.pl.setAlpha(Math.max(0.2, 1 - this.modeT / 40)); }
      else if (this.mode === 'play') { if (this.wear && this.wear.tint) this.pl.setTint(this.wear.tint); else this.pl.clearTint(); }
      if (this.crestG) {
        this.crestG.setVisible(this.mode === 'play' || this.mode === 'intro');
        drawCrest(this.crestG, this.pl.x + (p.flip ? 8 : -8), this.pl.y - 40, 11);
      }
      this.plGlow.setPosition(this.pl.x, this.pl.y - 16).setAlpha(this.mode === 'play' ? 0.16 : 0);
      // camera look-ahead
      var want = p.flip ? -26 : 26; if (Math.abs(p.vx) < 0.3) want *= 0.5;
      this.look += (want - this.look) * 0.04;
      this.camT.setPosition(p.x + P.w / 2 + this.look, p.y + P.h / 2 - 12);
      // echoes
      w.echoes.forEach(function (e) {
        var v = self.echoViews[e.id]; if (!v) return;
        var f = e.rec[e.idx], es = SIM.STATES[f[2]] || 'idle', ef = heroFrame(es, f[4]);
        var x = Math.round(e.x + P.w / 2), y = Math.round(e.y + P.h);
        var fl = !!f[3];
        v.spr.setFrame(ef).setFlipX(fl).setPosition(x, y);
        v.aura.setFrame(ef).setFlipX(fl).setPosition(x, y);
        v.glow.setPosition(x, y - 15);
        v.top.setPosition(x, e.y + 0.5);
        v.rune.setPosition(x, y - 6);
        var vis = !e.gone;
        [v.spr, v.aura, v.glow, v.top, v.rune].forEach(function (o) { o.setVisible(vis); });
        if (!vis) return;
        if (e.frozen) {
          if (!v.frozenShown) {
            v.frozenShown = true;
            v.spr.setTint(ECHO_STONE); petrify(self, v.spr, 0); self.fxSoul.explode(10, x, y - 15);
            v.top.setAlpha(0.9); v.rune.setAlpha(0.8);
            self.tweens.add({ targets: v.aura, scale: { from: 1.5, to: 1.08 }, alpha: { from: 0.6, to: 0.28 }, duration: 380 });
          }
          var pulse = 0.5 + 0.5 * Math.sin(t / 420 + e.id);
          if (v.forming) return;
          if (!v.forming) { v.spr.setAlpha(0.9 + pulse * 0.06); v.glow.setAlpha(0.22 + pulse * 0.12); } v.top.setAlpha(0.55 + pulse * 0.35); v.rune.setAlpha(0.5 + pulse * 0.4);
        } else {
          if (v.frozenShown) { v.frozenShown = false; v.spr.setTint(0x7fdcff); v.top.setAlpha(0); v.rune.setAlpha(0); }
          v.spr.setAlpha(0.5 + 0.08 * Math.sin(t / 60 + e.id * 3));
          v.top.setAlpha(0.35);
          if (UI.quality !== 0 && Math.random() < 0.05) self.fxWisp.emitParticleAt(x + (Math.random() * 10 - 5), y - Math.random() * 28);
        }
      });
      // plates
      this.plateViews.forEach(function (pv) { pv.s.setFrame(pv.p.pressed ? 2 : 1); pv.gl.setAlpha(pv.p.pressed ? 0.55 + 0.15 * Math.sin(t / 150) : 0); });
      // gates
      this.gateViews.forEach(function (gv) {
        gv.c.y = gv.g.y - gv.g.open * (gv.g.h - 2);
        var wantOpen = gv.g.open > 0.5;
        gv.rune.setAlpha(wantOpen ? 0.9 : 0.35);
      });
      // movers
      this.moverViews.forEach(function (mv) { mv.c.setPosition(Math.round(mv.m.x), Math.round(mv.m.y)); });
      // arrows
      w.arrows.forEach(function (a, i) {
        var s = self.arrowViews[i];
        if (!s) { s = self.add.image(0, 0, 'props', 6).setDepth(30); self.arrowViews.push(s); }
        s.setVisible(true).setFlipX(a.dir < 0).setPosition(Math.round(a.x + a.w / 2), Math.round(a.y + 2));
      });
      for (var i = w.arrows.length; i < this.arrowViews.length; i++) this.arrowViews[i].setVisible(false);
      // parallax drift
      var cam = this.cameras.main;
      this.bg.drift.forEach(function (d) { d.o.tilePositionX = cam.scrollX * d.par + t * d.sp * 0.01; });
      if (this.exitLight) this.exitLight.setAlpha(0.45 + 0.15 * Math.sin(t / 300));
      if (this.colossus) this.colossus.y = (this.L.ph - 16) + Math.sin(t / 500) * 1.5;
      if (this.crucible) this.crucible.setAlpha(0.3 + 0.2 * Math.sin(t / 180)).setScale(0.7 + 0.12 * Math.sin(t / 220));
      if (this.crown) {
        var ex = this.L.exit.x + 8, ey = this.L.exit.y - 24;
        this.crown.forEach(function (s, i) {
          var a = t / 700 + i * 2.1;
          s.setPosition(ex + Math.cos(a) * 22, ey + Math.sin(a) * 10);
        });
      }
      if (this._atmo && this._atmo.front) {
        var showFront = UI.quality > 0;
        this._atmo.front.forEach(function (o) { o.setVisible(showFront); });
      }
      // motion ghosts
      if (UI.quality > 0 && this.mode === 'play' && (Math.abs(p.vx) > 0.5 || !p.grounded)) {
        if (((this.trailN = (this.trailN || 0) + 1) % 3) === 0) {
          this.trails.push({ x: this.pl.x, y: this.pl.y, f: this.pl.frame.name, flip: !!p.flip });
          if (this.trails.length > 4) this.trails.shift();
        }
      } else if (this.trails.length) this.trails.shift();
      for (var gi = 0; gi < this.trailSpr.length; gi++) {
        var tr = this.trails[gi], spr = this.trailSpr[gi];
        if (!tr) { spr.setAlpha(0); continue; }
        var trailOn = this.wear && this.wear.trailTint;
        spr.setPosition(tr.x, tr.y).setFrame(tr.f).setFlipX(tr.flip).setAlpha(trailOn ? (0.22 + gi * 0.1) : (0.06 + gi * 0.035)).setScale(this.sq.x * 0.98, this.sq.y).setTint(trailOn || 0x9ae8ff);
      }
      if (this._bossSpr && this.world.boss) {
        var boss = this.world.boss, hot = false;
        this._bossSpr.y = 72 + Math.sin(t / 280) * 5;
        boss.zones.forEach(function (z, i) {
          var g = self._bossZones[i]; g.clear();
          if (z.state !== 'idle') hot = true;
          drawBell(g, z, z.state, t);
        });
        this._bossSpr.setAlpha(hot ? 1 : 0.72).setTint(hot ? 0xfff0d0 : 0xd8fff4);
      }
      if (this._wraithSpr && this.world.wraith) {
        var wr = this.world.wraith;
        this._wraithSpr.setPosition(wr.x + wr.w / 2, wr.y + 2).setFlipX(wr.dir < 0).setAlpha(wr.stun > 0 ? 0.4 : 0.92);
      }
      if (window.EchoPresent) EchoPresent.pushLights(this);
      if (window.EchoLayers && this.world && this.world.boss) {
        var hot = this.world.boss.zones.some(function (z) { return z.state === 'warn' || z.state === 'live'; });
        EchoLayers.setIntensity(hot ? (this.world.boss.zones.some(function (z) { return z.state === 'live'; }) ? 1 : 0.65) : 0.15);
      }
    }
  });

  // ---------------- icons ----------------
  function icon(g, kind, s, col) {
    g.fillStyle(col || 0xe9dcff, 1); g.lineStyle(3, col || 0xe9dcff, 1);
    switch (kind) {
      case 'pause': g.fillRect(-s * 0.35, -s * 0.45, s * 0.25, s * 0.9); g.fillRect(s * 0.1, -s * 0.45, s * 0.25, s * 0.9); break;
      case 'restart': g.beginPath(); g.arc(0, 0, s * 0.42, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(250), false); g.strokePath();
        g.fillTriangle(s * 0.12, -s * 0.62, s * 0.42, -s * 0.36, s * 0.08, -s * 0.2); break;
      case 'hint': g.lineStyle(s * 0.16, col || 0xe9dcff, 1); g.beginPath(); g.arc(0, -s * 0.16, s * 0.24, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(80), false); g.strokePath();
        g.fillRect(-s * 0.08, s * 0.02, s * 0.16, s * 0.18); g.fillRect(-s * 0.08, s * 0.3, s * 0.16, s * 0.15); break;
      case 'left': g.fillTriangle(-s * 0.4, 0, s * 0.25, -s * 0.42, s * 0.25, s * 0.42); break;
      case 'right': g.fillTriangle(s * 0.4, 0, -s * 0.25, -s * 0.42, -s * 0.25, s * 0.42); break;
      case 'jump': g.fillTriangle(0, -s * 0.45, -s * 0.42, s * 0.2, s * 0.42, s * 0.2); g.fillRect(-s * 0.15, s * 0.15, s * 0.3, s * 0.28); break;
      case 'sac': // skull-ish rune
        g.fillCircle(0, -s * 0.08, s * 0.36); g.fillRect(-s * 0.22, s * 0.15, s * 0.44, s * 0.24);
        g.fillStyle(0x0e0a1a, 1).fillCircle(-s * 0.14, -s * 0.06, s * 0.1).fillCircle(s * 0.14, -s * 0.06, s * 0.1).fillRect(-s * 0.04, s * 0.18, s * 0.08, s * 0.2); break;
      case 'sound':
        g.fillTriangle(-s * 0.42, -s * 0.12, -s * 0.42, s * 0.12, s * 0.02, s * 0.38);
        g.fillTriangle(-s * 0.42, -s * 0.12, s * 0.02, -s * 0.38, -s * 0.42, s * 0.12);
        g.fillRect(-s * 0.46, -s * 0.12, s * 0.16, s * 0.24);
        g.lineStyle(2, col || 0xe9dcff, 1);
        g.beginPath(); g.arc(s * 0.02, 0, s * 0.22, -1, 1, false); g.strokePath();
        g.beginPath(); g.arc(s * 0.02, 0, s * 0.38, -0.9, 0.9, false); g.strokePath(); break;
      case 'mute':
        g.fillTriangle(-s * 0.42, -s * 0.12, -s * 0.42, s * 0.12, s * 0.02, s * 0.38);
        g.fillTriangle(-s * 0.42, -s * 0.12, s * 0.02, -s * 0.38, -s * 0.42, s * 0.12);
        g.fillRect(-s * 0.46, -s * 0.12, s * 0.16, s * 0.24);
        g.lineStyle(3, 0xff8a8a, 1);
        g.lineBetween(-s * 0.05, -s * 0.32, s * 0.4, s * 0.32);
        g.lineBetween(s * 0.4, -s * 0.32, -s * 0.05, s * 0.32); break;
    }
  }
  function iconButton(scene, x, y, r, kind, cb) {
    var c = scene.add.container(x, y), g = scene.add.graphics();
    g.fillStyle(0x000000, 0.35).fillCircle(2, 3, r); g.fillStyle(0x1a1230, 0.85).fillCircle(0, 0, r); g.lineStyle(2, 0xb07a2a, 1).strokeCircle(0, 0, r);
    var ig = scene.add.graphics(); icon(ig, kind, r * 0.9);
    c.add([g, ig]); c.setSize(r * 2, r * 2); c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', function () { scene.tweens.add({ targets: c, scale: 0.9, duration: 60, yoyo: true }); });
    c.on('pointerup', function () { Snd.play('uiselect', 0.4); cb(); });
    return c;
  }
  function isTouch() { return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window; }

  // ---------------- HUD ----------------
  var Hud = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Hud() { Phaser.Scene.call(this, { key: 'Hud' }); },
    init: function (data) { this.gs = data.gs; this.overlay = null; this.hintRevealed = false; },
    create: function () {
      var self = this, gs = this.gs, def = gs.def;
      this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.85);
      // chamber label
      var wing = WINGS[def.wing];
      var wingLine = def.daily
        ? ((gs.practice ? 'PRACTICE  ·  NOT SCORED  ·  ' : 'SCORED  ·  ') + def.name.toUpperCase())
        : (ROMAN[def.wing] + ' \u00b7 ' + wing.name.toUpperCase());
      var nameLine = def.daily ? ('Daily #' + def.dailyNumber) : ((gs.levelIndex + 1) + '. ' + def.name);
      this.lblWing = this.add.text(22, 14, wingLine, { fontFamily: 'DotGothic', fontSize: '13px', color: def.daily && gs.practice ? '#ffb4a8' : DIM }).setShadow(2, 2, '#000', 0, true, true);
      this.lblName = this.add.text(20, 28, nameLine, { fontFamily: 'Jacquard', fontSize: (UI.portrait ? 28 : 34) + 'px', color: GOLD }).setShadow(2, 3, '#2a0a10', 0, true, true);
      this.slots = this.add.graphics();
      this.lblUsed = this.add.text(22, 98, '', { fontFamily: 'DotGothic', fontSize: '14px', color: PALE }).setShadow(2, 2, '#000', 0, true, true);
      // buttons
      var br = UI.portrait ? 22 : 24, by = 40;
      this.btnPause = iconButton(this, VW - br - 8, by, br, 'pause', function () { self.togglePause(true); });
      this.btnMute = iconButton(this, VW - (br + 8) * 2 - 4, by, br, Save.data.muted ? 'mute' : 'sound', function () { Snd.toggleMute(); self.syncMute(); });
      this.btnRestart = iconButton(this, VW - (br + 8) * 3 - 8, by, br, 'restart', function () { gs.restartChamber(); });
      this.btnHint = iconButton(this, VW - (br + 8) * 4 - 12, by, br, 'hint', function () { self.showHint(); });
      this.flashR = this.add.rectangle(0, 0, VW, VH, 0xff3040, 0).setOrigin(0).setDepth(9);
      // toast
      this.toastT = txt(this, VW / 2, UI.portrait ? 150 : 96, '', 20, CYAN).setAlpha(0);
      // touch controls
      this.touchUI = null;
      if (UI.touch || isTouch()) this.buildTouch();
      this.input.on('pointerdown', function (p) { if (p.wasTouch && !self.touchUI) self.buildTouch(); });
      this.refresh();
      this.banner();
      this.keysH = this.input.keyboard.addKeys('ENTER,SPACE,N,R');
    },
    syncMute: function () {
      if (!this.btnMute) return;
      var ig = this.btnMute.list && this.btnMute.list[1];
      if (!ig) return;
      ig.clear(); icon(ig, Save.data.muted ? 'mute' : 'sound', 22 * 0.9);
    },
    hitFlash: function () {
      var r = this.flashR; if (!r) return;
      r.setFillStyle(0xff3040, 0.45);
      this.tweens.add({ targets: r, alpha: 0, duration: 280, onComplete: function () { r.setAlpha(0); } });
    },
    revealTips: function () {
      var tips = this.gs.tipTexts || [];
      tips.forEach(function (t) { if (t.active) t.setAlpha(0.85); });
    },
    banner: function () {
      var self = this, gs = this.gs, def = gs.def;
      var top = UI.portrait ? 188 : 118;
      var c = this.add.container(VW / 2, top).setAlpha(0).setDepth(7);
      var barW = Math.min(VW - 48, 640);
      var a = txt(this, 0, -28, def.daily
        ? ('DAILY #' + def.dailyNumber + '  ·  ' + String(def.theme || 'nave').toUpperCase() + (gs.practice ? '  ·  PRACTICE' : '  ·  SCORED'))
        : ('CHAMBER ' + (gs.levelIndex + 1)), 16, def.daily && gs.practice ? '#ffb4a8' : DIM);
      var b = txt(this, 0, 8, def.name, UI.portrait ? 48 : 58, GOLD, 'Jacquard');
      var line = this.add.graphics(); line.fillStyle(0xd89a3a, 0.8).fillRect(-barW / 2 + 40, 42, barW - 80, 2); line.fillStyle(0xffd27a, 1).fillRect(-4, 39, 8, 8);
      var items = [a, b, line];
      var firstCoach = gs.levelIndex === 0 && !Save.data.seenCoach;
      var sub = def.daily ? (def.flavour || '') : ((!firstCoach && def.intro) ? def.intro : (def.boss ? def.boss.title : (def.setpiece ? def.setpiece.name : '')));
      if (sub) {
        var st = txt(this, 0, 68, sub, 15, PALE);
        st.setWordWrapWidth(Math.min(560, VW - 80));
        items.push(st);
      }
      c.add(items);
      var hold = sub ? 2200 : 1100;
      this.tweens.add({ targets: c, alpha: 1, y: top - 8, duration: 420, ease: 'Quad.easeOut', hold: hold, yoyo: true, onComplete: function () {
        c.destroy();
        if (firstCoach) {
          var waitPlay = function () { if (!self.scene || !self.sys) return; if (gs.mode === 'play') self.beginCoach(); else self.time.delayedCall(100, waitPlay); };
          waitPlay();
        } else self.revealTips();
      } });
    },
    beginCoach: function () {
      if (this.coach || Save.data.seenCoach) return;
      var self = this;
      this.coachStep = 0;
      var y = UI.portrait ? 210 : 132;
      var c = this.coach = this.add.container(VW / 2, y).setDepth(8);
      this.coachBg = this.add.graphics();
      this.coachTxt = txt(this, 0, -14, '', 16, PALE);
      this.coachTxt.setWordWrapWidth(Math.min(460, VW - 90));
      var skip = button(this, 0, 42, 110, 30, 'Skip', function () { self.endCoach(); }, { size: 14 });
      c.add([this.coachBg, this.coachTxt, skip]);
      this.coachLine();
    },
    coachLine: function () {
      var lines = [
        'Move right.\nArrows, A and D, or the pads below.',
        'Jump with Space, or the up pad.\nHold it to reach higher.',
        'The way out is the gold arch.\nKeep moving right.',
        'That ledge is too high to jump.\nPress X, or the skull, to Sacrifice.\nYou turn to stone where you fall, and you can climb it.',
        'Your Echo is solid. Jump onto it.'
      ];
      this.coachTxt.setText(lines[this.coachStep] || '');
      var w = Math.min(500, VW - 40), h = this.coachStep === 3 ? 128 : 108;
      this.coachBg.clear();
      this.coachBg.fillStyle(0x100a1c, 0.9).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 10);
      this.coachBg.lineStyle(2, 0xd89a3a, 1).strokeRoundedRect(-w / 2, -h / 2 + 4, w, h, 10);
    },
    endCoach: function () {
      Save.data.seenCoach = true; Save.data.seenHow = true; Save.save();
      if (this.coach) { this.coach.destroy(); this.coach = null; }
      this.revealTips();
    },
    tickCoach: function () {
      if (!this.coach || this.gs.mode !== 'play') return;
      var p = this.gs.world.p, w = this.gs.world, step = this.coachStep;
      if (step === 0 && (p.x > 78 || Math.abs(p.vx) > 0.35)) step = 1;
      else if (step === 1 && (p.state === 'rise' || p.state === 'apex')) step = 2;
      else if (step === 2 && p.x > 300) step = 3;
      else if (step === 3 && w.echoesUsed > 0) step = 4;
      else if (step === 4 && p.y < 175) { this.endCoach(); return; }
      if (step !== this.coachStep) { this.coachStep = step; this.coachLine(); Snd.play('uiselect', 0.35); }
    },
    refresh: function () {
      var w = this.gs.world, g = this.slots, max = w.maxEchoes, act = w.echoes.length;
      g.clear();
      for (var i = 0; i < max; i++) {
        var x = 32 + i * 26, y = 84;
        g.fillStyle(0x000000, 0.4).fillCircle(x + 1, y + 2, 9);
        g.fillStyle(i < act ? 0x3fb8d8 : 0x1a1230, 1).fillCircle(x, y, 9);
        g.lineStyle(2, i < act ? 0x8ff3ff : 0x5a4a7a, 1).strokeCircle(x, y, 9);
        if (i < act) g.fillStyle(0xe6fbff, 1).fillCircle(x - 2, y - 2, 3);
      }
      this.lblUsed.setText(this.gs.dailyMode
        ? ('Echoes ' + w.echoesUsed + '   \u00b7   Swift under ' + fmtTime(this.gs.def.parFrames || 0))
        : ('Echoes used ' + w.echoesUsed + '   \u00b7   Par ' + this.gs.def.par));
    },
    toast: function (s) {
      var t = this.toastT; t.setText(s); this.tweens.killTweensOf(t); t.setAlpha(0).setY(104);
      this.tweens.add({ targets: t, alpha: 1, y: 96, duration: 200, hold: 1100, yoyo: true });
    },
    buildTouch: function () {
      var self = this, c = this.touchUI = this.add.container(0, 0).setDepth(6);
      var band = UI.portrait ? UI.control : 0;
      var baseY = UI.portrait ? (VH - Math.round(band * 0.48)) : (VH - 78);
      var gap = 12, margin = UI.portrait ? 16 : 20;
      var r = Math.floor((VW - margin * 2 - gap * 3) / 8);
      r = Math.max(34, Math.min(UI.portrait ? 58 : 50, r));
      var leftX = margin + r;
      var defs = [
        { k: 'left', x: leftX, y: baseY, r: r },
        { k: 'right', x: leftX + r * 2 + gap, y: baseY, r: r },
        { k: 'sac', x: VW - margin - r * 3 - gap, y: baseY, r: r },
        { k: 'jump', x: VW - margin - r, y: baseY, r: r }
      ];
      this.tbtn = defs.map(function (d) {
        var g = self.add.graphics(), ig = self.add.graphics();
        icon(ig, d.k, d.r * 0.7, d.k === 'sac' ? 0x8ff3ff : 0xe9dcff); ig.setPosition(d.x, d.y);
        c.add([g, ig]); d.g = g; d.on = false; return d;
      });
      this.drawTouch();
    },
    drawTouch: function () {
      if (!this.tbtn) return;
      this.tbtn.forEach(function (d) {
        var a = d.on ? 0.82 : (UI.portrait ? 0.55 : 0.34);
      d.g.clear(); d.g.fillStyle(d.on ? 0x3a2560 : 0x150f24, a).fillCircle(d.x, d.y, d.r);
      d.g.lineStyle(3, d.k === 'sac' ? 0x3fb8d8 : 0xd89a3a, d.on ? 1 : 0.75).strokeCircle(d.x, d.y, d.r);
      });
    },
    update: function () {
      var gs = this.gs;
      if (this.tbtn) {
        var st = { left: false, right: false, jump: false, sac: false }, ptrs = this.input.manager.pointers, changed = false, self = this;
        if (!this.overlay) ptrs.forEach(function (p) {
          if (!p.isDown) return;
          var pad = UI.portrait ? 28 : 16;
          self.tbtn.forEach(function (d) { var dx = p.x - d.x, dy = p.y - d.y; if (dx * dx + dy * dy < (d.r + pad) * (d.r + pad)) st[d.k] = true; });
          // In the portrait thumb band, the gaps between pads still count.
          if (UI.portrait && p.y > VH - UI.control) {
            if (p.x < VW * 0.42) { if (p.x < self.tbtn[0].x + self.tbtn[0].r) st.left = true; else st.right = true; }
          }
        });
        this.tbtn.forEach(function (d) { if (d.on !== st[d.k]) { d.on = st[d.k]; changed = true; } });
        if (changed) this.drawTouch();
        gs.touch = st;
      }
      this.tickCoach();
      if (this.overlay && this.overlay.kind === 'complete') {
        if (Phaser.Input.Keyboard.JustDown(this.keysH.R)) this.overlay.doRetry && this.overlay.doRetry();
        else if (Phaser.Input.Keyboard.JustDown(this.keysH.ENTER) || Phaser.Input.Keyboard.JustDown(this.keysH.N)) this.overlay.goNext && this.overlay.goNext();
      }
    },
    closeOverlay: function () { if (this.overlay) { this.overlay.destroy(); this.overlay = null; } },
    dim: function (kind) {
      this.closeOverlay();
      var c = this.add.container(0, 0).setDepth(10); c.kind = kind;
      var r = this.add.rectangle(0, 0, VW, VH, 0x05030a, 0.72).setOrigin(0).setInteractive();
      c.add(r); this.overlay = c; return c;
    },
    togglePause: function (on) {
      var self = this, gs = this.gs;
      if (gs.mode === 'won') return;
      if (!on) { this.closeOverlay(); gs.paused = false; return; }
      gs.paused = true;
      var c = this.dim('pause');
      var ph = Math.min(500, VH - 24);
      c.add(panel(this, VW / 2, VH / 2, Math.min(440, VW - 28), ph));
      c.add(txt(this, VW / 2, VH / 2 - ph / 2 + 42, 'Paused', 48, GOLD, 'Jacquard'));
      c.add(volumeSlider(this, VW / 2, VH / 2 - ph / 2 + 96, Math.min(300, VW - 120)));
      var y = VH / 2 - ph / 2 + 132, items = [
        ['Resume', function () { self.togglePause(false); }],
        ['Restart chamber  (R)', function () { self.togglePause(false); gs.restartChamber(); }],
        ['Release last Echo  (U)', function () { self.togglePause(false); gs.releaseLast(); }],
        [(window.Portal && window.Portal.hasAds() ? '\u25b6 ' : '') + '+1 Echo slot', function () { self.reward(function () { self.togglePause(false); gs.addSlot(); }); }],
        ['Settings', function () { openSettings(self, function () { self.togglePause(true); }); }],
        ['Chambers', function () { gs.paused = false; gs.goTo('Select'); }],
        ['Main menu', function () { gs.paused = false; gs.goTo('Title'); }]
      ];
      var gap = Math.min(46, (ph - 160) / items.length);
      items.forEach(function (it, i) { c.add(button(self, VW / 2, y + i * gap, Math.min(320, VW - 80), Math.min(40, gap - 6), it[0], it[1], { size: 17 })); });
    },
    reward: function (grant) {
      var self = this;
      if (!window.Portal) { grant(); return; }
      window.Portal.rewarded(function (ok) { if (ok) grant(); else self.toast('No reward this time'); });
    },
    showHint: function () {
      var self = this, gs = this.gs;
      if (gs.mode === 'won') return;
      gs.paused = true;
      var c = this.dim('hint');
      c.add(panel(this, VW / 2, VH / 2, 560, 300));
      c.add(txt(this, VW / 2, VH / 2 - 104, 'The Oracle', 46, GOLD, 'Jacquard'));
      if (this.hintRevealed) {
        var t = txt(this, VW / 2, VH / 2 - 10, gs.def.hint, 18, PALE); t.setWordWrapWidth(470); c.add(t);
        c.add(button(this, VW / 2, VH / 2 + 104, 200, 42, 'Back to it', function () { self.closeOverlay(); gs.paused = false; }));
      } else {
        c.add(txt(this, VW / 2, VH / 2 - 30, 'Stuck in this chamber?\nThe Oracle can show you the way.', 18, PALE));
        var ads = window.Portal && window.Portal.hasAds();
        c.add(button(this, VW / 2 - 110, VH / 2 + 84, 200, 42, ads ? '\u25b6 Reveal hint' : 'Reveal hint', function () {
          self.reward(function () {
            self.hintRevealed = true;
            if (gs.dailyMode && !gs.practice) gs.hintUsed = true;
            self.showHint();
          });
        }));
        c.add(button(this, VW / 2 + 110, VH / 2 + 84, 200, 42, 'Not yet', function () { self.closeOverlay(); gs.paused = false; }));
      }
    },
    showComplete: function (r) {
      if (this.gs.dailyMode) return this.showDailyResult(r);
      var self = this, gs = this.gs, i = gs.levelIndex, last = i >= LEVELS.length - 1;
      var c = this.dim('complete');
      var pnl = panel(this, VW / 2, VH / 2, Math.min(560, VW - 24), Math.min(460, VH - 24)); c.add(pnl);
      c.add(txt(this, VW / 2, VH / 2 - 140, last ? 'The Crown is Yours' : 'Chamber Cleared', 54, GOLD, 'Jacquard'));
      c.add(txt(this, VW / 2, VH / 2 - 96, gs.def.name, 18, DIM));
      var sg = this.add.graphics(); c.add(sg);
      for (var s = 0; s < 3; s++) starShape(sg, VW / 2 + (s - 1) * 84, VH / 2 - 30, 30, false);
      for (var s2 = 0; s2 < r.stars; s2++) (function (k) {
        self.time.delayedCall(350 + k * 260, function () {
          var g = self.add.graphics(); starShape(g, 0, 0, 30, true); g.setPosition(VW / 2 + (k - 1) * 84, VH / 2 - 30).setScale(2).setAlpha(0);
          c.add(g); self.tweens.add({ targets: g, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
          Snd.play('star', 0.5, 1 + k * 0.12);
        });
      })(s2);
      if (r.stars === 3) this.time.delayedCall(350 + 3 * 260, function () { Snd.play('fanfare', 0.35); });
      var gained = chamberScore(r.stars, r.used, r.frames, r.par);
      var total = campaignScore();
      c.add(txt(this, VW / 2, VH / 2 + 22, 'SCORE  ' + gained, 28, GOLD, 'Jacquard'));
      c.add(txt(this, VW / 2, VH / 2 + 50, 'Echoes  ' + r.used + '   \u00b7   Par  ' + r.par + '   \u00b7   Time  ' + fmtTime(r.frames) + '   \u00b7   Citadel  ' + total, 15, PALE));
      var flavor = r.stars < 3 ? 'Finish at par for three stars.' : (r.newBest ? 'Flawless. The curse trembles.' : 'Flawless.');
      if (r.unlocks && r.unlocks.length) flavor = 'Unlocked: ' + r.unlocks.map(function (u) { return u.name; }).join(' · ');
      var flavorT = txt(this, VW / 2, VH / 2 + 74, flavor, 14, (r.unlocks && r.unlocks.length) || r.stars === 3 ? CYAN : DIM);
      flavorT.setWordWrapWidth(Math.min(480, VW - 80));
      c.add(flavorT);
      var y = VH / 2 + 124;
      c.goNext = function () { if (last) gs.goTo('Title', { credits: true }); else gs.goTo('Game', { level: i + 1 }); };
      c.doRetry = function () { gs.goTo('Game', { level: i, instant: true }); };
      c.add(button(this, VW / 2, y - 52, Math.min(360, VW - 80), 52, 'RETRY', c.doRetry, { size: 26, color: GOLD }));
      c.add(button(this, VW / 2 - 118, y + 14, 140, 38, 'Chambers', function () { gs.goTo('Select'); }, { size: 16 }));
      c.add(button(this, VW / 2 + 118, y + 14, 140, 38, last ? 'Epilogue' : 'Next', c.goNext, { size: 16 }));
      var note = txt(this, VW / 2, y + 58, '', 14, DIM);
      note.setWordWrapWidth(Math.min(460, VW - 80));
      c.add(note);
      c.add(button(this, VW / 2, y + 96, 180, 34, 'Ledger', function () { openBoard(self, function () { self.showComplete(r); }); }, { size: 15 }));
      if (window.BoardApi) {
        note.setText('Sending your mark…');
        BoardApi.last.then(function (res) {
          if (!note.active) return;
          note.setText(boardMessage(res));
        });
      }
      c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    },
    showDailyResult: function (r) {
      var self = this, gs = this.gs;
      var c = this.dim('complete');
      var pw = Math.min(600, VW - 16);
      var ph = Math.min(UI.portrait ? 680 : 516, VH - 8);
      var top = (VH - ph) / 2;
      c.add(panel(this, VW / 2, top + ph / 2, pw, ph));
      var y = top + 26;
      c.add(txt(this, VW / 2, y, 'Daily #' + (r.number || ''), UI.portrait ? 40 : 36, GOLD, 'Jacquard'));
      c.add(txt(this, VW / 2, y + 28, gs.def.name, 15, DIM));
      var runTag = r.practice ? 'PRACTICE  ·  NOT SCORED' : ('SCORED RUN' + (r.hintUsed ? '  ·  HINT USED' : ''));
      c.add(txt(this, VW / 2, y + 48, runTag, 13, r.practice ? '#ffb4a8' : (r.hintUsed ? '#ffb4a8' : CYAN)));
      var sg = this.add.graphics(); c.add(sg);
      var labels = ['Clear', 'Swift', 'Untouched'];
      var flags = [1, r.parts ? r.parts.swift : 0, r.parts ? r.parts.untouched : 0];
      var i;
      for (i = 0; i < 3; i++) {
        starShape(sg, VW / 2 + (i - 1) * 88, y + 84, 16, false);
        c.add(txt(this, VW / 2 + (i - 1) * 88, y + 108, labels[i], 12, DIM));
      }
      for (i = 0; i < 3; i++) if (flags[i]) (function (k) {
        self.time.delayedCall(240 + k * 180, function () {
          if (!c.active) return;
          var g = self.add.graphics(); starShape(g, 0, 0, 16, true);
          g.setPosition(VW / 2 + (k - 1) * 88, y + 84).setScale(1.7).setAlpha(0);
          c.add(g);
          self.tweens.add({ targets: g, scale: 1, alpha: 1, duration: 200, ease: 'Back.easeOut' });
          Snd.play('star', 0.45, 1 + k * 0.08);
        });
      })(i);
      c.add(txt(this, VW / 2, y + 132, 'SCORE  ' + r.score, 26, GOLD, 'Jacquard'));
      c.add(txt(this, VW / 2, y + 156, 'Time  ' + fmtTime(r.frames) + '    ·    Swift under  ' + fmtTime(r.parFrames || 0) + '    ·    Echoes  ' + r.used, 13, PALE));
      var boardHead = y + 182;
      if (r.unlocks && r.unlocks.length) {
        var ul = txt(this, VW / 2, y + 178, 'Unlocked  ' + r.unlocks.map(function (u) { return u.name; }).join('  ·  '), 14, CYAN);
        ul.setWordWrapWidth(pw - 40);
        c.add(ul);
        boardHead = y + 202;
      }
      c.add(txt(this, VW / 2, boardHead, "Today's ledger", 18, GOLD, 'Jacquard'));
      var boardT = txt(this, VW / 2, boardHead + 46, "Opening today's board…", 14, PALE);
      boardT.setWordWrapWidth(pw - 48);
      c.add(boardT);
      var gift = r.unlocks && r.unlocks.length;
      var by = top + ph - (gift ? 78 : 58);
      var note = txt(this, VW / 2, by - 28, '', 12, DIM);
      note.setWordWrapWidth(pw - 36);
      c.add(note);
      if (r.practice) note.setText('Practice. This run is not on the board.');
      else if (window.BoardApi) {
        note.setText('Sending your mark…');
        BoardApi.last.then(function (res) { if (note.active) note.setText(boardMessage(res)); });
      }
      if (window.BoardApi && BoardApi.client) {
        BoardApi.client.scores('day', r.date).then(function (board) {
          if (!boardT.active) return;
          if (!board.ok && board.rejected) { boardT.setText('The shared ledger does not list Echo Run yet.'); return; }
          if (!board.ok) { boardT.setText("Today's board could not be reached."); return; }
          if (!board.entries.length) { boardT.setText('No marks for this dawn yet.'); return; }
          boardT.setText(board.entries.slice(0, 5).map(function (e, n) {
            return (n + 1) + '.   ' + (e.avatar ? e.avatar + ' ' : '') + e.nickname + '     ' + e.score;
          }).join('\n'));
        });
      } else boardT.setText("Today's board is quiet.");
      c.add(button(this, VW / 2, by, Math.min(260, pw - 70), 36, 'Practice', function () {
        gs.goTo('Game', { daily: true, practice: true, date: gs.dailyDate, instant: true });
      }, { size: 15, color: GOLD }));
      c.add(button(this, VW / 2 - (gift ? 92 : 0), by + 42, gift ? 140 : 170, 34, 'Main menu', function () { gs.goTo('Title'); }, { size: 15 }));
      if (gift) {
        c.add(button(this, VW / 2 + 92, by + 42, 140, 34, 'Wardrobe', function () {
          gs.goTo('Wardrobe');
        }, { size: 15 }));
      }
      c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    }
  });

  // ---------------- shared overlays ----------------
  function boardMessage(res) {
    if (!res) return 'The ledger could not be reached. Your score stays on this device.';
    if (res.ok) return 'Marked on the shared ledger.';
    if (res.rejected) return 'The shared ledger does not list Echo Run yet. Your score stays on this device.';
    if (res.local) return 'Pick a listed name before a mark can be sent.';
    return 'The ledger could not be reached. Your score stays on this device.';
  }
  var BoardApi = {
    client: null, nick: null, ready: null, last: Promise.resolve(null),
    boot: function () {
      if (!window.EchoBoard) return;
      this.client = EchoBoard.createBoard();
      this.nick = EchoBoard.readNick();
      var self = this;
      this.ready = this.client.loadWords().then(function () {
        var lists = self.client.lists();
        if (!self.nick || !EchoBoard.isListedNickname(self.nick.nickname, lists)) {
          self.nick = EchoBoard.nicknameFromLists(lists, '');
          EchoBoard.writeNick(null, self.nick);
        }
      }).catch(function () {});
    },
    reroll: function () {
      if (!this.client) return this.nick;
      this.nick = EchoBoard.nicknameFromLists(this.client.lists(), this.nick && this.nick.nickname);
      EchoBoard.writeNick(null, this.nick);
      return this.nick;
    },
    submit: function (score, runMs) {
      var self = this;
      if (!this.client) { this.last = Promise.resolve({ ok: false }); return this.last; }
      this.last = Promise.resolve(this.ready).then(function () {
        var platform = EchoBoard.detectPlatform();
        var framed = window.parent !== window;
        if (EchoBoard.arcadeFrame({ inFrame: framed, host: location.host, referrer: document.referrer, search: location.search, ancestors: [] })) EchoBoard.postArcadeScore(score);
        return self.client.submit({ nickname: self.nick.nickname, avatar: self.nick.avatar, score: score, platform: platform, runMs: runMs });
      }).catch(function () { return { ok: false }; });
      return this.last;
    },
    submitDay: function (score, runMs, date) {
      var self = this;
      if (!this.client) { this.last = Promise.resolve({ ok: false }); return this.last; }
      this.last = Promise.resolve(this.ready).then(function () {
        var platform = EchoBoard.detectPlatform();
        var framed = window.parent !== window;
        if (EchoBoard.arcadeFrame({ inFrame: framed, host: location.host, referrer: document.referrer, search: location.search, ancestors: [] })) EchoBoard.postArcadeScore(score);
        return self.client.submit({
          nickname: self.nick.nickname, avatar: self.nick.avatar, score: score,
          platform: platform, runMs: runMs, period: 'day', date: date
        });
      }).catch(function () { return { ok: false }; });
      return this.last;
    }
  };
  window.BoardApi = BoardApi;
  function openBoard(scene, onClose) {
    if (!window.EchoBoard || !BoardApi.client) return;
    var hud = scene.overlay !== undefined;
    var c = scene.add.container(0, 0).setDepth(30);
    window._echoModal = c;
    if (hud) { scene.closeOverlay(); scene.overlay = c; c.kind = 'board'; }
    c.add(scene.add.rectangle(0, 0, VW, VH, 0x05030a, 0.78).setOrigin(0).setInteractive());
    var pw = Math.min(560, VW - 24), ph = Math.min(500, VH - 24);
    c.add(panel(scene, VW / 2, VH / 2, pw, ph));
    c.add(txt(scene, VW / 2, VH / 2 - ph / 2 + 36, 'Citadel Ledger', 40, GOLD, 'Jacquard'));
    var nickT = txt(scene, VW / 2, VH / 2 - ph / 2 + 78, '', 18, PALE);
    function paintNick() {
      var n = BoardApi.nick || { nickname: '…', avatar: '' };
      nickT.setText((n.avatar ? n.avatar + '  ' : '') + n.nickname);
    }
    paintNick();
    c.add(nickT);
    c.add(button(scene, VW / 2, VH / 2 - ph / 2 + 112, 180, 32, 'New name', function () { BoardApi.reroll(); paintNick(); }, { size: 15 }));
    c.add(txt(scene, VW / 2, VH / 2 - ph / 2 + 142, 'Names come from a word list. Nothing is typed.', 13, DIM));
    var listT = txt(scene, VW / 2, VH / 2 + 10, 'Opening the ledger…', 15, PALE);
    listT.setWordWrapWidth(pw - 60);
    c.add(listT);
    var period = 'week';
    function show(p) {
      period = p;
      listT.setText('Opening the ledger…');
      BoardApi.client.scores(p).then(function (board) {
        if (!listT.active) return;
        if (!board.ok && board.rejected) { listT.setText('The shared ledger does not list Echo Run yet.\nYour best stays on this device.'); return; }
        if (!board.ok) { listT.setText('The ledger could not be reached.\nYour best stays on this device.'); return; }
        if (!board.entries.length) { listT.setText((p === 'all' ? 'All-time' : 'This week') + '\nNo marks yet.'); return; }
        var lines = board.entries.slice(0, 8).map(function (e, i) { return (i + 1) + '.  ' + (e.avatar ? e.avatar + ' ' : '') + e.nickname + '    ' + e.score; });
        listT.setText((board.weekKey && p !== 'all' ? board.weekKey + '\n' : '') + lines.join('\n'));
      });
    }
    c.add(button(scene, VW / 2 - 80, VH / 2 - ph / 2 + 176, 130, 32, 'This week', function () { show('week'); }, { size: 14 }));
    c.add(button(scene, VW / 2 + 80, VH / 2 - ph / 2 + 176, 130, 32, 'All-time', function () { show('all'); }, { size: 14 }));
    show('week');
    c.add(button(scene, VW / 2, VH / 2 + ph / 2 - 36, 160, 36, 'Close', function () {
      c.destroy(); window._echoModal = null; if (hud) scene.overlay = null; if (window.EchoNav) EchoNav.sync(); onClose && onClose();
    }, { size: 16, color: GOLD }));
    if (window.EchoNav) EchoNav.sync();
    return c;
  }
  function volumeSlider(scene, x, y, w) {
    var c = scene.add.container(x, y);
    var g = scene.add.graphics();
    var label = txt(scene, 0, -20, '', 14, DIM);
    c.add([g, label]);
    var zone = scene.add.zone(0, 2, w, 36).setInteractive();
    c.add(zone);
    var down = false;
    function paint() {
      var v = Save.data.muted ? 0 : Math.max(0, Math.min(1, Save.data.volume == null ? 0.85 : Save.data.volume));
      g.clear();
      g.fillStyle(0x000000, 0.5).fillRoundedRect(-w / 2, -5, w, 10, 5);
      g.fillStyle(0x3a2560, 1).fillRoundedRect(-w / 2, -5, Math.max(8, w * v), 10, 5);
      g.fillStyle(0xffd27a, 1).fillCircle(-w / 2 + w * v, 0, 9);
      g.lineStyle(2, 0xd89a3a, 1).strokeCircle(-w / 2 + w * v, 0, 9);
      label.setText(Save.data.muted ? 'Muted  ·  drag to unmute' : ('Volume  ' + Math.round(v * 100)));
    }
    function setFrom(px) {
      var v = (px - (x - w / 2)) / w;
      Save.data.volume = Math.max(0, Math.min(1, v));
      if (Save.data.volume > 0.02) Save.data.muted = false;
      else Save.data.muted = true;
      Save.save(); Snd.apply();
      try { if (window.EchoLayers) EchoLayers.setGain(Snd.master()); } catch (e) {}
      paint();
      if (scene.syncMute) scene.syncMute();
    }
    zone.on('pointerdown', function (p) { down = true; setFrom(p.x); });
    var move = function (p) { if (down && p.isDown) setFrom(p.x); };
    var up = function () { down = false; };
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    c.once('destroy', function () { scene.input.off('pointermove', move); scene.input.off('pointerup', up); });
    paint();
    return c;
  }
  function openGift(scene, unlocks, onClose) {
    unlocks = unlocks || [];
    var hud = scene.overlay !== undefined;
    var c = scene.add.container(0, 0).setDepth(40);
    if (hud) { scene.closeOverlay(); scene.overlay = c; c.kind = 'gift'; c.onClose = onClose; }
    c.add(scene.add.rectangle(0, 0, VW, VH, 0x05030a, 0.82).setOrigin(0).setInteractive());
    var ph = Math.min(508, VH - 12);
    var pw = Math.min(520, VW - 16);
    var top = (VH - ph) / 2;
    c.add(panel(scene, VW / 2, top + ph / 2, pw, ph));
    c.add(txt(scene, VW / 2, top + 28, 'A gift of the citadel', 32, GOLD, 'Jacquard'));
    var look = {};
    unlocks.forEach(function (item) {
      if (item.tint) look.tint = item.tint;
      if (item.cape) look.cape = item.cape;
      if (item.trail) look.trail = item.trail;
    });
    var hx = VW / 2, hy = top + 132;
    if (look.trail) {
      c.add(scene.add.sprite(hx - 28, hy, 'hero', 1).setOrigin(0.5, 60 / 64).setScale(1.25).setTint(look.trail).setAlpha(0.55));
    }
    var knight = scene.add.sprite(hx, hy, 'hero', 0).setOrigin(0.5, 60 / 64).setScale(1.55);
    if (look.tint) knight.setTint(look.tint);
    if (look.cape) {
      var cape = makeCape(scene, 39);
      stepCape(cape, hx - 6, hy - 28, -1.1, 8);
      drawCape(cape, look.cape, 6);
      c.add(cape.g);
    }
    c.add(knight);
    if (unlocks.some(function (item) { return item.kind === 'crest'; })) {
      var crest = scene.add.graphics();
      drawCrest(crest, hx, hy - 52, 8);
      c.add(crest);
    }
    var dense = unlocks.length > 3;
    var step = dense ? 36 : 44;
    var listY = top + 188;
    unlocks.forEach(function (item, i) {
      var y = listY + i * step;
      c.add(txt(scene, VW / 2, y, item.name, dense ? 16 : 18, GOLD, 'Jacquard'));
      var sub = txt(scene, VW / 2, y + 14, item.blurb || '', 12, DIM);
      sub.setWordWrapWidth(pw - 48);
      c.add(sub);
    });
    c.add(txt(scene, VW / 2, top + ph - 62, 'Nothing here is for sale.', 13, DIM));
    c.add(button(scene, VW / 2, top + ph - 28, 180, 36, 'Onward', function () {
      c.destroy();
      if (hud) scene.overlay = null;
      if (window.EchoNav) EchoNav.sync();
      onClose && onClose();
    }, { size: 16, color: GOLD }));
    if (window.EchoNav) EchoNav.sync();
    return c;
  }
  function openSettings(scene, onClose) {
    var hud = scene.overlay !== undefined; // HUD has overlay mgmt
    var c = scene.add.container(0, 0).setDepth(20);
    if (hud) { scene.closeOverlay(); scene.overlay = c; c.kind = 'settings'; }
    c.add(scene.add.rectangle(0, 0, VW, VH, 0x05030a, 0.75).setOrigin(0).setInteractive());
    c.add(panel(scene, VW / 2, VH / 2, Math.min(460, VW - 24), Math.min(460, VH - 24)));
    c.add(txt(scene, VW / 2, VH / 2 - 180, 'Settings', 48, GOLD, 'Jacquard'));
    c.add(volumeSlider(scene, VW / 2, VH / 2 - 130, Math.min(300, VW - 120)));
    var d = Save.data;
    var rows = [
      ['Music', function () { return d.music; }, function () { d.music = !d.music; Save.save(); Snd.refresh(scene); }],
      ['Sound effects', function () { return d.sfx; }, function () { d.sfx = !d.sfx; Save.save(); }],
      ['Screen shake', function () { return d.shake; }, function () { d.shake = !d.shake; Save.save(); }],
      ['Detail', function () { return !UI.qualityLock ? 'Auto' : ['Low', 'Medium', 'High'][UI.quality]; }, function () {
        if (!UI.qualityLock) { UI.qualityLock = true; UI.quality = 2; }
        else if (UI.quality <= 0) { UI.qualityLock = false; UI.quality = 2; }
        else UI.quality--;
        Save.data.quality = UI.qualityLock ? UI.quality : null;
        Save.save();
      }]
    ];
    rows.forEach(function (r, i) {
      var b = button(scene, VW / 2, VH / 2 - 96 + i * 40, Math.min(320, VW - 80), 34, '', null, { size: 16 });
      function lab() { var v = r[1](); b.label.setText(r[0] + ':  ' + (typeof v === 'string' ? v : (v ? 'On' : 'Off'))); }
      lab(); b.on('pointerup', function () { r[2](); lab(); });
      c.add(b);
    });
    if (scene.scale.fullscreenAvailable !== false) {
      var fb = button(scene, VW / 2, VH / 2 + 78, Math.min(320, VW - 80), 40, 'Toggle fullscreen', function () { if (scene.scale.isFullscreen) scene.scale.stopFullscreen(); else scene.scale.startFullscreen(); }, { size: 18 });
      c.add(fb);
    }
    c.add(button(scene, VW / 2, VH / 2 + 132, 200, 42, 'Done', function () { c.destroy(); if (hud) scene.overlay = null; onClose && onClose(); }, { size: 20, color: GOLD }));
    return c;
  }
  var CREDITS = [
    ['Game', 'Echo Run, built with Phaser 3 (MIT)'],
    ['Art', 'Gothicvania Church Pack & Patreon\'s Collection\nby Luis Zuno (ansimuz), CC0'],
    ['Music', '"Lament for a Warrior\'s Soul", "Exploration",\n"The Old Tower Inn" by RandomMind, CC0'],
    ['Sound', 'Kenney RPG Audio (CC0) \u00b7 80 CC0 RPG SFX (rubberduck)\n\u00b7 512 Retro SFX by Juhani Junkala (CC0)'],
    ['Fonts', 'Jacquard 24 & DotGothic16, SIL Open Font License 1.1']
  ];
  function openCredits(scene, onClose) {
    var c = scene.add.container(0, 0).setDepth(20);
    c.add(scene.add.rectangle(0, 0, VW, VH, 0x05030a, 0.8).setOrigin(0).setInteractive());
    c.add(panel(scene, VW / 2, VH / 2, 640, 470));
    c.add(txt(scene, VW / 2, VH / 2 - 190, 'Credits', 50, GOLD, 'Jacquard'));
    CREDITS.forEach(function (r, i) {
      c.add(txt(scene, VW / 2, VH / 2 - 132 + i * 64, r[0].toUpperCase(), 13, DIM));
      c.add(txt(scene, VW / 2, VH / 2 - 106 + i * 64, r[1], 15, PALE));
    });
    c.add(button(scene, VW / 2, VH / 2 + 196, 180, 42, 'Close', function () { c.destroy(); onClose && onClose(); }, { size: 19 }));
    return c;
  }

  // ---------------- Title ----------------
  var Title = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Title() { Phaser.Scene.call(this, { key: 'Title' }); },
    init: function (data) { this._leaving = false; this.showCredits = data && data.credits; },
    create: function () {
      var self = this;
      backdrop(this, 'nave', null);
      // ground ledge
      var g = this.add.graphics();
      for (var x = 0; x < VW; x += 48) { this.add.image(x, VH - 72, 'tiles', 13 + (x / 48) % 9).setOrigin(0).setScale(3); this.add.image(x, VH - 24, 'tiles', 22 + (x / 48) % 9).setOrigin(0).setScale(3); }
      // echoes and hero
      var hx = UI.portrait ? VW * 0.5 : 250, hy = UI.portrait ? VH - 120 : VH - 72;
      this._look = window.EchoCosmetics ? EchoCosmetics.look() : null;
      var echoTint = (this._look && this._look.trailTint) || 0x7fdcff;
      var echoGlow = (this._look && this._look.trailTint) || 0x3fb8d8;
      [[-120, 0.25, 3], [-62, 0.4, 1]].forEach(function (e) {
        var gl = self.add.image(hx + e[0], hy - 50, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(echoGlow).setAlpha(0.3).setScale(2.6);
        var a = self.add.sprite(hx + e[0], hy, 'hero', e[2]).setOrigin(0.5, 60 / 64).setScale(3).setTint(echoTint).setAlpha(e[1] + 0.2);
        var au = self.add.sprite(hx + e[0], hy, 'hero', e[2]).setOrigin(0.5, 60 / 64).setScale(3.2).setTintFill(0x8ff3ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.15);
        self.tweens.add({ targets: [a, au, gl], alpha: '-=0.1', duration: 1400 + e[0] * -4, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      });
      this.add.image(hx, hy - 60, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffa060).setAlpha(0.22).setScale(3);
      this.knight = this.add.sprite(hx, hy, 'hero').setOrigin(0.5, 60 / 64).setScale(UI.portrait ? 2.4 : 3).play('h_idle');
      if (this._look && this._look.tint) this.knight.setTint(this._look.tint);
      this.crestG = (this._look && this._look.crest) ? this.add.graphics().setDepth(6) : null;
      this.knightHome = { x: hx, y: hy, s: UI.portrait ? 2.4 : 3 };
      this.cape = makeCape(this, 4);
      this.actT = 0;
      this.add.particles(0, 0, 'pix', { x: { min: hx - 160, max: hx + 30 }, y: { min: hy - 140, max: hy }, lifespan: 1600, speedY: { min: -30, max: -10 },
        scale: { start: 1, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: [0x8ff3ff, 0x3fb8d8], blendMode: 'ADD', frequency: 90 });
      this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.9);
      // title
      var tx = UI.portrait ? VW / 2 : VW * 0.66;
      var titleSize = UI.portrait ? 84 : 120;
      var t1 = txt(this, tx, UI.portrait ? 96 : 100, 'Echo Run', titleSize, GOLD, 'Jacquard'); t1.setShadow(4, 6, '#3a0a14', 0, true, true);
      this.tweens.add({ targets: t1, y: (UI.portrait ? 90 : 94), duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      var orn = this.add.graphics();
      var ornY = UI.portrait ? 148 : 158;
      orn.fillStyle(0xd89a3a, 0.9).fillRect(tx - 150, ornY, 300, 2); orn.fillStyle(0xffd27a, 1).fillRect(tx - 5, ornY - 4, 10, 10);
      txt(this, tx, ornY + 24, 'THE  THORNBOUND  CITADEL', UI.portrait ? 16 : 20, PALE);
      var tag = txt(this, tx, ornY + 52, 'Where you fall, an Echo turns to stone. Climb upon your past.', 15, DIM);
      tag.setWordWrapWidth(Math.min(560, VW - 36));
      var cont = Save.data.unlocked > 1 || Object.keys(Save.data.stars).length;
      var bw = Math.min(300, VW - 48);
      var gap = 7;
      var cursor = UI.portrait ? ornY + 96 : ornY + 78;
      function row(h) { var c = cursor + h / 2; cursor += h + gap; return c; }
      var dailyDate = window.EchoDaily ? EchoDaily.londonDate(new Date()) : '';
      var dailyNum = window.EchoDaily ? EchoDaily.dayNumber(dailyDate) : 1;
      var dailyPeek = window.EchoDaily ? EchoDaily.peek(dailyDate) : { consumed: false };
      var dailyLabel = 'Daily #' + dailyNum + (dailyPeek.consumed ? '   ·   Practice' : '');
      button(this, tx, row(44), bw, 44, cont ? 'Continue' : 'Begin', function () {
        var next = Math.min(LEVELS.length - 1, Save.data.unlocked - 1);
        fadeTo(self, 'Game', { level: next });
      }, { size: 22, color: GOLD });
      button(this, tx, row(40), bw, 40, dailyLabel, function () {
        fadeTo(self, 'Game', { daily: true });
      }, { size: 16, color: GOLD });
      button(this, tx, row(38), bw, 38, 'Chambers', function () { fadeTo(self, 'Select'); }, { size: 18 });
      var yRow = row(34);
      button(this, tx - bw * 0.26, yRow, bw * 0.46, 34, 'Settings', function () { openSettings(self); }, { size: 15 });
      button(this, tx + bw * 0.26, yRow, bw * 0.46, 34, 'Credits', function () { openCredits(self); }, { size: 15 });
      var yRow2 = row(34);
      button(this, tx - bw * 0.26, yRow2, bw * 0.46, 34, 'Wardrobe', function () { fadeTo(self, 'Wardrobe'); }, { size: 15 });
      button(this, tx + bw * 0.26, yRow2, bw * 0.46, 34, 'Ledger', function () { openBoard(self); }, { size: 15 });
      var mute = iconButton(this, VW - 40, 40, 22, Save.data.muted ? 'mute' : 'sound', function () { Snd.toggleMute(); self.syncMute && self.syncMute(); });
      this.syncMute = function () {
        var ig = mute.list && mute.list[1]; if (!ig) return;
        ig.clear(); icon(ig, Save.data.muted ? 'mute' : 'sound', 20);
      };
      txt(this, tx, VH - 26, '\u2605 ' + earnedStars() + ' earned      ' + Save.totalStars() + ' / ' + (LEVELS.length * 3) + ' chambers', 14, DIM);
      if (window.EchoCosmetics) {
        var pending = EchoCosmetics.pending();
        if (pending.length) txt(this, tx, cursor + 8, 'Unlocked: ' + pending.map(function (p) { return p.name; }).join(' · '), 13, CYAN);
      }
      this.input.keyboard.on('keydown-M', function () { Snd.toggleMute(); self.syncMute && self.syncMute(); });
      this.cameras.main.fadeIn(500, 5, 3, 10);
      if (this.sound.locked) this.sound.once('unlocked', function () { Snd.musicFor('music_menu', self); }); else Snd.musicFor('music_menu', this);
      if (this.showCredits) this.time.delayedCall(300, function () { openCredits(self); });
      this.input.keyboard.once('keydown-ENTER', function () { fadeTo(self, 'Game', { level: Math.min(LEVELS.length - 1, Save.data.unlocked - 1) }); });
      if (window.EchoNav) EchoNav.sync();
    },
    update: function (time, delta) {
      var k = this.knight, home = this.knightHome;
      if (!k || !home || this._leaving) return;
      this.actT += delta;
      var t = this.actT % 7000;
      if (t < 1800) {
        if (k.anims.currentAnim && k.anims.currentAnim.key !== 'h_idle') k.play('h_idle');
        k.x = home.x; k.y = home.y; k.setFlipX(false);
        k.setScale(home.s, home.s * (1 + Math.sin(time / 280) * 0.02));
      } else if (t < 3600) {
        if (!k.anims.currentAnim || k.anims.currentAnim.key !== 'h_run') k.play('h_run');
        var u = (t - 1800) / 1800;
        k.x = home.x + Math.sin(u * Math.PI) * 78;
        k.y = home.y;
        k.setFlipX(u > 0.5);
        k.setScale(home.s);
      } else if (t < 4700) {
        k.anims.stop();
        var u2 = (t - 3600) / 1100;
        k.setFrame(u2 < 0.35 ? 17 : u2 < 0.6 ? 19 : 20);
        k.x = home.x + 36;
        k.y = home.y - Math.sin(u2 * Math.PI) * 52;
        k.setScale(home.s * (u2 < 0.5 ? 0.92 : 1.06), home.s * (u2 < 0.5 ? 1.08 : 0.9));
        if (!this.echoPop && u2 > 0.45) {
          this.echoPop = this.add.sprite(home.x + 8, home.y, 'hero', 19).setOrigin(0.5, 60 / 64).setScale(home.s * 0.95).setTint(0x9fb6d2).setAlpha(0);
          this.tweens.add({ targets: this.echoPop, alpha: 0.8, duration: 240 });
        }
      } else {
        if (!k.anims.currentAnim || k.anims.currentAnim.key !== 'h_idle') k.play('h_idle');
        k.x = home.x + 36; k.y = home.y; k.setScale(home.s);
        if (t > 6400 && this.echoPop) { this.echoPop.destroy(); this.echoPop = null; }
      }
      if (this.cape && UI.quality > 0) {
        stepCape(this.cape, k.x - (k.flipX ? -8 : 8), k.y - 36, k.flipX ? 0.8 : -1.1, 12);
        drawCape(this.cape, (this._look && this._look.cape) || 0x8a1830, 7);
        this.cape.g.setScale(1);
        if (this.crestG) drawCrest(this.crestG, k.x, k.y - 78, 10);
      }
    }
  });

  // ---------------- Level select ----------------
  var Select = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Select() { Phaser.Scene.call(this, { key: 'Select' }); },
    init: function () { this._leaving = false; },
    create: function () {
      var self = this;
      backdrop(this, 'nave', null);
      this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.9);
      txt(this, VW / 2, 52, 'Chambers of the Citadel', 54, GOLD, 'Jacquard');
      txt(this, VW / 2, 92, '\u2605 ' + earnedStars() + ' earned     ' + Save.totalStars() + ' / ' + LEVELS.length * 3 + ' in the chambers', 16, DIM);
      var rowH = Math.min(112, (VH - 128) / WINGS.length);
      WINGS.forEach(function (w, wi) {
        var y = 92 + wi * rowH;
        if (UI.portrait) txt(self, VW / 2, y - 18, ROMAN[wi] + '  ' + w.name, 18, GOLD, 'Jacquard');
        else { txt(self, 78, y + 2, ROMAN[wi], 32, GOLD, 'Jacquard'); txt(self, 78, y + 28, w.name, 12, DIM); }
        var per = LEVELS.filter(function (lv) { return lv.wing === wi; }).length || 1;
        LEVELS.forEach(function (lv, i) {
          if (lv.wing !== wi) return;
          var col = 0, seen = 0;
          for (var j = 0; j < i; j++) if (LEVELS[j].wing === wi) seen++;
          col = seen;
          var span = UI.portrait ? (VW - 36) : 560;
          var x0 = UI.portrait ? 18 + span / per / 2 : 200 + span / per / 2;
          var x = x0 + col * (span / per);
          var unlocked = i < Save.data.unlocked, stars = Save.data.stars[i] || 0;
          var c = self.add.container(x, y + 8);
          if (UI.portrait) c.setScale(0.68);
          var g = self.add.graphics();
          function draw(h) {
            g.clear(); g.fillStyle(0x000000, 0.4).fillRoundedRect(-62, -44, 128, 98, 8);
            g.fillStyle(unlocked ? (h ? 0x3a2560 : 0x22163a) : 0x120c1e, 1).fillRoundedRect(-64, -48, 128, 96, 8);
            g.lineStyle(2, unlocked ? (h ? 0xffd27a : 0xb07a2a) : 0x3a2f52, 1).strokeRoundedRect(-64, -48, 128, 96, 8);
          }
          draw(false);
          c.add(g);
          if (unlocked) {
            c.add(txt(self, 0, -18, String(i + 1), 40, PALE, 'Jacquard'));
            var sg = self.add.graphics(); for (var s = 0; s < 3; s++) starShape(sg, (s - 1) * 26, 18, 10, s < stars); c.add(sg);
            c.add(txt(self, 0, 38, lv.name, 11, DIM));
            c.setSize(128, 96).setInteractive({ useHandCursor: true });
            c.on('pointerover', function () { draw(true); Snd.play('uimove', 0.25); self.tweens.add({ targets: c, scale: 1.05, duration: 90 }); });
            c.on('pointerout', function () { draw(false); self.tweens.add({ targets: c, scale: 1, duration: 90 }); });
            c.on('pointerup', function () { Snd.play('uiselect', 0.5); fadeTo(self, 'Game', { level: i }); });
          } else {
            var lg = self.add.graphics(); lg.fillStyle(0x3a2f52, 1).fillRoundedRect(-12, -6, 24, 20, 3); lg.lineStyle(4, 0x3a2f52, 1).strokeCircle(0, -8, 8); c.add(lg);
          }
        });
      });
      button(this, 90, VH - 40, 130, 40, '\u25c2 Back', function () { fadeTo(self, 'Title'); }, { size: 18 });
      this.input.keyboard.once('keydown-ESC', function () { fadeTo(self, 'Title'); });
      this.cameras.main.fadeIn(350, 5, 3, 10);
      if (this.sound.locked) this.sound.once('unlocked', function () { Snd.musicFor('music_menu', self); }); else Snd.musicFor('music_menu', this);
      if (window.EchoNav) EchoNav.sync();
    }
  });

  // ---------------- Wardrobe ----------------
  var Wardrobe = new Phaser.Class({
    Extends: Phaser.Scene,
    initialize: function Wardrobe() { Phaser.Scene.call(this, { key: 'Wardrobe' }); },
    init: function () { this._leaving = false; },
    create: function () {
      var self = this;
      if (window.EchoCosmetics) EchoCosmetics.acknowledge();
      backdrop(this, 'nave', null);
      this.add.image(0, 0, 'vignette').setOrigin(0).setAlpha(0.88);
      txt(this, VW / 2, UI.portrait ? 36 : 32, 'Wardrobe', UI.portrait ? 48 : 44, GOLD, 'Jacquard');
      txt(this, VW / 2, UI.portrait ? 68 : 60, 'Earned with stars. Nothing here is for sale.', 14, DIM);
      var items = window.EchoCosmetics ? EchoCosmetics.items() : [];
      this.preview = { knight: null, echoes: [], cape: null, crest: null };
      var px = UI.portrait ? VW / 2 : Math.min(230, VW * 0.28);
      var py = UI.portrait ? 168 : VH * 0.58;
      this.previewAt = { x: px, y: py };
      var scale = UI.portrait ? 2.2 : 3;
      this.preview.echoes.push(this.add.sprite(px - 54, py, 'hero', 1).setOrigin(0.5, 60 / 64).setScale(scale * 0.92).setAlpha(0.45));
      this.preview.knight = this.add.sprite(px, py, 'hero', 0).setOrigin(0.5, 60 / 64).setScale(scale).play('h_idle');
      this.preview.cape = makeCape(this, 5);
      this.preview.crest = this.add.graphics().setDepth(6);
      this.status = txt(this, px, py + 78, '', 13, DIM);
      var listX = UI.portrait ? VW / 2 : VW * 0.68;
      var top = UI.portrait ? 250 : 92;
      var bottom = VH - 64;
      var rowH = Math.max(34, Math.min(44, Math.floor((bottom - top) / Math.max(1, items.length))));
      this.rows = [];
      items.forEach(function (item, i) {
        var y = top + rowH * i + rowH / 2;
        var w = Math.min(UI.portrait ? VW - 36 : 420, VW - 24);
        var b = button(self, listX, y, w, rowH - 6, item.name, function () { self.choose(item); }, { size: 14 });
        b.item = item;
        self.rows.push(b);
      });
      button(this, UI.portrait ? VW / 2 : 90, VH - 32, 140, 36, '\u25c2 Back', function () { fadeTo(self, 'Title'); }, { size: 16 });
      this.input.keyboard.once('keydown-ESC', function () { fadeTo(self, 'Title'); });
      this.refresh();
      this.cameras.main.fadeIn(300, 5, 3, 10);
      if (this.sound.locked) this.sound.once('unlocked', function () { Snd.musicFor('music_menu', self); }); else Snd.musicFor('music_menu', this);
      if (window.EchoNav) EchoNav.sync();
    },
    choose: function (item) {
      if (!window.EchoCosmetics) return;
      var stars = earnedStars();
      var data = EchoCosmetics.loadCosmetics();
      var crest = !!(data.crestUnlocked || (window.EchoDaily && EchoDaily.streak() >= 3));
      if (!EchoCosmetics.isUnlocked(item, stars, crest)) {
        var need = item.streak ? 'Clear three dawns in a row.' : (item.stars + ' stars to unlock.');
        this.status.setText(need);
        this.status.setColor('#ffb4a8');
        Snd.play('thunk', 0.25, 0.8);
        return;
      }
      EchoCosmetics.equip(item.id);
      Snd.play('uiselect', 0.45);
      this.refresh();
    },
    refresh: function () {
      var self = this;
      var look = window.EchoCosmetics ? EchoCosmetics.look() : { knight: 'ash', trail: 'pale', crest: false };
      var data = window.EchoCosmetics ? EchoCosmetics.loadCosmetics() : {};
      var stars = earnedStars();
      var streak = window.EchoDaily ? EchoDaily.streak() : 0;
      var crest = !!(data.crestUnlocked || streak >= 3);
      var k = this.preview.knight;
      if (k) { if (look.tint) k.setTint(look.tint); else k.clearTint(); }
      this.preview.echoes.forEach(function (e) { e.setTint(look.trailTint || 0x7fdcff); });
      if (this.preview.cape) {
        var p = this.previewAt;
        stepCape(this.preview.cape, p.x - 8, p.y - 40, -1, 12);
        drawCape(this.preview.cape, look.cape || 0x8a1830, UI.portrait ? 6 : 8);
      }
      if (this.preview.crest) {
        this.preview.crest.clear();
        if (look.crest) drawCrest(this.preview.crest, this.previewAt.x, this.previewAt.y - 72, 11);
      }
      this.status.setColor(DIM);
      this.status.setText('\u2605 ' + stars + '     streak ' + streak + (crest ? '     crest earned' : ''));
      this.rows.forEach(function (b) {
        var item = b.item;
        var on = (item.kind === 'knight' && look.knight === item.id) || (item.kind === 'trail' && look.trail === item.id) || (item.kind === 'crest' && look.crest);
        var open = EchoCosmetics.isUnlocked(item, stars, crest);
        var label = item.name;
        if (!open) label += item.streak ? '    ·    3 dawns' : ('    ·    ' + item.stars + ' stars');
        else if (on) label += '    ·    worn';
        b.label.setText(label);
        b.label.setColor(open ? (on ? GOLD : PALE) : '#6d6284');
      });
    },
    update: function () {
      var k = this.preview && this.preview.knight;
      if (!k || this._leaving) return;
      var s = k.scaleX;
      k.setScale(s, s * (1 + Math.sin(this.time.now / 280) * 0.015));
    }
  });

  // ---------------- start ----------------
  function start() {
    applyLayout();
    if (window.BoardApi) BoardApi.boot();
    window.EchoNav = {
      sync: function () {
        if (!window.Portal || !window.game) return;
        var onTitle = window.game.scene.isActive('Title') && !window._echoModal;
        var playing = window.game.scene.isActive('Game') || window.game.scene.isActive('Select') || window.game.scene.isActive('Wardrobe') || !!window._echoModal;
        Portal.setBack(!onTitle && playing);
      },
      back: function () {
        var sc = window.game && window.game.scene;
        if (!sc) return;
        if (window._echoModal && sc.isActive('Title')) { window._echoModal.destroy(); window._echoModal = null; EchoNav.sync(); return; }
        var hud = sc.isActive('Hud') ? sc.get('Hud') : null;
        if (hud && hud.overlay) {
          var k = hud.overlay.kind;
          if (k === 'complete') { if (hud.gs && hud.gs.dailyMode) hud.gs.goTo('Title'); else hud.gs.goTo('Select'); return; }
          if (k === 'pause') { hud.togglePause(false); EchoNav.sync(); return; }
          if (k === 'gift' && hud.overlay.onClose) { var fn = hud.overlay.onClose; hud.closeOverlay(); fn(); return; }
          hud.closeOverlay();
          if (hud.gs) hud.gs.paused = false;
          EchoNav.sync();
          return;
        }
        if (sc.isActive('Game')) { sc.get('Game').goTo('Select'); return; }
        if (sc.isActive('Select')) { fadeTo(sc.get('Select'), 'Title'); return; }
        if (sc.isActive('Wardrobe')) { fadeTo(sc.get('Wardrobe'), 'Title'); }
      }
    };
    if (window.Portal) Portal.onBack = function () { window.EchoNav.back(); };
    var cfg = {
      type: Phaser.AUTO, parent: 'game', width: VW, height: VH, backgroundColor: '#07050d', pixelArt: true, roundPixels: true,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      input: { activePointers: 4 },
      fps: { target: 60, smoothStep: false },
      render: { antialias: false, pixelArt: true, powerPreference: 'high-performance', roundPixels: true },
      scene: [Boot, Title, Select, Wardrobe, Game, Hud]
    };
    window.game = new Phaser.Game(cfg);
    var lastP = UI.portrait;
    window.addEventListener('resize', function () {
      clearTimeout(window._echoResize);
      window._echoResize = setTimeout(function () {
        var p = window.innerHeight > window.innerWidth * 1.12;
        if (p !== lastP) window.location.reload();
      }, 200);
    });
  }
  var fontsReady = (document.fonts && document.fonts.load) ? Promise.all([document.fonts.load('32px Jacquard'), document.fonts.load('16px DotGothic')]) : Promise.resolve();
  var portalReady = window.Portal ? window.Portal.init() : Promise.resolve();
  var started = false;
  function go() { if (!started) { started = true; start(); } }
  Promise.all([fontsReady, portalReady]).then(go, go);
  setTimeout(go, 3000);
})();
