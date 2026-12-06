/* VOIDLINE — core.js
 * Tiny math / pool / storage helpers. No dependencies.
 * Every module hangs off window.VL so the page runs from file:// too (no bundler, no modules).
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  V.TAU = Math.PI * 2;
  V.PI = Math.PI;

  V.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  V.lerp = function (a, b, t) { return a + (b - a) * t; };
  V.rand = function (a, b) { return a + Math.random() * (b - a); };
  V.randInt = function (a, b) { return (a + Math.random() * (b - a + 1)) | 0; };
  V.sign = function (v) { return v < 0 ? -1 : 1; };
  V.dist2 = function (ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
  V.dist = function (ax, ay, bx, by) { return Math.sqrt(V.dist2(ax, ay, bx, by)); };
  V.len = function (x, y) { return Math.sqrt(x * x + y * y); };
  V.angleTo = function (ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); };
  // shortest signed difference b-a in (-PI, PI]
  V.angleDiff = function (a, b) {
    var d = (b - a + V.PI) % V.TAU;
    if (d < 0) d += V.TAU;
    return d - V.PI;
  };
  V.pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };
  V.shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0;
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  // Smooth 0..1 approach
  V.approach = function (cur, target, rate) { return cur + (target - cur) * rate; };

  V.easeOutCubic = function (t) { t = 1 - t; return 1 - t * t * t; };
  V.easeInCubic = function (t) { return t * t * t; };
  V.easeOutBack = function (t) {
    var c = 1.70158, s = c + 1;
    return 1 + s * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };
  V.easeOutQuint = function (t) { var p = 1 - t; return 1 - p * p * p * p * p; };
  V.easeInOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

  V.hexRgba = function (hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + (a === undefined ? 1 : a) + ')';
  };

  V.hsl = function (h, s, l, a) {
    return 'hsla(' + ((h % 360) + 360) % 360 + ',' + s + '%,' + l + '%,' + (a === undefined ? 1 : a) + ')';
  };

  /* Seeded RNG (mulberry32) — used for station layout so a seed replays the same deck. */
  V.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ------------------------------------------------------------------ *
   * Object pool: avoids per-frame allocation in the hot loop.
   * ------------------------------------------------------------------ */
  function Pool(factory, reset, capacity) {
    this.factory = factory;
    this.reset = reset;
    this.items = [];      // every object ever made
    this.free = [];       // indices available, or -1 sentinel approach below
    this.capacity = capacity || -1;
  }
  Pool.prototype.get = function () {
    var o;
    if (this.free.length) {
      o = this.free.pop();
    } else {
      if (this.capacity >= 0 && this.items.length >= this.capacity) return null;
      o = this.factory();
      this.items.push(o);
    }
    this.reset(o);
    o._pooled = false;
    return o;
  };
  Pool.prototype.put = function (o) {
    if (o._pooled) return;
    o._pooled = true;
    this.free.push(o);
  };
  /** Compact: move every object where kill(o) is false into the live list. */
  Pool.prototype.compact = function (live) {
    var items = this.items, i, o;
    for (i = 0; i < items.length; i++) {
      o = items[i];
      if (!o._pooled) live.push(o);
    }
  };
  V.Pool = Pool;

  /* ------------------------------------------------------------------ *
   * Storage: localStorage with a namespace + guard (Safari private mode).
   * ------------------------------------------------------------------ */
  var PREFIX = 'voidline.v1.';
  V.store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(PREFIX + key);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* full or blocked */ }
    },
    del: function (key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { }
    }
  };

  V.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  V.fmtTime = function (s) {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ':' + V.pad2(s % 60);
  };
  V.fmtNum = function (n) {
    n = Math.round(n);
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
    return '' + n;
  };

  /* Deterministic hash for per-entity visual variation. */
  V.hash = function (n) {
    n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4);
    n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15);
    return (n >>> 0) / 4294967296;
  };

  /* Draw helpers shared by engine + ui. */
  V.roundRect = function (ctx, x, y, w, h, r) {
    if (r <= 0) { ctx.rect(x, y, w, h); return; }
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
})(window.VL);
