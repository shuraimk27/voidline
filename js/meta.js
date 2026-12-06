/* VOIDLINE — meta.js
 * The hangar: cores earned between runs buy permanent weapon unlocks and
 * perks. Everything lives in localStorage behind one versioned key.
 */
window.VL = window.VL || {};
(function (V) {
  'use strict';

  var M = V.meta = {};
  var KEY = 'save';

  var DEFAULTS = {
    version: 1,
    cores: 0,
    weapons: ['pulse'],
    perks: [],
    best: { deck: 0, score: 0, kills: 0, time: 0 },
    runs: 0,
    kills: 0,
    bosses: 0,
    wins: 0,
    totalTime: 0,
    settings: { mute: false, reducedMotion: false, aimAssist: true, highQuality: true },
    seenIntro: false
  };

  var save = null;

  M.load = function () {
    var s = V.store.get(KEY, null);
    if (!s || typeof s !== 'object' || s.version !== 1) s = JSON.parse(JSON.stringify(DEFAULTS));
    // heal missing fields
    for (var k in DEFAULTS) {
      if (s[k] === undefined) s[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    }
    if (!Array.isArray(s.weapons) || !s.weapons.length) s.weapons = ['pulse'];
    if (s.weapons.indexOf('pulse') < 0) s.weapons.push('pulse');
    if (!Array.isArray(s.perks)) s.perks = [];
    save = s;
    return s;
  };

  M.save = function () {
    if (save) V.store.set(KEY, save);
  };

  M.reset = function () {
    save = JSON.parse(JSON.stringify(DEFAULTS));
    M.save();
  };

  M.cores = function () { return save ? save.cores : 0; };
  M.addCores = function (n) { if (!save) M.load(); save.cores = Math.max(0, save.cores + n); M.save(); };
  M.hasPerk = function (id) { return !!save && save.perks.indexOf(id) >= 0; };
  M.unlockedWeapons = function () { return save ? save.weapons.slice() : ['pulse']; };
  M.hasWeapon = function (id) { return !!save && save.weapons.indexOf(id) >= 0; };

  /* ------------------------------------------------------------------ *
   * Shop data
   * ------------------------------------------------------------------ */
  M.WEAPON_COST = { pulse: 0, scatter: 140, rail: 260, plasma: 420, drones: 620, chain: 820 };
  M.PERKS = [
    { id: 'hull', name: 'REINFORCED HULL', cost: 220, desc: '+25 starting shield' },
    { id: 'study', name: 'NEURAL UPLINK', cost: 260, desc: '+20% XP gain' },
    { id: 'magnet', name: 'SALVAGE MAGNET', cost: 180, desc: '+90 pickup radius' },
    { id: 'reroll', name: 'FATE CHIP', cost: 320, desc: '+1 upgrade reroll' },
    { id: 'edge', name: 'KINETIC EDGE', cost: 380, desc: '+8% weapon damage' },
    { id: 'phase', name: 'PHASE COILS', cost: 300, desc: '-15% dash cooldown' }
  ];

  M.buyWeapon = function (id) {
    if (!save) M.load();
    if (M.hasWeapon(id)) return false;
    var cost = M.WEAPON_COST[id];
    if (cost === undefined) return false;
    if (save.cores < cost) { V.audio.fx.deny(); return false; }
    save.cores -= cost;
    save.weapons.push(id);
    M.save();
    V.audio.fx.buy();
    return true;
  };

  M.buyPerk = function (id) {
    if (!save) M.load();
    if (M.hasPerk(id)) return false;
    var def = null;
    for (var i = 0; i < M.PERKS.length; i++) if (M.PERKS[i].id === id) def = M.PERKS[i];
    if (!def) return false;
    if (save.cores < def.cost) { V.audio.fx.deny(); return false; }
    save.cores -= def.cost;
    save.perks.push(id);
    M.save();
    V.audio.fx.buy();
    return true;
  };

  /* ------------------------------------------------------------------ *
   * Settings
   * ------------------------------------------------------------------ */
  M.settings = function () {
    if (!save) M.load();
    return save.settings;
  };
  M.setSetting = function (key, value) {
    if (!save) M.load();
    save.settings[key] = value;
    M.save();
  };

  /* ------------------------------------------------------------------ *
   * Run bookkeeping
   * ------------------------------------------------------------------ */
  M.recordRun = function (run, won) {
    if (!save) M.load();
    save.runs++;
    save.kills += run.kills;
    save.bosses += run.bossKills;
    save.totalTime += run.time;
    if (won) save.wins++;
    if (run.depth > save.best.deck) save.best.deck = run.depth;
    if (run.score > save.best.score) save.best.score = run.score;
    if (run.kills > save.best.kills) save.best.kills = run.kills;
    if (!won && (save.best.time === 0 || run.time > save.best.time)) save.best.time = Math.round(run.time);
    M.save();
  };

  M.stats = function () { return save || M.load(); };
})(window.VL);
