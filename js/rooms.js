/* VOIDLINE — rooms.js
 * Station decks: an arena, sealed doors, escalating waves, and the exit that
 * opens when the room is quiet. Every fifth floor's second room is a boss bay.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var R = V.rooms = {};
  var TAU = V.TAU;

  var BOUNDS = { x: 44, y: 40, w: 1412, h: 720 };
  V.ROOM_BOUNDS = BOUNDS;

  var rng = Math.random;

  R.create = function (run, kind, depth, roomIndex) {
    var r = {
      kind: kind || 'combat',
      decor: buildDecor(depth * 7 + roomIndex * 13),
      bounds: { x: BOUNDS.x, y: BOUNDS.y, w: BOUNDS.w, h: BOUNDS.h },
      depth: depth,
      index: roomIndex,
      waves: [],
      waveIndex: -1,
      waveGap: 0.8,
      portals: [],
      cleared: false,
      clearT: 0,
      exitOpen: false,
      exitX: BOUNDS.x + BOUNDS.w + 4,
      exitY: BOUNDS.y + BOUNDS.h / 2,
      doorLeft: 0,       // 0..1 open fraction
      doorRight: 0,
      enteredT: 0,
      boss: kind === 'boss',
      title: kind === 'boss' ? 'WARDEN BAY' : sectorName(depth)
    };
    if (kind === 'boss') {
      r.waves = [{ types: ['boss'], done: false }];
    } else {
      var waveCount = depth >= 6 ? 4 : 3;
      for (var w = 0; w < waveCount; w++) {
        r.waves.push({ types: buildWave(depth, w), done: false });
      }
    }
    return r;
  };

  /* Static deck dressing: vents, crates, hazard paint. Generated once per
   * room from a seeded RNG so a room looks intentional, not random noise. */
  function buildDecor(seed) {
    var rand = V.rng(seed * 9301 + 49297);
    var out = [];
    var b = BOUNDS;
    for (var i = 0; i < 8; i++) {
      var side = rand() < 0.5 ? 0 : 1;
      var w = 26 + rand() * 54, h = 18 + rand() * 22;
      var x = b.x + 90 + rand() * (b.w - 220);
      var y = side ? b.y + 14 : b.y + b.h - h - 14;
      out.push({ x: x, y: y, w: w, h: h, kind: rand() < 0.4 ? 'vent' : 'crate', rot: 0 });
    }
    // corner hazard paint
    out.push({ x: b.x + 12, y: b.y + 12, w: 90, h: 8, kind: 'paint' });
    out.push({ x: b.x + b.w - 102, y: b.y + 12, w: 90, h: 8, kind: 'paint' });
    out.push({ x: b.x + 12, y: b.y + b.h - 20, w: 90, h: 8, kind: 'paint' });
    out.push({ x: b.x + b.w - 102, y: b.y + b.h - 20, w: 90, h: 8, kind: 'paint' });
    return out;
  }

  function drawDecor(ctx, room, t) {
    var d = room.decor;
    if (!d) return;
    for (var i = 0; i < d.length; i++) {
      var o = d[i];
      if (o.kind === 'paint') {
        ctx.fillStyle = 'rgba(255,200,90,0.07)';
        for (var s = 0; s < o.w; s += 12) ctx.fillRect(o.x + s, o.y, 7, o.h);
      } else if (o.kind === 'vent') {
        ctx.strokeStyle = 'rgba(120,190,240,0.10)';
        ctx.lineWidth = 1;
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        for (var k = 0; k < o.w; k += 6) {
          ctx.beginPath(); ctx.moveTo(o.x + k, o.y + 3); ctx.lineTo(o.x + k, o.y + o.h - 3); ctx.stroke();
        }
      } else {
        ctx.strokeStyle = 'rgba(120,190,240,0.09)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.beginPath();
        ctx.moveTo(o.x + 3, o.y + o.h / 2); ctx.lineTo(o.x + o.w - 3, o.y + o.h / 2);
        ctx.stroke();
      }
    }
  }

  /* Slow drifting motes so the arena breathes even when it is quiet. */
  function drawMotes(ctx, t) {
    var b = BOUNDS;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 26; i++) {
      var h1 = V.hash(i * 31 + 7), h2 = V.hash(i * 17 + 3), h3 = V.hash(i * 53 + 11);
      var x = b.x + ((h1 * b.w + t * (6 + h3 * 14)) % b.w);
      var y = b.y + ((h2 * b.h + Math.sin(t * (0.3 + h3 * 0.4) + i) * 16 + b.h) % b.h);
      ctx.globalAlpha = 0.06 + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.4 + h3 * 9));
      ctx.fillStyle = '#9fdcff';
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.restore();
  }

  function sectorName(depth) {
    var names = ['DOCKING SPINE', 'CARGO RING', 'COOLANT MAZE', 'REACTOR GALLERY', 'HABITAT WING',
      'SENSOR ARRAY', 'FOUNDRY', 'ARCHIVE', 'OBSERVATION', 'VOID CORE'];
    return 'DECK ' + V.pad2(depth) + ' — ' + (names[(depth - 1) % names.length] || 'UNKNOWN');
  }

  function buildWave(depth, wave) {
    var budget = 2.5 + depth * 0.85 + wave * 1.0;
    var types = [];
    var guard = 0;
    var pool = V.enemies.typesForDepth(depth);
    while (budget > 0.9 && types.length < 16 && guard++ < 40) {
      var t = pool[(rng() * pool.length) | 0];
      if (depth >= 4 && rng() < 0.18) t = 'heavy';
      var cost = { grunt: 1, spitter: 1.4, splitter: 1.6, heavy: 2.6, orbiter: 2 }[t] || 1;
      if (cost > budget + 0.4) { t = 'grunt'; cost = 1; }
      types.push(t);
      budget -= cost;
    }
    if (!types.length) types.push('grunt');
    return types;
  }

  R.start = function (run, room) {
    run.room = room;
    run.player.x = room.bounds.x + 90;
    run.player.y = room.bounds.y + room.bounds.h / 2;
    run.player.vx = 0; run.player.vy = 0;
    run.room.enteredT = 0;
    run.room.waveIndex = -1;
    run.room.waveGap = 0.9;
    run.enemies.length = 0;
    for (var eb = 0; eb < V.liveEBullets.length; eb++) V.ebullets.put(V.liveEBullets[eb]);
    V.liveEBullets.length = 0;
    if (room.boss) {
      V.audio.setMusic('boss');
      run.toast('WARDEN BAY', '#ff5577');
      V.audio.fx.bossRoar();
      // a repair kit on the way in: the bay is a long fight
      V.spawnPickup(room.bounds.x + 150, room.bounds.y + room.bounds.h * 0.5 + 70, 'hp', 35);
    } else {
      V.audio.setMusic('run');
      run.toast(room.title, '#8fe9ff');
    }
  };

  /* Spawn one wave, spread around the room's far edges. */
  R.spawnWave = function (run, wave) {
    var room = run.room;
    var b = room.bounds;
    var n = wave.types.length;
    for (var i = 0; i < n; i++) {
      var t = wave.types[i];
      var x, y;
      if (t === 'boss') {
        x = b.x + b.w - 240;
        y = b.y + b.h / 2;
      } else {
        var side = rng();
        if (side < 0.42) { x = b.x + b.w - 40 - rng() * 240; y = b.y + 40 + rng() * (b.h - 80); }
        else if (side < 0.7) { x = b.x + 240 + rng() * (b.w - 480); y = b.y + 40; }
        else { x = b.x + 240 + rng() * (b.w - 480); y = b.y + b.h - 40; }
      }
      var e = V.enemies.spawn(run, t, x, y, {
        elite: t !== 'boss' && room.waveIndex >= 1 && rng() < 0.08 && run.depth >= 3
      });
      e.spawnT += rng() * 0.6;
      room.portals.push({ x: x, y: y, t: 0, life: 0.9 + rng() * 0.4 });
    }
    V.audio.fx.spawn(0);
  };

  R.update = function (run, dt) {
    var room = run.room;
    room.enteredT += dt;

    // portals
    for (var i = room.portals.length - 1; i >= 0; i--) {
      room.portals[i].t += dt;
      if (room.portals[i].t > room.portals[i].life) room.portals.splice(i, 1);
    }

    if (!room.cleared) {
      var alive = run.enemies.length;
      if (alive === 0) {
        room.waveGap -= dt;
        if (room.waveGap <= 0) {
          room.waveIndex++;
          if (room.waveIndex < room.waves.length) {
            R.spawnWave(run, room.waves[room.waveIndex]);
            room.waveGap = 0.001;
            if (room.waves.length > 1) {
              run.toast('WAVE ' + (room.waveIndex + 1) + ' / ' + room.waves.length, '#9ad7ff');
            }
          } else {
            room.cleared = true;
            room.clearT = 0;
            room.exitOpen = true;
            onClear(run, room);
          }
        }
      } else {
        room.waveGap = 1.15;
      }
    } else {
      room.clearT += dt;
      // exit door slides open
      room.doorRight = Math.min(1, room.doorRight + dt * 2.2);
      if (room.boss) {
        // the bay re-pressurises after the Warden falls: a short beat, then
        // the deck transition happens on its own
        if (room.clearT > 2.4 && !room.exited) {
          room.exited = true;
          run.onRoomExit(room);
        }
      } else if (room.clearT > 0.6) {
        // walking into the exit finishes the room
        var p = run.player;
        if (p.alive && p.x > room.bounds.x + room.bounds.w - 26) {
          run.onRoomExit(room);
        }
      }
    }
  };

  function onClear(run, room) {
    if (room.boss) return;
    V.audio.fx.card();
    V.engine.addFlash(0.10, '140,255,220');
    run.toast('SECTOR CLEAR', '#7dffb0');
    run.score += 25 + run.depth * 5;
    V.fx.ring(room.bounds.x + room.bounds.w - 20, room.exitY, 'rgba(125,255,176,0.8)', 30, { grow: 220, life: 0.6 });
    // a small reward for a clean sweep
    if (run.player.hp < run.player.maxHp * 0.7) V.spawnPickup(room.bounds.x + room.bounds.w - 120, room.exitY, 'hp', 16);
  }

  /* ------------------------------------------------------------------ *
   * Drawing
   * The deck itself never changes, so it is painted once into an offscreen
   * canvas at world resolution. Per frame we blit it and draw only what
   * moves: doors, exit light, portals, chevrons and motes.
   * ------------------------------------------------------------------ */
  function buildFloor(room) {
    var c = document.createElement('canvas');
    c.width = V.ROOM_W; c.height = V.ROOM_H;
    var ctx = c.getContext('2d');
    var b = room.bounds;
    var hue = room.boss ? '255,60,100' : '90,200,255';

    var g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    g.addColorStop(0, '#080c15');
    g.addColorStop(0.5, '#060910');
    g.addColorStop(1, '#04060c');
    ctx.fillStyle = g;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    // grid
    ctx.strokeStyle = 'rgba(90,150,220,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var step = 74;
    for (var x = b.x + step; x < b.x + b.w; x += step) { ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); }
    for (var y = b.y + step; y < b.y + b.h; y += step) { ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); }
    ctx.stroke();

    // light pools
    var lp = [[b.x + b.w * 0.5, b.y + b.h * 0.5, 320, 'rgba(40,110,160,0.11)'],
      [b.x + b.w * 0.16, b.y + b.h * 0.2, 230, 'rgba(70,50,140,0.09)'],
      [b.x + b.w * 0.84, b.y + b.h * 0.82, 250, 'rgba(30,120,120,0.08)']];
    for (var li = 0; li < lp.length; li++) {
      var rg2 = ctx.createRadialGradient(lp[li][0], lp[li][1], 0, lp[li][0], lp[li][1], lp[li][2]);
      rg2.addColorStop(0, lp[li][3]);
      rg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg2;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // centre rings
    var cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.5;
    ctx.strokeStyle = 'rgba(120,200,255,0.07)';
    ctx.lineWidth = 2;
    for (var rr = 90; rr < 420; rr += 110) {
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.stroke();
    }

    // deck stencils
    V.engine.txt(ctx, 'VL-' + V.pad2(room.depth) + (room.boss ? ' // WARDEN' : ''), b.x + 34, b.y + b.h - 26, {
      size: 24, color: 'rgba(120,190,255,0.14)', weight: 700, spacing: 5, mono: true
    });
    V.engine.txt(ctx, room.kind === 'boss' ? 'CONTAINMENT BAY' : 'SECTOR ' + V.pad2(room.depth),
      b.x + 250, b.y + b.h - 26, {
        size: 24, color: 'rgba(120,190,255,0.12)', weight: 700, spacing: 5, mono: true
      });

    drawDecor(ctx, room, 0);

    // wall frame
    ctx.strokeStyle = 'rgba(' + hue + ',0.5)';
    ctx.lineWidth = 6;
    ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
    ctx.strokeStyle = 'rgba(' + hue + ',0.13)';
    ctx.lineWidth = 18;
    ctx.strokeRect(b.x - 12, b.y - 12, b.w + 24, b.h + 24);

    ctx.strokeStyle = 'rgba(' + hue + ',0.8)';
    ctx.lineWidth = 5;
    var L = 46;
    var corners = [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]];
    for (var c2 = 0; c2 < 4; c2++) {
      var cc = corners[c2];
      ctx.beginPath();
      ctx.moveTo(cc[0] + cc[2] * L, cc[1]);
      ctx.lineTo(cc[0], cc[1]);
      ctx.lineTo(cc[0], cc[1] + cc[3] * L);
      ctx.stroke();
    }

    // ambient light bars on the top wall
    for (var lb = 0; lb < 6; lb++) {
      var lx = b.x + 120 + lb * (b.w - 240) / 5;
      ctx.fillStyle = 'rgba(' + hue + ',0.07)';
      ctx.fillRect(lx - 42, b.y - 22, 84, 6);
    }
    return c;
  }

  R.draw = function (ctx, run, t) {
    var room = run.room;
    var b = room.bounds;
    if (!room.floorCanvas) room.floorCanvas = buildFloor(room);
    ctx.drawImage(room.floorCanvas, 0, 0);

    // lane chevrons drift toward the exit
    ctx.save();
    ctx.strokeStyle = 'rgba(120,200,255,0.12)';
    ctx.lineWidth = 3;
    for (var k = 0; k < 4; k++) {
      var cxk = b.x + b.w * (0.18 + k * 0.2);
      var cy = b.y + b.h * 0.5;
      ctx.globalAlpha = 0.35 + Math.sin(t * 2 - k * 0.8) * 0.25;
      ctx.beginPath();
      ctx.moveTo(cxk, cy - 16); ctx.lineTo(cxk + 18, cy); ctx.lineTo(cxk, cy + 16);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    drawMotes(ctx, t);

    // left entry door, always sealed behind you
    drawDoor(ctx, b.x - 12, b.y + b.h / 2, -1, 0, 'rgba(90,200,255,0.5)', t);

    // right airlock
    var open = room.exitOpen ? 1 : 0;
    drawDoor(ctx, b.x + b.w + 12, room.exitY, 1,
      room.exitOpen ? Math.min(1, room.doorRight) : 0,
      room.exitOpen ? 'rgba(125,255,176,0.9)' : 'rgba(255,90,110,0.6)', t);

    if (room.exitOpen) {
      var gx = b.x + b.w + 8, gy = room.exitY;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      V.engine.drawGlow(ctx, gx - 8, gy, 74, 'rgba(125,255,176,0.30)', 0.75);
      var eg = ctx.createLinearGradient(gx - 110, 0, gx, 0);
      eg.addColorStop(0, 'rgba(125,255,176,0)');
      eg.addColorStop(1, 'rgba(125,255,176,0.18)');
      ctx.fillStyle = eg;
      ctx.fillRect(gx - 110, gy - 52, 110, 104);
      ctx.fillStyle = 'rgba(190,255,220,' + (0.55 + Math.sin(t * 4) * 0.15) + ')';
      V.roundRect(ctx, gx - 3, gy - 70, 6, 140, 3);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(160,255,205,0.55)';
      ctx.lineWidth = 3;
      for (var ci = 0; ci < 3; ci++) {
        var cx2 = b.x + b.w - 60 - ci * 26;
        ctx.globalAlpha = 0.5 - ci * 0.12 + Math.sin(t * 3 - ci * 0.5) * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx2, gy - 14); ctx.lineTo(cx2 + 14, gy); ctx.lineTo(cx2, gy + 14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // spawn portals
    for (var pi = 0; pi < room.portals.length; pi++) {
      var po = room.portals[pi];
      var kk = po.t / po.life;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(po.x, po.y);
      ctx.rotate(t * 3);
      ctx.globalAlpha = (1 - kk) * 0.7;
      ctx.strokeStyle = room.boss ? 'rgba(255,70,110,0.9)' : 'rgba(255,90,120,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (var sp = 0; sp < 3; sp++) {
        ctx.arc(0, 0, 18 + sp * 12 + kk * 20, sp * 2.1, sp * 2.1 + 1.1);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  function drawDoor(ctx, x, y, dir, open, color, t) {
    ctx.save();
    ctx.translate(x, y);
    var h = 170;
    // frame
    ctx.fillStyle = 'rgba(10,16,26,0.95)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -h / 2 - 10);
    ctx.lineTo(dir * 26, -h / 2);
    ctx.lineTo(dir * 26, h / 2);
    ctx.lineTo(0, h / 2 + 10);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // slats retract with `open`
    var slats = 5;
    var gap = h / slats;
    for (var i = 0; i < slats; i++) {
      var yy = -h / 2 + i * gap;
      var m = (1 - open) * gap * 0.9;
      ctx.fillStyle = 'rgba(' + (open > 0.5 ? '110,255,190' : '255,90,110') + ',0.22)';
      ctx.fillRect(dir > 0 ? 2 : -10, yy + m / 2, 8, gap - m);
    }
    // status lamp
    ctx.globalCompositeOperation = 'lighter';
    V.engine.drawGlow(ctx, dir * 14, 0, 26, open > 0.5 ? 'rgba(125,255,176,0.6)' : 'rgba(255,80,110,0.55)', 0.8);
    ctx.restore();
  }

  /* Static deck map for the minimap: two rooms per floor, a vertical stack. */
  R.floorMap = function (run) {
    var rows = [];
    for (var f = 1; f <= V.DECKS; f++) {
      rows.push({
        depth: f,
        current: f === run.depth,
        done: f < run.depth,
        boss: f % 5 === 0
      });
    }
    return rows;
  };
})(window.VL);
