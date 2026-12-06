/* VOIDLINE — weapons.js
 * Six archetypes. Each has its own cadence, projectile behaviour, colour and
 * sound; the run's upgrade modifiers are applied here, not stored per bullet
 * type, so a damage upgrade reaches every weapon at once.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var W = V.weapons = {};
  V.WEAPON_LIST = ['pulse', 'scatter', 'rail', 'plasma', 'drones', 'chain'];

  function dmg(run, base) {
    return base * run.mods.damage;
  }
  function pan(x) {
    return V.clamp((x / V.ROOM_W - 0.5) * 1.2, -1, 1);
  }

  /* ------------------------------------------------------------------ *
   * Definitions
   * ------------------------------------------------------------------ */
  V.WEAPONS = {
    pulse: {
      id: 'pulse',
      name: 'PULSE RIFLE',
      tag: 'steady / all-round',
      color: '#9df9ff',
      desc: 'Fast single bolts that never stop being useful.',
      interval: 0.115,
      fire: function (run, p, ang) {
        var spread = 0.035;
        var n = 1 + run.mods.extraShots;
        for (var i = 0; i < n; i++) {
          var a = ang + V.rand(-spread, spread) + (i - (n - 1) / 2) * 0.07;
          var crit = Math.random() < run.mods.crit;
          V.spawnBullet({
            x: p.x + Math.cos(ang) * 20, y: p.y + Math.sin(ang) * 20,
            vx: Math.cos(a) * 1120 * run.mods.projSpeed, vy: Math.sin(a) * 1120 * run.mods.projSpeed,
            dmg: dmg(run, 8) * (crit ? run.mods.critMul : 1), crit: crit,
            r: 4 * run.mods.bulletSize, size: run.mods.bulletSize, life: 0.8,
            color: '#9df9ff', kind: 'bolt', pierce: run.mods.pierce, homing: run.mods.homing,
            explode: run.mods.explosive
          });
        }
        V.audio.fx.pulse(pan(p.x));
        p.muzzle = 1;
        p.recoil = 0.25;
        V.engine.addShake(0.5);
      }
    },

    scatter: {
      id: 'scatter',
      name: 'SCATTER CANNON',
      tag: 'close / brutal',
      color: '#ffd166',
      desc: 'Six pellets, a shove of recoil, death inside ten paces.',
      interval: 0.62,
      fire: function (run, p, ang) {
        var pellets = 6 + run.mods.extraShots * 2;
        for (var i = 0; i < pellets; i++) {
          var a = ang + V.rand(-0.17, 0.17);
          var crit = Math.random() < run.mods.crit;
          V.spawnBullet({
            x: p.x + Math.cos(ang) * 20, y: p.y + Math.sin(ang) * 20,
            vx: Math.cos(a) * V.rand(820, 980) * run.mods.projSpeed,
            vy: Math.sin(a) * V.rand(820, 980) * run.mods.projSpeed,
            dmg: dmg(run, 7) * (crit ? run.mods.critMul : 1), crit: crit,
            r: 5 * run.mods.bulletSize, size: run.mods.bulletSize * 1.15, life: 0.34,
            color: '#ffd166', kind: 'pellet', pierce: Math.max(0, run.mods.pierce - 1),
            homing: run.mods.homing * 0.5, explode: 0
          });
        }
        V.audio.fx.scatter(pan(p.x));
        p.muzzle = 1.4;
        p.recoil = 1;
        p.vx -= Math.cos(ang) * 120;
        p.vy -= Math.sin(ang) * 120;
        V.engine.addShake(3.2);
        V.fx.shell(p.x, p.y, ang);
        V.fx.spark(p.x + Math.cos(ang) * 24, p.y + Math.sin(ang) * 24, 'rgba(255,209,102,0.9)', 6, 240, { angle: ang, spread: 0.5 });
      }
    },

    rail: {
      id: 'rail',
      name: 'RAIL LANCE',
      tag: 'long / piercing',
      color: '#b388ff',
      desc: 'A hitscan lance that punches through a whole queue of enemies.',
      interval: 0.9,
      fire: function (run, p, ang) {
        var rays = 1 + (run.mods.extraShots > 0 ? 1 : 0);
        for (var r = 0; r < rays; r++) {
          var a = ang + (r === 0 ? 0 : 0.09);
          var dx = Math.cos(a), dy = Math.sin(a);
          var len = 1400;
          var hits = 0;
          var hx = p.x + dx * len, hy = p.y + dy * len;
          // find the furthest body along the ray for the visual endpoint
          var enemies = run.enemies;
          for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (e.dead || e.spawnT > 0) continue;
            var t = (e.x - p.x) * dx + (e.y - p.y) * dy;
            if (t < 0) continue;
            var perp = Math.abs(-dy * (e.x - p.x) + dx * (e.y - p.y));
            if (perp < e.r + 8 && t < len) {
              var crit = Math.random() < run.mods.crit;
              var dealt = dmg(run, 32) * (crit ? run.mods.critMul : 1);
              run.damageEnemy(e, dealt, crit, a);
              hits++;
              V.fx.spark(e.x, e.y, 'rgba(179,136,255,0.95)', 8, 320, { angle: a + Math.PI, spread: 0.8 });
            }
          }
          V.spawnBeam(
            p.x + dx * 22, p.y + dy * 22,
            p.x + dx * len, p.y + dy * len,
            'rgba(196,160,255,1)', 5, 0.22, 'rail'
          );
          V.spawnBeam(
            p.x + dx * 22, p.y + dy * 22,
            p.x + dx * len, p.y + dy * len,
            'rgba(255,255,255,0.9)', 1.6, 0.14, 'rail'
          );
          V.fx.spark(p.x + dx * 30, p.y + dy * 30, 'rgba(210,180,255,0.9)', 10, 300, { angle: a, spread: 0.3 });
        }
        V.audio.fx.rail(pan(p.x));
        p.muzzle = 1.8;
        p.recoil = 1.3;
        p.vx -= Math.cos(ang) * 90;
        p.vy -= Math.sin(ang) * 90;
        V.engine.addShake(6);
        V.engine.addHitstop(28);
      }
    },

    plasma: {
      id: 'plasma',
      name: 'PLASMA LOB',
      tag: 'area / patient',
      color: '#ff7a4d',
      desc: 'A fat orb that blooms into a fireball. Rewards clumps.',
      interval: 0.58,
      fire: function (run, p, ang) {
        var n = 1 + run.mods.extraShots;
        for (var i = 0; i < n; i++) {
          var a = ang + (i - (n - 1) / 2) * 0.12;
          var crit = Math.random() < run.mods.crit;
          V.spawnBullet({
            x: p.x + Math.cos(ang) * 20, y: p.y + Math.sin(ang) * 20,
            vx: Math.cos(a) * 560 * run.mods.projSpeed, vy: Math.sin(a) * 560 * run.mods.projSpeed,
            dmg: dmg(run, 14) * (crit ? run.mods.critMul : 1), crit: crit,
            r: 11 * run.mods.bulletSize, size: run.mods.bulletSize * 1.5, life: 1.15,
            color: '#ff7a4d', kind: 'plasma',
            explode: 78 * run.mods.explosiveSize, wobble: 1, slow: 0.35
          });
        }
        V.audio.fx.plasma(pan(p.x));
        p.muzzle = 1.2;
        p.recoil = 0.6;
        V.engine.addShake(2);
      }
    },

    drones: {
      id: 'drones',
      name: 'HIVE DRONES',
      tag: 'homing / lazy',
      color: '#7dffb0',
      desc: 'Two escorts that spit seekers. You just have to stay alive.',
      interval: 0.26,
      fire: function (run, p, ang) {
        var n = 1 + run.mods.extraShots;
        for (var i = 0; i < n; i++) {
          var idx = (run.droneTick++) % 2;
          var ox = p.x + Math.cos(run.droneAngle + idx * Math.PI) * 26;
          var oy = p.y + Math.sin(run.droneAngle + idx * Math.PI) * 26;
          var a = ang + V.rand(-0.55, 0.55);
          var crit = Math.random() < run.mods.crit;
          V.spawnBullet({
            x: ox, y: oy, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460,
            dmg: dmg(run, 7.5) * (crit ? run.mods.critMul : 1), crit: crit,
            r: 5, size: run.mods.bulletSize, life: 2.0,
            color: '#7dffb0', kind: 'missile', homing: 7.5 + run.mods.homing,
            explode: run.mods.explosive ? 34 : 0
          });
        }
        V.audio.fx.drone(pan(p.x));
        p.muzzle = 0.5;
        V.engine.addShake(0.4);
      }
    },

    chain: {
      id: 'chain',
      name: 'ARC COIL',
      tag: 'crowd / instant',
      color: '#c9b6ff',
      desc: 'Lightning that hops. The more of them there are, the better.',
      interval: 0.3,
      fire: function (run, p, ang) {
        var first = V.nearestEnemy(run, p.x, p.y, 620, ang, 1.2);
        var chains = 3 + run.mods.extraShots;
        var fromX = p.x, fromY = p.y;
        var hit = [];
        var cur = first;
        var falloff = 1;
        var count = 0;
        while (cur && count < chains) {
          var crit = Math.random() < run.mods.crit;
          run.damageEnemy(cur, dmg(run, 13) * falloff * (crit ? run.mods.critMul : 1), crit, ang);
          V.spawnBeam(fromX, fromY, cur.x, cur.y, 'rgba(200,180,255,0.95)', 3.2, 0.16, 'chain');
          V.fx.spark(cur.x, cur.y, 'rgba(220,200,255,0.9)', 5, 200);
          hit.push(cur);
          fromX = cur.x; fromY = cur.y;
          falloff *= 0.78;
          count++;
          cur = V.nearestEnemy(run, fromX, fromY, 260, 0, 0, hit);
        }
        if (!first) {
          // fire a short arc into the air so the weapon still feels alive
          V.spawnBeam(p.x + Math.cos(ang) * 22, p.y + Math.sin(ang) * 22,
            p.x + Math.cos(ang) * 160, p.y + Math.sin(ang) * 160,
            'rgba(200,180,255,0.5)', 2, 0.12, 'chain');
        }
        V.audio.fx.chain(pan(p.x));
        p.muzzle = 0.8;
        V.engine.addShake(1.6);
      }
    }
  };

  /* ------------------------------------------------------------------ *
   * Aim helpers
   * ------------------------------------------------------------------ */
  V.nearestEnemy = function (run, x, y, maxDist, angle, arc, exclude) {
    var best = null, bestD = maxDist * maxDist;
    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      if (e.dead || e.spawning) continue;
      if (exclude && exclude.indexOf(e) >= 0) continue;
      var dx = e.x - x, dy = e.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 > bestD) continue;
      if (arc > 0 && Math.abs(V.angleDiff(angle, Math.atan2(dy, dx))) > arc) continue;
      bestD = d2; best = e;
    }
    return best;
  };

  /* Soft aim assist for the touch stick: bends the shot toward the closest
   * body inside a generous cone. Never snaps, never fires for you. */
  V.assistAngle = function (run, p, ang) {
    if (!V.input.touchMode || !V.input.aimAssist) return ang;
    var e = V.nearestEnemy(run, p.x, p.y, 760, ang, 0.5);
    if (!e) return ang;
    var want = Math.atan2(e.y - p.y, e.x - p.x);
    var d = V.angleDiff(ang, want);
    return ang + d * 0.72;
  };

  /* ------------------------------------------------------------------ *
   * Per-frame: firing, drone orbit, weapon visual bits
   * ------------------------------------------------------------------ */
  W.update = function (run, p, dt, t) {
    run.droneAngle += dt * 2.1;
    if (!p.alive) return;

    var ang = V.assistAngle(run, p, p.angle);
    run.aimAngle = ang;

    if (V.input.firing && p.fireCd <= 0) {
      var def = V.WEAPONS[p.weaponId] || V.WEAPONS.pulse;
      def.fire(run, p, ang);
      p.fireCd = def.interval * run.mods.fireRate;
      p.shotCount = (p.shotCount || 0) + 1;
    }
  };

  W.drawExtras = function (ctx, run, p, t) {
    if (p.weaponId !== 'drones') return;
    for (var i = 0; i < 2; i++) {
      var a = run.droneAngle + i * Math.PI;
      var x = p.x + Math.cos(a) * 26;
      var y = p.y + Math.sin(a) * 26;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + Math.PI / 2);
      ctx.globalCompositeOperation = 'lighter';
      V.engine.drawGlow(ctx, 0, 0, 18, 'rgba(125,255,176,0.55)', 0.7);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(20,60,45,0.9)';
      ctx.strokeStyle = 'rgba(140,255,190,0.95)';
      ctx.lineWidth = 1.5;
      V.roundRect(ctx, -4, -5, 8, 10, 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  };
})(window.VL);
