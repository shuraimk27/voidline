/* VOIDLINE — audio.js
 * Everything you hear is synthesized at runtime with WebAudio. No samples.
 * - a step-sequenced score that opens up as the fight gets busy
 * - short tactile synth SFX for every weapon and event
 * The context is created on the first user gesture (browser policy), so
 * call V.audio.unlock() from a pointer/key handler.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var AC = null;
  var master, comp, sfxBus, musicBus, noiseBuf;
  var muted = false;
  var started = false;
  var lastHit = 0;

  var A = V.audio = {
    ready: false,
    muted: false,
    musicOn: true
  };

  /* ------------------------------------------------------------------ *
   * Setup
   * ------------------------------------------------------------------ */
  function makeNoise(ctx) {
    var len = ctx.sampleRate * 1.2 | 0;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  A.unlock = function () {
    if (started) {
      if (AC && AC.state === 'suspended') AC.resume();
      return;
    }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      AC = new Ctx();
    } catch (e) { return; }
    comp = AC.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 22;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    comp.connect(AC.destination);

    master = AC.createGain();
    master.gain.value = 0.85;
    master.connect(comp);

    sfxBus = AC.createGain();
    sfxBus.gain.value = 0.6;
    sfxBus.connect(master);

    musicBus = AC.createGain();
    musicBus.gain.value = 0.0;
    musicBus.connect(master);

    noiseBuf = makeNoise(AC);
    started = true;
    A.ready = true;
    if (AC.state === 'suspended') AC.resume();
    music.fadeIn();
  };

  A.setMuted = function (m) {
    muted = !!m;
    A.muted = muted;
    if (master && AC) {
      master.gain.cancelScheduledValues(AC.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 0.85, AC.currentTime, 0.05);
    }
  };

  /* ------------------------------------------------------------------ *
   * Primitives
   * ------------------------------------------------------------------ */
  function now() { return AC ? AC.currentTime : 0; }

  function panner(pan) {
    if (!AC.createStereoPanner || !pan) return null;
    var p = AC.createStereoPanner();
    p.pan.value = V.clamp(pan, -1, 1);
    return p;
  }

  function tone(opt) {
    if (!AC || muted) return;
    var t0 = opt.t || now();
    var dur = opt.dur || 0.1;
    var osc = AC.createOscillator();
    var g = AC.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(opt.f0 || 440, t0);
    if (opt.f1 !== undefined) {
      if (opt.expo === false) osc.frequency.linearRampToValueAtTime(opt.f1, t0 + dur);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.f1), t0 + dur);
    }
    var vol = opt.vol === undefined ? 0.2 : opt.vol;
    var atk = opt.atk === undefined ? 0.004 : opt.atk;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + atk);
    if (opt.hold) g.gain.setValueAtTime(vol, t0 + atk + opt.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + (opt.hold || 0) + dur);

    var node = osc;
    if (opt.filter) {
      var f = AC.createBiquadFilter();
      f.type = opt.filter;
      f.frequency.setValueAtTime(opt.f0f || 1200, t0);
      if (opt.f1f) f.frequency.exponentialRampToValueAtTime(opt.f1f, t0 + dur);
      f.Q.value = opt.q || 1;
      node.connect(f); node = f;
    }
    node.connect(g);
    var p = panner(opt.pan);
    if (p) { g.connect(p); p.connect(opt.bus || sfxBus); }
    else g.connect(opt.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + atk + (opt.hold || 0) + dur + 0.02);
  }

  function noise(opt) {
    if (!AC || muted) return;
    var t0 = opt.t || now();
    var dur = opt.dur || 0.1;
    var src = AC.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = opt.rate || 1;
    var f = AC.createBiquadFilter();
    f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(opt.f0 || 1200, t0);
    if (opt.f1) f.frequency.exponentialRampToValueAtTime(Math.max(40, opt.f1), t0 + dur);
    f.Q.value = opt.q === undefined ? 0.9 : opt.q;
    var g = AC.createGain();
    var vol = opt.vol === undefined ? 0.2 : opt.vol;
    var atk = opt.atk === undefined ? 0.002 : opt.atk;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + dur);
    src.connect(f); f.connect(g);
    var p = panner(opt.pan);
    if (p) { g.connect(p); p.connect(opt.bus || sfxBus); }
    else g.connect(opt.bus || sfxBus);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + atk + dur + 0.02);
  }

  /* ------------------------------------------------------------------ *
   * SFX library
   * `pan` is -1..1 from screen position (computed by the game).
   * ------------------------------------------------------------------ */
  var fx = A.fx = {
    pulse: function (pan) {
      tone({ type: 'square', f0: 880, f1: 320, dur: 0.09, vol: 0.09, filter: 'lowpass', f0f: 4200, f1f: 900, pan: pan });
      noise({ f0: 2600, f1: 900, dur: 0.05, vol: 0.035, q: 1.2, pan: pan });
    },
    scatter: function (pan) {
      noise({ f0: 1600, f1: 260, dur: 0.16, vol: 0.16, filter: 'lowpass', q: 0.6, pan: pan });
      tone({ type: 'triangle', f0: 220, f1: 90, dur: 0.12, vol: 0.1, pan: pan });
    },
    rail: function (pan) {
      tone({ type: 'sawtooth', f0: 1800, f1: 180, dur: 0.24, vol: 0.1, filter: 'bandpass', f0f: 2600, f1f: 400, q: 2.2, pan: pan });
      noise({ f0: 5200, f1: 700, dur: 0.22, vol: 0.07, filter: 'highpass', pan: pan });
      tone({ type: 'sine', f0: 120, f1: 60, dur: 0.2, vol: 0.12, pan: pan });
    },
    plasma: function (pan) {
      tone({ type: 'sine', f0: 420, f1: 120, dur: 0.18, vol: 0.16, pan: pan });
      noise({ f0: 700, f1: 200, dur: 0.1, vol: 0.05, filter: 'lowpass', pan: pan });
    },
    drone: function (pan) {
      tone({ type: 'sine', f0: 700, f1: 1400, dur: 0.13, vol: 0.06, pan: pan });
      tone({ type: 'triangle', f0: 320, f1: 720, dur: 0.16, vol: 0.05, pan: pan });
    },
    chain: function (pan) {
      noise({ f0: 4200, f1: 1400, dur: 0.09, vol: 0.06, filter: 'highpass', q: 1.4, pan: pan });
      tone({ type: 'square', f0: 1400, f1: 2400, dur: 0.06, vol: 0.04, pan: pan });
    },
    hit: function (pan, big) {
      var t = now();
      if (t - lastHit < 0.022) return;   // rate-limit machine-gun hits
      lastHit = t;
      noise({ f0: big ? 900 : 2400, f1: 300, dur: big ? 0.09 : 0.045, vol: big ? 0.1 : 0.045, q: 0.8, pan: pan });
    },
    explode: function (pan, size) {
      var s = size || 1;
      noise({ f0: 900, f1: 90, dur: 0.28 * s, vol: 0.18, filter: 'lowpass', q: 1.1, pan: pan });
      tone({ type: 'sine', f0: 110, f1: 40, dur: 0.3 * s, vol: 0.16, pan: pan });
    },
    hurt: function () {
      tone({ type: 'sawtooth', f0: 240, f1: 60, dur: 0.22, vol: 0.16, filter: 'lowpass', f0f: 1200, f1f: 200 });
      noise({ f0: 300, f1: 100, dur: 0.2, vol: 0.1, filter: 'lowpass' });
    },
    dash: function (pan) {
      noise({ f0: 400, f1: 1800, dur: 0.16, vol: 0.09, filter: 'bandpass', q: 0.8, pan: pan });
    },
    surge: function (pan) {
      tone({ type: 'sine', f0: 90, f1: 420, dur: 0.3, vol: 0.16, pan: pan });
      noise({ f0: 200, f1: 2000, dur: 0.35, vol: 0.12, filter: 'bandpass', q: 1.4, pan: pan });
      tone({ type: 'triangle', f0: 480, f1: 120, dur: 0.4, vol: 0.08, pan: pan });
    },
    levelup: function () {
      var base = 440;
      [0, 400, 700, 1200].forEach(function (hz, i) {
        tone({ type: 'triangle', f0: base + hz, dur: 0.18, vol: 0.09, t: now() + i * 0.055 });
      });
    },
    pickup: function () {
      tone({ type: 'square', f0: 1200, f1: 1800, dur: 0.05, vol: 0.04 });
    },
    card: function () {
      tone({ type: 'triangle', f0: 520, dur: 0.2, vol: 0.07 });
      tone({ type: 'triangle', f0: 780, dur: 0.3, vol: 0.06, t: now() + 0.06 });
    },
    buy: function () {
      tone({ type: 'square', f0: 660, f1: 990, dur: 0.08, vol: 0.06 });
      tone({ type: 'square', f0: 990, f1: 1320, dur: 0.1, vol: 0.05, t: now() + 0.07 });
    },
    deny: function () {
      tone({ type: 'square', f0: 200, f1: 120, dur: 0.12, vol: 0.07 });
    },
    ui: function () {
      tone({ type: 'square', f0: 900, dur: 0.03, vol: 0.03 });
    },
    spawn: function (pan) {
      tone({ type: 'sawtooth', f0: 60, f1: 220, dur: 0.3, vol: 0.04, filter: 'lowpass', f0f: 300, f1f: 1400, pan: pan });
    },
    bossRoar: function () {
      tone({ type: 'sawtooth', f0: 70, f1: 38, dur: 1.1, vol: 0.2, filter: 'lowpass', f0f: 900, f1f: 180 });
      noise({ f0: 500, f1: 80, dur: 1.2, vol: 0.14, filter: 'lowpass' });
    },
    bossWarn: function () {
      [0, 0.18, 0.36].forEach(function (d) {
        tone({ type: 'square', f0: 220, f1: 300, dur: 0.1, vol: 0.07, t: now() + d });
      });
    },
    sweep: function () {
      noise({ f0: 1800, f1: 500, dur: 0.9, vol: 0.1, filter: 'bandpass', q: 1.6 });
      tone({ type: 'sawtooth', f0: 300, f1: 900, dur: 0.9, vol: 0.06, filter: 'lowpass', f0f: 800, f1f: 2400 });
    },
    death: function () {
      tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 1.4, vol: 0.18, filter: 'lowpass', f0f: 1600, f1f: 120 });
      noise({ f0: 800, f1: 60, dur: 1.6, vol: 0.16, filter: 'lowpass' });
      [0, 0.25, 0.5].forEach(function (d, i) {
        tone({ type: 'sine', f0: 220 - i * 40, f1: 60, dur: 0.8, vol: 0.1, t: now() + 0.3 + d });
      });
    },
    victory: function () {
      [0, 4, 7, 12, 16, 19, 24].forEach(function (st, i) {
        tone({ type: 'triangle', f0: 261.6 * Math.pow(2, st / 12), dur: 0.5, vol: 0.07, t: now() + i * 0.09 });
      });
    }
  };

  /* ------------------------------------------------------------------ *
   * Score
   * A 16-step minor-pentatonic loop. Layers fade in with intensity:
   * 0.0 pad+bass, 0.35 arp, 0.6 hats, 0.85 lead. Boss mode transposes down
   * and doubles the kick.
   * ------------------------------------------------------------------ */
  var music = (function () {
    var BPM = 84;
    var step = 0;
    var nextTime = 0;
    var timer = null;
    var intensity = 0, targetIntensity = 0;
    var mode = 'title';       // title | run | boss | off
    var layerGain = { pad: 0, bass: 0, arp: 0, hat: 0, lead: 0 };
    // A minor pentatonic ratios (semitones)
    var SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
    var roots = { title: 55, run: 55, boss: 41.2 };
    var chords = [[0, 7, 12, 15], [0, 5, 12, 17], [-4, 3, 10, 15], [-2, 5, 12, 17]];

    function scheduleStep(t, s) {
      var bpm = mode === 'boss' ? BPM * 1.12 : BPM;
      var damping = 0.0;
      // pad: one chord per 4 steps
      if (s % 8 === 0 && layerGain.pad > 0.02) {
        var ch = chords[(step / 8) % chords.length | 0];
        for (var i = 0; i < ch.length; i++) {
          tone({
            type: 'sawtooth', f0: roots[mode] * Math.pow(2, ch[i] / 12) * 2, dur: (60 / bpm) * 3.4,
            vol: 0.045 * layerGain.pad, atk: 0.25, bus: musicBus, t: t,
            filter: 'lowpass', f0f: 700, f1f: 380, q: 0.8, expo: false
          });
        }
      }
      // bass: every other step
      if (s % 2 === 0 && layerGain.bass > 0.02) {
        var b = (s % 8 === 0) ? 0 : (s % 8 === 4 ? -2 : 0);
        tone({
          type: 'sine', f0: roots[mode] * Math.pow(2, b / 12), dur: (60 / bpm) * 0.7,
          vol: 0.16 * layerGain.bass, bus: musicBus, t: t, f1: roots[mode] * 0.98
        });
      }
      // arp
      if (layerGain.arp > 0.02 && (s % 2 === 0 || (intensity > 0.7 && s % 2 === 1))) {
        var n = SCALE[(s * 3 + (step >> 3)) % SCALE.length];
        tone({
          type: 'triangle', f0: roots[mode] * Math.pow(2, n / 12) * 8, dur: (60 / bpm) * 0.22,
          vol: 0.045 * layerGain.arp, bus: musicBus, t: t
        });
      }
      // hats
      if (layerGain.hat > 0.02 && s % 2 === 1) {
        noise({
          f0: 7000, f1: 5200, dur: (60 / bpm) * 0.06, vol: 0.035 * layerGain.hat,
          filter: 'highpass', bus: musicBus, t: t
        });
      }
      // lead: sparse in run, busier in boss
      if (layerGain.lead > 0.02 && (mode === 'boss' ? s % 4 === 2 : s % 8 === 6)) {
        var ln = SCALE[(s + 2) % SCALE.length];
        tone({
          type: 'square', f0: roots[mode] * Math.pow(2, ln / 12) * 4, dur: (60 / bpm) * 0.5,
          vol: 0.03 * layerGain.lead, bus: musicBus, t: t, filter: 'lowpass', f0f: 2600, f1f: 900
        });
      }
      // boss kick
      if (mode === 'boss' && s % 4 === 0) {
        tone({ type: 'sine', f0: 90, f1: 40, dur: 0.18, vol: 0.22, bus: musicBus, t: t });
      }
    }

    function loop() {
      if (!AC) return;
      var bpm = mode === 'boss' ? BPM * 1.12 : BPM;
      var stepDur = 60 / bpm / 2;
      targetIntensity = mode === 'off' ? 0 : targetIntensity;
      intensity += (targetIntensity - intensity) * 0.06;
      layerGain.pad = 0.5 + intensity * 0.5;
      layerGain.bass = mode === 'off' ? 0 : 0.35 + intensity * 0.65;
      layerGain.arp = V.clamp((intensity - 0.18) * 1.6, 0, 1);
      layerGain.hat = V.clamp((intensity - 0.45) * 1.8, 0, 1);
      layerGain.lead = V.clamp((intensity - 0.72) * 2.5, 0, 1);

      var horizon = AC.currentTime + 0.12;
      var guard = 0;
      while (nextTime < horizon && guard++ < 8) {
        if (nextTime < AC.currentTime) nextTime = AC.currentTime + 0.02;
        if (mode !== 'off') scheduleStep(nextTime, step);
        step = (step + 1) % 16;
        nextTime += stepDur;
      }
    }

    return {
      start: function () {
        if (!AC || timer) return;
        nextTime = AC.currentTime + 0.05;
        timer = setInterval(loop, 60);
      },
      setMode: function (m) {
        if (mode === m) return;
        mode = m;
        if (m === 'off') {
          if (AC) musicBus.gain.setTargetAtTime(0.0, AC.currentTime, 0.2);
          targetIntensity = 0;
        } else {
          if (AC) musicBus.gain.setTargetAtTime(0.5, AC.currentTime, 0.4);
          targetIntensity = m === 'title' ? 0.22 : 0.4;
        }
      },
      setIntensity: function (v) { targetIntensity = V.clamp(v, 0, 1); },
      fadeIn: function () {
        if (!AC) return;
        musicBus.gain.cancelScheduledValues(AC.currentTime);
        musicBus.gain.setValueAtTime(0.0001, AC.currentTime);
        musicBus.gain.linearRampToValueAtTime(0.5, AC.currentTime + 1.4);
        this.start();
      },
      get intensity() { return intensity; }
    };
  })();

  A.music = music;
  A.setMusic = function (mode) { music.setMode(mode); };
  A.setIntensity = function (v) { music.setIntensity(v); };
})(window.VL);
