/* VOIDLINE — input.js
 * Keyboard + mouse (WASD, mouse aim, click/hold, Space dash, Shift surge)
 * and touch (two thumbsticks, aim assist on the right one, dash/surge pads).
 * Everything is expressed in CSS pixels relative to the canvas.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var I = V.input = {
    moveX: 0, moveY: 0,
    aimX: 1, aimY: 0,
    aimActive: false,        // right stick deflected / mouse moved
    firing: false,
    dashHeld: false, surgeHeld: false,
    dashPress: false, surgePress: false,
    mouseX: 0, mouseY: 0,
    mouseDown: false,
    touchMode: false,
    sticksEnabled: false,
    aimAssist: true,
    buttons: {},             // touch pads set by ui each frame: {dash:{x,y,r}, surge:{x,y,r}}
    canvas: null,
    clicks: [],
    keys: {},
    anyInput: false
  };

  var sticks = { left: null, right: null };
  var STICK_R = 62, DEAD = 0.16;

  function canvasPos(e) {
    var r = I.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function inPad(x, y, pad) {
    if (!pad) return false;
    var dx = x - pad.x, dy = y - pad.y;
    return dx * dx + dy * dy <= (pad.r + 14) * (pad.r + 14);
  }

  I.init = function (canvas) {
    I.canvas = canvas;

    // ---- keyboard ---------------------------------------------------
    window.addEventListener('keydown', function (e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!I.keys[k]) {
        if (k === ' ') I.dashPress = true;
        if (k === 'Shift') I.surgePress = true;
      }
      I.keys[k] = true;
      if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
        if (e.preventDefault) e.preventDefault();
      }
      I.anyInput = true;
    }, { passive: false });

    window.addEventListener('keyup', function (e) {
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      I.keys[k] = false;
    });

    window.addEventListener('blur', function () {
      I.keys = {}; I.mouseDown = false; I.dashHeld = false; I.surgeHeld = false;
    });

    // ---- mouse ------------------------------------------------------
    canvas.addEventListener('mousemove', function (e) {
      var p = canvasPos(e);
      I.mouseX = p.x; I.mouseY = p.y;
      I.touchMode = false;
      I.anyInput = true;
    });
    canvas.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      var p = canvasPos(e);
      I.mouseX = p.x; I.mouseY = p.y;
      I.mouseDown = true;
      I.clicks.push({ x: p.x, y: p.y });
      I.anyInput = true;
      e.preventDefault();
    });
    window.addEventListener('mouseup', function () { I.mouseDown = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // ---- touch ------------------------------------------------------
    canvas.addEventListener('touchstart', function (e) {
      I.touchMode = true;
      I.anyInput = true;
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        var p = canvasPos(t);
        startTouch(t.identifier, p.x, p.y);
      }
      e.preventDefault();
    }, { passive: false });

    canvas.addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        var p = canvasPos(t);
        moveTouch(t.identifier, p.x, p.y);
      }
      e.preventDefault();
    }, { passive: false });

    function endTouch(e) {
      for (var i = 0; i < e.changedTouches.length; i++) endTouchId(e.changedTouches[i].identifier);
      e.preventDefault();
    }
    canvas.addEventListener('touchend', endTouch, { passive: false });
    canvas.addEventListener('touchcancel', endTouch, { passive: false });
  };

  function startTouch(id, x, y) {
    if (I.sticksEnabled) {
      if (inPad(x, y, I.buttons.dash)) { I.dashPress = true; return; }
      if (inPad(x, y, I.buttons.surge)) { I.surgePress = true; return; }
      var side = x < I.canvas.clientWidth * 0.48 ? 'left' : 'right';
      if (!sticks[side]) {
        sticks[side] = { id: id, ox: x, oy: y, x: x, y: y, mag: 0 };
        if (side === 'right') I.aimActive = true;
        return;
      }
    }
    I.clicks.push({ x: x, y: y });
  }

  function moveTouch(id, x, y) {
    for (var s in sticks) {
      var st = sticks[s];
      if (st && st.id === id) {
        st.x = x; st.y = y;
        var dx = x - st.ox, dy = y - st.oy;
        var d = Math.sqrt(dx * dx + dy * dy);
        st.mag = Math.min(1, d / STICK_R);
        if (d > STICK_R) {
          st.ox += dx * (1 - STICK_R / d) * 0.35;
          st.oy += dy * (1 - STICK_R / d) * 0.35;
        }
      }
    }
  }

  function endTouchId(id) {
    for (var s in sticks) if (sticks[s] && sticks[s].id === id) sticks[s] = null;
  }

  /* Per-frame: raw state -> movement / aim vectors. */
  I.update = function () {
    var mx = 0, my = 0;
    if (I.keys['a'] || I.keys['ArrowLeft']) mx -= 1;
    if (I.keys['d'] || I.keys['ArrowRight']) mx += 1;
    if (I.keys['w'] || I.keys['ArrowUp']) my -= 1;
    if (I.keys['s'] || I.keys['ArrowDown']) my += 1;
    if (sticks.left) {
      var l = sticks.left;
      if (l.mag > DEAD) {
        var ldx = l.x - l.ox, ldy = l.y - l.oy;
        var ll = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
        var amp = Math.min(1, (ll / STICK_R - DEAD) / (1 - DEAD));
        mx += (ldx / ll) * amp;
        my += (ldy / ll) * amp;
      }
    }
    var m = Math.sqrt(mx * mx + my * my);
    if (m > 1) { mx /= m; my /= m; }
    I.moveX = mx; I.moveY = my;

    var firing = false;
    if (sticks.right) {
      var r = sticks.right;
      var rdx = r.x - r.ox, rdy = r.y - r.oy;
      var rl = Math.sqrt(rdx * rdx + rdy * rdy);
      if (rl > 6) {
        I.aimX = rdx / rl; I.aimY = rdy / rl;
        I.aimActive = true;
      }
      firing = rl > 10;
    } else if (!I.touchMode) {
      firing = I.mouseDown;
    }
    I.firing = firing;
    I.dashHeld = !!I.keys[' '];
    I.surgeHeld = !!I.keys['Shift'];
  };

  I.consumeDash = function () {
    if (I.dashPress) { I.dashPress = false; return true; }
    return false;
  };
  I.consumeSurge = function () {
    if (I.surgePress) { I.surgePress = false; return true; }
    return false;
  };

  I.takeClicks = function () {
    var c = I.clicks;
    I.clicks = [];
    return c;
  };

  I.leftStick = function () { return sticks.left; };
  I.rightStick = function () { return sticks.right; };

  I.aimAngleFrom = function (px, py) {
    if (I.touchMode && sticks.right) return Math.atan2(I.aimY, I.aimX);
    var wx = V.engine.screenToWorldX(I.mouseX);
    var wy = V.engine.screenToWorldY(I.mouseY);
    var a = Math.atan2(wy - py, wx - px);
    I.aimX = Math.cos(a); I.aimY = Math.sin(a);
    return a;
  };

  I.reset = function () {
    sticks.left = null; sticks.right = null;
    I.moveX = I.moveY = 0;
    I.firing = false;
    I.dashPress = false; I.surgePress = false;
    I.clicks.length = 0;
  };
})(window.VL);
