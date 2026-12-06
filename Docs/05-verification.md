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

## Balance pass (after the first hand-back)

Three scripted full runs were played deck by deck with a kiting bot (aim + fire + dash), logging
time, kills and HP per deck. What the numbers showed and what changed:

| Finding | Change |
|---|---|
| Plasma out-damaged every weapon by 2× on a single target (154 dps vs 71 for the rifle) | splash 78 → 58, direct 14 → 12 (114 dps) |
| Hive drones were the weakest unlock at 33 dps for 620 cores | 9 → 12 damage per seeker (48 dps) |
| Orbiters were hard to track and stalled rooms | orbit speed 260 → 200, radius 16 → 18, HP 40 → 36 |
| Contact damage spiked at deck 6 with heavies and elites | heavy HP 110 → 95, shield 70% → 55%, elite 3.2× → 2.6×, elite chance 10% → 8% |
| Max HP never grew, so late decks were four-hit deaths | +3 max HP per level and a 12% heal on each deck clear |
| Decks 1–5 were flat, decks 6+ ramped late | 4th wave from deck 6; wave budget re-weighted |
| **Bug:** card side effects re-ran on every stat spend/recompute, so Glass Cannon shrank max HP repeatedly and Plating refilled shields for free | side effects moved to `onPick`, applied once after recompute |

Result of the final measured run: full ten-deck clear in ~10 minutes, 358 kills, damage taken
starting at deck 5 and peaking in decks 6–8, which is the intended shape.

## Known limitations

- Frame rate measured with software rasterisation in CI: ~50 fps at 1280×720 with ten bodies,
  60 fps with bloom off. Real devices composite canvas on the GPU; the FAST glow setting is the
  fallback for low-end hardware.
- Difficulty was tuned against a scripted bot and manual play, not a large player population.
