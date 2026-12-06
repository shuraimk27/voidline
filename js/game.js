/* VOIDLINE — game.js
 * The run: station decks, waves, cards, the boss, victory and death, plus the
 * fixed-timestep loop that ties every other module together.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var E = V.engine;
  var STEP = 1 / 60;

  var G = V.game = {
    state: 'title',     // title | hangar | settings | run | paused | cards | levelup | results
    run: null,
    cards: [],
    cardMode: 'upgrade',
    selected: 'pulse',
    settings: null,
    timeScale: 1,
    lastEarned: 0,
    t: 0,
    bootT: 0,
    portrait: false
  };

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */
  G.init = function () {
    var canvas = document.getElementById('game');
    E.init(canvas);
    V.input.init(canvas);

    G.settings = V.meta.settings();
    E.reducedMotion = !!G.settings.reducedMotion;
    E.quality = G.settings.highQuality === false ? 0.6 : 1;
    V.input.aimAssist = G.settings.aimAssist !== false;
    if (G.settings.mute) V.audio.setMuted(true);
    G.selected = G.settings.weapon || 'pulse';
    if (!V.meta.hasWeapon(G.selected)) G.selected = 'pulse';

    // audio needs a gesture
    function unlock() {
      V.audio.unlock();
      if (V.audio.ready) V.audio.setMuted(!!G.settings.mute);
      V.audio.setMusic(G.state === 'run' ? 'run' : 'title');
    }
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });
    window.addEventListener('touchstart', unlock, { once: false });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.state === 'run') {
        G.state = 'paused';
        V.audio.setMusic('off');
      }
    });

    // debug / test hooks (harmless in production, useful for QA)
    installDebug();

    var last = performance.now();
    var acc = 0;
    function frame(now) {
      var real = Math.min(0.05, (now - last) / 1000);
      last = now;
      G.t += real;
      G.portrait = window.innerHeight > window.innerWidth * 1.05;

      var scale = 1;
      if (G.state === 'run') scale = G.timeScale;
      else if (G.state === 'results') scale = 0.2;
      acc += real * scale;
      var steps = 0;
      while (acc >= STEP && steps < 4) {
        step(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps === 4) acc = 0;

      // menu screens still need a tick for the lockstep hovers
      if (G.state !== 'run' && acc < STEP) {
        step(0);
      }
      render(real);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  /* ------------------------------------------------------------------ *
   * Run lifecycle
   * ------------------------------------------------------------------ */
  function newRun(weaponId) {
    var p = new V.Player();
    p.reset(0, 0);
    p.weaponId = weaponId || G.selected;
    var run = {
      player: p,
      depth: 1,
      roomIndex: 0,
      enemies: [],
      upgrades: [],
      mods: null,
      room: null,
      boss: null,
      droneAngle: 0,
      droneTick: 0,
      aimAngle: 0,
      time: 0,
      score: 0,
      kills: 0,
      bossKills: 0,
      coresEarned: 0,
      over: false,
      won: false,
      deathT: 0,
      endT: 0,
      rerollsUsed: 0,
      bonusShield: 0,
      runSeed: (Math.random() * 1e9) | 0
    };
    bindRun(run);
    V.upgrades.recompute(run);
    p.hp = p.maxHp;
    p.shield = p.maxShield;
    G.run = run;
    G.timeScale = 1;
    V.ui.reset();
    startRoom(run, 0);
    V.audio.setMusic('run');
    V.audio.setIntensity(0.4);
  }

  function startRoom(run, index) {
    var isBoss = (run.depth % 5 === 0) && index === 1;
    var room = V.rooms.create(run, isBoss ? 'boss' : 'combat', run.depth, index);
    run.roomIndex = index;
    V.rooms.start(run, room);
    run.room = room;
    G.state = 'run';
    G.timeScale = 1;
    V.ui.toast(room.title, '#8fe9ff');
    V.input.reset();
  }

  function onRoomExit(room) {
    var run = G.run;
    // Bank level-up points at the door, never mid-fight.
    if (run.player.statPoints > 0) {
      G.pendingTransition = room;
      G.state = 'levelup';
      V.audio.fx.levelup();
      return;
    }
    doRoomTransition(room);
  }

  function doRoomTransition(room) {
    var run = G.run;
    if (room.index === 0) {
      V.audio.fx.card();
      startRoom(run, 1);
      return;
    }
    // deck finished: patch up a little so one bad room does not end the run
    var heal = Math.round(run.player.maxHp * 0.12);
    run.player.heal(heal);

    if (room.boss) {
      if (run.depth >= V.DECKS) return;   // win handled by boss death
      run.depth++;
      openCards('weapon');
    } else {
      run.depth++;
      openCards('upgrade');
    }
    G.run.roomIndex = 0;
  }

  function openCards(mode) {
    var run = G.run;
    G.cardMode = mode || 'upgrade';
    G.cards = mode === 'weapon' ? V.upgrades.weaponCards(run) : V.upgrades.pick(run, 3);
    if (!G.cards.length) {
      // nothing to offer (all weapons owned) — skip forward
      G.state = 'run';
      startRoom(run, 0);
      return;
    }
    G.state = 'cards';
    V.audio.fx.card();
    V.audio.setIntensity(0.25);
  }

  function pickCard(i) {
    var run = G.run;
    var card = G.cards[i];
    if (!card) return;
    V.upgrades.apply(run, card);
    V.audio.fx.buy();
    G.cards = [];
    V.ui.reset();
    startRoom(run, 0);
  }

  function rerollCards() {
    var run = G.run;
    var avail = (run.mods.rerolls || 0) - (run.rerollsUsed || 0);
    if (avail <= 0) { V.audio.fx.deny(); return; }
    run.rerollsUsed++;
    G.cards = V.upgrades.pick(run, 3);
    V.audio.fx.card();
  }

  function winRun() {
    var run = G.run;
    run.won = true;
    run.endT = 0;
    G.timeScale = 0.35;
    V.audio.setMusic('off');
    V.audio.fx.victory();
    E.addFlash(0.4, '200,255,235');
    V.fx.boom(run.boss ? run.boss.x : 1000, 400, 200, 'rgba(125,255,176,0.9)', { count: 60, speed: 600, shake: 18 });
    V.ui.toast('STATION CLEARED', '#7dffb0');
  }

  function finishRun() {
    var run = G.run;
    var earned = Math.round(run.score / 15) + run.coresEarned + run.bossKills * 60 + run.depth * 4 + (run.won ? 120 : 0);
    G.lastEarned = earned;
    V.meta.addCores(earned);
    V.meta.recordRun(run, run.won);
    G.state = 'results';
    V.audio.setMusic('off');
  }

  /* ------------------------------------------------------------------ *
   * Run callbacks used by entities / enemies / weapons
   * ------------------------------------------------------------------ */
  function bindRun(run) {
    run.onRoomExit = function (room) { onRoomExit(room); };
    run.onLevelUp = function () {
      if (run.player.alive) V.ui.toast('LEVEL UP', '#a8ffcf');
    };
    run.onDeath = function () {
      run.over = true;
      run.deathT = 0;
      G.timeScale = 0.28;
    };
    run.onKill = function (e) {
      run.kills++;
      run.score += e.score;
      if (run.mods.lifesteal > 0) run.player.heal(run.mods.lifesteal);
      if (e.boss) {
        run.bossKills++;
        run.score += 500;
        for (var i = 0; i < 6; i++) V.spawnPickup(e.x + V.rand(-40, 40), e.y + V.rand(-40, 40), 'core', 3);
        if (run.depth >= V.DECKS) winRun();
      }
      if (run.mods.killBoom > 0 && Math.random() < run.mods.killBoom) {
        explodeAt(run, e.x, e.y, 90, 26 * run.mods.damage, 'rgba(255,159,110,0.9)');
      }
    };
    run.onDash = function (p) {
      if (run.mods.dashNova > 0) {
        explodeAt(run, p.x, p.y, 110, run.mods.dashNova * run.mods.damage, 'rgba(126,232,255,0.9)');
        E.addShake(5);
      }
    };
    run.onSurge = function (p) {
      var dmg = 55 * run.mods.damage;
      var list = run.enemies;
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.dead || e.spawning) continue;
        var d = V.dist(p.x, p.y, e.x, e.y);
        if (d < 220 + e.r) {
          run.damageEnemy(e, dmg, false, 0);
          var a = Math.atan2(e.y - p.y, e.x - p.x);
          e.vx += Math.cos(a) * 420;
          e.vy += Math.sin(a) * 420;
        }
      }
    };
    run.damageEnemy = function (e, amount, crit, angle) {
      V.enemies.hurt(e, amount * 1, crit, angle === undefined ? 0 : angle, run);
    };
    run.toast = function (text, color) { V.ui.toast(text, color); };
  }

  function explodeAt(run, x, y, radius, dmg, color) {
    V.fx.boom(x, y, radius, color, { count: 18, speed: 340, shake: 4 });
    V.audio.fx.explode(V.clamp((x / V.ROOM_W - 0.5) * 1.2, -1, 1), radius / 90);
    var list = run.enemies;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.dead || e.spawning) continue;
      var d = V.dist(x, y, e.x, e.y);
      if (d < radius + e.r) {
        var fall = 1 - V.clamp((d - e.r) / radius, 0, 1) * 0.55;
        run.damageEnemy(e, dmg * fall, false, Math.atan2(e.y - y, e.x - x));
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Update
   * ------------------------------------------------------------------ */
  function step(dt) {
    V.input.sticksEnabled = (G.state === 'run' && V.input.touchMode);
    V.input.update();
    E.updateFx(dt);

    if (dt === 0) {
      handleMenuInput(0);
      return;
    }

    if (E.hitstop > 0 && G.state === 'run') return;

    if (G.state === 'run') {
      updateRun(dt);
      handleMenuInput(dt);
    } else if (G.state === 'paused' || G.state === 'cards' || G.state === 'levelup') {
      handleMenuInput(dt);
    } else if (G.state === 'results') {
      if (G.run) G.run.endT += dt;
      handleMenuInput(dt);
    } else {
      handleMenuInput(dt);
    }

    // slow-mo easing back
    if (G.state === 'run') {
      var run = G.run;
      if (run) {
        if (run.over) {
          run.deathT += dt;
          if (run.deathT > 0.5) finishRun();
        } else if (run.won) {
          run.endT += dt;
          if (run.endT > 0.75) finishRun();
        } else if (G.timeScale < 1) {
          G.timeScale = Math.min(1, G.timeScale + dt * 0.8);
        }
      }
    }
  }

  function updateRun(dt) {
    var run = G.run;
    var p = run.player;
    if (!run.room) return;

    run.time += dt;

    if (!run.over && !run.won) {
      p.update(dt, run);
      V.weapons.update(run, p, dt, G.t);
      V.enemies.update(run, dt);
      updateBullets(run, dt);
      updateParticles(dt);
      updatePickups(run, dt);
      V.rooms.update(run, dt);
      updateAudio(run);
    } else {
      // let the world settle during the death / victory beat
      V.enemies.update(run, dt);
      updateBullets(run, dt);
      updateParticles(dt);
      updatePickups(run, dt);
    }


  }

  function updateAudio(run) {
    var n = run.enemies.length;
    var target = 0.32 + Math.min(0.6, n * 0.055);
    if (run.boss) target = 0.85;
    if (run.player.hp / run.player.maxHp < 0.3) target += 0.06;
    V.audio.setIntensity(target);
  }

  /* ------------------------------------------------------------------ *
   * Projectiles
   * ------------------------------------------------------------------ */
  function updateBullets(run, dt) {
    var list = V.liveBullets;
    var enemies = run.enemies;
    for (var i = list.length - 1; i >= 0; i--) {
      var b = list[i];
      if (b.dead) { V.bullets.put(b); list.splice(i, 1); continue; }

      if (b.homing > 0) {
        var target = null, bestD = 380 * 380;
        for (var t = 0; t < enemies.length; t++) {
          var en = enemies[t];
          if (en.dead || en.spawning) continue;
          var d2 = V.dist2(b.x, b.y, en.x, en.y);
          if (d2 < bestD) { bestD = d2; target = en; }
        }
        if (target) {
          var want = Math.atan2(target.y - b.y, target.x - b.x);
          var cur = Math.atan2(b.vy, b.vx);
          var nd = cur + V.angleDiff(cur, want) * Math.min(1, b.homing * dt);
          var sp = V.len(b.vx, b.vy);
          b.vx = Math.cos(nd) * sp;
          b.vy = Math.sin(nd) * sp;
          b.angle = nd;
        }
      }

      if (b.wobble) {
        var wa = Math.atan2(b.vy, b.vx) + Math.sin(G.t * 9 + b.seed) * 0.5 * dt;
        var wsp = V.len(b.vx, b.vy);
        b.vx = Math.cos(wa) * wsp; b.vy = Math.sin(wa) * wsp;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.kind === 'plasma' || b.kind === 'missile') {
        b.trail -= dt;
        if (b.trail <= 0) {
          b.trail = 0.02;
          V.fx.dot(b.x, b.y, b.kind === 'plasma' ? 'rgba(255,122,77,0.4)' : 'rgba(125,255,176,0.35)', 1, 30, { life: 0.25, size: 4 });
        }
      }

      var rm = run.room.bounds;
      if (b.life <= 0 || b.x < rm.x - 30 || b.x > rm.x + rm.w + 30 || b.y < rm.y - 30 || b.y > rm.y + rm.h + 30) {
        if (b.explode > 0 && b.life <= 0) explodeAt(run, b.x, b.y, 70 + b.explode * 0.5, b.explode * run.mods.damage, 'rgba(255,122,77,0.9)');
        b.dead = true;
        V.bullets.put(b);
        list.splice(i, 1);
        continue;
      }

      // hit enemies
      for (var e = 0; e < enemies.length; e++) {
        var en = enemies[e];
        if (en.dead || en.spawning) continue;
        if (b.lastE === en) continue;
        var rr = en.r + b.r;
        if (V.dist2(b.x, b.y, en.x, en.y) < rr * rr) {
          run.damageEnemy(en, b.dmg, b.crit, b.angle);
          V.fx.spark(b.x, b.y, 'rgba(255,255,255,0.9)', 3, 160);
          if (b.slow > 0 && en) {
            en.vx *= (1 - b.slow); en.vy *= (1 - b.slow);
          }
          if (b.explode > 0) {
            explodeAt(run, b.x, b.y, 60 + b.explode, b.explode * run.mods.damage, 'rgba(255,140,80,0.9)');
          }
          b.lastE = en;
          if (b.pierce > 0) {
            b.pierce--;
            b.hits++;
          } else {
            b.dead = true;
            V.bullets.put(b);
            list.splice(i, 1);
          }
          break;
        }
      }
      if (b.dead && list[i] === b) { list.splice(i, 1); }
    }

    // enemy bullets -> player
    var el = V.liveEBullets;
    for (var j = el.length - 1; j >= 0; j--) {
      var eb = el[j];
      if (eb.dead) { V.ebullets.put(eb); el.splice(j, 1); continue; }
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      var rm2 = run.room.bounds;
      if (eb.life <= 0 || eb.x < rm2.x - 20 || eb.x > rm2.x + rm2.w + 20 || eb.y < rm2.y - 20 || eb.y > rm2.y + rm2.h + 20) {
        eb.dead = true; V.ebullets.put(eb); el.splice(j, 1); continue;
      }
      var p = run.player;
      if (p.alive && V.dist2(eb.x, eb.y, p.x, p.y) < (p.r + eb.r) * (p.r + eb.r)) {
        p.hurt(eb.dmg, run);
        V.fx.spark(eb.x, eb.y, 'rgba(255,120,150,0.9)', 6, 200);
        eb.dead = true; V.ebullets.put(eb); el.splice(j, 1);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Particles, pickups, beams, damage numbers
   * ------------------------------------------------------------------ */
  function updateParticles(dt) {
    var list = V.liveParticles;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.life -= dt;
      if (p.life <= 0) { V.particles.put(p); list.splice(i, 1); continue; }
      if (p.kind !== 'ghost') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.rot += p.spin * dt;
        if (p.grow) p.size += p.grow * dt;
      }
    }
    var dlist = V.liveDmg;
    for (var d = dlist.length - 1; d >= 0; d--) {
      var q = dlist[d];
      q.life -= dt;
      q.y += q.vy * dt;
      q.vy *= 0.92;
      if (q.life <= 0) { q._pooled = true; dlist.splice(d, 1); }
    }
    var blist = V.liveBeams;
    for (var b = blist.length - 1; b >= 0; b--) {
      blist[b].life -= dt;
      if (blist[b].life <= 0) { V.beams.put(blist[b]); blist.splice(b, 1); }
    }
    dmgCap = 0;
  }
  var dmgCap = 0;

  function updatePickups(run, dt) {
    var p = run.player;
    var list = V.livePickups;
    var magnet = run.mods.magnet;
    for (var i = list.length - 1; i >= 0; i--) {
      var it = list[i];
      it.t += dt;
      it.life -= dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.vx *= Math.pow(0.93, dt * 60);
      it.vy *= Math.pow(0.93, dt * 60);
      var d = V.dist(it.x, it.y, p.x, p.y);
      var pullR = it.kind === 'core' ? magnet * 0.8 : magnet;
      if (it.t > 2.2) pullR = 2600;   // unattended orbs eventually come home
      if (d < pullR && p.alive) {
        var a = Math.atan2(p.y - it.y, p.x - it.x);
        var pull = (it.kind === 'core' ? 340 : 620) * (1 - Math.min(1, d / Math.max(1, pullR))) + 140;
        it.vx += Math.cos(a) * pull * dt * 8;
        it.vy += Math.sin(a) * pull * dt * 8;
      }
      if (d < p.r + 12 && p.alive) {
        collect(run, it);
        list.splice(i, 1);
        continue;
      }
      if (it.life <= 0) list.splice(i, 1);
    }
  }

  function collect(run, it) {
    var p = run.player;
    if (it.kind === 'xp') {
      p.addXp(it.value * run.mods.xpMul, run);
      run.score += 1;
      V.audio.fx.pickup();
      V.fx.spark(it.x, it.y, 'rgba(160,255,220,0.9)', 3, 90, { life: 0.3 });
    } else if (it.kind === 'hp') {
      p.heal(it.value);
      run.score += 2;
      V.audio.fx.buy();
      V.fx.ring(it.x, it.y, 'rgba(255,120,150,0.8)', 8, { grow: 40, life: 0.3 });
    } else if (it.kind === 'core') {
      run.coresEarned += it.value;
      run.score += 5 * it.value;
      V.audio.fx.pickup();
      V.fx.spark(it.x, it.y, 'rgba(255,224,138,0.9)', 4, 120);
    }
  }

  /* ------------------------------------------------------------------ *
   * Menu input
   * ------------------------------------------------------------------ */
  function handleMenuInput(dt) {
    var I = V.input;
    var clicks = V.ui.clicks();

    // global keys
    if (G.state === 'run' && (I.keys['Escape'])) {
      I.keys['Escape'] = false;
      G.state = 'paused';
      V.audio.setMusic('off');
      V.audio.fx.ui();
      return;
    }
    if (G.state === 'paused' && I.keys['Escape']) {
      I.keys['Escape'] = false;
      resumeRun();
      return;
    }

    for (var i = 0; i < clicks.length; i++) {
      var id = clicks[i];
      if (!id) continue;
      if (id.indexOf('world:') === 0) continue;
      V.audio.fx.ui();
      switch (G.state) {
        case 'title':
          if (id === 'start') { newRun(G.selected); }
          else if (id === 'hangar') { G.state = 'hangar'; V.audio.fx.card(); }
          else if (id === 'settings') { G.state = 'settings'; }
          break;

        case 'hangar':
          if (id === 'launch') { newRun(G.selected); }
          else if (id === 'back') { G.state = 'title'; }
          else if (id.indexOf('wpn:') === 0) {
            var wid = id.slice(4);
            if (V.meta.hasWeapon(wid)) {
              G.selected = wid;
              G.settings.weapon = wid;
              V.meta.setSetting('weapon', wid);
              V.audio.fx.card();
            } else if (V.meta.buyWeapon(wid)) {
              G.selected = wid;
              G.settings.weapon = wid;
              V.meta.setSetting('weapon', wid);
            }
          } else if (id.indexOf('perk:') === 0) {
            V.meta.buyPerk(id.slice(5));
          }
          break;

        case 'settings':
          toggleSetting(id);
          if (id === 'back') G.state = 'title';
          break;

        case 'paused':
          if (id === 'resume') resumeRun();
          else if (id === 'quit') { abandonRun(); }
          else if (id.indexOf('setting:') === 0) toggleSetting(id);
          break;

        case 'cards':
          if (id === 'reroll') rerollCards();
          else if (id.indexOf('card:') === 0) pickCard(parseInt(id.slice(5), 10));
          break;

        case 'levelup':
          if (id === 'stat:done') closeLevelUp();
          else if (id.indexOf('stat:') === 0) spendStat(id.slice(5));
          break;

        case 'results':
          if (id === 'retry') { newRun(G.selected); }
          else if (id === 'hangar') { G.state = 'hangar'; }
          else if (id === 'title') { G.state = 'title'; V.audio.setMusic('title'); }
          break;
      }
    }

    // keyboard shortcuts
    if (G.state === 'cards') {
      if (I.keys['1']) { I.keys['1'] = false; pickCard(0); }
      else if (I.keys['2']) { I.keys['2'] = false; pickCard(1); }
      else if (I.keys['3']) { I.keys['3'] = false; pickCard(2); }
      else if (I.keys['r'] || I.keys['R']) { I.keys['r'] = false; I.keys['R'] = false; rerollCards(); }
    }
    if (G.state === 'levelup') {
      var keys = ['1', '2', '3', '4', '5'];
      for (var k = 0; k < keys.length; k++) {
        if (I.keys[keys[k]]) {
          I.keys[keys[k]] = false;
          spendStat(V.STATS[k]);
        }
      }
      if (I.keys['Enter'] || I.keys[' ']) {
        I.keys['Enter'] = false; I.keys[' '] = false;
        if (G.run.player.statPoints <= 0) closeLevelUp();
      }
    }
    if (G.state === 'title' && (I.keys['Enter'] || I.keys[' '])) {
      I.keys['Enter'] = false; I.keys[' '] = false;
      newRun(G.selected);
    }
    if (G.state === 'results' && I.keys['Enter']) {
      I.keys['Enter'] = false;
      newRun(G.selected);
    }
  }

  function toggleSetting(id) {
    var s = G.settings;
    if (id === 'setting:mute') {
      s.mute = !s.mute;
      V.meta.setSetting('mute', s.mute);
      V.audio.setMuted(s.mute);
    } else if (id === 'setting:motion') {
      s.reducedMotion = !s.reducedMotion;
      V.meta.setSetting('reducedMotion', s.reducedMotion);
      E.reducedMotion = s.reducedMotion;
    } else if (id === 'setting:aim') {
      s.aimAssist = !s.aimAssist;
      V.meta.setSetting('aimAssist', s.aimAssist);
      V.input.aimAssist = s.aimAssist;
    } else if (id === 'setting:quality') {
      s.highQuality = !s.highQuality;
      V.meta.setSetting('highQuality', s.highQuality);
      E.quality = s.highQuality ? 1 : 0.6;
      E.resize();
    }
    V.audio.fx.ui();
  }

  function spendStat(key) {
    var p = G.run.player;
    if (p.statPoints <= 0) return;
    if (typeof p.stats[key] !== 'number') return;
    p.stats[key]++;
    p.statPoints--;
    V.upgrades.recompute(G.run);
    if (key === 'shield') {
      G.run.player.shield = G.run.player.maxShield;
    }
    V.audio.fx.buy();
    V.fx.ring(p.x, p.y, 'rgba(160,255,220,0.8)', 16, { grow: 120, life: 0.3 });
    if (p.statPoints <= 0) closeLevelUp();
  }

  function closeLevelUp() {
    var room = G.pendingTransition;
    G.pendingTransition = null;
    G.state = 'run';
    V.ui.reset();
    if (room) doRoomTransition(room);
  }

  function resumeRun() {
    G.state = 'run';
    V.audio.setMusic('run');
    V.audio.setIntensity(0.4);
  }

  function abandonRun() {
    var run = G.run;
    var earned = Math.round(run.score / 15) + run.coresEarned + run.bossKills * 60 + run.depth * 4;
    G.lastEarned = earned;
    V.meta.addCores(earned);
    V.meta.recordRun(run, false);
    G.state = 'results';
    run.over = true;
    run.deathT = 99;
    V.audio.setMusic('off');
  }

  /* Shell hook: the packaged app's hardware back button walks the same
     screens the pause menu's own buttons do. Gameplay is untouched — this
     only reports whether the shell should consume the press. */
  G.shellBack = function () {
    if (G.state === 'run') { G.state = 'paused'; V.audio.setMusic('off'); return true; }
    if (G.state === 'paused') { abandonRun(); return true; }
    if (G.state === 'cards' || G.state === 'levelup') return true;   // a choice is owed
    if (G.state === 'hangar' || G.state === 'settings' || G.state === 'results') {
      G.state = 'title'; V.audio.setMusic('title'); return true;
    }
    return false;   // title screen: let the shell minimise
  };

  /* ------------------------------------------------------------------ *
   * Render
   * ------------------------------------------------------------------ */
  function render(dt) {
    var ctx = E.ctx;
    E.resetTransform(ctx);
    var p = G.run ? G.run.player : null;
    E.drawBackground(ctx, G.t, p ? p.x - V.ROOM_W / 2 : 0, p ? p.y - V.ROOM_H / 2 : 0);

    if (G.run && G.state !== 'title' && G.state !== 'hangar' && G.state !== 'settings') {
      drawWorld(ctx, G.run);
      E.present(ctx, { ca: lowHealthCA(G.run) });
      if (G.state !== 'results' && G.state !== 'cards' && G.state !== 'levelup' && G.state !== 'hangar') {
        V.ui.drawHUD(ctx, G.run, dt);
      }
      drawOverlays(ctx);
    } else {
      drawMenu(ctx);
      E.present(ctx, { bloom: 0.24 });
    }

    E.resetTransform(ctx);
    if (G.state === 'results' && G.run) {
      // Results is a menu like the others: same 1280x720 design space, so it
      // scales to the phone and its buttons line up with their hit regions.
      E.setDesign(ctx, 1280, 720);
      V.ui.begin(0);
      V.ui.drawResults(ctx, G.run, G.run.won, G.lastEarned, V.meta.stats());
      E.resetTransform(ctx);
    }
    E.drawFlash(ctx);
    if (G.portrait) drawPortrait(ctx);
  }

  function lowHealthCA(run) {
    if (run.over || !run.player.alive) return 0.4;
    var f = run.player.hp / run.player.maxHp;
    return f < 0.35 ? (0.35 - f) * 2.4 : 0;
  }

  function drawWorld(ctx, run) {
    var v = E.view;
    ctx.save();
    ctx.translate(v.x + E.shakeX * v.scale, v.y + E.shakeY * v.scale);
    ctx.scale(v.scale, v.scale);

    V.rooms.draw(ctx, run, G.t);
    drawPickups(ctx, run);
    drawPlayerBullets(ctx);
    V.enemies.draw(ctx, run, G.t);
    if (run.player.alive) {
      V.weapons.drawExtras(ctx, run, run.player, G.t);
      run.player.draw(ctx, G.t);
    }
    drawEnemyBullets(ctx);
    drawBeams(ctx);
    drawParticles(ctx);
    drawDmgNums(ctx);
    drawAim(ctx, run);
    ctx.restore();

    // room edge glow over the letterbox
    var edge = run.room && run.room.boss ? 'rgba(255,60,100,0.22)' : 'rgba(60,140,210,0.16)';
    E.roomGlow(ctx, edge);
  }

  function drawAim(ctx, run) {
    var I = V.input;
    if (I.touchMode) return;
    var p = run.player;
    if (!p.alive) return;
    var mx = E.screenToWorldX(I.mouseX), my = E.screenToWorldY(I.mouseY);
    if (mx < 0 || my < 0) return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(160,240,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, V.TAU);
    ctx.moveTo(mx - 15, my); ctx.lineTo(mx - 5, my);
    ctx.moveTo(mx + 5, my); ctx.lineTo(mx + 15, my);
    ctx.moveTo(mx, my - 15); ctx.lineTo(mx, my - 5);
    ctx.moveTo(mx, my + 5); ctx.lineTo(mx, my + 15);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayerBullets(ctx) {
    var list = V.liveBullets;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.dead) continue;
      var sp = V.len(b.vx, b.vy) || 1;
      var ux = b.vx / sp, uy = b.vy / sp;
      if (b.kind === 'bolt' || b.kind === 'pellet') {
        var len = b.kind === 'bolt' ? 18 : 8;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.r * 0.9;
        ctx.beginPath();
        ctx.moveTo(b.x - ux * len, b.y - uy * len);
        ctx.lineTo(b.x + ux * 3, b.y + uy * 3);
        ctx.stroke();
        E.drawGlow(ctx, b.x, b.y, b.r * 3.4, 'rgba(180,255,255,0.55)', 0.55);
      } else if (b.kind === 'plasma') {
        E.drawGlow(ctx, b.x, b.y, b.r * 4.2, 'rgba(255,122,77,0.65)', 0.9);
        ctx.fillStyle = 'rgba(255,220,190,0.95)';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, V.TAU); ctx.fill();
      } else if (b.kind === 'missile') {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.fillStyle = 'rgba(190,255,215,0.95)';
        ctx.beginPath();
        ctx.moveTo(7, 0); ctx.lineTo(-5, -3); ctx.lineTo(-3, 0); ctx.lineTo(-5, 3);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        E.drawGlow(ctx, b.x, b.y, b.r * 2.6, 'rgba(125,255,176,0.5)', 0.6);
      }
    }
    ctx.restore();
  }

  function drawEnemyBullets(ctx) {
    var list = V.liveEBullets;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.dead) continue;
      E.drawGlow(ctx, b.x, b.y, b.r * 3.2, 'rgba(255,70,110,0.55)', 0.7);
      ctx.fillStyle = 'rgba(255,215,225,0.95)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.5, 0, V.TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawBeams(ctx) {
    var list = V.liveBeams;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var k = b.life / b.max;
      ctx.globalAlpha = k;
      ctx.strokeStyle = b.color;
      if (b.kind === 'chain') {
        // jagged lightning
        ctx.lineWidth = b.w * k;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        var segs = 5;
        for (var s = 1; s < segs; s++) {
          var tt = s / segs;
          var nx = b.x1 + (b.x2 - b.x1) * tt + (Math.random() - 0.5) * 22;
          var ny = b.y1 + (b.y2 - b.y1) * tt + (Math.random() - 0.5) * 22;
          ctx.lineTo(nx, ny);
        }
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      } else {
        ctx.lineWidth = b.w * (0.4 + k * 0.6);
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles(ctx) {
    var list = V.liveParticles;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k) * p.a0;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * k;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
        ctx.stroke();
      } else if (p.kind === 'dot' || p.kind === 'smoke') {
        if (p.kind === 'smoke') {
          E.drawGlow(ctx, p.x, p.y, p.size * (2 + (1 - k) * 2), p.color, 0.3 * k);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * k, 0, V.TAU);
          ctx.fill();
        }
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, V.TAU);
        ctx.stroke();
      } else if (p.kind === 'debris') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.7, -p.size * 0.35, p.size * 1.4, p.size * 0.7);
        ctx.restore();
      } else if (p.kind === 'shell') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-2, -1, 4, 2);
        ctx.restore();
      } else if (p.kind === 'ghost') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = k * 0.5;
        ctx.beginPath();
        ctx.moveTo(17, 0); ctx.lineTo(-4, -9); ctx.lineTo(-11, -4);
        ctx.lineTo(-7, 0); ctx.lineTo(-11, 4); ctx.lineTo(-4, 9);
        ctx.closePath(); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawDmgNums(ctx) {
    var list = V.liveDmg;
    ctx.save();
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var k = d.life / d.max;
      var sc = d.crit ? 1 + (1 - k) * 0.2 : 1;
      ctx.globalAlpha = Math.min(1, k * 2.2);
      V.engine.txt(ctx, d.text, d.x, d.y, {
        size: d.size * sc, align: 'center', color: d.color, weight: 700, mono: true,
        glow: d.crit, glowColor: d.color, glowBlur: 10
      });
    }
    ctx.restore();
  }

  function drawPickups(ctx, run) {
    var list = V.livePickups;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var bob = Math.sin(it.t * 4 + it.x) * 2;
      if (it.kind === 'xp') {
        E.drawGlow(ctx, it.x, it.y + bob, 14, 'rgba(150,255,220,0.5)', 0.7);
        ctx.fillStyle = 'rgba(215,255,238,0.95)';
        ctx.save();
        ctx.translate(it.x, it.y + bob);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.restore();
      } else if (it.kind === 'hp') {
        E.drawGlow(ctx, it.x, it.y + bob, 24, 'rgba(255,90,120,0.5)', 0.8);
        ctx.strokeStyle = 'rgba(255,220,230,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(it.x - 7, it.y + bob); ctx.lineTo(it.x + 7, it.y + bob);
        ctx.moveTo(it.x, it.y + bob - 7); ctx.lineTo(it.x, it.y + bob + 7);
        ctx.stroke();
      } else {
        E.drawGlow(ctx, it.x, it.y + bob, 22, 'rgba(255,224,138,0.55)', 0.9);
        ctx.fillStyle = 'rgba(255,240,190,0.95)';
        ctx.beginPath();
        for (var k = 0; k < 6; k++) {
          var a = k * V.TAU / 6 + it.t;
          var px = it.x + Math.cos(a) * 6, py = it.y + bob + Math.sin(a) * 6;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawMenu(ctx) {
    E.setDesign(ctx, 1280, 720);
    V.ui.begin(0.016);
    if (G.state === 'title') {
      V.ui.drawTitle(ctx, V.meta.stats());
    } else if (G.state === 'hangar') {
      V.ui.drawHangar(ctx, fakeRun(), G.selected, V.meta.stats());
    } else if (G.state === 'settings') {
      V.ui.drawSettings(ctx, G.settings, true);
    }
    E.resetTransform(ctx);
  }

  function fakeRun() {
    return { player: { hp: 100, maxHp: 100 }, depth: 1, score: 0, kills: 0, upgrades: [], mods: { rerolls: 0 } };
  }

  function drawOverlays(ctx) {
    if (G.state === 'paused') {
      E.setDesign(ctx, 1280, 720);
      V.ui.begin(0);
      V.ui.drawPause(ctx, G.run, G.settings);
      E.resetTransform(ctx);
    } else if (G.state === 'cards') {
      // keep hit regions fresh
      E.setDesign(ctx, 1280, 720);
      V.ui.begin(0);
      V.ui.drawCards(ctx, G.run, G.cards, {
        title: G.cardMode === 'weapon' ? 'ARSENAL CRATE' : 'CHOOSE AN UPGRADE',
        sub: G.cardMode === 'weapon'
          ? 'A new weapon for the decks ahead'
          : 'DECK ' + V.pad2(G.run.depth) + '  ·  LEVEL ' + G.run.player.level + '  ·  ' + V.fmtNum(G.run.score) + ' SCORE'
      });
      E.resetTransform(ctx);
    } else if (G.state === 'levelup') {
      E.setDesign(ctx, 1280, 720);
      V.ui.begin(0);
      V.ui.drawLevelUp(ctx, G.run);
      E.resetTransform(ctx);
    }
  }

  function drawPortrait(ctx) {
    E.resetTransform(ctx);
    ctx.save();
    ctx.fillStyle = 'rgba(3,6,12,0.92)';
    ctx.fillRect(0, 0, E.w, E.h);
    V.engine.txt(ctx, 'ROTATE TO LANDSCAPE', E.w / 2, E.h / 2 - 10, {
      size: Math.min(34, E.w * 0.08), align: 'center', color: '#bfe9ff', weight: 700, spacing: 3
    });
    V.engine.txt(ctx, 'VOIDLINE plays best wide', E.w / 2, E.h / 2 + 30, {
      size: 14, align: 'center', color: 'rgba(150,190,215,0.6)', spacing: 2
    });
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * Debug hooks (QA)
   * ------------------------------------------------------------------ */
  function installDebug() {
    V.debug = {
      start: function (w) { G.settings.weapon = w || G.selected; newRun(w || G.selected); return true; },
      closeLevelUp: function () { closeLevelUp(); },
      state: function () { return G.state; },
      run: function () { return G.run; },
      god: function (on) { G.god = !!on; if (G.run) G.run.player.invuln = on ? 99999 : 0; },
      killAll: function () {
        if (!G.run) return 0;
        var n = 0;
        for (var i = G.run.enemies.length - 1; i >= 0; i--) {
          var e = G.run.enemies[i];
          if (!e.dead) { V.enemies.kill(e, G.run); n++; }
        }
        return n;
      },
      clearRoom: function () {
        if (!G.run) return;
        V.debug.killAll();
        G.run.room.waveIndex = G.run.room.waves.length;
        G.run.room.cleared = true;
        G.run.room.exitOpen = true;
      },
      spawn: function (type, n, x, y) {
        if (!G.run) return 0;
        n = n || 1;
        for (var i = 0; i < n; i++) {
          V.enemies.spawn(G.run, type || 'grunt',
            x === undefined ? 900 + Math.random() * 300 : x + Math.random() * 60,
            y === undefined ? 300 + Math.random() * 200 : y + Math.random() * 60, {});
        }
        return G.run.enemies.length;
      },
      spawnBoss: function () {
        if (!G.run) return;
        var b = V.enemies.spawn(G.run, 'boss', 1200, 400, {});
        b.spawning = false; b.spawnT = 0;
        G.run.boss = b;
        return b.hp;
      },
      setDepth: function (d) { if (G.run) { G.run.depth = d; } },
      nextDeck: function () {
        if (!G.run) return;
        G.run.depth++; G.run.roomIndex = 0; startRoom(G.run, 0);
      },
      nextRoom: function () {
        if (!G.run) return;
        if (G.run.roomIndex === 0) startRoom(G.run, 1);
        else { G.run.depth++; startRoom(G.run, 0); }
      },
      openCards: function () { if (G.run) openCards('upgrade'); },
      exit: function () { if (G.run && G.run.room) onRoomExit(G.run.room); },
      clearAndExit: function () {
        if (!G.run) return;
        V.debug.clearRoom();
        G.run.room.clearT = 1;
        onRoomExit(G.run.room);
      },
      bossCard: function () { if (G.run) openCards('weapon'); },
      cards: function () { return G.cards; },
      pick: function (i) { if (G.state === 'cards') pickCard(i); },
      damage: function (n) { if (G.run) { G.run.player.invuln = 0; G.run.player.hurt(n, G.run); } },
      heal: function () { if (G.run) { G.run.player.hp = G.run.player.maxHp; } },
      fire: function (on) { V.input.mouseDown = on === undefined ? true : !!on; },
      aim: function (a) { V.input.aimX = Math.cos(a); V.input.aimY = Math.sin(a); V.input.aimActive = true; },
      spend: function (key, n) {
        if (!G.run) return;
        n = n || 1;
        for (var i = 0; i < n; i++) { G.run.player.stats[key]++; }
        V.upgrades.recompute(G.run);
      },
      addCores: function (n) { V.meta.addCores(n); },
      cardsReroll: function () { rerollCards(); },
      bossPhase2: function () { if (G.run && G.run.boss) { G.run.boss.hp = G.run.boss.maxHp * 0.45; } },
      win: function () { winRun(); },
      die: function () { if (G.run) { G.run.player.invuln = 0; G.run.player.hp = 1; G.run.player.hurt(999, G.run); } }
    };
  }

  /* Kick off once the DOM is ready. */
  function boot() {
    V.meta.load();
    G.init();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.VL);
