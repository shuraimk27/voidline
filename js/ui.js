/* VOIDLINE — ui.js
 * Every screen is drawn on the same canvas: title, hangar, cards, level-up,
 * pause, results, plus the in-run HUD, boss bar, minimap and touch controls.
 * Menus live in a 1280x720 design space that is scaled to the device.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var U = V.ui = {};
  var TAU = V.TAU;
  var VW = 1280, VH = 720;
  var hits = [];
  var hover = null;
  var t = 0;

  var C = {
    cyan: '#7ee8ff',
    dim: 'rgba(150,200,230,0.55)',
    white: '#eaf7ff',
    green: '#7dffb0',
    amber: '#ffd166',
    red: '#ff5577',
    purple: '#c9a8ff',
    gold: '#ffe08a'
  };

  /* ------------------------------------------------------------------ *
   * Layout + hit regions
   * ------------------------------------------------------------------ */
  U.begin = function (dt) {
    t += dt || 0;
    hits.length = 0;
    hover = null;
    if (V.engine.designScale > 0) {
      var mx = V.engine.toDesignX(V.input.mouseX);
      var my = V.engine.toDesignY(V.input.mouseY);
      U.hoverX = mx; U.hoverY = my;
    }
  };

  function addHit(id, x, y, w, h) {
    hits.push({ id: id, x: x, y: y, w: w, h: h });
    if (U.hoverX > x && U.hoverX < x + w && U.hoverY > y && U.hoverY < y + h) hover = id;
  }

  U.hitTest = function (dx, dy) {
    for (var i = hits.length - 1; i >= 0; i--) {
      var h = hits[i];
      if (h.enabled === false) continue;
      if (dx > h.x && dx < h.x + h.w && dy > h.y && dy < h.y + h.h) return h.id;
    }
    return null;
  };

  /* Clicked ids this frame (menus). */
  U.clicks = function () {
    var raw = V.input.takeClicks();
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var dx = V.engine.toDesignX(raw[i].x), dy = V.engine.toDesignY(raw[i].y);
      var id = U.hitTest(dx, dy);
      out.push(id || 'world:' + Math.round(raw[i].x) + ',' + Math.round(raw[i].y));
    }
    return out;
  };

  function isHover(id) { return hover === id; }

  /* ------------------------------------------------------------------ *
   * Primitives
   * ------------------------------------------------------------------ */
  U.panel = function (ctx, x, y, w, h, opt) {
    opt = opt || {};
    ctx.save();
    ctx.fillStyle = opt.fill || 'rgba(8,14,24,0.82)';
    V.roundRect(ctx, x, y, w, h, opt.r === undefined ? 10 : opt.r);
    ctx.fill();
    if (opt.stroke !== null) {
      ctx.strokeStyle = opt.stroke || 'rgba(120,220,255,0.22)';
      ctx.lineWidth = opt.lw || 1.5;
      ctx.stroke();
    }
    if (opt.inner !== false) {
      ctx.strokeStyle = 'rgba(120,220,255,0.06)';
      ctx.lineWidth = 1;
      V.roundRect(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(2, (opt.r === undefined ? 10 : opt.r) - 4));
      ctx.stroke();
    }
    ctx.restore();
  };

  U.button = function (ctx, id, x, y, w, h, label, opt) {
    opt = opt || {};
    var hov = isHover(id) && !opt.disabled;
    var accent = opt.accent || C.cyan;
    ctx.save();
    addHit(id, x, y, w, h);
    var g = ctx.createLinearGradient(x, y, x, y + h);
    if (opt.disabled) {
      g.addColorStop(0, 'rgba(30,40,55,0.5)');
      g.addColorStop(1, 'rgba(18,24,34,0.5)');
    } else {
      g.addColorStop(0, hov ? 'rgba(40,90,120,0.55)' : 'rgba(18,34,48,0.72)');
      g.addColorStop(1, hov ? 'rgba(16,50,70,0.55)' : 'rgba(10,20,32,0.72)');
    }
    ctx.fillStyle = g;
    V.roundRect(ctx, x, y, w, h, opt.r === undefined ? 8 : opt.r);
    ctx.fill();
    ctx.strokeStyle = opt.disabled ? 'rgba(120,150,170,0.18)' : (hov ? accent : 'rgba(120,220,255,0.35)');
    ctx.lineWidth = hov ? 2 : 1.4;
    ctx.stroke();

    // corner ticks
    if (!opt.disabled) {
      ctx.strokeStyle = accent;
      ctx.globalAlpha = hov ? 0.9 : 0.45;
      ctx.lineWidth = 2;
      var L = 8;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + L); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + L, y + 2);
      ctx.moveTo(x + w - L, y + h - 2); ctx.lineTo(x + w - 2, y + h - 2); ctx.lineTo(x + w - 2, y + h - L);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    V.engine.txt(ctx, label, x + w / 2, y + h / 2 + (opt.sub ? -6 : 5), {
      size: opt.size || 17, weight: 700, color: opt.disabled ? 'rgba(160,180,195,0.5)' : (hov ? '#ffffff' : C.white),
      align: 'center', spacing: opt.spacing === undefined ? 2 : opt.spacing, glow: hov && !opt.disabled ? true : false,
      glowColor: accent, glowBlur: 16
    });
    if (opt.sub) {
      V.engine.txt(ctx, opt.sub, x + w / 2, y + h / 2 + 15, {
        size: 11, color: opt.disabled ? 'rgba(160,180,195,0.4)' : C.dim, align: 'center', spacing: 1.5, mono: true
      });
    }
    ctx.restore();
  };

  U.bar = function (ctx, x, y, w, h, frac, color, opt) {
    opt = opt || {};
    ctx.save();
    ctx.fillStyle = opt.bg || 'rgba(255,255,255,0.07)';
    V.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    frac = V.clamp(frac, 0, 1);
    if (frac > 0) {
      ctx.fillStyle = color;
      V.roundRect(ctx, x, y, Math.max(h * 0.6, w * frac), h, h / 2);
      ctx.fill();
      if (opt.glow !== false) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = color;
        V.roundRect(ctx, x, y, Math.max(h * 0.6, w * frac), h, h / 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (opt.ticks) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      for (var i = 1; i < opt.ticks; i++) {
        var tx = x + (w * i) / opt.ticks;
        ctx.beginPath(); ctx.moveTo(tx, y); ctx.lineTo(tx, y + h); ctx.stroke();
      }
    }
    ctx.restore();
  };

  /* Small vector glyphs for cards and shop rows. */
  U.icon = function (ctx, kind, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.6, s * 0.12);
    ctx.lineCap = 'round';
    var r = s * 0.5;
    switch (kind) {
      case 'dmg':
        ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, -r); ctx.moveTo(-r * 0.6, -r * 0.2); ctx.lineTo(0, -r); ctx.lineTo(r * 0.6, -r * 0.2); ctx.stroke();
        break;
      case 'rate':
        for (var i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.7 + i * r * 0.55, -r * 0.6); ctx.lineTo(r * 0.1 + i * r * 0.55, 0);
          ctx.lineTo(-r * 0.7 + i * r * 0.55, r * 0.6); ctx.stroke();
        }
        break;
      case 'speed':
        ctx.beginPath(); ctx.moveTo(-r, r * 0.5); ctx.lineTo(r * 0.3, r * 0.5); ctx.moveTo(-r, -r * 0.5); ctx.lineTo(r * 0.3, -r * 0.5);
        ctx.moveTo(r * 0.1, 0); ctx.lineTo(r, 0); ctx.stroke();
        break;
      case 'shield':
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, -r * 0.55); ctx.lineTo(r * 0.7, r * 0.35);
        ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, r * 0.35); ctx.lineTo(-r * 0.85, -r * 0.55); ctx.closePath(); ctx.stroke();
        break;
      case 'hp':
        ctx.beginPath();
        ctx.moveTo(0, r * 0.9);
        ctx.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.5, -r * 1.1, 0, -r * 0.4);
        ctx.bezierCurveTo(r * 0.5, -r * 1.1, r * 1.4, -r * 0.1, 0, r * 0.9);
        ctx.stroke();
        break;
      case 'xp':
        ctx.beginPath();
        for (var k = 0; k < 5; k++) {
          var a = -Math.PI / 2 + k * TAU / 5;
          var a2 = a + TAU / 10;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.lineTo(Math.cos(a2) * r * 0.45, Math.sin(a2) * r * 0.45);
        }
        ctx.closePath(); ctx.stroke();
        break;
      case 'magnet':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.75, Math.PI * 0.15, Math.PI * 0.85, false); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r * 0.72, r * 0.3); ctx.lineTo(-r * 0.72, r * 0.8);
        ctx.moveTo(r * 0.72, r * 0.3); ctx.lineTo(r * 0.72, r * 0.8); ctx.stroke();
        break;
      case 'dash':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0.6, 5.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.15); ctx.lineTo(r * 0.85, r * 0.35); ctx.lineTo(r * 0.2, r * 0.5); ctx.stroke();
        break;
      case 'proj':
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r * 0.5, 0); ctx.moveTo(r * 0.1, -r * 0.45); ctx.lineTo(r * 0.65, 0); ctx.lineTo(r * 0.1, r * 0.45); ctx.stroke();
        break;
      case 'multi':
        for (var m = -1; m <= 1; m++) {
          ctx.beginPath(); ctx.moveTo(-r * 0.8, m * r * 0.55); ctx.lineTo(r * 0.8, m * r * 0.55); ctx.stroke();
        }
        break;
      case 'pierce':
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r * 0.2, -r * 0.5); ctx.lineTo(r, 0); ctx.lineTo(r * 0.2, r * 0.5); ctx.stroke();
        break;
      case 'crit':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(-r * 0.65, 0); ctx.moveTo(r * 0.65, 0); ctx.lineTo(r, 0);
        ctx.moveTo(0, -r); ctx.lineTo(0, -r * 0.65); ctx.moveTo(0, r * 0.65); ctx.lineTo(0, r); ctx.stroke();
        break;
      case 'surge':
        ctx.beginPath(); ctx.moveTo(-r * 0.2, -r); ctx.lineTo(r * 0.35, -r * 0.1); ctx.lineTo(-r * 0.15, -r * 0.1);
        ctx.lineTo(r * 0.25, r); ctx.lineTo(-r * 0.4, r * 0.05); ctx.lineTo(r * 0.05, r * 0.05); ctx.closePath(); ctx.stroke();
        break;
      case 'thorns':
        for (var th = 0; th < 8; th++) {
          var ta = th * TAU / 8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ta) * r * 0.35, Math.sin(ta) * r * 0.35);
          ctx.lineTo(Math.cos(ta) * r, Math.sin(ta) * r); ctx.stroke();
        }
        break;
      case 'size':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, TAU); ctx.stroke();
        break;
      case 'slow':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.6); ctx.moveTo(0, 0); ctx.lineTo(r * 0.45, r * 0.2); ctx.stroke();
        break;
      case 'homing':
        ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0.2, 1.9); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0.2, 1.9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.3, -r * 0.8); ctx.stroke();
        break;
      case 'boom':
        for (var b = 0; b < 8; b++) {
          var ba = b * TAU / 8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ba) * r * 0.3, Math.sin(ba) * r * 0.3);
          ctx.lineTo(Math.cos(ba) * r * (b % 2 ? 0.6 : 0.95), Math.sin(ba) * r * (b % 2 ? 0.6 : 0.95));
          ctx.stroke();
        }
        break;
      case 'dice':
        ctx.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
        ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.32, r * 0.14, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.32, r * 0.32, r * 0.14, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, TAU); ctx.fill();
        break;
      case 'weapon':
        ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.55); ctx.lineTo(r * 0.9, r * 0.55);
        ctx.moveTo(-r * 0.9, r * 0.55); ctx.lineTo(r * 0.9, -r * 0.55); ctx.stroke();
        break;
      default:
        ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  };

  /* ------------------------------------------------------------------ *
   * Backdrop for menus
   * ------------------------------------------------------------------ */
  function menuBackdrop(ctx, opt) {
    opt = opt || {};
    var fill = opt.fill || 'rgba(4,7,14,0.55)';
    ctx.save();
    // Dim edge to edge. Menus are laid out in the 1280x720 design space, which
    // leaves the sides of a 19.5:9 phone outside it; filling only the design
    // rect left a visible seam down the screen on those phones.
    ctx.setTransform(V.engine.dpr, 0, 0, V.engine.dpr, 0, 0);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, V.engine.w, V.engine.h);
    ctx.restore();
    ctx.save();
    // faint grid horizon
    ctx.strokeStyle = 'rgba(90,180,230,0.05)';
    ctx.lineWidth = 1;
    var gx = 0;
    ctx.beginPath();
    for (var x = 0; x <= VW; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, VH); }
    for (var y = 0; y <= VH; y += 64) { ctx.moveTo(0, y); ctx.lineTo(VW, y); }
    ctx.stroke();
    ctx.restore();
  }

  /* A slowly turning ship silhouette used on the title screen. */
  function heroShip(ctx, x, y, tt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tt * 0.22) * 0.08 - 0.25);
    ctx.scale(3.6, 3.6);
    // flame
    ctx.globalCompositeOperation = 'lighter';
    var f = 12 + Math.sin(tt * 24) * 4;
    var grd = ctx.createLinearGradient(-9, 0, -9 - f, 0);
    grd.addColorStop(0, 'rgba(140,250,255,0.85)');
    grd.addColorStop(0.5, 'rgba(80,160,255,0.35)');
    grd.addColorStop(1, 'rgba(60,90,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-8 - f, 0); ctx.lineTo(-8, 4); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10,32,44,0.9)';
    ctx.strokeStyle = 'rgba(140,250,255,0.9)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-4, -9); ctx.lineTo(-11, -4); ctx.lineTo(-7, 0);
    ctx.lineTo(-11, 4); ctx.lineTo(-4, 9); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(230,255,255,0.95)';
    ctx.beginPath(); ctx.arc(1, 0, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * Title
   * ------------------------------------------------------------------ */
  U.drawTitle = function (ctx, save, best) {
    menuBackdrop(ctx, { fill: 'rgba(3,5,11,0.35)' });

    // wordmark
    var cx = 70, cy = 210;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    V.engine.txt(ctx, 'VOIDLINE', cx + 2, cy + 2, { size: 104, weight: 800, color: '#ff2d6e', spacing: 10 });
    ctx.globalAlpha = 0.45;
    V.engine.txt(ctx, 'VOIDLINE', cx - 2, cy - 2, { size: 104, weight: 800, color: '#2de5ff', spacing: 10 });
    ctx.restore();
    V.engine.txt(ctx, 'VOIDLINE', cx, cy, { size: 104, weight: 800, color: '#f2fbff', spacing: 10, glow: true, glowColor: 'rgba(120,240,255,0.9)', glowBlur: 34 });

    V.engine.txt(ctx, 'A ROGUELITE SHOOTER IN ONE PAGE OF CODE', cx + 4, cy + 44, {
      size: 15, color: 'rgba(150,220,245,0.75)', spacing: 6, weight: 600
    });
    V.engine.txt(ctx, 'Clear decks. Take the cards. Break the Warden.', cx + 4, cy + 74, {
      size: 14, color: 'rgba(120,160,190,0.55)', spacing: 1
    });

    heroShip(ctx, 1000, 250, t);

    // right-hand brief, so the title screen says what the game is
    ctx.save();
    U.panel(ctx, 860, 372, 350, 196, { fill: 'rgba(6,12,20,0.55)', stroke: 'rgba(120,220,255,0.16)' });
    V.engine.txt(ctx, 'THE RUN', 886, 402, { size: 10, color: C.cyan, mono: true, spacing: 3, weight: 700 });
    var rows = [
      ['10 DECKS', 'two rooms each'],
      ['BOSSES', 'deck 5 and deck 10'],
      ['6 WEAPONS', 'unlocked with cores'],
      ['30 CARDS', 'plus 5 stat points a level']
    ];
    for (var ri = 0; ri < rows.length; ri++) {
      var ry = 432 + ri * 32;
      V.engine.txt(ctx, rows[ri][0], 886, ry, { size: 13, weight: 700, color: 'rgba(225,244,255,0.9)', spacing: 1.2 });
      V.engine.txt(ctx, rows[ri][1], 1182, ry, { size: 11, align: 'right', color: 'rgba(140,175,200,0.6)' });
    }
    ctx.restore();

    var bx = 70, by = 350;
    U.button(ctx, 'start', bx, by, 320, 66, 'START RUN', { size: 22, accent: C.cyan });
    U.button(ctx, 'hangar', bx, by + 82, 320, 54, 'HANGAR', { size: 16, sub: 'weapon & perk unlocks' });
    U.button(ctx, 'settings', bx, by + 148, 320, 54, 'SETTINGS', { size: 16, sub: 'sound, motion, aim assist' });

    // stats strip
    var stats = save || V.meta.stats();
    ctx.save();
    U.panel(ctx, 70, 596, 700, 62, { fill: 'rgba(6,10,18,0.6)' });
    var items = [
      ['CORES', V.fmtNum(stats.cores)],
      ['BEST DECK', (stats.best.deck || 0) + '/' + V.DECKS],
      ['BEST SCORE', V.fmtNum(stats.best.score || 0)],
      ['RUNS', '' + (stats.runs || 0)],
      ['WARDEN KILLS', '' + (stats.bosses || 0)]
    ];
    for (var i = 0; i < items.length; i++) {
      var ix = 96 + i * 137;
      V.engine.txt(ctx, items[i][0], ix, 618, { size: 10, color: 'rgba(130,180,210,0.6)', spacing: 2, mono: true });
      V.engine.txt(ctx, items[i][1], ix, 642, { size: 20, color: C.white, weight: 700, mono: true });
    }
    ctx.restore();

    V.engine.txt(ctx, 'WASD move  •  MOUSE aim  •  CLICK fire  •  SPACE dash  •  SHIFT surge  •  ESC pause',
      70, 692, { size: 12, color: 'rgba(120,160,190,0.5)', spacing: 1.6, mono: true });
    V.engine.txt(ctx, 'TOUCH: two sticks, dash + surge pads', 1210, 692, {
      size: 12, color: 'rgba(120,160,190,0.5)', align: 'right', mono: true, spacing: 1.2
    });
  };

  /* ------------------------------------------------------------------ *
   * Hangar
   * ------------------------------------------------------------------ */
  U.drawHangar = function (ctx, run, selected, save) {
    menuBackdrop(ctx, { fill: 'rgba(3,5,11,0.82)' });
    V.engine.txt(ctx, 'HANGAR', 64, 74, { size: 38, weight: 800, color: C.white, spacing: 6, glow: true, glowColor: 'rgba(120,240,255,0.6)', glowBlur: 22 });
    V.engine.txt(ctx, 'permanent unlocks — they carry into every run', 66, 98, { size: 12, color: 'rgba(140,180,205,0.6)', spacing: 2 });

    // cores
    ctx.save();
    U.panel(ctx, 1040, 40, 190, 50, { fill: 'rgba(10,20,30,0.85)', stroke: 'rgba(255,224,138,0.4)' });
    V.engine.txt(ctx, 'CORES', 1058, 62, { size: 9, color: 'rgba(255,224,138,0.7)', spacing: 2, mono: true });
    V.engine.txt(ctx, V.fmtNum(save.cores), 1058, 82, { size: 21, color: C.gold, weight: 700, mono: true });
    U.icon(ctx, 'boom', 1196, 66, 18, 'rgba(255,224,138,0.9)');
    ctx.restore();

    var ICONS = { pulse: 'proj', scatter: 'multi', rail: 'pierce', plasma: 'boom', drones: 'homing', chain: 'surge' };

    // ---- weapons
    V.engine.txt(ctx, 'WEAPONS', 64, 146, { size: 13, color: C.cyan, spacing: 4, weight: 700 });
    var wx = 64, wy = 160, ww = 556, wh = 62, wgap = 8;
    for (var i = 0; i < V.WEAPON_LIST.length; i++) {
      var id = V.WEAPON_LIST[i];
      var w = V.WEAPONS[id];
      var y = wy + i * (wh + wgap);
      var owned = V.meta.hasWeapon(id);
      var isSel = selected === id;
      var cost = V.meta.WEAPON_COST[id];
      var hov = isHover('wpn:' + id);
      ctx.save();
      addHit('wpn:' + id, wx, y, ww, wh);
      ctx.fillStyle = isSel ? 'rgba(18,56,68,0.9)' : hov ? 'rgba(14,34,48,0.9)' : 'rgba(8,16,26,0.78)';
      V.roundRect(ctx, wx, y, ww, wh, 8); ctx.fill();
      ctx.strokeStyle = isSel ? w.color : owned ? 'rgba(120,220,255,0.26)' : 'rgba(120,150,170,0.16)';
      ctx.lineWidth = isSel ? 2.2 : 1.2;
      ctx.stroke();
      // colour bar
      ctx.fillStyle = V.hexRgba(w.color, owned ? 0.85 : 0.3);
      V.roundRect(ctx, wx, y + 8, 3, wh - 16, 2); ctx.fill();
      // icon
      U.icon(ctx, ICONS[id] || 'weapon', wx + 30, y + wh / 2, 20, owned ? w.color : 'rgba(140,170,190,0.4)');
      V.engine.txt(ctx, w.name, wx + 56, y + 26, {
        size: 16, weight: 700, color: owned ? C.white : 'rgba(180,200,215,0.7)', spacing: 1.8
      });
      V.engine.txt(ctx, w.tag, wx + 56, y + 43, { size: 10, color: 'rgba(140,180,205,0.55)', mono: true, spacing: 0.8 });
      if (!owned) {
        var afford = save.cores >= cost;
        V.engine.txt(ctx, cost + ' CORES', wx + ww - 16, y + 26, {
          size: 13, weight: 700, align: 'right', mono: true, color: afford ? C.gold : 'rgba(255,120,140,0.7)'
        });
        V.engine.txt(ctx, afford ? 'CLICK TO UNLOCK' : 'NOT ENOUGH CORES', wx + ww - 16, y + 43, {
          size: 8.5, align: 'right', mono: true, spacing: 1.2, color: afford ? 'rgba(255,224,138,0.6)' : 'rgba(255,120,140,0.45)'
        });
      } else if (isSel) {
        V.engine.txt(ctx, 'EQUIPPED', wx + ww - 16, y + 28, { size: 11, weight: 700, align: 'right', spacing: 2, color: w.color });
      } else {
        V.engine.txt(ctx, 'CLICK TO EQUIP', wx + ww - 16, y + 28, { size: 9, align: 'right', spacing: 1.2, color: 'rgba(140,180,205,0.55)', mono: true });
      }
      ctx.restore();
    }

    // ---- perks
    V.engine.txt(ctx, 'PERKS', 664, 146, { size: 13, color: C.purple, spacing: 4, weight: 700 });
    var px = 664, py = 160, pw = 552, ph = 46, pgap = 7;
    for (var j = 0; j < V.meta.PERKS.length; j++) {
      var pk = V.meta.PERKS[j];
      var yy = py + j * (ph + pgap);
      var has = V.meta.hasPerk(pk.id);
      var afford2 = save.cores >= pk.cost;
      var hov2 = isHover('perk:' + pk.id);
      ctx.save();
      addHit('perk:' + pk.id, px, yy, pw, ph);
      ctx.fillStyle = has ? 'rgba(30,24,46,0.85)' : hov2 ? 'rgba(16,26,42,0.9)' : 'rgba(8,14,24,0.78)';
      V.roundRect(ctx, px, yy, pw, ph, 8); ctx.fill();
      ctx.strokeStyle = has ? 'rgba(201,168,255,0.5)' : 'rgba(120,180,220,0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + 21, yy + ph / 2, 4.5, 0, TAU);
      ctx.fillStyle = has ? C.purple : 'rgba(120,150,170,0.35)';
      ctx.fill();
      V.engine.txt(ctx, pk.name, px + 38, yy + 20, { size: 13, weight: 700, color: has ? '#e6dcff' : 'rgba(200,215,230,0.85)', spacing: 1.4 });
      V.engine.txt(ctx, pk.desc, px + 38, yy + 35, { size: 10, color: 'rgba(140,170,195,0.6)' });
      if (has) {
        V.engine.txt(ctx, 'ACTIVE', px + pw - 14, yy + 27, { size: 10, align: 'right', color: C.green, spacing: 2, weight: 700 });
      } else {
        V.engine.txt(ctx, pk.cost + 'c', px + pw - 14, yy + 27, {
          size: 13, align: 'right', mono: true, weight: 700,
          color: afford2 ? C.gold : 'rgba(255,120,140,0.6)'
        });
      }
      ctx.restore();
    }

    // ---- starting loadout strip
    ctx.save();
    U.panel(ctx, 664, 508, 552, 54, { fill: 'rgba(6,12,20,0.65)' });
    V.engine.txt(ctx, 'STARTING LOADOUT', 680, 528, { size: 9, color: 'rgba(130,180,210,0.6)', spacing: 2, mono: true });
    V.engine.txt(ctx, V.WEAPONS[selected].name, 680, 548, { size: 17, weight: 700, color: V.WEAPONS[selected].color, spacing: 2 });
    V.engine.txt(ctx, '10 decks  ·  bosses on 5 and 10', 1198, 540, { size: 9, align: 'right', color: 'rgba(130,180,210,0.5)', mono: true, spacing: 1 });
    ctx.restore();

    U.button(ctx, 'launch', 64, 600, 320, 56, 'LAUNCH RUN', { size: 19, accent: C.green });
    U.button(ctx, 'back', 400, 600, 170, 56, 'BACK', { size: 14 });
    V.engine.txt(ctx, 'Cores are earned every run, win or lose.', 664, 600, {
      size: 10, color: 'rgba(130,165,190,0.45)', mono: true
    });
  };

  /* ------------------------------------------------------------------ *
   * Upgrade cards
   * ------------------------------------------------------------------ */
  U.drawCards = function (ctx, run, cards, opt) {
    opt = opt || {};
    ctx.save();
    var bg = ctx.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, 'rgba(4,8,16,0.94)');
    bg.addColorStop(0.5, 'rgba(3,6,12,0.90)');
    bg.addColorStop(1, 'rgba(2,4,9,0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();

    V.engine.txt(ctx, opt.title || 'CHOOSE AN UPGRADE', VW / 2, 100, {
      size: 28, weight: 800, color: C.white, align: 'center', spacing: 6, glow: true, glowColor: 'rgba(120,240,255,0.55)', glowBlur: 20
    });
    V.engine.txt(ctx, opt.sub || ('DECK ' + V.pad2(run.depth) + '  ·  LEVEL ' + run.player.level + '  ·  ' + V.fmtNum(run.score) + ' SCORE'),
      VW / 2, 130, { size: 12, color: 'rgba(140,180,205,0.6)', align: 'center', spacing: 2.4, mono: true });

    var n = cards.length;
    var cw = 300, ch = 330, gap = 30;
    var totalW = n * cw + (n - 1) * gap;
    var startX = (VW - totalW) / 2;
    var y = 214;

    for (var i = 0; i < n; i++) {
      var c = cards[i];
      var x = startX + i * (cw + gap);
      var id = 'card:' + i;
      var hov = isHover(id);
      var rc = [C.cyan, C.purple, C.gold][c.rarity] || C.cyan;
      var lift = hov ? -10 : 0;
      ctx.save();
      addHit(id, x, y, cw, ch);
      // glow bed
      if (hov) {
        ctx.globalCompositeOperation = 'lighter';
        V.engine.drawGlow(ctx, x + cw / 2, y + ch / 2, cw * 0.8, V.hexRgba(rc, 0.28), 0.8);
        ctx.globalCompositeOperation = 'source-over';
      }
      var g = ctx.createLinearGradient(x, y, x, y + ch);
      g.addColorStop(0, hov ? 'rgba(22,44,60,0.96)' : 'rgba(10,20,32,0.95)');
      g.addColorStop(1, 'rgba(5,10,18,0.97)');
      ctx.fillStyle = g;
      V.roundRect(ctx, x, y + lift, cw, ch, 12);
      ctx.fill();
      ctx.strokeStyle = hov ? rc : V.hexRgba(rc, 0.4);
      ctx.lineWidth = hov ? 2.4 : 1.4;
      ctx.stroke();

      // top strip
      ctx.fillStyle = V.hexRgba(rc, hov ? 0.5 : 0.22);
      V.roundRect(ctx, x + 1, y + lift + 1, cw - 2, 5, 3);
      ctx.fill();

      // rarity label
      V.engine.txt(ctx, ['COMMON', 'RARE', 'EPIC'][c.rarity], x + cw / 2, y + lift + 34, {
        size: 10, align: 'center', spacing: 3, color: V.hexRgba(rc, 0.85), mono: true, weight: 700
      });

      // icon disc
      ctx.save();
      ctx.translate(x + cw / 2, y + lift + 96);
      ctx.globalCompositeOperation = 'lighter';
      V.engine.drawGlow(ctx, 0, 0, 54, V.hexRgba(rc, 0.30), 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = V.hexRgba(rc, 0.6);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke();
      U.icon(ctx, c.icon, 0, 0, 40, rc);
      ctx.restore();

      // name (wrap if long)
      var nameSize = c.name.length > 14 ? 19 : 23;
      V.engine.txt(ctx, c.name, x + cw / 2, y + lift + 176, {
        size: nameSize, weight: 800, align: 'center', color: hov ? '#ffffff' : C.white, spacing: 2.5
      });
      V.engine.txt(ctx, c.tag ? c.tag : '', x + cw / 2, y + lift + 198, {
        size: 11, align: 'center', color: 'rgba(140,180,205,0.55)', mono: true, spacing: 1.4
      });

      wrapText(ctx, c.desc, x + cw / 2, y + lift + 240, cw - 66, 20, {
        size: 14, align: 'center', color: 'rgba(190,215,235,0.85)'
      });

      if (run.upgrades && run.upgrades.indexOf(c.id) >= 0) {
        var st = V.upgrades.stacks(run, c.id);
        V.engine.txt(ctx, 'OWNED ×' + st, x + cw / 2, y + lift + ch - 24, {
          size: 11, align: 'center', color: V.hexRgba(rc, 0.9), mono: true, spacing: 2
        });
      } else {
        // action rail at the foot of the card
        ctx.strokeStyle = V.hexRgba(rc, hov ? 0.5 : 0.18);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 26, y + lift + ch - 44);
        ctx.lineTo(x + cw - 26, y + lift + ch - 44);
        ctx.stroke();
        V.engine.txt(ctx, hov ? 'CLICK TO TAKE' : 'TAKE  ·  ' + (i + 1), x + cw / 2, y + lift + ch - 20, {
          size: 11, align: 'center', color: hov ? 'rgba(210,245,255,0.9)' : 'rgba(180,230,255,0.45)', mono: true, spacing: 2
        });
      }
      ctx.restore();
    }

    var rerolls = run.mods ? run.mods.rerolls : 0;
    if (rerolls > 0) {
      U.button(ctx, 'reroll', VW / 2 - 90, 620, 180, 44, 'REROLL  (' + rerolls + ')', { size: 13, accent: C.green });
    } else {
      V.engine.txt(ctx, 'NO REROLLS', VW / 2, 646, { size: 10, align: 'center', color: 'rgba(130,165,190,0.35)', mono: true, spacing: 2 });
    }
    V.engine.txt(ctx, '1  2  3  to pick  ·  R to reroll', VW / 2, 692, {
      size: 11, align: 'center', color: 'rgba(120,160,190,0.4)', mono: true, spacing: 1.6
    });
  };

  function wrapText(ctx, text, x, y, maxW, lh, o) {
    var words = text.split(' ');
    var line = '';
    var yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (V.engine.measure(ctx, test, o.size, 400) > maxW && line) {
        V.engine.txt(ctx, line, x, yy, o);
        line = words[i];
        yy += lh;
      } else line = test;
    }
    if (line) V.engine.txt(ctx, line, x, yy, o);
  }

  /* ------------------------------------------------------------------ *
   * Level up
   * ------------------------------------------------------------------ */
  U.drawLevelUp = function (ctx, run) {
    var p = run.player;
    ctx.save();
    ctx.fillStyle = 'rgba(3,8,14,0.72)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();

    V.engine.txt(ctx, 'LEVEL ' + p.level, VW / 2, 190, {
      size: 56, weight: 800, align: 'center', color: C.white, spacing: 8,
      glow: true, glowColor: 'rgba(160,255,220,0.7)', glowBlur: 26
    });
    V.engine.txt(ctx, p.statPoints + ' STAT POINT' + (p.statPoints === 1 ? '' : 'S') + ' — SPEND THEM', VW / 2, 226, {
      size: 13, align: 'center', color: 'rgba(160,230,205,0.75)', spacing: 3, mono: true
    });

    var stats = V.STATS;
    var bw = 190, gap = 18;
    var total = stats.length * bw + (stats.length - 1) * gap;
    var sx = (VW - total) / 2;
    for (var i = 0; i < stats.length; i++) {
      var key = stats[i];
      var x = sx + i * (bw + gap);
      var id = 'stat:' + key;
      var hov = isHover(id);
      var val = p.stats[key];
      ctx.save();
      addHit(id, x, 280, bw, 220);
      ctx.fillStyle = hov ? 'rgba(22,52,60,0.95)' : 'rgba(8,18,28,0.92)';
      V.roundRect(ctx, x, 280, bw, 220, 10); ctx.fill();
      ctx.strokeStyle = hov ? C.cyan : 'rgba(120,220,255,0.3)';
      ctx.lineWidth = hov ? 2.2 : 1.3;
      ctx.stroke();
      U.icon(ctx, key === 'dmg' ? 'dmg' : key === 'rate' ? 'rate' : key === 'speed' ? 'speed' : key === 'shield' ? 'shield' : 'xp',
        x + bw / 2, 336, 40, hov ? '#ffffff' : C.cyan);
      V.engine.txt(ctx, V.STAT_LABEL[key], x + bw / 2, 396, { size: 13, weight: 700, align: 'center', spacing: 2.4, color: C.white });
      V.engine.txt(ctx, '' + val, x + bw / 2, 440, { size: 34, weight: 800, align: 'center', mono: true, color: hov ? C.green : '#bfe9ff' });
      V.engine.txt(ctx, statHint(key), x + bw / 2, 470, { size: 10, align: 'center', color: 'rgba(140,180,205,0.6)', mono: true, spacing: 1 });
      V.engine.txt(ctx, '1-5', x + bw / 2, 492, { size: 9, align: 'center', color: 'rgba(120,160,190,0.3)', mono: true });
      ctx.restore();
    }
    if (p.statPoints <= 0) {
      U.button(ctx, 'stat:done', VW / 2 - 100, 540, 200, 50, 'CONTINUE', { size: 16, accent: C.green });
    }
  };

  function statHint(key) {
    return { dmg: '+6% damage', rate: '-5% interval', speed: '+4.5% speed', shield: '+9 shield', luck: '+rarity' }[key];
  }

  /* ------------------------------------------------------------------ *
   * Pause / settings
   * ------------------------------------------------------------------ */
  U.drawPause = function (ctx, run, settings) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,6,12,0.74)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
    V.engine.txt(ctx, 'PAUSED', VW / 2, 160, {
      size: 44, weight: 800, align: 'center', color: C.white, spacing: 8, glow: true, glowColor: 'rgba(120,240,255,0.5)', glowBlur: 22
    });
    V.engine.txt(ctx, 'DECK ' + V.pad2(run.depth) + '  ·  ' + V.fmtTime(run.time) + '  ·  ' + V.fmtNum(run.score) + ' SCORE',
      VW / 2, 190, { size: 12, align: 'center', color: 'rgba(150,190,215,0.6)', mono: true, spacing: 2 });

    var x = VW / 2 - 150, y = 240;
    U.button(ctx, 'resume', x, y, 300, 56, 'RESUME', { size: 18, accent: C.green });
    U.button(ctx, 'setting:mute', x, y + 72, 300, 46, 'SOUND: ' + (settings.mute ? 'OFF' : 'ON'), { size: 13 });
    U.button(ctx, 'setting:motion', x, y + 128, 300, 46, 'REDUCED MOTION: ' + (settings.reducedMotion ? 'ON' : 'OFF'), { size: 13 });
    U.button(ctx, 'setting:aim', x, y + 184, 300, 46, 'TOUCH AIM ASSIST: ' + (settings.aimAssist ? 'ON' : 'OFF'), { size: 13 });
    U.button(ctx, 'quit', x, y + 250, 300, 46, 'ABANDON RUN', { size: 13, accent: C.red });
    V.engine.txt(ctx, 'Progress this run is lost; cores are kept.', VW / 2, y + 320, {
      size: 10, align: 'center', color: 'rgba(140,170,195,0.4)', mono: true
    });
  };

  U.drawSettings = function (ctx, settings, fromTitle) {
    menuBackdrop(ctx, { fill: 'rgba(3,6,12,0.8)' });
    V.engine.txt(ctx, 'SETTINGS', 64, 92, { size: 36, weight: 800, color: C.white, spacing: 6, glow: true, glowColor: 'rgba(120,240,255,0.5)', glowBlur: 20 });
    var x = 64, y = 160;
    U.button(ctx, 'setting:mute', x, y, 420, 58, 'SOUND: ' + (settings.mute ? 'OFF' : 'ON'), { size: 15 });
    U.button(ctx, 'setting:motion', x, y + 74, 420, 58, 'REDUCED MOTION: ' + (settings.reducedMotion ? 'ON' : 'OFF'), { size: 15 });
    U.button(ctx, 'setting:aim', x, y + 148, 420, 58, 'TOUCH AIM ASSIST: ' + (settings.aimAssist ? 'ON' : 'OFF'), { size: 15 });
    U.button(ctx, 'setting:quality', x, y + 222, 420, 58, 'GLOW QUALITY: ' + (settings.highQuality ? 'HIGH' : 'FAST'), { size: 15 });

    V.engine.txt(ctx, 'VOIDLINE runs entirely in one page: no downloads, no build step.', x, y + 320, {
      size: 12, color: 'rgba(140,180,205,0.5)'
    });
    V.engine.txt(ctx, 'Best with sound on. Reduced motion removes shake and aberration.', x, y + 342, {
      size: 12, color: 'rgba(140,180,205,0.5)'
    });

    U.button(ctx, 'back', x, 624, 220, 56, 'BACK', { size: 15 });
  };

  /* ------------------------------------------------------------------ *
   * Results
   * ------------------------------------------------------------------ */
  U.drawResults = function (ctx, run, won, earned, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,11,0.82)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();

    var title = won ? 'STATION CLEARED' : 'SIGNAL LOST';
    var col = won ? C.green : C.red;
    V.engine.txt(ctx, title, VW / 2, 150, {
      size: 52, weight: 800, align: 'center', color: won ? '#eafff4' : '#ffe6ec', spacing: 8,
      glow: true, glowColor: won ? 'rgba(125,255,176,0.7)' : 'rgba(255,85,119,0.6)', glowBlur: 28
    });
    V.engine.txt(ctx, won ? 'THE WARDEN IS DUST. THE VOIDLINE IS QUIET.' : 'THE STATION KEEPS YOUR CORES.',
      VW / 2, 186, { size: 13, align: 'center', color: 'rgba(160,200,225,0.6)', spacing: 3 });

    // stat blocks
    var rows = [
      ['DECK', run.depth + ' / ' + V.DECKS],
      ['TIME', V.fmtTime(run.time)],
      ['KILLS', '' + run.kills],
      ['SCORE', V.fmtNum(run.score)],
      ['LEVEL', '' + run.player.level],
      ['CORES EARNED', '+' + earned]
    ];
    var bw = 190, gap = 16, cols = 3;
    var totalW = cols * bw + (cols - 1) * gap;
    var sx = (VW - totalW) / 2;
    for (var i = 0; i < rows.length; i++) {
      var cx = sx + (i % cols) * (bw + gap);
      var cy = 240 + Math.floor(i / cols) * 100;
      ctx.save();
      U.panel(ctx, cx, cy, bw, 84, { fill: 'rgba(8,16,26,0.8)' });
      V.engine.txt(ctx, rows[i][0], cx + bw / 2, cy + 28, { size: 10, align: 'center', color: 'rgba(130,180,210,0.6)', spacing: 2.4, mono: true });
      V.engine.txt(ctx, rows[i][1], cx + bw / 2, cy + 62, { size: 26, align: 'center', weight: 800, mono: true, color: i === 5 ? C.gold : C.white });
      ctx.restore();
    }

    // bests + unlocks line
    var st = V.meta.stats();
    V.engine.txt(ctx, 'BEST DECK ' + st.best.deck + '   ·   BEST SCORE ' + V.fmtNum(st.best.score) + '   ·   CORES BANKED ' + V.fmtNum(st.cores),
      VW / 2, 460, { size: 12, align: 'center', color: 'rgba(150,190,215,0.55)', mono: true, spacing: 1.6 });

    var by = 500;
    U.button(ctx, 'retry', VW / 2 - 330, by, 200, 62, 'RUN AGAIN', { size: 16, accent: C.green });
    U.button(ctx, 'hangar', VW / 2 - 100, by, 200, 62, 'HANGAR', { size: 16 });
    U.button(ctx, 'title', VW / 2 + 130, by, 200, 62, 'TITLE', { size: 16 });

    V.engine.txt(ctx, 'Cores buy weapons and perks in the hangar — they persist across runs.', VW / 2, 606, {
      size: 11, align: 'center', color: 'rgba(130,165,190,0.45)', mono: true
    });
  };

  /* ------------------------------------------------------------------ *
   * HUD
   * ------------------------------------------------------------------ */
  var toast = { text: '', color: '#fff', t: 0, life: 1 };
  U.toast = function (text, color) {
    toast.text = text;
    toast.color = color || '#fff';
    toast.t = 0;
    toast.life = 2.1;
  };

  U.drawHUD = function (ctx, run, dt) {
    var E = V.engine;
    var v = E.view;
    var b = run.room.bounds;
    var ax = v.x + b.x * v.scale, ay = v.y + b.y * v.scale;
    var aw = b.w * v.scale, ah = b.h * v.scale;
    var s = V.clamp(Math.min(aw, ah) / 660, 0.78, 1.5);
    var p = run.player;

    // toast
    if (toast.text) {
      toast.t += dt;
      var k = toast.t / toast.life;
      if (k > 1) { toast.text = ''; }
      else {
        var a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
        ctx.save();
        ctx.globalAlpha = a;
        var toastY = run.boss ? ay + 74 * s : ay + 56 * s;
        V.engine.txt(ctx, toast.text, ax + aw / 2, toastY, {
          size: 20 * s, weight: 700, align: 'center', color: toast.color, spacing: 5 * s,
          glow: true, glowColor: toast.color, glowBlur: 18
        });
        ctx.restore();
      }
    }

    // ---- left: health / shield / level / xp
    var hx = ax + 16 * s, hy = ay + 16 * s;
    var hpW = 200 * s, hpH = 12 * s;
    ctx.save();
    ctx.fillStyle = 'rgba(4,8,14,0.42)';
    V.roundRect(ctx, hx - 10 * s, hy - 10 * s, hpW + 20 * s, 54 * s, 8 * s);
    ctx.fill();

    var hpFrac = p.hp / p.maxHp;
    U.bar(ctx, hx, hy, hpW, hpH, hpFrac, hpFrac < 0.3 ? '#ff4d6d' : '#8fffc4', { ticks: 5 });
    V.engine.txt(ctx, Math.ceil(p.hp) + ' / ' + p.maxHp, hx + hpW - 2, hy - 5 * s, {
      size: 10 * s, align: 'right', color: 'rgba(200,240,225,0.7)', mono: true
    });
    if (p.maxShield > 0) {
      U.bar(ctx, hx, hy + 17 * s, hpW, 7 * s, p.shield / p.maxShield, '#6fb6ff');
    }
    var ly = hy + (p.maxShield > 0 ? 32 : 21) * s;
    ctx.fillStyle = 'rgba(10,22,34,0.8)';
    V.roundRect(ctx, hx, ly, 44 * s, 18 * s, 4 * s); ctx.fill();
    V.engine.txt(ctx, 'LV ' + p.level, hx + 22 * s, ly + 13 * s, {
      size: 9.5 * s, align: 'center', color: C.cyan, mono: true, weight: 700
    });
    U.bar(ctx, hx + 50 * s, ly + 6 * s, hpW - 50 * s, 6 * s, p.xp / p.xpNext, 'rgba(160,255,220,0.85)', { glow: false });
    if (p.statPoints > 0) {
      V.engine.txt(ctx, '+ ' + p.statPoints + ' STAT', hx + 50 * s, ly + 26 * s, {
        size: 9 * s, color: C.green, mono: true, spacing: 1
      });
    }
    ctx.restore();

    // ---- right: deck, score, kills, clock
    var rx = ax + aw - 16 * s;
    ctx.save();
    ctx.fillStyle = 'rgba(4,8,14,0.42)';
    V.roundRect(ctx, rx - 150 * s, ay + 10 * s, 160 * s, 66 * s, 8 * s);
    ctx.fill();
    V.engine.txt(ctx, 'DECK ' + V.pad2(run.depth) + ' / ' + V.DECKS, rx, ay + 26 * s, {
      size: 12 * s, align: 'right', color: C.white, mono: true, weight: 700, spacing: 1.6
    });
    V.engine.txt(ctx, V.fmtNum(run.score), rx, ay + 48 * s, {
      size: 20 * s, align: 'right', color: C.gold, mono: true, weight: 700
    });
    V.engine.txt(ctx, V.fmtTime(run.time) + '  ·  ' + run.kills + ' KILLS', rx, ay + 66 * s, {
      size: 9.5 * s, align: 'right', color: 'rgba(150,190,215,0.6)', mono: true, spacing: 1.2
    });
    ctx.restore();

    // ---- weapon + abilities
    var touch = V.input.touchMode;
    var wy = touch ? ay + 112 * s : ay + ah - 18 * s;
    var wdef = V.WEAPONS[p.weaponId];
    ctx.save();
    if (touch) {
      V.engine.txt(ctx, wdef.name, ax + 18 * s, wy + 14 * s, {
        size: 11 * s, color: wdef.color, mono: true, weight: 700, spacing: 1.4
      });
    } else {
      ctx.fillStyle = 'rgba(4,8,14,0.42)';
      V.roundRect(ctx, ax + 8 * s, wy - 46 * s, 128 * s, 58 * s, 8 * s);
      ctx.fill();
      V.engine.txt(ctx, wdef.name, ax + 18 * s, wy + 2 * s, {
        size: 11 * s, color: wdef.color, mono: true, weight: 700, spacing: 1.4
      });
    }
    if (!touch) {
      var cd = p.dashCd / (p.dashMaxCd * run.mods.dashCd);
      var sc = p.surgeCd / (p.surgeMaxCd * run.mods.surgeCd);
      drawAbility(ctx, ax + 18 * s, wy - 38 * s, 26 * s, 'SPACE', cd, C.cyan, 'dash');
      drawAbility(ctx, ax + 50 * s, wy - 38 * s, 26 * s, 'SHIFT', sc, '#a8ffcf', 'surge');
    }
    ctx.restore();

    // ---- minimap (bottom right, inside the arena)
    drawMinimap(ctx, run, ax, ay, aw, ah, s);

    // ---- boss bar
    if (run.boss && !run.boss.dead) {
      var bs = run.boss;
      var bw = Math.min(420 * s, aw * 0.5), bh = 9 * s;
      var bx = ax + aw / 2 - bw / 2, by = ay + 34 * s;
      V.engine.txt(ctx, 'THE WARDEN' + (bs.phase === 2 ? '   ·   PHASE II' : ''), ax + aw / 2, by - 7 * s, {
        size: 10 * s, align: 'center', color: '#ff9db3', mono: true, weight: 700, spacing: 3
      });
      var frac = bs.hp / bs.maxHp;
      U.bar(ctx, bx, by, bw, bh, frac, frac > 0.5 ? '#ff5577' : '#ff2d5e', { glow: true });
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(bx + bw * 0.5 - 1, by - 2 * s, 2, bh + 4 * s);
    }

    // ---- first-run control hint
    if (run.depth === 1 && run.time < 8 && run.kills < 3) {
      var ha = Math.min(1, (8 - run.time) / 2) * 0.8;
      ctx.save();
      ctx.globalAlpha = ha;
      var hint = touch
        ? 'LEFT STICK MOVE  ·  RIGHT STICK AIM + FIRE  ·  DASH / SURGE PADS'
        : 'WASD MOVE  ·  MOUSE AIM  ·  HOLD CLICK TO FIRE  ·  SPACE DASH  ·  SHIFT SURGE';
      V.engine.txt(ctx, hint, ax + aw / 2, touch ? ay + ah - 8 * s : ay + ah - 74 * s, {
        size: 10 * s, align: 'center', color: 'rgba(170,220,245,0.7)', mono: true, spacing: 1.2
      });
      ctx.restore();
    }

    // ---- touch controls
    if (V.input.touchMode) drawTouch(ctx);
  };

  function drawAbility(ctx, x, y, size, key, cdFrac, color, kind) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,16,26,0.75)';
    V.roundRect(ctx, x, y, size, size, 6);
    ctx.fill();
    ctx.strokeStyle = V.hexRgba(color, 0.5);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    U.icon(ctx, kind, x + size / 2, y + size / 2, size * 0.5, V.hexRgba(color, 0.9));
    if (cdFrac > 0) {
      ctx.fillStyle = 'rgba(4,8,14,0.72)';
      ctx.fillRect(x, y + size * (1 - V.clamp(cdFrac, 0, 1)), size, size * V.clamp(cdFrac, 0, 1));
    }
    ctx.restore();
  }

  function drawMinimap(ctx, run, ax, ay, aw, ah, s) {
    var map = V.rooms.floorMap(run);
    var small = ah < 470;
    var mw = (small ? 62 : 86) * s, rowH = (small ? 8.5 : 13) * s;
    var x = ax + aw - mw - 22 * s;
    var y = small ? ay + 82 * s : ay + ah - 18 * s - map.length * rowH - 18 * s;
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,20,0.55)';
    V.roundRect(ctx, x - 8 * s, y - 12 * s, mw + 16 * s, map.length * rowH + 22 * s, 6 * s);
    ctx.fill();
    V.engine.txt(ctx, 'STATION', x, y - 2 * s, { size: 8 * s, color: 'rgba(140,180,205,0.5)', mono: true, spacing: 2 });
    for (var i = 0; i < map.length; i++) {
      var row = map[i];
      var yy = y + 10 * s + i * rowH;
      var col = row.current ? 'rgba(126,232,255,0.9)' : row.done ? 'rgba(125,255,176,0.45)' : 'rgba(90,120,145,0.25)';
      ctx.fillStyle = col;
      var w = row.current ? mw * 0.9 : mw * 0.66;
      V.roundRect(ctx, x, yy, w, rowH - 4 * s, 2 * s);
      ctx.fill();
      if (row.boss) {
        ctx.fillStyle = row.done ? 'rgba(125,255,176,0.8)' : 'rgba(255,85,119,0.9)';
        ctx.beginPath();
        ctx.arc(x + w + 5 * s, yy + (rowH - 4 * s) / 2, 2.2 * s, 0, TAU);
        ctx.fill();
      }
      if (row.current) {
        V.engine.txt(ctx, 'DECK ' + V.pad2(row.depth), x + mw + 2 * s, yy + rowH - 5 * s, {
          size: 7.5 * s, color: 'rgba(160,225,255,0.7)', mono: true
        });
      }
    }
    ctx.restore();
  }

  function drawTouch(ctx) {
    var E = V.engine;
    var h = E.h, w = E.w;
    var s = V.clamp(Math.min(w, h) / 420, 0.85, 1.4);
    var r = Math.min(54, h * 0.15);
    var baseY = h - r - 14 * s;
    var lx = r + 30 * s, rx = w - r - 30 * s;

    drawStick(ctx, V.input.leftStick(), lx, baseY, r, 'MOVE');
    drawStick(ctx, V.input.rightStick(), rx, baseY, r, 'AIM');

    // Ability pads hug the bottom edge, one by each thumb.
    var run = V.game.run;
    var dashCd = 0, surgeCd = 0;
    if (run) {
      dashCd = V.clamp(run.player.dashCd / (run.player.dashMaxCd * run.mods.dashCd), 0, 1);
      surgeCd = V.clamp(run.player.surgeCd / (run.player.surgeMaxCd * run.mods.surgeCd), 0, 1);
    }
    var padR = Math.min(23, r * 0.42);
    var dash = { x: rx - r - padR - 6 * s, y: h - padR - 8 * s, r: padR };
    var surge = { x: lx + r + padR + 6 * s, y: h - padR - 8 * s, r: padR };
    V.input.buttons = { dash: dash, surge: surge };
    drawPad(ctx, dash, 'dash', '#7ee8ff', dashCd);
    drawPad(ctx, surge, 'surge', '#a8ffcf', surgeCd);
  }

  function drawStick(ctx, st, x, y, r, label) {
    ctx.save();
    var ox = st ? st.ox : x, oy = st ? st.oy : y;
    ctx.globalAlpha = st ? 0.5 : 0.26;
    ctx.strokeStyle = 'rgba(150,230,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox, oy, r, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(ox, oy, r * 0.38, 0, TAU); ctx.stroke();
    if (st) {
      var dx = st.x - st.ox, dy = st.y - st.oy;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var k = Math.min(1, d / r);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = 'rgba(120,230,255,0.35)';
      ctx.beginPath();
      ctx.arc(ox + dx / d * r * k * 0.7, oy + dy / d * r * k * 0.7, r * 0.34, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = st ? 0.35 : 0.2;
    var labX = V.clamp(ox, 34, V.engine.w - 34);
    V.engine.txt(ctx, label, labX, oy - r - 10, { size: 9, align: 'center', color: '#bfe9ff', mono: true, spacing: 1.4 });
    ctx.restore();
  }

  function drawPad(ctx, pad, kind, color, cd) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = 'rgba(8,18,28,0.72)';
    ctx.beginPath(); ctx.arc(pad.x, pad.y, pad.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = V.hexRgba(color, cd > 0 ? 0.3 : 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(pad.x, pad.y, pad.r, 0, TAU); ctx.stroke();
    if (cd > 0) {
      ctx.strokeStyle = V.hexRgba(color, 0.9);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cd));
      ctx.stroke();
    }
    ctx.globalAlpha = cd > 0 ? 0.45 : 1;
    U.icon(ctx, kind, pad.x, pad.y, pad.r * 0.85, color);
    ctx.restore();
  }

  U.reset = function () { hits.length = 0; toast.text = ''; };
})(window.VL);
