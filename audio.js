/* A quiet second bed under the recorded tracks: a detuned pad, and a low pulse
   when a boss is winding up. It follows Phaser's master volume, so mute and the
   volume slider cover it. No extra audio files. */
(function (root) {
  'use strict';
  var MOOD = {
    menu: { f: 130, f2: 196, cut: 520, gain: 0.045 },
    nave: { f: 98, f2: 146, cut: 420, gain: 0.05 },
    forge: { f: 73, f2: 110, cut: 260, gain: 0.06 },
    spire: { f: 156, f2: 233, cut: 740, gain: 0.04 },
    well: { f: 87, f2: 130, cut: 340, gain: 0.055 }
  };
  var Layers = {
    ready: false, mood: 'menu', intensity: 0,
    attach: function (game) {
      if (this.ready || !game || !game.sound || !game.sound.context) return;
      var ctx = game.sound.context;
      var dest = game.sound.destination || ctx.destination;
      var master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(dest);
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      filter.connect(master);
      var g = ctx.createGain();
      g.gain.value = 0.04;
      g.connect(filter);
      var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 110;
      var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 164;
      o1.connect(g); o2.connect(g);
      try { o1.start(); o2.start(); } catch (e) { return; }
      var pulse = ctx.createOscillator(); pulse.type = 'sine'; pulse.frequency.value = 52;
      var pg = ctx.createGain(); pg.gain.value = 0;
      pulse.connect(pg); pg.connect(master);
      try { pulse.start(); } catch (e) {}
      this.ctx = ctx; this.master = master; this.filter = filter; this.pad = g;
      this.o1 = o1; this.o2 = o2; this.pulse = pulse; this.pulseGain = pg;
      this.ready = true;
      this.setMood(this.mood);
      this.setIntensity(0);
    },
    setMood: function (name) {
      this.mood = MOOD[name] ? name : 'nave';
      if (!this.ready) return;
      var m = MOOD[this.mood], t = this.ctx.currentTime;
      this.o1.frequency.setTargetAtTime(m.f, t, 0.4);
      this.o2.frequency.setTargetAtTime(m.f2, t, 0.5);
      this.filter.frequency.setTargetAtTime(m.cut, t, 0.4);
      var g = m.gain * (1 + this.intensity * 0.8);
      this.pad.gain.setTargetAtTime(g, t, 0.3);
    },
    setIntensity: function (n) {
      this.intensity = Math.max(0, Math.min(1, n || 0));
      if (!this.ready) return;
      var m = MOOD[this.mood] || MOOD.nave, t = this.ctx.currentTime;
      this.pad.gain.setTargetAtTime(m.gain * (1 + this.intensity * 1.1), t, 0.15);
      this.filter.frequency.setTargetAtTime(m.cut + this.intensity * 180, t, 0.2);
    },
    // A single low thump. Called when a boss slam is telegraphed.
    pulseHit: function () {
      if (!this.ready || !this.pulseGain) return;
      var t = this.ctx.currentTime, g = this.pulseGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(0.0, t);
      g.linearRampToValueAtTime(0.12 * (0.4 + this.intensity), t + 0.02);
      g.exponentialRampToValueAtTime(0.0001, t + 0.45);
    }
  };
  root.EchoLayers = Layers;
})(typeof window !== 'undefined' ? window : this);
