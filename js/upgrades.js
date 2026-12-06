/* VOIDLINE — upgrades.js
 * Between-room cards, the run's derived modifiers, and the five level-up
 * stats. Modifiers are always recomputed from scratch (base + stats + cards)
 * so stacking and removal stay honest.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var U = V.upgrades = {};
  V.DECKS = 10;

  /* ------------------------------------------------------------------ *
   * Base modifiers
   * ------------------------------------------------------------------ */
  function baseMods() {
    return {
      damage: 1,
      fireRate: 1,        // multiplier on the weapon interval (lower = faster)
      moveSpeed: 1,
      projSpeed: 1,
      bulletSize: 1,
      pierce: 0,
      extraShots: 0,
      crit: 0.04,
      critMul: 1.9,
      homing: 0,
      explosive: 0,
      explosiveSize: 1,
      dashCd: 1,
      surgeCd: 1,
      surgeUnlocked: 1,
      lifesteal: 0,
      thorns: 0,
      magnet: 175,
      xpMul: 1,
      luck: 0,
      shieldRegen: 1,
      dashNova: 0,
      slowOnHit: 0,
      rerolls: 0,
      killBoom: 0,
      dmgTaken: 1
    };
  }

  var STAT_PERK = {
    dmg: function (m) { m.damage *= 1.06; },
    rate: function (m) { m.fireRate *= 0.945; },
    speed: function (m) { m.moveSpeed *= 1.045; },
    shield: function (m) { m.shieldMaxAdd = (m.shieldMaxAdd || 0) + 9; },
    luck: function (m) { m.luck += 0.09; }
  };
  V.STATS = ['dmg', 'rate', 'speed', 'shield', 'luck'];
  V.STAT_LABEL = { dmg: 'DAMAGE', rate: 'FIRE RATE', speed: 'SPEED', shield: 'SHIELD', luck: 'LUCK' };

  U.recompute = function (run) {
    var m = baseMods();
    var p = run.player;

    // level-up stats
    for (var s = 0; s < V.STATS.length; s++) {
      var key = V.STATS[s];
      var n = p.stats[key] | 0;
      for (var i = 0; i < n; i++) STAT_PERK[key](m);
    }
    // permanent hangar perks
    if (V.meta.hasPerk('hull')) { m.shieldMaxAdd = (m.shieldMaxAdd || 0) + 25; m.damage *= 0.97; }
    if (V.meta.hasPerk('study')) m.xpMul *= 1.2;
    if (V.meta.hasPerk('magnet')) m.magnet += 90;
    if (V.meta.hasPerk('reroll')) m.rerolls += 1;
    if (V.meta.hasPerk('edge')) m.damage *= 1.08;
    if (V.meta.hasPerk('phase')) m.dashCd *= 0.85;

    // cards
    for (var u = 0; u < run.upgrades.length; u++) {
      var def = U.byId[run.upgrades[u]];
      if (def && def.apply) def.apply(m, run);
    }

    // derived
    m.damage = Math.max(0.2, m.damage);
    m.fireRate = Math.max(0.3, m.fireRate);
    p.speed = 310 * m.moveSpeed;
    var newMax = 20 + (m.shieldMaxAdd || 0);
    var ratio = p.maxShield > 0 ? p.shield / p.maxShield : 1;
    p.maxShield = newMax;
    p.shield = Math.min(newMax, Math.max(0, ratio * newMax));
    run.mods = m;
  };

  /* ------------------------------------------------------------------ *
   * Card definitions
   * ------------------------------------------------------------------ */
  var CARDS = [
    /* --- common ---------------------------------------------------- */
    {
      id: 'overclock', name: 'OVERCLOCK', rarity: 0, icon: 'rate', color: '#7ee8ff',
      desc: '+18% fire rate',
      apply: function (m) { m.fireRate *= 0.82; }
    },
    {
      id: 'hardpoint', name: 'HARDPOINT', rarity: 0, icon: 'dmg', color: '#ff9f6e',
      desc: '+20% weapon damage',
      apply: function (m) { m.damage *= 1.20; }
    },
    {
      id: 'plating', name: 'PLATING', rarity: 0, icon: 'shield', color: '#8fb6ff',
      desc: '+22 shield capacity',
      apply: function (m) { m.shieldMaxAdd = (m.shieldMaxAdd || 0) + 22; },
      onPick: function (run) { run.player.shield = Math.min(run.player.maxShield, run.player.shield + 22); }
    },
    {
      id: 'thrusters', name: 'THRUSTERS', rarity: 0, icon: 'speed', color: '#a8ffcf',
      desc: '+12% move speed',
      apply: function (m) { m.moveSpeed *= 1.12; }
    },
    {
      id: 'lens', name: 'FOCUS LENS', rarity: 0, icon: 'proj', color: '#c9a8ff',
      desc: '+20% projectile speed, +6% damage',
      apply: function (m) { m.projSpeed *= 1.2; m.damage *= 1.06; }
    },
    {
      id: 'scavenger', name: 'SCAVENGER', rarity: 0, icon: 'xp', color: '#ffe08a',
      desc: '+30% XP from kills',
      apply: function (m) { m.xpMul *= 1.30; }
    },
    {
      id: 'magnet', name: 'MAGNET COIL', rarity: 0, icon: 'magnet', color: '#8affe0',
      desc: '+120 pickup radius',
      apply: function (m) { m.magnet += 120; }
    },
    {
      id: 'dampener', name: 'DAMPENER', rarity: 0, icon: 'dash', color: '#7ee8ff',
      desc: '-22% dash cooldown',
      apply: function (m) { m.dashCd *= 0.78; }
    },
    {
      id: 'plasma_skin', name: 'PLASMA SKIN', rarity: 0, icon: 'hp', color: '#ff8aa8',
      desc: '+25 max HP, heal 25',
      max: 3,
      onPick: function (run) {
        run.player.maxHp += 25;
        run.player.hp = Math.min(run.player.maxHp, run.player.hp + 25);
      }
    },
    /* --- rare ------------------------------------------------------ */
    {
      id: 'split', name: 'SPLIT SHOT', rarity: 1, icon: 'multi', color: '#9df9ff',
      desc: '+1 projectile per shot',
      max: 3,
      apply: function (m) { m.extraShots += 1; }
    },
    {
      id: 'piercer', name: 'PIERCER', rarity: 1, icon: 'pierce', color: '#c9a8ff',
      desc: 'Shots pierce +1 body',
      max: 3,
      apply: function (m) { m.pierce += 1; }
    },
    {
      id: 'hollow', name: 'HOLLOW POINT', rarity: 1, icon: 'crit', color: '#ffd166',
      desc: '+10% critical chance',
      max: 4,
      apply: function (m) { m.crit += 0.10; }
    },
    {
      id: 'execute', name: 'EXECUTIONER', rarity: 1, icon: 'crit', color: '#ff7a4d',
      desc: '+45% critical damage',
      max: 3,
      apply: function (m) { m.critMul += 0.45; }
    },
    {
      id: 'capacitor', name: 'CAPACITOR', rarity: 1, icon: 'surge', color: '#8fd8ff',
      desc: '-28% surge cooldown',
      apply: function (m) { m.surgeCd *= 0.72; }
    },
    {
      id: 'siphon', name: 'SIPHON', rarity: 1, icon: 'hp', color: '#ff6b8f',
      desc: 'Heal 2 HP per kill',
      max: 4,
      apply: function (m) { m.lifesteal += 2; }
    },
    {
      id: 'static', name: 'STATIC FIELD', rarity: 1, icon: 'thorns', color: '#b6ff5c',
      desc: 'Bodies that touch you take 26 damage',
      max: 3,
      apply: function (m) { m.thorns += 26; }
    },
    {
      id: 'bigrounds', name: 'BIG ROUNDS', rarity: 1, icon: 'size', color: '#ffb36e',
      desc: '+35% projectile size, +8% damage',
      max: 2,
      apply: function (m) { m.bulletSize *= 1.35; m.damage *= 1.08; }
    },
    {
      id: 'slipstream', name: 'SLIPSTREAM', rarity: 1, icon: 'dash', color: '#8fd8ff',
      desc: 'Dashing detonates a 90 damage nova',
      max: 2,
      apply: function (m) { m.dashNova += 90; }
    },
    {
      id: 'tether', name: 'VOID TETHER', rarity: 1, icon: 'slow', color: '#a8cfff',
      desc: 'Hits slow bodies by 25%',
      max: 2,
      apply: function (m) { m.slowOnHit += 0.25; }
    },
    {
      id: 'homing', name: 'SEEKER ROUNDS', rarity: 1, icon: 'homing', color: '#7dffb0',
      desc: 'Shots curve toward targets',
      max: 3,
      apply: function (m) { m.homing += 3; }
    },
    /* --- epic ------------------------------------------------------ */
    {
      id: 'boomkill', name: 'CHAIN REACTION', rarity: 2, icon: 'boom', color: '#ff9f6e',
      desc: 'Kills have a 30% chance to explode',
      apply: function (m) { m.killBoom += 0.30; }
    },
    {
      id: 'glass', name: 'GLASS CANNON', rarity: 2, icon: 'dmg', color: '#ff5577',
      desc: '+55% damage, -25% max HP',
      max: 2,
      apply: function (m) { m.damage *= 1.55; m.dmgTaken *= 1.1; },
      onPick: function (run) {
        run.player.maxHp = Math.max(40, Math.round(run.player.maxHp * 0.75));
        run.player.hp = Math.min(run.player.hp, run.player.maxHp);
      }
    },
    {
      id: 'overdrive', name: 'OVERDRIVE CORE', rarity: 2, icon: 'rate', color: '#ffe08a',
      desc: '+30% fire rate, +12% damage',
      apply: function (m) { m.fireRate *= 0.70; m.damage *= 1.12; }
    },
    {
      id: 'aegis', name: 'AEGIS', rarity: 2, icon: 'shield', color: '#8fb6ff',
      desc: '+45 shield, double shield regen',
      apply: function (m) { m.shieldMaxAdd = (m.shieldMaxAdd || 0) + 45; m.shieldRegen *= 2; },
      onPick: function (run) { run.player.shield = Math.min(run.player.maxShield, run.player.shield + 45); }
    },
    {
      id: 'predator', name: 'PREDATOR', rarity: 2, icon: 'crit', color: '#ffd166',
      desc: '+20% damage, +12% crit chance',
      apply: function (m) { m.damage *= 1.2; m.crit += 0.12; }
    },
    {
      id: 'arsenal', name: 'ARSENAL LINK', rarity: 2, icon: 'multi', color: '#c9a8ff',
      desc: '+2 projectiles, -10% damage',
      max: 1,
      apply: function (m) { m.extraShots += 2; m.damage *= 0.9; }
    },
    {
      id: 'warhead', name: 'WARHEAD', rarity: 2, icon: 'boom', color: '#ff7a4d',
      desc: 'Shots explode for 40 area damage',
      max: 2,
      apply: function (m) { m.explosive += 40; }
    },
    {
      id: 'reroll', name: 'REROLL TOKEN', rarity: 1, icon: 'dice', color: '#a8ffcf',
      desc: '+1 card reroll per deck',
      max: 2,
      apply: function (m) { m.rerolls += 1; }
    }
  ];

  U.byId = {};
  for (var i = 0; i < CARDS.length; i++) U.byId[CARDS[i].id] = CARDS[i];
  U.CARDS = CARDS;

  U.stacks = function (run, id) {
    var n = 0;
    for (var i = 0; i < run.upgrades.length; i++) if (run.upgrades[i] === id) n++;
    return n;
  };

  /* Weighted pick of `count` distinct cards. */
  U.pick = function (run, count) {
    var luck = run.mods.luck;
    var pool = [];
    for (var i = 0; i < CARDS.length; i++) {
      var c = CARDS[i];
      if (c.max && U.stacks(run, c.id) >= c.max) continue;
      var w = c.rarity === 0 ? 56 : c.rarity === 1 ? 30 : 12;
      if (c.rarity === 1) w *= 1 + luck * 0.8;
      if (c.rarity === 2) w *= 1 + luck * 1.4;
      pool.push({ c: c, w: w });
    }
    var out = [];
    for (var k = 0; k < count && pool.length; k++) {
      var total = 0;
      for (var p = 0; p < pool.length; p++) total += pool[p].w;
      var r = Math.random() * total;
      var idx = 0;
      for (var q = 0; q < pool.length; q++) {
        r -= pool[q].w;
        if (r <= 0) { idx = q; break; }
      }
      out.push(pool[idx].c);
      pool.splice(idx, 1);
    }
    return out;
  };

  U.apply = function (run, card) {
    if (card.weapon) {
      run.player.weaponId = card.weapon;
      V.fx.ring(run.player.x, run.player.y, V.hexRgba(V.WEAPONS[card.weapon].color, 0.9), 20, { grow: 260, life: 0.5 });
      V.audio.fx.card();
      return;
    }
    run.upgrades.push(card.id);
    U.recompute(run);          // pure modifiers only, never side effects
    if (card.onPick) card.onPick(run);
  };

  /* Three weapon swaps, offered by the arsenal crate after a boss. */
  U.weaponCards = function (run) {
    var unlocked = V.meta.unlockedWeapons();
    var opts = [];
    for (var i = 0; i < unlocked.length; i++) {
      if (unlocked[i] !== run.player.weaponId) opts.push(unlocked[i]);
    }
    V.shuffle(opts);
    opts = opts.slice(0, 3);
    var out = [];
    for (var j = 0; j < opts.length; j++) {
      var w = V.WEAPONS[opts[j]];
      out.push({
        id: 'wp_' + w.id, name: w.name, rarity: 2, icon: 'weapon', color: w.color,
        desc: w.desc, weapon: w.id, tag: w.tag
      });
    }
    return out;
  };
})(window.VL);
