# VOIDLINE

**A neon twin-stick roguelite shooter that runs in a single web page.**

▶ **Play it: https://shuraimk27.github.io/voidline/**

No install, no build step, no engine, no assets — every line, shape and sound is generated in
code. It works on a desktop and on a phone in landscape.

![VOIDLINE title screen](Shots/title.png)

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
Docs/               design, controls, architecture, roadmap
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
