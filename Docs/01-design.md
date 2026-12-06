# VOIDLINE — design

## Pitch

A station is dying. You are the last thing moving through it. Clear ten decks, take whatever the
deck gives you, and put the Warden down before it puts you down.

VOIDLINE is a top-down twin-stick roguelite shooter with light RPG progression: short runs,
readable combat, and permanent unlocks that make the next run start a little further in.

## Pillars

1. **Readable at speed.** Every enemy telegraphs before it hurts you. Every weapon sounds
   different enough to know which one you are holding with your eyes closed.
2. **A run has a shape.** Deck, rooms, waves, cards — the player always knows where they are in
   the arc, and the arc is short enough to finish in one sitting.
3. **Juice over volume.** Hitstop, shake, bloom, shell casings and damage numbers do more for a
   shooter than a seventh enemy type. When scope had to be cut, it was cut here last.
4. **One page.** The whole game is HTML, CSS and hand-written JavaScript with no build step. If
   it needs a bundler to run, it does not belong.

## Run structure

- A run is **10 decks**.
- Each deck is **2 rooms**. A room is a sealed arena, three waves (four from deck 6), then an airlock.
- **Deck 5 and deck 10** replace the second room with a **Warden** containment bay.
- After each deck: **1 of 3 upgrade cards** (rerollable). After each boss: a **weapon crate**
  offering three unlocked weapons you are not holding.
- Level-ups bank **stat points**; they are spent at the airlock, never mid-fight.

Target length: 10–20 minutes. Measured with a scripted competent player: ~10 minutes for a
full ten-deck win, ~35 s per early room and ~80 s per late room.

## Combat model

**Player.** 100 HP (+3 max HP per level), 20 shield that regenerates after 2.4 seconds without
damage, 310 px/s base movement with acceleration and drag. Dash: 0.15 s burst with 0.30 s of
invulnerability, 1.25 s cooldown. Surge: a radial shockwave (55 damage, heavy knockback, 220 px)
on a 7 s cooldown. Clearing a deck patches 12% of max HP so one bad room does not end a run.

**Weapons.**

| Weapon | Feel | Base |
|---|---|---|
| Pulse rifle | Steady, forgiving, never wrong | 8 dmg / 0.115 s |
| Scatter cannon | Close, brutal, shoves you back | 6 × 7 dmg / 0.62 s |
| Rail lance | Hitscan, pierces a queue, big shake | 44 dmg / 0.9 s |
| Plasma lob | Slow arcing orb, area damage | 12 + 58 splash / 0.58 s |
| Hive drones | Two escorts, homing seekers | 12 dmg / 0.26 s |
| Arc coil | Instant chain through four bodies | 13 dmg, ×0.78 falloff / 0.3 s |

**Enemies.**

| Enemy | Threat |
|---|---|
| Grunt | 8 contact · chases, winds up, then charges in a straight line |
| Spitter | 8 contact · keeps its distance, winds up, spits a three-shot fan |
| Splitter | 8 contact · slow blob; on death divides into two smaller shards |
| Heavy | 12 contact · frontal shield cuts damage by 55% — flank it or use explosions |
| Orbiter | 9 contact · circles at range and fires radial bursts of eight |
| Warden | Two phases: ring bursts, beam sweep, charge; phase II adds summons and a spiral |

Damage numbers, hit flash and a 30 ms hitstop on crits make every hit legible.

## Progression

**Per run:** XP orbs on kill → levels → stat points across damage (+6%), fire rate (−5% interval),
speed (+4.5%), shield (+9) and luck (rarity bias). Cards stack multiplicatively and are recomputed
from scratch whenever the build changes, so stacking stays honest — one-time card effects (extra
HP, shield top-up) fire only when the card is taken, never on a recompute.

**Permanent (hangar, `localStorage`):** cores earned per run — score, pickups, bosses, depth —
buy the three locked weapons and six perks (extra shield, XP, magnet, reroll, damage, dash).

## Art direction

Neon vector on near-black. Everything is strokes, filled polygons, radial glow sprites and an
additive bloom pass over the frame. The station palette is cold cyan and steel blue; enemies are
hot magenta, orange and acid green so threats separate from scenery at a glance. The boss and its
telegraphs are red so "red = this will hurt" is a single rule.

Chromatic aberration only appears under 30% health, which makes it read as panic rather than as a
filter.

## Audio direction

All WebAudio, no samples. Six weapons each get a short synth signature (square blip, lowpassed
noise burst, saw sweep, sine thump, FM chirp, crackle). The score is a 16-step minor-pentatonic
sequencer: pad and bass always, arpeggio from mid intensity, hats and lead as the deck fills with
bodies. The boss switches the mode — faster tempo, lower root, kick on the bar.

## What was cut

- No meta-narrative or NPCs. The station is a place, not a story.
- No third boss. Two Wardens at the same difficulty step, not three bespoke fights.
- No elemental damage types or status builds. Slows and explosions only.
- No leaderboard; best deck and best score are local.
- No procedural room layouts — rooms are fixed arenas with procedural wave composition. Layout
  variation was the first thing cut when the difficulty curve needed the time instead.
