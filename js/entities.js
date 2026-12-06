/* VOIDLINE — entities.js
 * Player, projectiles, particles, damage numbers, pickups and the FX helpers
 * everyone else calls. Everything hot is pooled; the update loop allocates
 * nothing per frame.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Pools
   * ------------------------------------------------------------------ */
  function bulletFactory() {
    return {
      x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, r: 4, dmg: 0, pierce: 0,
      hits: 0, color: '#fff', kind: 'bolt', size: 1, hostile: false, dead: false,
      homing: 0, explode: 0, crit: false, angle: 0, trail: 0, spin: 0,
      wobble: 0, seed: 0, slow: 0, _pooled: false, ignore: null, bounces: 0
    };
  }
  function resetBullet(b) {
    b.dead = false; b.hits = 0; b.homing = 0; b.explode = 0; b.crit = false;
    b.trail = 0; b.pierce = 0; b.ignore = null; b.bounces = 0; b.slow = 0;
    b.size = 1; b.kind = 'bolt'; b.hostile = false;
    // a recycled bullet must forget the body it hit in its previous life
    b.lastE = null; b.wobble = 0; b.angle = 0; b.spin = 0; b.dmg = 0;
  }
  function particleFactory() {
    return {
      x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 2, color: '#fff',
      kind: 'dot', drag: 0.9, grav: 0, rot: 0, spin: 0, a0: 1, grow: 0, _pooled: false
    };
  }
  function resetParticle(p) {
    p.drag = 0.9; p.grav = 0; p.rot = 0; p.spin = 0; p.a0 = 1; p.grow = 0; p.kind = 'dot';
  }
  function dmgFactory() { return { x: 0, y: 0, vy: 0, life: 1, max: 1, text: '', color: '#fff', size: 16, _pooled: false }; }
  function resetDmg(d) { d.vy = -42; d.life = 0.7; d.max = 0.7; d.size = 16; }
  function beamFactory() { return { x1: 0, y1: 0, x2: 0, y2: 0, life: 0.2, max: 0.2, color: '#fff', w: 3, kind: 'rail', _pooled: false }; }
  function resetBeam(b) { b.life = 0.2; b.max = 0.2; b.w = 3; b.kind = 'rail'; }

  V.bullets = new V.Pool(bulletFactory, resetBullet, 500);
  V.ebullets = new V.Pool(bulletFactory, resetBullet, 400);
  V.particles = new V.Pool(particleFactory, resetParticle, 1200);
  V.dmgNums = new V.Pool(dmgFactory, resetDmg, 80);
  V.beams = new V.Pool(beamFactory, resetBeam, 40);

  V.liveBullets = [];
  V.liveEBullets = [];
  V.liveParticles = [];
  V.liveDmg = [];
  V.liveBeams = [];
  V.livePickups = [];

  /* ------------------------------------------------------------------ *
   * FX helpers
   * ------------------------------------------------------------------ */
  var fx = V.fx = {};

  fx.spark = function (x, y, color, count, speed, opt) {
    opt = opt || {};
    for (var i = 0; i < count; i++) {
      var p = V.particles.get();
      if (!p) return;
      var a = opt.angle === undefined ? Math.random() * V.TAU : opt.angle + V.rand(-opt.spread || -0.6, opt.spread || 0.6);
      var sp = V.rand(speed * 0.3, speed);
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.life = p.max = V.rand(0.18, opt.life || 0.45);
      p.size = V.rand(1.2, opt.size || 2.6);
      p.color = color;
      p.kind = 'spark';
      p.drag = 0.90;
      p.grav = opt.grav || 0;
      V.liveParticles.push(p);
    }
  };

  fx.dot = function (x, y, color, count, speed, opt) {
    opt = opt || {};
    for (var i = 0; i < count; i++) {
      var p = V.particles.get();
      if (!p) return;
      var a = Math.random() * V.TAU, sp = V.rand(speed * 0.2, speed);
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.life = p.max = V.rand(0.3, opt.life || 0.8);
      p.size = V.rand(1.5, opt.size || 3.5);
      p.color = color;
      p.kind = opt.smoke ? 'smoke' : 'dot';
      p.drag = opt.drag || 0.93;
      p.grav = opt.grav || 0;
      V.liveParticles.push(p);
    }
  };

  fx.ring = function (x, y, color, radius, opt) {
    opt = opt || {};
    var p = V.particles.get();
    if (!p) return;
    p.x = x; p.y = y; p.vx = 0; p.vy = 0;
    p.life = p.max = opt.life || 0.35;
    p.size = radius === undefined ? 20 : radius;
    p.grow = opt.grow === undefined ? 90 : opt.grow;
    p.color = color;
    p.kind = 'ring';
    p.drag = 1; p.grav = 0;
    V.liveParticles.push(p);
  };

  fx.debris = function (x, y, color, count, speed) {
    for (var i = 0; i < count; i++) {
      var p = V.particles.get();
      if (!p) return;
      var a = Math.random() * V.TAU, sp = V.rand(speed * 0.3, speed);
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.life = p.max = V.rand(0.35, 0.9);
      p.size = V.rand(1.6, 4);
      p.color = color;
      p.kind = 'debris';
      p.rot = Math.random() * V.TAU;
      p.spin = V.rand(-9, 9);
      p.drag = 0.92; p.grav = 60;
      V.liveParticles.push(p);
    }
  };

  fx.shell = function (x, y, angle) {
    var p = V.particles.get();
    if (!p) return;
    var a = angle + Math.PI / 2 + V.rand(-0.4, 0.4);
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * V.rand(70, 150); p.vy = Math.sin(a) * V.rand(70, 150);
    p.life = p.max = V.rand(0.5, 0.9);
    p.size = 2;
    p.color = '#ffd9a0';
    p.kind = 'shell';
    p.rot = Math.random() * V.TAU; p.spin = V.rand(-14, 14);
    p.drag = 0.94; p.grav = 140;
    V.liveParticles.push(p);
  };

  fx.ghost = function (x, y, angle, color) {
    var p = V.particles.get();
    if (!p) return;
    p.x = x; p.y = y; p.vx = 0; p.vy = 0;
    p.life = p.max = 0.28;
    p.size = 1;
    p.color = color;
    p.kind = 'ghost';
    p.rot = angle;
    p.drag = 1; p.grav = 0;
    V.liveParticles.push(p);
  };

  var dmgCap = 0;
  fx.dmg = function (x, y, amount, color, crit) {
    if (dmgCap > 26) return;
    var d = V.dmgNums.get();
    if (!d) return;
    dmgCap++;
    d.x = x + V.rand(-6, 6); d.y = y - 6;
    d.text = '' + Math.round(amount);
    d.color = color || '#ffffff';
    d.size = crit ? 21 : 14;
    d.life = d.max = crit ? 0.8 : 0.6;
    d.crit = !!crit;
    V.liveDmg.push(d);
  };

  fx.boom = function (x, y, radius, color, opt) {
    opt = opt || {};
    fx.ring(x, y, color, radius * 0.3, { grow: radius * 2.2, life: 0.32 });
    fx.spark(x, y, color, opt.count || 16, opt.speed || 320);
    fx.dot(x, y, 'rgba(255,255,255,0.75)', 6, 180, { life: 0.5, size: 5, smoke: true });
    fx.debris(x, y, color, 5, 260);
    V.engine.addShake(opt.shake || 5);
    V.engine.addFlash(0.10, opt.flash || '255,255,255');
  };

  /* ------------------------------------------------------------------ *
   * Player
   * ------------------------------------------------------------------ */
  function Player() {
    this.reset(0, 0);
  }
  Player.prototype.reset = function (x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.r = 13;
    this.angle = -Math.PI / 2;
    this.hp = 100; this.maxHp = 100;
    this.shield = 20; this.maxShield = 20; this.shieldDelay = 0;
    this.speed = 310;
    this.dashCd = 0; this.dashTime = 0; this.dashX = 0; this.dashY = 0;
    this.dashMaxCd = 1.25;
    this.invuln = 0;
    this.surgeCd = 0; this.surgeMaxCd = 7;
    this.fireCd = 0;
    this.hurtFlash = 0;
    this.trailT = 0;
    this.alive = true;
    this.recoil = 0;
    this.kills = 0;
    this.level = 1;
    this.xp = 0;
    this.xpNext = 12;
    this.statPoints = 0;
    this.stats = { dmg: 0, rate: 0, speed: 0, shield: 0, luck: 0 };
    this.weaponId = 'pulse';
    this.muzzle = 0;
    this.deadT = 0;
  };

  Player.prototype.update = function (dt, run) {
    var I = V.input;
    if (!this.alive) { this.deadT += dt; return; }

    // Aim
    this.angle = I.aimAngleFrom(this.x, this.y);

    // Dash
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.vx = this.dashX * 1000;
      this.vy = this.dashY * 1000;
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.018;
        fx.ghost(this.x, this.y, this.angle, 'rgba(108,247,255,0.5)');
        fx.dot(this.x, this.y, 'rgba(108,247,255,0.5)', 1, 40, { life: 0.3, size: 7 });
      }
      if (run.mods.dashNova > 0) {
        // damage handled once per dash tick in game via dashNovaTimer
      }
    } else {
      var ax = I.moveX, ay = I.moveY;
      var accel = 2100 * dt;
      this.vx += ax * accel;
      this.vy += ay * accel;
      var drag = Math.pow(0.0009, dt);
      this.vx *= drag; this.vy *= drag;
      var sp = V.len(this.vx, this.vy);
      var maxSp = this.speed * run.mods.moveSpeed;
      if (sp > maxSp) { this.vx = this.vx / sp * maxSp; this.vy = this.vy / sp * maxSp; }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Room walls
    var b = run.room.bounds;
    var m = this.r + 6;
    if (this.x < b.x + m) { this.x = b.x + m; this.vx = Math.max(0, this.vx); }
    if (this.x > b.x + b.w - m) { this.x = b.x + b.w - m; this.vx = Math.min(0, this.vx); }
    if (this.y < b.y + m) { this.y = b.y + m; this.vy = Math.max(0, this.vy); }
    if (this.y > b.y + b.h - m) { this.y = b.y + b.h - m; this.vy = Math.min(0, this.vy); }

    // Timers
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt * 3;
    if (this.surgeCd > 0) this.surgeCd -= dt;
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.muzzle > 0) this.muzzle -= dt;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 6);

    // Shield regen
    if (this.maxShield > 0) {
      if (this.shieldDelay > 0) this.shieldDelay -= dt;
      else if (this.shield < this.maxShield) {
        this.shield = Math.min(this.maxShield, this.shield + (14 + this.maxShield * 0.10) * dt);
      }
    }

    // Dash input
    if (V.input.consumeDash() && this.dashCd <= 0) {
      var dx = I.moveX, dy = I.moveY;
      if (!dx && !dy) { dx = Math.cos(this.angle); dy = Math.sin(this.angle); }
      var dl = V.len(dx, dy) || 1;
      this.dashX = dx / dl; this.dashY = dy / dl;
      this.dashTime = 0.15;
      this.dashCd = this.dashMaxCd * run.mods.dashCd;
      this.invuln = Math.max(this.invuln, 0.30);
      V.audio.fx.dash(0);
      V.engine.addShake(2.5);
      fx.ring(this.x, this.y, 'rgba(108,247,255,0.55)', 14, { grow: 90, life: 0.28 });
      fx.spark(this.x, this.y, 'rgba(108,247,255,0.8)', 10, 220, { angle: Math.atan2(-this.dashY, -this.dashX), spread: 0.7 });
      if (run.onDash) run.onDash(this);
    }

    // Surge input
    if (V.input.consumeSurge() && this.surgeCd <= 0 && run.mods.surgeUnlocked) {
      this.surgeCd = this.surgeMaxCd * run.mods.surgeCd;
      this.invuln = Math.max(this.invuln, 0.35);
      V.audio.fx.surge(0);
      V.engine.addShake(9);
      V.engine.addFlash(0.16, '150,240,255');
      fx.ring(this.x, this.y, 'rgba(120,240,255,0.9)', 30, { grow: 620, life: 0.45 });
      fx.ring(this.x, this.y, 'rgba(255,255,255,0.6)', 10, { grow: 400, life: 0.3 });
      fx.spark(this.x, this.y, 'rgba(150,245,255,0.9)', 26, 420);
      if (run.onSurge) run.onSurge(this);
    }
  };

  Player.prototype.hurt = function (amount, run) {
    if (this.invuln > 0 || !this.alive) return false;
    if (run && run.mods && run.mods.dmgTaken) amount *= run.mods.dmgTaken;
    var absorbed = 0;
    if (this.shield > 0) {
      absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }
    this.shieldDelay = 2.4;
    if (amount > 0) {
      this.hp -= amount;
      this.hurtFlash = 1;
      V.engine.addFlash(0.16, '255,40,80');
      V.engine.addShake(7);
      V.audio.fx.hurt();
      this.invuln = Math.max(this.invuln, 0.72);
      fx.dmg(this.x, this.y - 20, amount, '#ff5577', true);
    } else {
      V.audio.fx.hit(0, false);
      fx.ring(this.x, this.y, 'rgba(130,200,255,0.8)', 16, { grow: 40, life: 0.18 });
    }
    if (this.hp <= 0) { this.hp = 0; this.die(run); }
    return true;
  };

  Player.prototype.die = function (run) {
    if (!this.alive) return;
    this.alive = false;
    this.deadT = 0;
    V.audio.fx.death();
    V.audio.setMusic('off');
    V.engine.addShake(20);
    V.engine.addFlash(0.5, '255,30,60');
    fx.boom(this.x, this.y, 90, 'rgba(108,247,255,0.9)', { count: 40, speed: 520, shake: 16 });
    fx.debris(this.x, this.y, '#9beeff', 18, 420);
    if (run.onDeath) run.onDeath();
  };

  Player.prototype.heal = function (n) {
    this.hp = Math.min(this.maxHp, this.hp + n);
  };

  Player.prototype.addXp = function (n, run) {
    this.xp += n;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = Math.round(12 * Math.pow(1.25, this.level - 1));
      this.statPoints++;
      // levels also thicken your hull a little, so late decks stay survivable
      this.maxHp += 3;
      this.hp = Math.min(this.maxHp, this.hp + 6);
      V.audio.fx.levelup();
      fx.ring(this.x, this.y, 'rgba(160,255,220,0.9)', 20, { grow: 260, life: 0.55 });
      V.ui.toast('LEVEL ' + this.level + '  ·  +1 STAT', '#a8ffcf');
      if (run.onLevelUp) run.onLevelUp();
    }
  };

  Player.prototype.draw = function (ctx, t) {
    var a = this.angle;
    var alive = this.alive;
    var alpha = alive ? 1 : Math.max(0, 1 - this.deadT * 1.6);
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(a);
    ctx.scale(1.5, 1.5);
    ctx.globalAlpha = alpha;

    var thrust = Math.min(1, V.len(this.vx, this.vy) / 300);

    // Engine plume
    var f = 12 + thrust * 20 + Math.sin(t * 42) * 3;
    ctx.globalCompositeOperation = 'lighter';
    var grd = ctx.createLinearGradient(-8, 0, -8 - f, 0);
    grd.addColorStop(0, 'rgba(190,255,255,0.95)');
    grd.addColorStop(0.35, 'rgba(90,210,255,0.55)');
    grd.addColorStop(1, 'rgba(70,90,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(-7, -5);
    ctx.quadraticCurveTo(-9 - f * 0.5, 0, -7, 5);
    ctx.closePath();
    ctx.fill();
    V.engine.drawGlow(ctx, -13, 0, 9 + f * 0.26, 'rgba(110,230,255,0.45)', 0.22);
    ctx.globalCompositeOperation = 'source-over';

    // Hull
    var hurt = this.hurtFlash > 0 ? this.hurtFlash : 0;
    var hull = ctx.createLinearGradient(-10, 0, 18, 0);
    if (hurt > 0) {
      hull.addColorStop(0, 'rgba(120,20,40,0.95)');
      hull.addColorStop(1, 'rgba(255,90,120,0.85)');
    } else {
      hull.addColorStop(0, 'rgba(14,52,72,0.98)');
      hull.addColorStop(0.6, 'rgba(30,110,140,0.95)');
      hull.addColorStop(1, 'rgba(200,252,255,0.95)');
    }
    ctx.fillStyle = hull;
    ctx.strokeStyle = hurt > 0 ? 'rgba(255,170,185,1)' : 'rgba(170,252,255,0.95)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(2, -4.5);
    ctx.lineTo(-5, -10);
    ctx.lineTo(-12, -7);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 7);
    ctx.lineTo(-5, 10);
    ctx.lineTo(2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit
    ctx.beginPath();
    ctx.arc(3, 0, 3.6, 0, V.TAU);
    ctx.fillStyle = 'rgba(235,255,255,1)';
    ctx.fill();

    // Weapon rail under the nose
    ctx.strokeStyle = 'rgba(120,230,255,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, -2.2); ctx.lineTo(19, -2.2);
    ctx.moveTo(10, 2.2); ctx.lineTo(19, 2.2);
    ctx.stroke();

    // Wing lights
    ctx.globalCompositeOperation = 'lighter';
    V.engine.drawGlow(ctx, -10, -8, 7, 'rgba(120,250,255,0.9)', 0.8);
    V.engine.drawGlow(ctx, -10, 8, 7, 'rgba(120,250,255,0.9)', 0.8);
    ctx.globalCompositeOperation = 'source-over';

    // invulnerability: a thin pulsing ring, not a blob
    if (this.invuln > 0 && this.invuln < 900) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (0.25 + 0.35 * Math.abs(Math.sin(t * 12)));
      ctx.strokeStyle = 'rgba(150,250,255,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, V.TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();

    // Muzzle flash
    if (this.muzzle > 0) {
      var mx = this.x + Math.cos(a) * 26, my = this.y + Math.sin(a) * 26;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var s2 = this.muzzle * 14;
      ctx.globalAlpha = Math.min(0.75, this.muzzle * 2.2);
      V.engine.drawGlow(ctx, mx, my, 14 + s2, 'rgba(200,255,255,0.95)', 0.45);
      ctx.restore();
    }

    // Shield bubble
    if (this.maxShield > 0 && this.shield > 0.5) {
      var frac = this.shield / this.maxShield;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.10 + 0.22 * frac + Math.sin(t * 4) * 0.03;
      ctx.strokeStyle = 'rgba(120,200,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 27 + Math.sin(t * 6) * 1.2, 0, V.TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.05 + 0.09 * frac;
      ctx.fillStyle = 'rgba(90,160,255,1)';
      ctx.fill();
      ctx.restore();
    }
  };

  V.Player = Player;

  /* ------------------------------------------------------------------ *
   * Projectile helpers
   * ------------------------------------------------------------------ */
  V.spawnBullet = function (o) {
    var pool = o.hostile ? V.ebullets : V.bullets;
    var list = o.hostile ? V.liveEBullets : V.liveBullets;
    var b = pool.get();
    if (!b) return null;
    b.x = o.x; b.y = o.y;
    b.vx = o.vx || 0; b.vy = o.vy || 0;
    b.life = b.maxLife = o.life || 1.4;
    b.r = o.r || 4;
    b.dmg = o.dmg || 5;
    b.pierce = o.pierce || 0;
    b.color = o.color || '#fff';
    b.kind = o.kind || 'bolt';
    b.size = o.size || 1;
    b.hostile = !!o.hostile;
    b.homing = o.homing || 0;
    b.explode = o.explode || 0;
    b.crit = !!o.crit;
    b.angle = Math.atan2(b.vy, b.vx);
    b.slow = o.slow || 0;
    b.wobble = o.wobble || 0;
    b.seed = Math.random() * 100;
    list.push(b);
    return b;
  };

  V.spawnBeam = function (x1, y1, x2, y2, color, width, life, kind) {
    var b = V.beams.get();
    if (!b) return;
    b.x1 = x1; b.y1 = y1; b.x2 = x2; b.y2 = y2;
    b.color = color; b.w = width || 3;
    b.life = b.max = life || 0.18;
    b.kind = kind || 'rail';
    V.liveBeams.push(b);
  };

  /* ------------------------------------------------------------------ *
   * Pickups
   * ------------------------------------------------------------------ */
  V.spawnPickup = function (x, y, kind, value) {
    if (V.livePickups.length > 140) return;
    var p = {
      x: x, y: y, vx: V.rand(-60, 60), vy: V.rand(-60, 60),
      kind: kind, value: value || 1, life: 24, t: Math.random() * 10, dead: false
    };
    V.livePickups.push(p);
  };
})(window.VL);
