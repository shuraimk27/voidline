# VOIDLINE — architecture

## Constraints

- One page, no build step, no dependencies, no external assets.
- Canvas 2D only.
- 60 fps target on a mid-range phone.
- Runs from `file://` as well as from a static server, so **no ES modules** — every file is a
  classic script that extends the single global `window.VL`.

## Module map

Load order is the dependency order in `index.html`.

| File | Responsibility |
|---|---|
| `core.js` | Math helpers, easing, pooled object pool, seeded RNG, `localStorage` wrapper |
| `audio.js` | WebAudio graph, SFX synth library, 16-step generative score |
| `engine.js` | Canvas sizing, room-to-screen fit, shake/hitstop/flash, bloom, starfield, text |
| `input.js` | Keyboard, mouse, touch thumbsticks, latched presses |
| `entities.js` | Player, projectile pooling, particles, damage numbers, pickups, FX helpers |
| `weapons.js` | Six weapon definitions, per-weapon fire functions, assist angle, drone orbit |
| `enemies.js` | Six behaviours, the Warden state machine, enemy rendering and telegraphs |
| `rooms.js` | Deck art (cached), wave director, doors and airlock |
| `upgrades.js` | 30 cards, modifier recomputation, level stats, weapon crate |
| `meta.js` | Versioned save, cores, shop, settings |
| `ui.js` | All screens and the HUD, drawn on the same canvas |
| `game.js` | State machine, run lifecycle, collisions, main loop, debug hooks |

## Loop

```
requestAnimationFrame
  ├─ accumulate real dt (capped at 50 ms)
  ├─ while accumulator >= 1/60: step(1/60)        (max 4 substeps)
  └─ render(realDt)
```

`step` runs input, the run simulation (player → weapons → enemies → bullets → particles →
pickups → rooms) and state transitions. Rendering is a pure function of the world state and
reads no gameplay state of its own.

Slow motion is a `timeScale` multiplier applied to the accumulator, so the simulation stays at a
fixed step while the world visibly slows. Hitstop short-circuits the simulation for a few frames
while effects keep animating.

## Rendering

1. Background: starfield (three parallax layers) + nebula wash, in screen space.
2. World: static deck canvas blitted, then entities in world space under one camera transform.
3. `present()`: downsample the frame to a 32%-scale buffer and add it back with `lighter` for
   bloom, then vignette, then animated grain.
4. HUD and overlays in screen space, so they never bloom or blur.
5. Flash overlay last.

Glow is a cached 128 px radial-gradient sprite per colour, drawn additively. The boss, bullets
and pickups all share that sprite cache.

## Pools

`V.bullets`, `V.ebullets`, `V.particles`, `V.dmgNums` and `V.beams` are fixed-capacity pools with
`get()`/`put()`. Live objects are swapped out of parallel arrays with `splice` on death; nothing
allocates per frame except strings on spawn (never in the loop body).

## Collisions

- Player bullets vs bodies: circle test, one `lastE` guard per bullet so a piercing round cannot
  hit the same body twice on consecutive frames.
- Enemy bullets vs player: circle test; bullets die on hit.
- Bodies vs bodies: pairwise separation inside the enemy update (O(n²) on a 16-body cap).
- Everything is axis-free circles; the arena is a rectangle with a wall clamp.

## Save format

One `localStorage` key, `voidline.v1.save`:

```js
{
  version: 1,
  cores: 240,
  weapons: ['pulse', 'scatter'],
  perks: ['hull'],
  best: { deck: 4, score: 2210, kills: 63, time: 0 },
  runs: 3, kills: 180, bosses: 0, wins: 0, totalTime: 2400,
  settings: { mute: false, reducedMotion: false, aimAssist: true, highQuality: true },
  seenIntro: false
}
```

The loader heals missing fields from defaults, so old saves never crash a new build.

## Performance notes

- Deck art is painted once per room into a 1500×800 offscreen canvas (a 1.2 MP blit per frame
  instead of hundreds of paths).
- Device pixel ratio is capped at 2.
- Bloom is two `drawImage` calls, not a blur filter.
- Particle caps: 1200 pooled, damage numbers 80 with a 26-per-frame display cap.
- Measured on headless Chrome with software rasterisation at 1280×720: ~50 fps with ten bodies
  on screen, 60 fps with bloom off. On a GPU-composited phone the bloom pass is a fraction of
  that cost; the FAST setting exists for the low end.
