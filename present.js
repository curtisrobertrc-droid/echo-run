/* Lighting, bloom and original backdrop art for Echo Run.
   The grade is one fullscreen pass. Lights are eight radial lamps in screen space.
   Backdrop pieces are drawn here, not taken from another game. */
(function (root) {
  'use strict';
  var FRAG = [
    'precision mediump float;',
    'uniform sampler2D uMainSampler;',
    'varying vec2 outTexCoord;',
    'uniform float uQuality;',
    'uniform vec3 uAmbient;',
    'uniform vec3 uLift;',
    'uniform vec3 uL0; uniform vec3 uL1; uniform vec3 uL2; uniform vec3 uL3;',
    'uniform vec3 uL4; uniform vec3 uL5; uniform vec3 uL6; uniform vec3 uL7;',
    'float lamp(vec3 L){',
    '  float d = distance(outTexCoord, L.xy);',
    '  return smoothstep(L.z, 0.0, d);',
    '}',
    'void main(){',
    '  vec4 c = texture2D(uMainSampler, outTexCoord);',
    '  float light = lamp(uL0)+lamp(uL1)+lamp(uL2)+lamp(uL3)+lamp(uL4)+lamp(uL5)+lamp(uL6)+lamp(uL7);',
    '  light = clamp(light, 0.0, 1.15);',
    '  vec3 col = c.rgb * mix(uAmbient * 1.45, vec3(1.12, 1.04, 0.96), max(light, 0.38));',
    '  if (uQuality > 1.5) {',
    '    vec2 px = vec2(0.0024, 0.0042);',
    '    vec3 s = texture2D(uMainSampler, outTexCoord + vec2(px.x, 0.0)).rgb;',
    '    s += texture2D(uMainSampler, outTexCoord - vec2(px.x, 0.0)).rgb;',
    '    s += texture2D(uMainSampler, outTexCoord + vec2(0.0, px.y)).rgb;',
    '    s += texture2D(uMainSampler, outTexCoord - vec2(0.0, px.y)).rgb;',
    '    col += max(s * 0.25 - vec3(0.52), 0.0) * 0.85;',
    '  }',
    '  float v = smoothstep(0.95, 0.32, length((outTexCoord - 0.5) * vec2(1.05, 1.2)));',
    '  col *= mix(vec3(0.62, 0.56, 0.72), vec3(1.0), v);',
    '  col = mix(col, col * uLift, 0.22);',
    '  col = (col - 0.5) * 1.07 + 0.52;',
    '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  var AMBIENT = {
    nave: { a: [0.42, 0.38, 0.58], lift: [0.92, 0.88, 1.08] },
    forge: { a: [0.62, 0.36, 0.28], lift: [1.12, 0.82, 0.62] },
    spire: { a: [0.36, 0.40, 0.66], lift: [0.82, 0.9, 1.16] },
    well: { a: [0.28, 0.48, 0.5], lift: [0.7, 1.05, 1.02] },
    menu: { a: [0.5, 0.46, 0.62], lift: [1, 0.95, 1.05] }
  };

  var Grade = new Phaser.Class({
    Extends: Phaser.Renderer.WebGL.Pipelines.PostFXPipeline,
    initialize: function Grade(game) {
      Phaser.Renderer.WebGL.Pipelines.PostFXPipeline.call(this, { game: game, fragShader: FRAG, name: 'echoGrade' });
    },
    onPreRender: function () {
      var s = root.__echoGrade || {};
      var q = s.quality == null ? 1 : s.quality;
      this.set1f('uQuality', q);
      this.set3f('uAmbient', s.ar == null ? 0.45 : s.ar, s.ag == null ? 0.4 : s.ag, s.ab == null ? 0.55 : s.ab);
      this.set3f('uLift', s.lr == null ? 1 : s.lr, s.lg == null ? 0.96 : s.lg, s.lb == null ? 1.05 : s.lb);
      var L = s.lights || [];
      for (var i = 0; i < 8; i++) {
        var l = L[i] || [-2, -2, 0.02];
        this.set3f('uL' + i, l[0], l[1], l[2]);
      }
    }
  });

  function paintMoon(scene) {
    if (scene.textures.exists('moon')) return;
    var c = scene.textures.createCanvas('moon', 96, 96), g = c.getContext();
    var rd = g.createRadialGradient(40, 36, 4, 48, 48, 46);
    rd.addColorStop(0, 'rgba(255,248,220,1)');
    rd.addColorStop(0.55, 'rgba(230,220,180,0.95)');
    rd.addColorStop(1, 'rgba(230,220,180,0)');
    g.fillStyle = rd; g.beginPath(); g.arc(48, 48, 46, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(80,70,50,0.28)';
    g.beginPath(); g.arc(38, 40, 7, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(58, 52, 4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(46, 58, 3, 0, Math.PI * 2); g.fill();
    c.refresh();
  }

  function paintRuins(scene, theme) {
    var key = 'ruins_' + theme;
    if (scene.textures.exists(key)) return key;
    var c = scene.textures.createCanvas(key, 480, 200), g = c.getContext();
    var col = theme === 'forge' ? 'rgba(42,16,10,0.9)' : theme === 'well' ? 'rgba(6,28,32,0.92)' : theme === 'spire' ? 'rgba(12,14,32,0.9)' : 'rgba(16,10,28,0.9)';
    g.fillStyle = col;
    for (var i = 0; i < 7; i++) {
      var x = 16 + i * 68, h = 70 + ((i * 37) % 50), w = 28 + (i % 3) * 8;
      g.fillRect(x, 200 - h, w, h);
      g.beginPath(); g.arc(x + w / 2, 200 - h, w / 2, Math.PI, 0); g.fill();
      g.clearRect(x + 8, 200 - h + 18, w - 16, 28);
    }
    if (theme === 'well') {
      g.fillStyle = 'rgba(80,180,170,0.15)';
      g.fillRect(0, 168, 480, 32);
    }
    c.refresh();
    return key;
  }

  function paintChain(scene) {
    if (scene.textures.exists('chain')) return;
    var c = scene.textures.createCanvas('chain', 16, 128), g = c.getContext();
    g.strokeStyle = '#140e0a'; g.lineWidth = 2;
    for (var i = 0; i < 8; i++) {
      g.beginPath(); g.ellipse(8, 8 + i * 16, 5, 7, i % 2 ? 0.4 : -0.4, 0, Math.PI * 2); g.stroke();
    }
    c.refresh();
  }
  function paintVine(scene) {
    if (scene.textures.exists('vine')) return;
    var c = scene.textures.createCanvas('vine', 48, 160), g = c.getContext();
    g.strokeStyle = '#0c1810'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(24, 0);
    for (var y = 0; y <= 160; y += 8) g.lineTo(24 + Math.sin(y * 0.08) * 10, y);
    g.stroke();
    g.fillStyle = '#143222';
    for (var i = 0; i < 7; i++) { g.beginPath(); g.ellipse(24 + Math.sin(i) * 12, 18 + i * 20, 7, 3, i, 0, Math.PI * 2); g.fill(); }
    c.refresh();
  }
  var FOG_TINT = { nave: 0x6a5888, forge: 0x8a4030, spire: 0x4050a0, well: 0x1a7068 };
  function dress(scene, theme, menu, L) {
    paintMoon(scene); paintChain(scene); paintVine(scene);
    var key = paintRuins(scene, theme);
    var vw = menu ? 960 : (L ? L.pw : 960);
    var vh = menu ? 540 : (L ? L.ph : 540);
    var q = (root.EchoUI && root.EchoUI.quality != null) ? root.EchoUI.quality : 2;
    // Far: moon and a colour wash, barely moving.
    if (theme !== 'forge') {
      var moon = scene.add.image(vw * 0.72, menu ? 80 : 28, 'moon').setScrollFactor(menu ? 0 : 0.04).setDepth(-99).setScale(theme === 'well' ? 0.85 : 0.6).setAlpha(theme === 'well' ? 0.9 : 0.5);
      scene.tweens.add({ targets: moon, y: moon.y + 8, duration: 5200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    // Mid: ruined skyline, faded toward the sky colour so it sits back.
    var ruins = scene.add.tileSprite(0, menu ? 200 : 4, (menu ? 960 : vw), 200, key)
      .setOrigin(0).setScrollFactor(menu ? 0 : 0.12).setDepth(-96).setAlpha(0.45).setTint(FOG_TINT[theme] || 0x6a5888);
    if (menu) ruins.setScale(1.2);
    // Soft fog volumes: blobs, not a band across the frame.
    var puffs = [];
    if (q > 0) {
      var n = q > 1 ? 5 : 3;
      for (var i = 0; i < n; i++) {
        var puff = scene.add.image((vw / n) * i + 40, (menu ? 200 : vh * 0.45) + (i % 3) * 28, 'glow')
          .setScrollFactor(menu ? 0 : 0.22 + (i % 3) * 0.08).setDepth(-62).setBlendMode(Phaser.BlendModes.ADD)
          .setTint(FOG_TINT[theme] || 0x8870a8).setAlpha(0.07).setScale(2.4 + (i % 3) * 0.6, 1.1);
        scene.tweens.add({ targets: puff, x: puff.x + 36, alpha: 0.03, duration: 7000 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        puffs.push(puff);
      }
    }
    // Foreground silhouettes pass in front of the knight. Kept to the edges.
    var front = [];
    if (q > 0 && L) {
      var props = theme === 'forge' ? 'chain' : theme === 'nave' || theme === 'well' ? 'vine' : 'chain';
      var spots = [18, L.pw - 28, L.pw * 0.5];
      spots.forEach(function (x, i) {
        if (i === 2 && q < 2) return;
        var img = scene.add.image(x, 0, i === 2 && theme !== 'forge' ? 'vine' : props).setOrigin(0.5, 0).setScrollFactor(1.12).setDepth(55).setAlpha(0.72).setScale(i === 1 ? -1 : 1, 1.1);
        if (theme === 'spire') img.setTexture('chain').setAlpha(0.55);
        scene.tweens.add({ targets: img, angle: i % 2 ? 2.5 : -2.5, duration: 2800 + i * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        front.push(img);
      });
      // A near pillar, darker and larger, just off the play.
      var pilX = (L.exit && L.exit.x > L.pw * 0.55) ? 10 : L.pw - 10;
      var pil = scene.add.image(pilX, L.ph, 'column').setOrigin(0.5, 1).setScrollFactor(1.08).setDepth(54).setTint(0x05030a).setAlpha(0.75).setScale(1.15);
      front.push(pil);
    }
    scene._atmo = { puffs: puffs, front: front, ruins: ruins };
    return ruins;
  }

  function attach(scene) {
    var renderer = scene.game.renderer;
    if (!renderer || !renderer.gl || !renderer.pipelines) return false;
    try {
      if (!renderer.pipelines.getPostPipelineByName && !renderer.pipelines.postPipelineClasses) return false;
      renderer.pipelines.addPostPipeline('echoGrade', Grade);
      scene.cameras.main.setPostPipeline(Grade);
      scene._graded = true;
      return true;
    } catch (e) { return false; }
  }

  function pushLights(scene) {
    if (!scene._graded) return;
    var cam = scene.cameras.main, wv = cam.worldView;
    var theme = scene.theme || 'nave';
    var amb = AMBIENT[theme] || AMBIENT.nave;
    var q = (root.EchoUI && root.EchoUI.quality != null) ? root.EchoUI.quality : 2;
    var lights = [];
    function add(x, y, rad) {
      var cap = q <= 0 ? 3 : q < 2 ? 5 : 8;
      if (lights.length >= cap || !wv.width) return;
      var ux = (x - wv.x) / wv.width, uy = (y - wv.y) / wv.height;
      if (ux < -0.25 || ux > 1.25 || uy < -0.25 || uy > 1.25) return;
      lights.push([ux, uy, rad]);
    }
    var p = scene.world && scene.world.p;
    if (p && scene.mode !== 'won') add(p.x + 6, p.y + 12, 0.2);
    var L = scene.L;
    if (L) {
      (L.torches || []).forEach(function (t) { add(t.x, t.y - 6, 0.16); });
      if (L.exit) add(L.exit.x + 8, L.exit.y - 10, 0.22);
    }
    if (scene.world) (scene.world.echoes || []).forEach(function (e) { if (!e.gone) add(e.x + 6, e.y + 10, 0.12); });
    if (scene._bossSpr) add(scene._bossSpr.x, scene._bossSpr.y, 0.2);
    root.__echoGrade = {
      quality: (root.EchoUI && root.EchoUI.quality != null) ? root.EchoUI.quality : 1,
      ar: amb.a[0], ag: amb.a[1], ab: amb.a[2],
      lr: amb.lift[0], lg: amb.lift[1], lb: amb.lift[2],
      lights: lights
    };
  }

  var api = { Grade: Grade, dress: dress, attach: attach, pushLights: pushLights, AMBIENT: AMBIENT };
  root.EchoPresent = api;
})(typeof window !== 'undefined' ? window : this);
