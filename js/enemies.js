/* VOIDLINE — enemies.js
 * Six archetypes with readable intent (every attack telegraphs) and one boss
 * with two phases. Behaviour lives in small per-type update functions so new
 * bodies are cheap to add.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var TAU = V.TAU;
  var En = V.enemies = {};

  /* ------------------------------------------------------------------ *
   * Stats per archetype
   * ------------------------------------------------------------------ */
  var BASE = {
    grunt: { hp: 26, r: 16, speed: 118, dmg: 8, xp: 3, score: 12, color: '#ff5c8a', cost: 1 },
    spitter: { hp: 30, r: 15, speed: 92, dmg: 7, xp: 4, score: 16, color: '#ffa94d', cost: 1.4 },
    splitter: { hp: 46, r: 21, speed: 74, dmg: 10, xp: 5, score: 20, color: '#b6ff5c', cost: 1.6 },
    heavy: { hp: 110, r: 24, speed: 62, dmg: 14, xp: 10, score: 42, color: '#7f9dff', cost: 2.6 },
    orbiter: { hp: 40, r: 16, speed: 128, dmg: 8, xp: 6, score: 24, color: '#ff6bd6', cost: 2 },
    shard: { hp: 14, r: 10, speed: 152, dmg: 8, xp: 2, score: 6, color: '#d8ff9a', cost: 0 }
  };

  En.typesForDepth = function (depth) {
    var t = ['grunt'];
    if (depth >= 2) t.push('spitter');
    if (depth >= 3) t.push('splitter');
    if (depth >= 4) t.push('orbiter');
    if (depth >= 5) t.push('heavy');
    return t;
  };

  /* ------------------------------------------------------------------ *
   * Spawn
   * ------------------------------------------------------------------ */
  En.spawn = function (run, type, x, y, opt) {
    opt = opt || {};
    var base = BASE[type] || BASE.grunt;
    var hpScale = 1 + (run.depth - 1) * 0.17;
    var dmgScale = 1 + (run.depth - 1) * 0.10;
    var e = {
      type: type,
      x: x, y: y, vx: 0, vy: 0,
      r: base.r * (opt.scale || 1),
      hp: base.hp * hpScale * (opt.hpMul || 1) * (opt.scale || 1),
      maxHp: 0,
      speed: base.speed,
      dmg: base.dmg * dmgScale,
      xp: base.xp,
      score: base.score,
      color: base.color,
      angle: 0,
      flash: 0,
      dead: false,
      spawning: true,
      spawnT: 0.75,
      elite: !!opt.elite,
      t: Math.random() * 10,
      seed: Math.random() * 100,
      state: 'idle',
      stateT: 0,
      attackCd: 0.6 + Math.random() * 1.2,
      phase: 1,
      boss: type === 'boss',
      gen: opt.gen || 0
    };
    if (e.elite) {
      e.hp *= 3.2; e.r *= 1.28; e.speed *= 0.92; e.xp *= 4; e.score *= 5; e.dmg *= 1.15;
    }
    e.glow = V.hexRgba(base.color, 0.42);
    e.maxHp = e.hp;
    if (type === 'boss') {
      e.hp = e.maxHp = opt.hp || (1700 + run.depth * 150);
      e.r = 56;
      e.speed = 92;
      e.dmg = 22;
      e.xp = 60; e.score = 900;
      e.color = '#ff3d6e';
      e.glow = 'rgba(255,61,110,0.45)';
      e.spawnT = 1.8;
      run.boss = e;
    }
    run.enemies.push(e);
    V.audio.fx.spawn(V.clamp((x / V.ROOM_W - 0.5) * 1.2, -1, 1));
    V.fx.ring(x, y, 'rgba(255,90,120,0.7)', e.r * 0.8, { grow: e.r * 3, life: 0.7 });
    return e;
  };

  /* ------------------------------------------------------------------ *
   * Damage / death
   * ------------------------------------------------------------------ */
  En.hurt = function (e, amount, crit, angle, run) {
    if (e.dead || e.spawning) return 0;
    // Heavy: frontal shield cuts most damage
    if (e.type === 'heavy') {
      var facing = Math.atan2(run.player.y - e.y, run.player.x - e.x);
      var to = angle === undefined ? facing : angle + Math.PI;
      var diff = Math.abs(V.angleDiff(facing, to));
      if (diff < 1.15) {
        amount *= 0.3;
        V.fx.ring(e.x + Math.cos(facing) * e.r, e.y + Math.sin(facing) * e.r, 'rgba(140,190,255,0.9)', 8, { grow: 40, life: 0.16 });
      }
    }
    e.hp -= amount;
    e.flash = 1;
    V.fx.dmg(e.x + V.rand(-10, 10), e.y - e.r * 0.7, amount, e.type === 'heavy' ? '#9fc3ff' : '#ffffff', crit);
    V.audio.fx.hit(V.clamp((e.x / V.ROOM_W - 0.5) * 1.2, -1, 1), crit || amount > 24);
    if (crit) V.engine.addHitstop(30);
    if (e.hp <= 0) En.kill(e, run);
    return amount;
  };

  En.kill = function (e, run) {
    if (e.dead) return;
    e.dead = true;
    V.fx.boom(e.x, e.y, e.r * 2, e.color, { count: e.boss ? 50 : 12, speed: e.boss ? 520 : 260, shake: e.boss ? 18 : 2.5 });
    V.fx.debris(e.x, e.y, e.color, e.boss ? 22 : 4, e.boss ? 460 : 220);
    // XP orbs
    var orbs = e.boss ? 14 : (e.elite ? 6 : 1 + (Math.random() < 0.5 ? 1 : 0));
    for (var i = 0; i < orbs; i++) V.spawnPickup(e.x + V.rand(-10, 10), e.y + V.rand(-10, 10), 'xp', e.xp / orbs);
    // drops
    if (Math.random() < 0.06 || e.elite) V.spawnPickup(e.x, e.y, 'hp', 22);
    if (e.elite || e.boss) V.spawnPickup(e.x + 12, e.y, 'core', e.boss ? 24 : 7);
    else if (Math.random() < 0.1) V.spawnPickup(e.x, e.y, 'core', 1);

    if (e.type === 'splitter' && e.gen < 2) {
      for (var s = 0; s < 2; s++) {
        var ang = Math.random() * TAU;
        var child = En.spawn(run, 'shard', e.x + Math.cos(ang) * e.r, e.y + Math.sin(ang) * e.r, { gen: e.gen + 1 });
        child.spawning = false;
        child.spawnT = 0;
        child.vx = Math.cos(ang) * 220;
        child.vy = Math.sin(ang) * 220;
        V.fx.ring(e.x, e.y, 'rgba(182,255,92,0.6)', e.r, { grow: 60, life: 0.3 });
      }
    }
    if (run.onKill) run.onKill(e);
  };

  /* ------------------------------------------------------------------ *
   * Behaviour
   * ------------------------------------------------------------------ */
  function moveToward(e, tx, ty, speed, dt, accel) {
    var a = Math.atan2(ty - e.y, tx - e.x);
    var ax = Math.cos(a) * (accel || 600);
    var ay = Math.sin(a) * (accel || 600);
    e.vx += ax * dt; e.vy += ay * dt;
    var sp = V.len(e.vx, e.vy);
    var max = speed;
    if (sp > max) { e.vx = e.vx / sp * max; e.vy = e.vy / sp * max; }
  }

  function keepDistance(e, p, want, speed, dt) {
    var d = V.dist(e.x, e.y, p.x, p.y);
    var a = Math.atan2(p.y - e.y, p.x - e.x);
    var push = d < want ? -1 : 1;
    e.vx += Math.cos(a) * push * 520 * dt;
    e.vy += Math.sin(a) * push * 520 * dt;
    // strafe
    e.vx += Math.cos(a + Math.PI / 2) * Math.sin(e.t * 1.3 + e.seed) * 300 * dt;
    e.vy += Math.sin(a + Math.PI / 2) * Math.sin(e.t * 1.3 + e.seed) * 300 * dt;
    var sp = V.len(e.vx, e.vy);
    if (sp > speed) { e.vx = e.vx / sp * speed; e.vy = e.vy / sp * speed; }
  }

  function fireAt(run, e, ang, speed, dmg, kind, size) {
    V.spawnBullet({
      x: e.x + Math.cos(ang) * (e.r + 4), y: e.y + Math.sin(ang) * (e.r + 4),
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      dmg: dmg, r: size || 6, size: (size || 6) / 6, life: 3.4,
      color: '#ff7a9c', kind: kind || 'eshot', hostile: true
    });
    V.audio.fx.plasma(V.clamp((e.x / V.ROOM_W - 0.5) * 1.2, -1, 1));
  }

  var BEHAVIOUR = {
    grunt: function (e, run, dt) {
      var p = run.player;
      e.stateT -= dt;
      if (e.state === 'windup') {
        e.vx *= 0.86; e.vy *= 0.86;
        if (e.stateT <= 0) {
          e.state = 'charge';
          e.stateT = 0.42;
          var a = Math.atan2(p.y - e.y, p.x - e.x);
          e.vx = Math.cos(a) * 470;
          e.vy = Math.sin(a) * 470;
          V.audio.fx.dash(V.clamp((e.x / V.ROOM_W - 0.5) * 1.2, -1, 1));
        }
      } else if (e.state === 'charge') {
        e.vx *= Math.pow(0.2, dt);
        e.vy *= Math.pow(0.2, dt);
        if (e.stateT <= 0) { e.state = 'idle'; e.attackCd = 1.1; }
      } else {
        moveToward(e, p.x, p.y, e.speed, dt, 760);
        e.attackCd -= dt;
        var d = V.dist(e.x, e.y, p.x, p.y);
        if (e.attackCd <= 0 && d < 340) {
          e.state = 'windup'; e.stateT = 0.42; e.attackCd = 1.6;
          V.fx.ring(e.x, e.y, 'rgba(255,92,138,0.55)', e.r, { grow: 40, life: 0.42 });
        }
      }
    },

    spitter: function (e, run, dt) {
      var p = run.player;
      keepDistance(e, p, 330, e.speed, dt);
      e.attackCd -= dt;
      if (e.state === 'windup') {
        e.stateT -= dt;
        if (e.stateT <= 0) {
          var base = Math.atan2(p.y - e.y, p.x - e.x);
          for (var i = -1; i <= 1; i++) fireAt(run, e, base + i * 0.16, 280, e.dmg, 'eshot', 7);
          e.state = 'idle';
          e.attackCd = 2.4;
          V.engine.addShake(1);
        }
      } else if (e.attackCd <= 0) {
        e.state = 'windup'; e.stateT = 0.55;
        V.fx.ring(e.x, e.y, 'rgba(255,169,77,0.5)', e.r, { grow: 34, life: 0.55 });
      }
    },

    splitter: function (e, run, dt) {
      var p = run.player;
      moveToward(e, p.x, p.y, e.speed, dt, 420);
    },

    heavy: function (e, run, dt) {
      var p = run.player;
      moveToward(e, p.x, p.y, e.speed, dt, 300);
      e.attackCd -= dt;
      if (e.attackCd <= 0) {
        var base = Math.atan2(p.y - e.y, p.x - e.x);
        for (var i = -2; i <= 2; i++) fireAt(run, e, base + i * 0.14, 240, e.dmg * 0.7, 'eshot', 8);
        e.attackCd = 2.8;
        V.fx.ring(e.x, e.y, 'rgba(127,157,255,0.6)', e.r, { grow: 46, life: 0.3 });
        V.engine.addShake(1.4);
      }
    },

    orbiter: function (e, run, dt) {
      var p = run.player;
      // orbit the player at a fixed radius, tangential movement
      var a = Math.atan2(e.y - p.y, e.x - p.x);
      var d = V.dist(e.x, e.y, p.x, p.y);
      var want = 300;
      var rad = (d - want) * 2.6;
      var tang = 1;
      e.vx += (Math.cos(a) * -rad + Math.cos(a + Math.PI / 2) * 260 * tang) * dt;
      e.vy += (Math.sin(a) * -rad + Math.sin(a + Math.PI / 2) * 260 * tang) * dt;
      var sp = V.len(e.vx, e.vy);
      if (sp > e.speed * 1.6) { e.vx = e.vx / sp * e.speed * 1.6; e.vy = e.vy / sp * e.speed * 1.6; }
      e.attackCd -= dt;
      if (e.attackCd <= 0) {
        e.attackCd = 2.1;
        var base = Math.random() * TAU;
        for (var i = 0; i < 8; i++) fireAt(run, e, base + i * TAU / 8, 230, e.dmg * 0.8, 'eshot', 6);
        V.fx.ring(e.x, e.y, 'rgba(255,107,214,0.55)', e.r, { grow: 50, life: 0.3 });
      }
    },

    shard: function (e, run, dt) {
      var p = run.player;
      moveToward(e, p.x, p.y, e.speed, dt, 900);
    },

    /* ---------------- BOSS: THE WARDEN ---------------- */
    boss: function (e, run, dt) {
      var p = run.player;
      e.phase = e.hp / e.maxHp > 0.5 ? 1 : 2;
      e.stateT -= dt;

      if (e.phase === 2 && !e.enraged) {
        e.enraged = true;
        e.speed *= 1.35;
        V.engine.addShake(14);
        V.engine.addFlash(0.25, '255,60,90');
        V.audio.fx.bossRoar();
        V.fx.ring(e.x, e.y, 'rgba(255,60,90,0.9)', 60, { grow: 700, life: 0.8 });
        run.toast('THE WARDEN IS WOUNDED', '#ff5577');
      }

      switch (e.state) {
        case 'burst':
          e.vx *= 0.9; e.vy *= 0.9;
          if (e.stateT <= 0) { e.state = 'idle'; e.idleT = e.phase === 2 ? 0.85 : 1.25; }
          break;

        case 'sweep':
          e.vx *= 0.92; e.vy *= 0.92;
          if (e.stateT <= 0) { e.state = 'idle'; e.idleT = 1.1; e.tele = null; }
          break;

        case 'chargeWind':
          e.vx *= 0.9; e.vy *= 0.9;
          if (e.stateT <= 0) {
            var a = Math.atan2(p.y - e.y, p.x - e.x);
            e.vx = Math.cos(a) * 760; e.vy = Math.sin(a) * 760;
            e.state = 'charging'; e.stateT = 0.55;
            V.audio.fx.dash(0);
          }
          break;

        case 'charging':
          if (e.stateT <= 0) { e.state = 'idle'; e.idleT = 0.9; e.tele = null; }
          break;

        default:
          // idle: drift toward the player, then pick an attack
          moveToward(e, p.x, p.y, e.speed, dt, 220);
          e.idleT = (e.idleT === undefined ? 1.1 : e.idleT) - dt;
          if (e.idleT <= 0) bossAttack(e, run);
      }
    }
  };

  function bossAttack(e, run) {
    var p = run.player;
    var roll = Math.random();
    if (e.phase === 1) {
      if (roll < 0.42) {
        // radial burst
        e.state = 'burst'; e.stateT = 0.75;
        var n = 14;
        for (var i = 0; i < n; i++) {
          fireAt(run, e, (i / n) * TAU + e.t * 0.3, 250, e.dmg * 0.55, 'eshot', 8);
        }
        V.fx.ring(e.x, e.y, 'rgba(255,61,110,0.7)', 40, { grow: 120, life: 0.4 });
        V.engine.addShake(4);
        V.audio.fx.bossWarn();
      } else if (roll < 0.78) {
        // sweeping beam
        e.state = 'sweep'; e.stateT = 1.5;
        e.tele = { kind: 'beam', angle: Math.atan2(p.y - e.y, p.x - e.x), t: 0, dur: 1.0, len: 1200 };
        e.beamAngle = e.tele.angle;
        V.audio.fx.sweep();
      } else {
        e.state = 'chargeWind'; e.stateT = 0.6;
        e.tele = { kind: 'charge', angle: Math.atan2(p.y - e.y, p.x - e.x), t: 0, dur: 0.6 };
        V.audio.fx.bossWarn();
      }
    } else {
      if (roll < 0.3) {
        e.state = 'burst'; e.stateT = 1.0;
        var m = 20;
        for (var j = 0; j < m; j++) fireAt(run, e, (j / m) * TAU + e.t, 290, e.dmg * 0.5, 'eshot', 8);
        // summon
        for (var s = 0; s < 3; s++) {
          var a = Math.random() * TAU;
          En.spawn(run, 'grunt', e.x + Math.cos(a) * 90, e.y + Math.sin(a) * 90, {});
        }
        V.engine.addShake(6);
        V.audio.fx.bossWarn();
      } else if (roll < 0.66) {
        e.state = 'sweep'; e.stateT = 1.4;
        e.tele = { kind: 'beam', angle: Math.atan2(p.y - e.y, p.x - e.x), t: 0, dur: 0.85, len: 1200 };
        e.beamAngle = e.tele.angle;
        V.audio.fx.sweep();
      } else if (roll < 0.86) {
        e.state = 'chargeWind'; e.stateT = 0.45;
        e.tele = { kind: 'charge', angle: Math.atan2(p.y - e.y, p.x - e.x), t: 0, dur: 0.45 };
      } else {
        // spiral
        e.state = 'burst'; e.stateT = 1.4;
        e.spiral = 0;
        V.audio.fx.bossWarn();
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Update + integration
   * ------------------------------------------------------------------ */
  En.update = function (run, dt) {
    var p = run.player;
    var list = run.enemies;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.dead) continue;
      e.t += dt;
      if (e.flash > 0) e.flash -= dt * 4;

      if (e.spawning) {
        e.spawnT -= dt;
        e.vx = 0; e.vy = 0;
        if (e.spawnT <= 0) {
          e.spawning = false;
          V.fx.ring(e.x, e.y, 'rgba(255,255,255,0.6)', e.r * 0.6, { grow: e.r * 2.4, life: 0.3 });
          V.engine.addShake(1.2);
        }
        continue;
      }

      var fn = BEHAVIOUR[e.type] || BEHAVIOUR.grunt;
      fn(e, run, dt);

      // Boss special per-state effects
      if (e.type === 'boss') bossState(dt, e, run, p);

      // integrate
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // walls
      var b = run.room.bounds;
      var m = e.r + 4;
      if (e.x < b.x + m) { e.x = b.x + m; e.vx = Math.abs(e.vx) * 0.4; }
      if (e.x > b.x + b.w - m) { e.x = b.x + b.w - m; e.vx = -Math.abs(e.vx) * 0.4; }
      if (e.y < b.y + m) { e.y = b.y + m; e.vy = Math.abs(e.vy) * 0.4; }
      if (e.y > b.y + b.h - m) { e.y = b.y + b.h - m; e.vy = -Math.abs(e.vy) * 0.4; }

      // separation from other bodies (cheap, no allocation)
      for (var j = i + 1; j < list.length; j++) {
        var o = list[j];
        if (o.dead || o.spawning) continue;
        var dx = o.x - e.x, dy = o.y - e.y;
        var min = e.r + o.r;
        var d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 0.01) {
          var d = Math.sqrt(d2);
          var push = (min - d) * 0.55;
          var nx = dx / d, ny = dy / d;
          // a little tangential jitter keeps a chasing pack from stacking
          var tx = -ny * (0.12 + (e.seed % 1) * 0.1), ty = nx * (0.12 + (e.seed % 1) * 0.1);
          e.x -= (nx + tx) * push; e.y -= (ny + ty) * push;
          o.x += (nx + tx) * push; o.y += (ny + ty) * push;
        }
      }

      e.angle = Math.atan2(p.y - e.y, p.x - e.x);

      // contact damage
      if (p.alive) {
        var cd = V.dist(e.x, e.y, p.x, p.y);
        if (cd < e.r + p.r) {
          var wasHit = p.hurt(e.dmg * (e.type === 'boss' ? 1.4 : 1), run);
          if (run.mods.thorns > 0 && wasHit) En.hurt(e, run.mods.thorns, false, Math.atan2(e.y - p.y, e.x - p.x), run);
        }
      }
    }

    // compact dead
    var w = 0;
    for (var k = 0; k < list.length; k++) {
      if (!list[k].dead) list[w++] = list[k];
    }
    list.length = w;
    if (run.boss && run.boss.dead) run.boss = null;
  };

  function bossState(dt, e, run, p) {
    var tele = e.tele;
    if (tele && tele.kind === 'beam') {
      tele.t += dt;
      // rotate the beam slowly toward the player during windup
      if (tele.t < tele.dur * 0.7) {
        var want = Math.atan2(p.y - e.y, p.x - e.x);
        tele.angle += V.angleDiff(tele.angle, want) * dt * 0.9;
      }
      e.beamAngle = tele.angle;
      if (tele.t > tele.dur) {
        // fire: damage along the line for a short window
        var len = tele.len;
        var dx = Math.cos(tele.angle), dy = Math.sin(tele.angle);
        var proj = (p.x - e.x) * dx + (p.y - e.y) * dy;
        var perp = Math.abs(-dy * (p.x - e.x) + dx * (p.y - e.y));
        if (proj > 0 && proj < len && perp < 30 + p.r) p.hurt(e.dmg * 1.1, run);
        V.spawnBeam(e.x, e.y, e.x + dx * len, e.y + dy * len, 'rgba(255,80,120,0.95)', 22, 0.3, 'bossSweep');
        V.spawnBeam(e.x, e.y, e.x + dx * len, e.y + dy * len, 'rgba(255,255,255,0.9)', 6, 0.3, 'bossSweep');
        V.engine.addShake(10);
        V.engine.addFlash(0.12, '255,90,120');
        V.audio.fx.explode(0, 1.4);
        e.tele = null;
      }
    }
    if (e.type === 'boss' && e.state === 'burst' && e.spiral !== undefined && e.phase === 2) {
      // phase-2 spiral: trickle bullets instead of a single ring
      e.spiral += dt;
      if (e.spiral > 0.09) {
        e.spiral = 0;
        var a = e.t * 5.2;
        for (var i = 0; i < 3; i++) fireAt(run, e, a + i * TAU / 3, 260, e.dmg * 0.4, 'eshot', 7);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Drawing
   * ------------------------------------------------------------------ */
  function body(ctx, e, t) {
    var x = e.x, y = e.y, r = e.r;
    var col = e.color;
    var flash = Math.max(0, e.flash);
    ctx.save();
    ctx.translate(x, y);

    if (e.spawning) {
      var k = V.clamp(1 - Math.max(0, e.spawnT) / (e.type === 'boss' ? 1.8 : 0.75), 0, 1);
      ctx.globalAlpha = 0.4 + 0.6 * k;
      ctx.strokeStyle = 'rgba(255,90,120,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * (1.8 - k * 0.8)), 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.6, r * 0.5 * k), 0, TAU);
      ctx.stroke();
      // hazard cross
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.beginPath();
      ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
      ctx.moveTo(0, -r); ctx.lineTo(0, r);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.globalCompositeOperation = 'lighter';
    V.engine.drawGlow(ctx, 0, 0, r * (e.boss ? 3.1 : 2.2), e.glow || 'rgba(255,90,120,0.45)', e.boss ? 0.8 : 0.5);
    ctx.globalCompositeOperation = 'source-over';

    var ang = e.angle;
    var pulse = 1 + Math.sin(t * 4 + e.seed) * 0.04;

    if (e.type === 'grunt') {
      ctx.rotate(ang);
      ctx.fillStyle = flash > 0 ? '#ffffff' : 'rgba(138,16,54,0.97)';
      ctx.strokeStyle = flash > 0 ? '#fff' : col;
      ctx.lineWidth = 2.4;
      // dart body with two swept fins
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(-r * 0.45, -r * 0.72);
      ctx.lineTo(-r * 0.2, -r * 0.18);
      ctx.lineTo(-r * 1.05, -r * 0.5);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 1.05, r * 0.5);
      ctx.lineTo(-r * 0.2, r * 0.18);
      ctx.lineTo(-r * 0.45, r * 0.72);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // eye
      ctx.globalCompositeOperation = 'lighter';
      V.engine.drawGlow(ctx, r * 0.62, 0, r * 0.38, 'rgba(255,150,180,0.8)', 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffe3ea';
      ctx.beginPath(); ctx.arc(r * 0.62, 0, r * 0.15, 0, TAU); ctx.fill();
      if (e.state === 'windup') {
        ctx.strokeStyle = 'rgba(255,140,170,0.9)';
        ctx.beginPath(); ctx.arc(0, 0, r * (1.3 + Math.sin(t * 30) * 0.1), 0, TAU); ctx.stroke();
      }

    } else if (e.type === 'spitter') {
      ctx.rotate(ang);
      // round body with three rear spines and one bright eye
      ctx.fillStyle = flash > 0 ? '#fff' : 'rgba(74,40,10,0.95)';
      ctx.strokeStyle = flash > 0 ? '#fff' : col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, TAU);
      ctx.fill(); ctx.stroke();
      for (var sp = -1; sp <= 1; sp++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, sp * r * 0.45);
        ctx.lineTo(-r * 1.35, sp * r * 0.85);
        ctx.stroke();
      }
      var pre = e.state === 'windup' ? 1 + (1 - Math.max(0, e.stateT) / 0.55) * 1.1 : 1;
      ctx.globalCompositeOperation = 'lighter';
      V.engine.drawGlow(ctx, r * 0.35, 0, r * 0.55 * pre, 'rgba(255,190,110,0.8)', 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffe7c4';
      ctx.beginPath(); ctx.arc(r * 0.35, 0, r * 0.22 * pre, 0, TAU); ctx.fill();

    } else if (e.type === 'splitter' || e.type === 'shard') {
      var n = e.type === 'splitter' ? 6 : 5;
      ctx.rotate(e.t * 0.8);
      ctx.fillStyle = flash > 0 ? '#fff' : 'rgba(28,48,8,0.92)';
      ctx.strokeStyle = flash > 0 ? '#fff' : col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var a = (i / n) * TAU;
        var rr = r * (0.86 + Math.sin(t * 5 + i * 1.7 + e.seed) * 0.09) * pulse;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, TAU); ctx.fill();

    } else if (e.type === 'heavy') {
      ctx.rotate(ang);
      ctx.fillStyle = flash > 0 ? '#fff' : 'rgba(14,24,52,0.95)';
      ctx.strokeStyle = flash > 0 ? '#fff' : col;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var aa = (k / 6) * TAU;
        var r2 = r * (k % 2 === 0 ? 1 : 0.9);
        if (k === 0) ctx.moveTo(Math.cos(aa) * r2, Math.sin(aa) * r2);
        else ctx.lineTo(Math.cos(aa) * r2, Math.sin(aa) * r2);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // front shield arc
      ctx.strokeStyle = 'rgba(150,200,255,' + (0.55 + Math.sin(t * 3) * 0.12) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.22, -0.85, 0.85);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.2, 0, TAU); ctx.fill();

    } else if (e.type === 'orbiter') {
      ctx.rotate(t * 1.6 + e.seed);
      ctx.strokeStyle = flash > 0 ? '#fff' : col;
      ctx.fillStyle = flash > 0 ? '#fff' : 'rgba(52,10,40,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,107,214,0.5)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0.4, 2.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 3.6, 5.4); ctx.stroke();

    } else if (e.type === 'boss') {
      drawBoss(ctx, e, t, flash);
    }

    // elite crown
    if (e.elite && !e.boss) {
      ctx.strokeStyle = 'rgba(255,214,102,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([6, 7]);
      ctx.strokeStyle = 'rgba(255,214,102,0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, t * 1.4, t * 1.4 + Math.PI * 1.3);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  function drawBoss(ctx, e, t, flash) {
    var r = e.r;
    var hot = flash > 0;
    var core = hot ? '#ffffff' : (e.phase === 2 ? '#ff2d5e' : '#ff6b8f');
    ctx.save();

    // halo
    ctx.globalCompositeOperation = 'lighter';
    V.engine.drawGlow(ctx, 0, 0, r * 1.5, 'rgba(255,60,100,0.5)', 0.95);
    ctx.globalCompositeOperation = 'source-over';

    // segmented armour ring, counter-rotating
    ctx.save();
    ctx.rotate(-t * 0.5);
    for (var seg = 0; seg < 6; seg++) {
      var a0 = seg * TAU / 6 + 0.09;
      var a1 = a0 + TAU / 6 - 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, a0, a1);
      ctx.strokeStyle = hot ? '#ffffff' : V.hexRgba('#ff2d5e', e.phase === 2 ? 0.85 : 0.55);
      ctx.lineWidth = r * 0.14;
      ctx.stroke();
    }
    ctx.restore();

    // outer dashed ring
    ctx.strokeStyle = 'rgba(255,80,110,' + (e.phase === 2 ? 0.7 : 0.38) + ')';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 12]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.62, t * 0.8, t * 0.8 + TAU); ctx.stroke();
    ctx.setLineDash([]);

    // three prongs
    for (var i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(t * (e.phase === 2 ? 1.5 : 0.8) + i * TAU / 3);
      ctx.fillStyle = hot ? '#fff' : 'rgba(34,6,16,0.98)';
      ctx.strokeStyle = hot ? '#fff' : core;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.72, -r * 0.3);
      ctx.lineTo(r * 1.75, -r * 0.55);
      ctx.lineTo(r * 1.98, -r * 0.05);
      ctx.lineTo(r * 1.62, r * 0.12);
      ctx.lineTo(r * 1.1, r * 0.3);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // edge light
      ctx.beginPath();
      ctx.moveTo(r * 1.72, -r * 0.42);
      ctx.lineTo(r * 1.93, -r * 0.06);
      ctx.strokeStyle = 'rgba(255,190,210,0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // core: bright eye inside a dark chassis
    ctx.globalCompositeOperation = 'lighter';
    V.engine.drawGlow(ctx, 0, 0, r * 0.62, 'rgba(255,190,210,0.55)', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(14,2,8,0.98)';
    ctx.strokeStyle = core;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var k = 0; k < 8; k++) {
      var a = (k / 8) * TAU + Math.PI / 8;
      var rr = r * (k % 2 === 0 ? 0.78 : 0.6);
      if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // pupil with a slow pulse
    var pulse = 1 + Math.sin(t * 5) * 0.08;
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.22 * pulse, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.09, 0, TAU); ctx.fill();

    ctx.restore();
  }

  En.draw = function (ctx, run, t) {
    // telegraphs first (under the bodies)
    if (run.boss && run.boss.tele) {
      var b = run.boss, tele = b.tele;
      if (tele.kind === 'beam') {
        var k = Math.min(1, tele.t / tele.dur);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(tele.angle);
        ctx.globalCompositeOperation = 'lighter';
        var w = 8 + k * 14;
        var grd = ctx.createLinearGradient(0, 0, 1200, 0);
        grd.addColorStop(0, 'rgba(255,60,100,' + (0.10 + k * 0.35) + ')');
        grd.addColorStop(1, 'rgba(255,60,100,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, -w / 2, 1200, w);
        ctx.strokeStyle = 'rgba(255,120,150,' + (0.3 + k * 0.5) + ')';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([18, 12]);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1200, 0); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else if (tele.kind === 'charge') {
        var kk = Math.min(1, tele.t / tele.dur);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(tele.angle);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,70,110,' + (0.06 + kk * 0.2) + ')';
        ctx.fillRect(0, -b.r, 520, b.r * 2);
        ctx.strokeStyle = 'rgba(255,90,130,0.5)';
        ctx.strokeRect(0, -b.r, 520, b.r * 2);
        ctx.restore();
      }
    }

    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (e.dead) continue;
      body(ctx, e, t);
    }
  };

  /* Small utility the room director uses to pick bodies. */
  En.pickType = function (depth, rng) {
    var pool = En.typesForDepth(depth);
    var r = rng ? rng() : Math.random();
    if (depth >= 4 && r < 0.18) return 'heavy';
    if (depth >= 3 && r < 0.34) return 'orbiter';
    if (depth >= 3 && r < 0.5) return 'splitter';
    if (depth >= 2 && r < 0.68) return 'spitter';
    return pool[(r * pool.length) | 0] === 'heavy' ? 'grunt' : pool[(r * pool.length) | 0];
  };
})(window.VL);
