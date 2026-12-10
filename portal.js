/* Portal hooks. The GitHub Pages, itch.io and Telegram builds do not load an ad SDK.
   The Y8 zip sets window.PORTAL = 'y8' and loads Y8's script. Ads run only there,
   and only after Y8_APP_ID and Y8_GAME_ID are filled in from the Y8 developer portal.
   Until those ids exist, showAd is not called. */
(function () {
  var P = window.Portal = {
    TARGET: window.PORTAL || '',
    y8: null,
    tg: null,
    inTelegram: false,
    onMute: null,
    onPause: null,
    onBack: null,
    onSafe: null,
    _back: null,
    init: function () {
      initTelegram();
      applySafe();
      return initY8();
    },
    safeInsets: function () { return readSafe(); },
    setBack: function (visible) {
      if (!P._back) return;
      try { visible ? P._back.show() : P._back.hide(); } catch (e) {}
    },
    loadingStart: function () {},
    loadingStop: function () {},
    gameplayStart: function () {},
    gameplayStop: function () {},
    happytime: function () {},
    hasAds: function () { return P.TARGET === 'y8' && !!P.y8 && !!window.Y8_APP_ID && !!window.Y8_GAME_ID; },
    rewarded: function (cb) {
      if (!P.hasAds()) { cb(true); return; }
      y8Show('reward', 'echo-reward', true).then(function (ok) { cb(!!ok); }, function () { cb(false); });
    },
    interstitial: function (name) {
      if (!P.hasAds()) return Promise.resolve(false);
      return y8Show('next', name || 'chamber', false);
    }
  };

  function readSafe() {
    var t = 0, r = 0, b = 0, l = 0;
    var probe = document.getElementById('safeProbe');
    if (probe) {
      var cs = getComputedStyle(probe);
      t = parseFloat(cs.paddingTop) || 0;
      r = parseFloat(cs.paddingRight) || 0;
      b = parseFloat(cs.paddingBottom) || 0;
      l = parseFloat(cs.paddingLeft) || 0;
    }
    var tg = P.tg;
    if (tg) {
      var a = tg.safeAreaInset || {}, c = tg.contentSafeAreaInset || {};
      t = Math.max(t, (a.top || 0) + (c.top || 0));
      r = Math.max(r, (a.right || 0) + (c.right || 0));
      b = Math.max(b, (a.bottom || 0) + (c.bottom || 0));
      l = Math.max(l, (a.left || 0) + (c.left || 0));
    }
    return { t: t, r: r, b: b, l: l };
  }
  function applySafe() {
    var s = readSafe();
    var st = document.documentElement.style;
    st.setProperty('--safe-top', s.t + 'px');
    st.setProperty('--safe-right', s.r + 'px');
    st.setProperty('--safe-bottom', s.b + 'px');
    st.setProperty('--safe-left', s.l + 'px');
    if (P.onSafe) P.onSafe(s);
  }
  function initTelegram() {
    var tg = window.Telegram && window.Telegram.WebApp;
    P.tg = tg || null;
    P.inTelegram = !!(tg && tg.initData);
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
      if (tg.setHeaderColor) tg.setHeaderColor('#07050d');
      if (tg.setBackgroundColor) tg.setBackgroundColor('#07050d');
      var onSafe = function () { try { tg.expand(); } catch (e) {} applySafe(); };
      if (tg.onEvent) {
        tg.onEvent('safeAreaChanged', onSafe);
        tg.onEvent('contentSafeAreaChanged', onSafe);
        tg.onEvent('viewportChanged', onSafe);
      }
    } catch (e) {}
    if (tg.BackButton) {
      P._back = tg.BackButton;
      try {
        if (tg.BackButton.onClick) tg.BackButton.onClick(function () { if (P.onBack) P.onBack(); });
      } catch (e) {}
    }
  }

  var y8Chain = Promise.resolve();
  function adBegin() {
    try { if (P.onMute) P.onMute(true); } catch (e) {}
    try { if (P.onPause) P.onPause(true); } catch (e) {}
  }
  function adEnd() {
    try { if (P.onMute) P.onMute(false); } catch (e) {}
    try { if (P.onPause) P.onPause(false); } catch (e) {}
  }
  function y8Show(type, name, reward) {
    var run = function () {
      return new Promise(function (resolve) {
        if (!P.y8 || !P.y8.showAd) { resolve(false); return; }
        var settled = false, viewed = false, began = false;
        function fin() { if (settled) return; settled = true; if (began) adEnd(); resolve(viewed); }
        var timer = setTimeout(fin, 120000);
        try {
          var opts = {
            type: type, name: name,
            beforeAd: function () { began = true; adBegin(); },
            afterAd: function () { if (began) adEnd(); began = false; },
            adViewed: function () { viewed = true; },
            adDismissed: function () { viewed = false; },
            adBreakDone: function (info) {
              var status = info && info.breakStatus;
              if (status === 'viewed') viewed = true;
              else if (status === 'dismissed') viewed = false;
              clearTimeout(timer); fin();
            }
          };
          if (reward) opts.beforeReward = function (showAdFn) { try { showAdFn(); } catch (e) { fin(); } };
          var p = P.y8.showAd(opts);
          if (p && p.catch) p.catch(function () { clearTimeout(timer); fin(); });
        } catch (e) { clearTimeout(timer); fin(); }
      });
    };
    var queued = y8Chain.then(run, run);
    y8Chain = queued.then(function () {}, function () {});
    return queued;
  }
  function initY8() {
    if (P.TARGET !== 'y8') return Promise.resolve();
    if (!window.Y8_APP_ID || !window.Y8_GAME_ID) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (!done) { done = true; resolve(); } }
      function arm() {
        try {
          if (P.y8 || !window.y8 || typeof window.y8.sdk !== 'function') return;
          var sdk = window.y8.sdk();
          sdk.init(
            { appId: window.Y8_APP_ID, autoLogin: true },
            { gameId: window.Y8_GAME_ID, preloadAdBreaks: 'on', sound: 'on', onReady: function () {} }
          );
          P.y8 = sdk;
        } catch (e) {}
        finish();
      }
      window.addEventListener('y8sdk.ready', arm);
      try { if (window.y8 && window.y8.emitReadyEvent) window.y8.emitReadyEvent(); } catch (e) {}
      setTimeout(finish, 2500);
    });
  }
})();
