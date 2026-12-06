# 16 — The app build

VOIDLINE ships two ways: a signed Android APK, and an installable web app that
opens full screen from Chrome. Both wrap the same code in `index.html`, `css/`
and `js/` — the game itself is unchanged.

| What | Where |
|---|---|
| Android APK (4.5 MB, signed) | [`releases/VOIDLINE-1.0.1.apk`](../releases/VOIDLINE-1.0.1.apk) · [latest release download](https://github.com/shuraimk27/voidline/releases/latest/download/VOIDLINE-1.0.1.apk) |
| Installable web app | <https://shuraimk27.github.io/voidline/> (Chrome → **Install app**) |
| App sources | [`app/`](../app) |
| Icon + splash art generator | [`app/resources/make_art.py`](../app/resources/make_art.py) |

---

## 1. The Android app

- Package `com.shuraimk27.voidline`, name **VOIDLINE**, version `1.0.1` (2).
- Android 6.0+ (`minSdk 23`), built against API 35.
- Landscape locked (`sensorLandscape` — both landscape ways up), immersive
  fullscreen (status and navigation bars hidden, swipe to peek), screen kept
  awake, no title bar, no WebView chrome, no address bar.
- The hardware **back button** walks the game's own screens: in a run it opens
  the pause menu, from pause it abandons the run to the results screen, from
  results or the hangar it returns to the title, and on the title it minimises
  the app instead of killing it.
- Losing focus (home button, app switch, a system dialog) pauses the run and
  ducks the music; returning restores the music for the screen you are on.
- No zoom, no text selection, no long-press menu, no pull-to-refresh: the
  viewport is locked and the WebView's built-in zoom is off.
- Everything is bundled — the app never needs the network.

### Install it

1. Download the APK on the phone (link above).
2. Open it. Android asks to allow installs from this source the first time —
   allow it for the browser or file manager you used.
3. Play Store Protect may warn that the app is from an unknown developer.
   That is expected for a self-signed game; tap **Install anyway**.

### What is inside the APK

```
assets/public/           the game, byte-for-byte as the web build serves it
res/mipmap-*             legacy launcher icon (48–192 px)
res/mipmap-anydpi-v26/   adaptive icon: background + foreground + monochrome
res/drawable-nodpi/      adaptive layers (432 px), launch art, splash icon
MainActivity             one activity; immersive mode only
```

---

## 2. The installable web app

Open <https://shuraimk27.github.io/voidline/> in Chrome on Android and use
**⋮ → Install app** (or the install banner). It then launches from the home
screen with no address bar, in landscape, on the game's ink.

- `manifest.webmanifest` — `display: standalone`, `orientation: landscape`,
  `theme_color` / `background_color` `#05060c`, 192/512 icons plus a maskable
  512, and three install screenshots.
- `sw.js` — one versioned cache (`voidline-1.0.1`) holding every file the game
  loads (26 entries), cache-first with a network fallback, and a navigation
  fallback to `index.html`. After the first load it boots and plays with the
  network off.
- `icons/` — the same mark at every size the manifest and iOS ask for.
- `css/shell.css`, `js/shell.js` — the boot splash and the same focus/back
  behaviour the APK has.

To ship a web change: edit the game, bump `VERSION` in `sw.js`, then

```bash
git push origin main
git push -f origin main:gh-pages     # Pages serves gh-pages
```

Missing a file from the `SHELL` list in `sw.js` means the game breaks offline;
the list is the whole file manifest above.

---

## 3. The look

**The icon** is the player's ship from `js/ui.js` (`heroShip`) — the notched
delta with the cockpit core — drawn large over the station deck, with the
title screen's magenta/cyan chromatic split on the hull. It is generated, not
hand-painted at one size: `app/resources/make_art.py` writes the SVG masters
(`app/resources/svg/`) and every PNG from the same geometry.

- **Adaptive icon**: separate background (deck, haze, stars) and foreground
  (mark only, inside the 66 dp safe zone) layers, plus a **monochrome** layer
  for Android 13 themed icons — the ship silhouette with the cockpit cut out.
- **Legacy icons**: 48/72/96/144/192 px rounded tiles for Android 5–7.
- **Web icons**: 192, 512, maskable 512 (extra padding for the maskable safe
  zone), 180 px Apple touch icon, SVG favicon, 1024 px master.

**The splash** is three frames that share one palette and one mark, so a cold
start never flashes white:

1. `<style>html,body{background:#05060c}</style>` inline in the head — ink on
   the first paint, before any stylesheet or script.
2. The Android 12+ system splash (`windowSplashScreenBackground #05060c` +
   the mark as the animated icon); below Android 12 the window background is
   the full launch art.
3. The in-page boot splash (`#boot` in `index.html`, styled by `css/shell.css`):
   mark, the name set once, a deck rule, and the station grid. It holds for
   ~340 ms and cross-fades into the title screen under a 460 ms fade.

There is no loading text anywhere, no spinner, no toast, no wrapper branding.
The only strings on screen belong to the game.

---

## 4. How it was built

Toolchain used for the shipped APK:

| Piece | Version |
|---|---|
| JDK | OpenJDK 21.0.13 (`/usr/lib/jvm/java-21-openjdk-amd64`) |
| Android SDK | command-line tools 12.0; platform `android-35`; build-tools `35.0.0` |
| Gradle | 8.11.1 (wrapper) |
| Capacitor | 7.6.11 (`@capacitor/app`, `splash-screen`, `status-bar` 7.x) |
| Node | 22.23.5 |

```bash
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
export ANDROID_HOME=/path/to/android-sdk          # platform 35 + build-tools 35.0.0
cd app
npm install
python3 resources/make_art.py                     # icon + splash bitmaps into res/
bash scripts/build-android.sh                     # sync www/ → cap copy → gradlew assembleRelease
```

`scripts/sync-www.sh` copies `index.html`, `css/`, `js/`, `icons/`,
`manifest.webmanifest`, `sw.js` and `favicon.svg` from the repository root into
`app/www/`. Those files are the single source of truth — the app has no copy of
the game that can drift, and `git diff` shows a game change and an app change
separately.

The output lands in `app/android/app/build/outputs/apk/release/app-release.apk`
and the build script copies it to `releases/VOIDLINE-1.0.1.apk`.

### Rebuilding on another machine

1. Install JDK 21 and the Android command-line tools; accept licences and
   `sdkmanager "platforms;android-35" "build-tools;35.0.0" "platform-tools"`.
2. `app/android/local.properties` must point at it (`sdk.dir=...`) — it is
   git-ignored on purpose.
3. `cd app && npm install && bash scripts/build-android.sh`.
4. To change the version, edit `versionCode` / `versionName` in
   `app/android/app/build.gradle` **and** the `OUT` path in
   `scripts/build-android.sh`.

---

## 5. Signing

The APK is signed with a real release key, not the debug key, so it can be
updated in place without uninstalling.

| | |
|---|---|
| Keystore | `app/keystore/voidline-release.jks` (PKCS12, committed on purpose) |
| Alias | `voidline` |
| Store / key password | `voidline` |
| Validity | 10,950 days (~30 years) |
| Certificate | `CN=Shuraim Khan, OU=VOIDLINE, O=Shuraim Khan, L=Mumbai, ST=Maharashtra, C=IN` |
| SHA-256 | `18:48:77:03:08:f5:5a:aa:26:32:dd:4b:1f:08:c6:2f:74:44:79:43:17:89:72:a6:ec:6a:80:12:ef:fa:ad:25` |

Why commit the key: this is a personal game with one signing identity. If the
keystore is lost, no future build can update an installed copy — Android
rejects it and players have to uninstall first. Committing it means the key
survives this machine and any other you build from. The trade-off: anyone with
the repository can sign an update as VOIDLINE. That is acceptable for a game
distributed by hand; **do not** reuse this key for anything that matters.

Verify a build:

```bash
apksigner verify --print-certs releases/VOIDLINE-1.0.1.apk
```

If you ever want a key you keep private, generate a new one, replace
`signingConfigs.release` in `app/android/app/build.gradle`, and treat the next
version as a fresh install (new package identity is *not* needed — the same
package name with a different key simply cannot update an older install).

---

## 6. The three edits outside `app/`

Everything else in the repository is the game as it was. Three deliberate
changes, all of them fixes the app made obvious:

1. **`js/ui.js` — `menuBackdrop` paints edge to edge.** Menus are laid out in a
   1280×720 design space; on a 19.5:9 phone (or any phone in landscape) that
   leaves the sides of the screen outside the design space, and the backdrop
   used to stop there, leaving a visible vertical seam down the title, hangar,
   pause and results screens. The dim now fills the whole canvas. Nothing
   moves — the same pixels are drawn, just to the screen edge on tall phones.
2. **The results screen runs in the design space** — `js/game.js` draws
   `drawResults` after `E.setDesign(ctx, 1280, 720)` (and `V.ui.begin`, like
   every other menu), and `js/ui.js` `drawResults` uses `menuBackdrop`. Before
   this it was the only screen drawn in raw pixel coordinates, so on anything
   other than a 1280×720 window its buttons were drawn in one coordinate space
   and hit-tested in another: nothing on **SIGNAL LOST** / **STATION CLEARED**
   was clickable, and on a phone the buttons landed off the bottom of the
   screen. This is the bug reported after 1.0.0.
3. **`js/game.js` — `G.shellBack()`.** A six-line public hook that walks the
   game's existing screens for the hardware back button: run → pause,
   pause → abandon to results, results/hangar/settings → title, and `false` on
   the title so the shell can minimise. It calls the same functions the pause
   menu's buttons call; no gameplay code changed.

Everything else is additive: `js/shell.js`, `css/shell.css`, the boot splash
markup in `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`, `app/`.

---

## 7. Verification

Checked here, on the shipped files:

- **APK structure** — `aapt2 dump badging`: package `com.shuraimk27.voidline`,
  version 1.0.0, label `VOIDLINE`, `screenOrientation=6` (sensor landscape),
  `windowSoftInputMode=adjustNothing`, adaptive icon with all three layers.
- **Signature** — `apksigner verify`: v1 and v2 schemes, one signer, the
  certificate above; `zipalign -c 4` passes.
- **Payload** — the APK's `assets/public/` files are md5-identical to the
  repository's `index.html`, `js/ui.js`, `js/shell.js` and `css/shell.css`.
- **Shell, in Chrome at 780×360 @3× (a Pixel-class phone in landscape)** —
  screenshots in [`Shots/app/`](../Shots/app): splash, title, in-game with the
  touch sticks, pause. Icon at 192/96/48 px and both mask shapes.
- **Cold start** — first contentful paint at ~90 ms locally, the title painted
  behind the boot splash, splash gone by ~0.9 s (measured from
  `navigationStart`); no white frame at any point.
- **Offline** — with the service worker installed and the browser set offline,
  a reload lands on the title screen and a run starts and plays; 0 console
  errors.
- **Focus loss** — a `blur` event mid-run leaves `VL.game.state === 'paused'`
  and the music off; focus restores the music for the current screen.
- **Back button** — `VL.game.shellBack()` returns the state chain above.
- **Guards** — viewport locked (`user-scalable=no`, `viewport-fit=cover`),
  `touch-action: none`, `user-select: none` on the canvas.
- **Results screen** — reached by dying, at 2000×1175, 1280×720, 844×390 and
  780×360: the panel is centred and scaled like every other menu, the dim
  reaches the screen edge, and a click/tap on **RUN AGAIN** starts a new run.
  (`Shots/app/results.png`.)

### 1.0.1

A follow-up report caught one thing 1.0.0 shipped with: the results screen's
buttons were dead outside a 1280×720 window (see edit 2 above). Fixed, and the
service-worker cache name bumped to `voidline-1.0.1` so installed copies pick
the new files up. The APK is `versionCode 2` / `1.0.1` and installs over
1.0.0 — same signing key.

**Not verified here:** the APK was never launched on a device or emulator —
this sandbox has no KVM, so an Android emulator cannot run. The APK is built,
signed and structurally verified, and the exact payload it contains was
exercised in Chrome at phone size, but the first real launch is yours. If
something is off, the things to look at first are: the system splash on
Android 12+ (it should be the mark on ink), the status bar staying hidden after
a swipe, and the back button chain.
