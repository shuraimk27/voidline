# VOIDLINE

**A neon twin-stick roguelite shooter that runs in a single web page.**

▶ **Play it in a browser: <https://shuraimk27.github.io/voidline/>**
📱 **Install on Android: [VOIDLINE-1.0.1.apk](https://github.com/shuraimk27/voidline/releases/latest/download/VOIDLINE-1.0.1.apk)** (4.5 MB)

No engine, no asset files — every line, shape and sound is generated in code. It runs on a
desktop and on a phone in landscape, and it installs as an app on either.

![VOIDLINE title screen](Shots/title.png)

---

## Install it as an app

**Android phone.** Download
[VOIDLINE-1.0.1.apk](https://github.com/shuraimk27/voidline/releases/latest/download/VOIDLINE-1.0.1.apk)
straight onto the phone and tap it. Android will ask once to allow installing from this source —
allow it, then tap **Install** (Play Protect may warn that the developer is unknown; that is
normal for a self-signed game). It opens full screen, in landscape, with its own icon and
splash — no browser, no address bar, no status bar. The back button pauses, it never quits
mid-run.

*Requires Android 6.0 or newer.* Every release lives on the
[releases page](https://github.com/shuraimk27/voidline/releases).

**Any phone or desktop, from the browser.** Open
<https://shuraimk27.github.io/voidline/> and choose **Install app** in Chrome's menu (or accept
the install prompt). It gets a home-screen icon, opens full screen, and plays offline after the
first load.

| Splash | In game |
|---|---|
| ![Splash](Shots/app/splash.png) | ![Playing on a phone](Shots/app/play.png) |

The app build — wrapper, icons, signing, offline cache and the exact commands to rebuild it —
is documented in [Docs/16-App-Build.md](Docs/16-App-Build.md).

---

## The loop

Clear a deck of the station room by room. Doors seal, waves spawn, you shoot, dash and surge
until the deck is quiet. Between decks you pick one of three upgrade cards and spend the stat
points your level-ups banked. Every fifth deck a Warden-class boss with telegraphed phases
waits in the containment bay. Die and the run ends — but the cores you earned buy permanent
weapons and perks in the hangar.

A run is ten decks, two rooms each, roughly 10–20 minutes.

## How to play

**Desktop**

| Input | Action |
|---|---|
| `W A S D` / arrows | Move |
| Mouse | Aim |
| Hold left click | Fire |
| `Space` | Dash (brief invulnerability) |
| `Shift` | Surge — a radial shockwave |
| `Esc` | Pause |
| `1` – `3` | Pick an upgrade card |
| `1` – `5` | Spend a stat point |
| `R` | Reroll cards |

**Touch (landscape)**

Left thumbstick moves, right thumbstick aims and fires (soft aim assist pulls toward the
closest body in a cone), the pad by the left thumb is **Surge**, the pad by the right thumb is
**Dash**. Turn the phone sideways; the game asks for it in portrait.

## What is in it

- **Six weapons**, each with its own cadence, projectile, colour and synth voice: pulse rifle,
  scatter cannon, rail lance (piercing hitscan), plasma lob (arcing AoE), hive drones (homing
  seekers) and arc coil (chain lightning).
- **Six enemy behaviours**: charging grunts, ranged spitters, splitters that divide on death,
  shielded heavies that must be flanked, orbiting turrets, and the Warden — two phases, honest
  telegraphs, a beam sweep, a charge and a summon.
- **30 upgrade cards** across three rarities, five levelling stats (damage, fire rate, speed,
  shield, luck), and a hangar of permanent weapon unlocks and perks stored in `localStorage`.
- **Presentation**: additive bloom, parallax starfield, pooled particles, shell casings, damage
  numbers, hitstop, screen shake, muzzle flash, dash afterimages, death slow-mo, chromatic
  aberration at low health, a HUD with a deck minimap, and a procedural WebAudio score that
  opens up as the fight gets busy.

| Combat | Boss |
|---|---|
| ![Rail lance](Shots/combat-rail.png) | ![The Warden](Shots/boss.png) |
| ![Arc coil](Shots/combat-chain.png) | ![Upgrade cards](Shots/upgrade-cards.png) |

| Hangar | Phone, landscape |
|---|---|
| ![Hangar](Shots/hangar.png) | ![Phone](Shots/phone-landscape.png) |

## Run structure

```
Deck 01 ─ room 1 ─ room 2 ─ cards
Deck 02 ─ room 1 ─ room 2 ─ cards
...
Deck 05 ─ room 1 ─ WARDEN ────────── weapon crate
...
Deck 10 ─ room 1 ─ WARDEN ── run complete
```

Rooms escalate through three waves (~10 seconds each) and clear in roughly half a minute. The
boss appears on decks 5 and 10; the run ends when the second Warden dies — or when you do.

## Tech

- Canvas 2D only. No WebGL, no libraries, no fonts or images to download: the page is HTML, CSS
  and plain JavaScript split into twelve files that load in order.
- Fixed 60 Hz simulation with an accumulator and capped substeps; rendering is uncoupled and
  interpolates nothing because the world is already smooth.
- Object pools for bullets, particles, damage numbers and beams; no allocation in the hot loop.
- The static deck art is rendered once per room into an offscreen canvas and blitted.
- A "GLOW QUALITY: FAST" setting halves the bloom and drops the grain for weaker phones.

Files:

```
index.html          page shell + script order
css/game.css        full-bleed canvas, safe areas, no scroll/zoom
js/core.js          math, pools, seeded RNG, storage
js/engine.js        canvas, view scaling, shake/hitstop, bloom, starfield
js/input.js         keyboard, mouse, twin thumbsticks, aim assist
js/entities.js      player, projectiles, particles, pickups, FX
js/weapons.js       six archetypes and their firing logic
js/enemies.js       six behaviours + the Warden
js/rooms.js         deck art, waves, doors, airlock
js/upgrades.js      cards, derived modifiers, stat points
js/meta.js          localStorage save, hangar shop
js/ui.js            title, hangar, cards, level-up, pause, results, HUD
js/game.js          run lifecycle, collisions, main loop
Docs/               design, controls, architecture, roadmap, app build
manifest.webmanifest, sw.js, icons/   installable web app
app/                Capacitor wrapper, icons and the APK build
releases/           signed APK
```

## Run it locally

Any static server works — modules are intentionally avoided so `file://` works too:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Docs

- [Design](Docs/01-design.md)
- [Controls](Docs/02-controls.md)
- [Architecture](Docs/03-architecture.md)
- [Roadmap](Docs/04-roadmap.md)
- [App build](Docs/16-App-Build.md) — the Android APK and the installable web app

Built by Shuraim Khan · code and sound generated at runtime.

## Deploy

The play link is GitHub Pages for this repository. Pages serves the `gh-pages` branch; that
branch is kept byte-identical to `main` (the account's token cannot switch the Pages source
through the API — a one-click change in **Settings → Pages → Source: main** would, but the
deployed files are the same either way).

```bash
git push origin main
git push -f origin main:gh-pages   # mirror the deploy branch
```
