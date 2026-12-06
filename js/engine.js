/* VOIDLINE — engine.js
 * Canvas sizing, the fixed view of a station room, screen effects (shake,
 * hitstop, bloom, grain, chromatic aberration) and shared draw helpers.
 * Rendering is canvas 2D only: no shaders, no images, no fonts to download.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var ROOM_W = 1500, ROOM_H = 800;
  V.ROOM_W = ROOM_W;
  V.ROOM_H = ROOM_H;

  var E = V.engine = {
    canvas: null,
    ctx: null,
    w: 1, h: 1, dpr: 1,
    view: { scale: 1, ox: 0, oy: 0, x: 0, y: 0, w: ROOM_W, h: ROOM_H },
    shakeMag: 0, shakeX: 0, shakeY: 0,
    hitstop: 0,
    timeScale: 1,
    flash: 0, flashColor: '255,255,255',
    reducedMotion: false,
    quality: 1,
    time: 0,
    // optional debug zoom-out for screenshots of the whole room
    debugZoom: 1
  };

  var bloom, bctx, bloomBlur = false;
  var grainCanvas, grainPattern;
  var vignette;
  var glowCache = {};
  var glowKeys = 0;

  var SANS = '"Inter","Helvetica Neue",Helvetica,Arial,"Segoe UI",sans-serif';
  var MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';

  E.init = function (canvas) {
    E.canvas = canvas;
    E.ctx = canvas.getContext('2d', { alpha: false });
    E.dpr = Math.min(window.devicePixelRatio || 1, 2);
    bloom = document.createElement('canvas');
    bctx = bloom.getContext('2d');
    try {
      bctx.filter = 'blur(2px)';
      bloomBlur = bctx.filter === 'blur(2px)';
      bctx.filter = 'none';
    } catch (e) { bloomBlur = false; }
    makeGrain();
    E.resize();
    window.addEventListener('resize', E.resize);
    window.addEventListener('orientationchange', function () { setTimeout(E.resize, 120); });
  };

  E.resize = function () {
    var w = Math.max(320, window.innerWidth);
    var h = Math.max(240, window.innerHeight);
    E.w = w; E.h = h;
    E.dpr = Math.min(window.devicePixelRatio || 1, E.quality < 1 ? 1 : 2);
    var c = E.canvas;
    c.width = Math.round(w * E.dpr);
    c.height = Math.round(h * E.dpr);
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    if (E.ctx) E.ctx.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);
    bloom.width = Math.max(2, Math.round(w * 0.32));
    bloom.height = Math.max(2, Math.round(h * 0.32));

    // Fit the whole room on screen (gameplay fairness on every device).
    var pad = 0.0;
    var s = Math.min(w / ROOM_W, h / ROOM_H) * (1 - pad);
    E.view.scale = s;
    E.view.x = (w - ROOM_W * s) / 2;
    E.view.y = (h - ROOM_H * s) / 2;
    E.view.w = ROOM_W * s;
    E.view.h = ROOM_H * s;
    E.layout = E.view;
  };

  E.toScreenX = function (x) { return E.view.x + (x + E.shakeX) * E.view.scale; };
  E.toScreenY = function (y) { return E.view.y + (y + E.shakeY) * E.view.scale; };
  E.screenToWorldX = function (sx) { return (sx - E.view.x) / E.view.scale - E.shakeX; };
  E.screenToWorldY = function (sy) { return (sy - E.view.y) / E.view.scale - E.shakeY; };

  E.addShake = function (mag) {
    if (E.reducedMotion) mag *= 0.35;
    E.shakeMag = Math.min(34, E.shakeMag + mag);
  };
  E.addHitstop = function (ms) {
    if (E.reducedMotion) ms *= 0.5;
    E.hitstop = Math.max(E.hitstop, ms);
  };
  E.addFlash = function (a, color) {
    E.flash = Math.max(E.flash, a);
    E.flashColor = color || '255,255,255';
  };

  E.updateFx = function (dt) {
    E.time += dt;
    if (E.hitstop > 0) E.hitstop = Math.max(0, E.hitstop - dt * 1000);
    var decay = Math.pow(0.0016, dt);
    E.shakeMag *= decay;
    if (E.shakeMag < 0.05) E.shakeMag = 0;
    var a = Math.random() * V.TAU, m = E.shakeMag;
    E.shakeX = Math.cos(a) * m;
    E.shakeY = Math.sin(a) * m;
    E.flash *= Math.pow(0.002, dt);
    if (E.flash < 0.01) E.flash = 0;
  };

  /* ------------------------------------------------------------------ *
   * Pre-rendered bits
   * ------------------------------------------------------------------ */
  function makeGrain() {
    var size = 96;
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = size; grainCanvas.height = size;
    var g = grainCanvas.getContext('2d');
    var img = g.createImageData(size, size);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = 120 + Math.random() * 135;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainPattern = E.ctx.createPattern(grainCanvas, 'repeat');
  }

  function makeVignette(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(2, w); c.height = Math.max(2, h);
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.62, 'rgba(0,0,0,0.18)');
    rg.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    return c;
  }
  var vigKey = '';

  /* A radial glow sprite, cached per colour. Drawn with 'lighter'. */
  E.glow = function (color) {
    var g = glowCache[color];
    if (g) return g;
    if (glowKeys > 64) { glowCache = {}; glowKeys = 0; }
    var size = 128;
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var x = c.getContext('2d');
    var rg = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    rg.addColorStop(0, color);
    rg.addColorStop(0.25, color.replace(/[\d.]+\)$/, '0.55)'));
    rg.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    x.fillStyle = rg;
    x.fillRect(0, 0, size, size);
    glowCache[color] = c; glowKeys++;
    return c;
  };

  E.drawGlow = function (ctx, x, y, radius, color, alpha) {
    var img = E.glow(color);
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.drawImage(img, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  };

  /* ------------------------------------------------------------------ *
   * Text
   * ------------------------------------------------------------------ */
  E.txt = function (ctx, str, x, y, o) {
    o = o || {};
    var size = o.size || 16;
    var weight = o.weight || 500;
    var font = o.mono ? MONO : SANS;
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (o.spacing === undefined ? 0 : o.spacing) + 'px';
    if (o.glow) {
      ctx.shadowColor = o.glowColor || o.color || '#fff';
      ctx.shadowBlur = o.glowBlur === undefined ? size * 0.7 : o.glowBlur;
    }
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    ctx.fillStyle = o.color || '#e9f6ff';
    ctx.fillText(str, x, y);
    if (o.glow) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
    ctx.globalAlpha = 1;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  };

  E.measure = function (ctx, str, size, weight, mono, spacing) {
    ctx.font = (weight || 500) + ' ' + (size || 16) + 'px ' + (mono ? MONO : SANS);
    if ('letterSpacing' in ctx) ctx.letterSpacing = (spacing || 0) + 'px';
    var w = ctx.measureText(str).width;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    return w;
  };

  /* ------------------------------------------------------------------ *
   * Background: parallax starfield, nebula wash and drifting dust.
   * Drawn in screen space so it also fills the letterbox on wide phones.
   * ------------------------------------------------------------------ */
  var stars = null;
  var nebula = null;
  function initStars() {
    stars = [];
    var n = 150;
    for (var i = 0; i < n; i++) {
      var layer = i < 90 ? 0 : (i < 135 ? 1 : 2);
      stars.push({
        x: Math.random(), y: Math.random(),
        r: layer === 0 ? 0.7 : layer === 1 ? 1.2 : 1.9,
        a: layer === 0 ? 0.22 : layer === 1 ? 0.38 : 0.6,
        tw: Math.random() * V.TAU,
        layer: layer
      });
    }
    nebula = document.createElement('canvas');
    nebula.width = 640; nebula.height = 400;
    var g = nebula.getContext('2d');
    var blobs = [
      { x: 0.24, y: 0.32, r: 0.6, c: 'rgba(60,30,120,0.55)' },
      { x: 0.74, y: 0.62, r: 0.55, c: 'rgba(10,80,120,0.45)' },
      { x: 0.55, y: 0.15, r: 0.42, c: 'rgba(120,20,90,0.35)' },
      { x: 0.9, y: 0.25, r: 0.35, c: 'rgba(20,120,110,0.28)' }
    ];
    blobs.forEach(function (b) {
      var rg = g.createRadialGradient(b.x * 640, b.y * 400, 0, b.x * 640, b.y * 400, b.r * 640);
      rg.addColorStop(0, b.c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, 640, 400);
    });
  }

  E.drawBackground = function (ctx, t, px, py) {
    if (!stars) initStars();
    var w = E.w, h = E.h;
    ctx.fillStyle = '#05060c';
    ctx.fillRect(0, 0, w, h);

    // nebula wash, slowly drifting
    ctx.globalAlpha = 0.9;
    var nx = Math.sin(t * 0.013) * 18 - px * 0.012;
    var ny = Math.cos(t * 0.011) * 14 - py * 0.012;
    ctx.drawImage(nebula, -140 + nx, -90 + ny, w + 280, h + 180);
    ctx.globalAlpha = 1;

    var par = [0.006, 0.018, 0.04];
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var sx = (s.x * w - px * par[s.layer] + t * (2 + s.layer * 7)) % (w + 20);
      if (sx < 0) sx += w + 20;
      var sy = (s.y * h - py * par[s.layer] * 0.6) % (h + 20);
      if (sy < 0) sy += h + 20;
      var tw = 0.55 + 0.45 * Math.sin(t * 1.7 + s.tw);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.layer === 2 ? '#cfe9ff' : '#9db8d8';
      var rr = s.r;
      ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
  };

  /* ------------------------------------------------------------------ *
   * Present: bloom + vignette + grain + flash. Call after drawing the frame.
   * ------------------------------------------------------------------ */
  E.present = function (ctx, opt) {
    opt = opt || {};
    var w = E.w, h = E.h;
    ctx.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);

    // Bloom: downsample the frame, then add it back. The bilinear upscale is
    // the blur, so it costs two drawImage calls instead of a blur filter.
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = 'source-over';
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.drawImage(E.canvas, 0, 0, E.canvas.width, E.canvas.height, 0, 0, bloom.width, bloom.height);

    var fast = E.quality < 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var ba = opt.bloom === undefined ? 0.30 : opt.bloom;
    if (fast) ba *= 0.55;
    ctx.globalAlpha = ba;
    ctx.drawImage(bloom, 0, 0, bloom.width, bloom.height, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Chromatic aberration: two low-alpha copies nudged sideways. Only when
    // the player is nearly dead, so the cost stays off the normal frame.
    if (opt.ca > 0.01 && !E.reducedMotion && !fast) {
      var off = 1 + opt.ca * 3;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.10 * opt.ca;
      ctx.drawImage(E.canvas, 0, 0, E.canvas.width, E.canvas.height, -off, 0, w, h);
      ctx.globalAlpha = 0.08 * opt.ca;
      ctx.drawImage(E.canvas, 0, 0, E.canvas.width, E.canvas.height, off, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    var key = (w | 0) + 'x' + (h | 0);
    if (vigKey !== key) { vignette = makeVignette(w, h); vigKey = key; }
    ctx.drawImage(vignette, 0, 0, w, h);

    // Grain (subtle, animated) — skipped in fast mode
    if (grainPattern && !fast) {
      ctx.globalAlpha = 0.03;
      ctx.globalCompositeOperation = 'overlay';
      ctx.translate((Math.random() * 96) | 0, (Math.random() * 96) | 0);
      ctx.fillStyle = grainPattern;
      ctx.fillRect(-96, -96, w + 192, h + 192);
    }
    ctx.restore();
  };

  E.drawFlash = function (ctx) {
    if (E.flash <= 0) return;
    ctx.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);
    ctx.save();
    ctx.fillStyle = 'rgba(' + E.flashColor + ',' + Math.min(0.85, E.flash) + ')';
    ctx.fillRect(0, 0, E.w, E.h);
    ctx.restore();
  };

  /* Menus and cards are laid out in a 1280x720 design space, then scaled to
   * whatever the device gives us (phone landscape included). */
  E.designScale = 1;
  E.designOx = 0;
  E.designOy = 0;
  E.setDesign = function (ctx, dw, dh) {
    dw = dw || 1280; dh = dh || 720;
    var s = Math.min(E.w / dw, E.h / dh);
    E.designScale = s;
    E.designOx = (E.w - dw * s) / 2;
    E.designOy = (E.h - dh * s) / 2;
    ctx.setTransform(s * E.dpr, 0, 0, s * E.dpr, E.designOx * E.dpr, E.designOy * E.dpr);
    return s;
  };
  E.resetTransform = function (ctx) {
    ctx.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);
  };
  E.toDesignX = function (x) { return (x - E.designOx) / (E.designScale || 1); };
  E.toDesignY = function (y) { return (y - E.designOy) / (E.designScale || 1); };

  /* A soft sofa of light around the room's edge, used by rooms.js. */
  E.roomGlow = function (ctx, color) {
    var v = E.view;
    ctx.save();
    var rg = ctx.createRadialGradient(v.x + v.w / 2, v.y + v.h / 2, Math.min(v.w, v.h) * 0.2,
      v.x + v.w / 2, v.y + v.h / 2, Math.max(v.w, v.h) * 0.75);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, color);
    ctx.fillStyle = rg;
    ctx.fillRect(v.x - 4, v.y - 4, v.w + 8, v.h + 8);
    ctx.restore();
  };
})(window.VL);
