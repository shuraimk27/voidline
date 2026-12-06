# VOIDLINE — verification log

Everything below was run against the built page in headless Chrome (1280×720 desktop and an
844×390 phone viewport at 2× DPR), plus the live GitHub Pages URL.

## What was checked

| Area | Result |
|---|---|
| Page load, no console errors | Clean on `index.html` and on the live URL |
| Title → run → death → results → retry | Full loop, state machine audit-clean |
| Room clear → airlock → next room → card pick | Deck advance verified across ten decks |
| Boss room at deck 5 | Spawns, fights, dies, transitions to the weapon crate |
| Boss kill at deck 10 | `won` path → results, cores awarded |
| All six weapons | Fire, hit, kill and FX confirmed for each |
| All six enemy behaviours | Spawn, telegraph, attack and death confirmed |
| Level-up banking | Points accumulate in combat, panel opens at the airlock |
| Hangar purchases | Weapon and perk unlocks persist through reload |
| Settings | Mute, reduced motion, aim assist and glow quality all apply live |
| Touch | Thumbstick move, aim + fire, dash pad, surge pad, aim assist |
| Portrait | Rotate prompt, simulation paused |
| Save format | Corrupt/missing save heals to defaults without throwing |
| Live files | `index.html`, `js/game.js`, `js/ui.js`, `css/game.css` md5-match the repo |

## Bugs found and fixed during the pass

- Enemy spawn ring could compute a negative radius while a body was materialising.
- Level-up modal opened mid-fight (and could interrupt a boss telegraph); stat points are now
  banked and spent at the airlock.
- Boss bays had no exit after the Warden died; the bay now transitions on its own after the
  death beat.
- **Bullets inherited the last body they hit when recycled from the pool**, so a reused round
  could pass straight through the enemy it hit in its previous life. Damage felt random; fixing
  the pool reset roughly doubled the boss DPS.
- Air-lock exit required standing in a narrow vertical band; it now triggers anywhere on the
  right wall.
- The HUD overlapped the arena frame and the minimap on phone aspect ratios; all HUD anchors
  moved inside the play area.
- Touch pads were unreachable and collided with the minimap; re-laid out around the thumbs.

## Known limitations

- Frame rate measured with software rasterisation in CI: ~50 fps at 1280×720 with ten bodies,
  60 fps with bloom off. Real devices composite canvas on the GPU; the FAST glow setting is the
  fallback for low-end hardware.
- Difficulty was tuned against a scripted bot and manual play, not a large player population.
