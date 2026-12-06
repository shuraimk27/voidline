/* VOIDLINE — shell.js
 * The thin layer that turns the page into an app, in a browser or inside the
 * Android wrapper. It never touches gameplay: it clears the boot splash,
 * registers the offline cache, ducks the game when the app loses focus, and
 * maps the phone's back button onto the game's own menu.
 */
(function () {
  'use strict';

  var cap = window.Capacitor;
  var native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  var boot = document.getElementById('boot');
  var bootStart = (window.performance && performance.now) ? performance.now() : 0;

  /* --- boot splash: hand over to the title screen ----------------------- */
  function clearBoot() {
    if (!boot) return;
    var held = (performance.now ? performance.now() : 0) - bootStart;
    var wait = Math.max(0, 340 - held);
    setTimeout(function () {
      boot.classList.add('b-gone');
      setTimeout(function () {
        if (boot && boot.parentNode) boot.parentNode.removeChild(boot);
        boot = null;
      }, 520);
    }, wait);
  }
  if (document.readyState === 'complete') {
    requestAnimationFrame(function () { requestAnimationFrame(clearBoot); });
  } else {
    window.addEventListener('load', function () {
      requestAnimationFrame(function () { requestAnimationFrame(clearBoot); });
    });
  }
  // never let a failed load strand the splash on screen
  setTimeout(clearBoot, 2600);

  /* --- offline cache ---------------------------------------------------- */
  if (!native && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* private mode, http, etc. */ });
    });
  }

  function game() { return window.VL && window.VL.game; }
  function audio() { return window.VL && window.VL.audio; }

  /* Music for the screen we are on right now. */
  function menuMusic(state) {
    if (state === 'run' || state === 'cards' || state === 'levelup' || state === 'results') return 'run';
    if (state === 'title' || state === 'hangar' || state === 'settings') return 'title';
    return 'off';
  }

  /* --- focus loss: pause, and take the music down ---------------------- */
  var hidden = false;
  function onHide() {
    if (hidden) return;
    hidden = true;
    var g = game();
    if (!g) return;
    if (g.state === 'run') g.state = 'paused';
    if (audio()) audio().setMusic('off');
  }
  function onShow() {
    if (!hidden) return;
    hidden = false;
    var g = game();
    if (audio()) {
      audio().unlock();           // Android suspends the context while backgrounded
      if (g) audio().setMusic(menuMusic(g.state));
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onHide(); else onShow();
  });
  // A window that loses focus without being hidden (another window on a
  // desktop, a system dialog on a phone) counts too: the game pauses and the
  // music drops out. Both paths are idempotent.
  window.addEventListener('blur', onHide);
  window.addEventListener('focus', function () {
    if (!document.hidden) onShow();
  });

  /* --- the phone's back button ----------------------------------------- */
  var lastBack = 0;
  function back() {
    var g = game();
    if (!g || typeof g.shellBack !== 'function') return false;
    var used = g.shellBack();
    if (used) {
      // a short cooldown so a double tap cannot skip two screens
      lastBack = Date.now();
      return true;
    }
    return false;
  }
  if (native) {
    var App = cap.Plugins && cap.Plugins.App;
    if (App && App.addListener) {
      App.addListener('backButton', function () {
        if (Date.now() - lastBack < 260) return;
        if (!back()) {
          try { App.minimizeApp(); } catch (e) { /* older shell */ }
        }
      });
      App.addListener('appStateChange', function (s) {
        if (s && s.isActive === false) onHide(); else onShow();
      });
    }
  }

  /* --- nothing browser-shaped ever appears ------------------------------ */
  document.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (t && (t.id === 'game' || t.id === 'boot' || (t.closest && t.closest('#boot')))) e.preventDefault();
  }, { passive: false });

  // long-press selection callout inside the WebView
  document.addEventListener('selectstart', function (e) {
    if (e.target && e.target.id === 'game') e.preventDefault();
  });

  // expose a couple of handles for tests / deep links
  window.VLShell = {
    back: back,
    native: native
  };
})();
