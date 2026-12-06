# VOIDLINE — roadmap

## Shipped (v1.0)

- Ten-deck run, two rooms per deck, three-wave rooms, airlock transitions.
- Six weapons, six enemy behaviours, two-phase Warden, weapon crate after each boss.
- 30 cards, five stats, level banking at the airlock.
- Hangar economy: cores, three weapon unlocks, six perks, `localStorage` save.
- Full presentation pass: bloom, starfield, particles, hitstop, shake, slow-mo, CA, grain.
- Procedural score with intensity layers and a boss mode.
- Touch controls with twin sticks, aim assist and dash/surge pads.

## Next, in order of value

1. **Room layouts.** Three arena shapes per depth band (pillars, a pit ring, a corridor) with
   collision. The biggest gain in replay variety for the smallest amount of new systems.
2. **A third boss** for decks 3 and 8 so every run has a mid-boss. The Warden state machine is
   already a template; a "twin" variant with two smaller bodies would reuse most of it.
3. **Weapon mods instead of more weapons.** One mod slot per weapon (piercing pulse, bouncing
   scatter) creates more build diversity than a seventh archetype.
4. **Daily deck.** Seeded run from the date, local best score. The RNG is already seedable.
5. **Cloud save.** Supabase or a single JSON blob behind a magic link; keeps the hangar across
   devices without an account system.

## Deliberately not planned

- Multiplayer. Netcode is a different game.
- Story cutscenes. The station reads better as a place than as a plot.
- Ads or an energy system. It is a portfolio piece, not a store product.

## Known rough edges

- The touch layout is tuned for 16:9–19.5:9 landscape. Very tall aspect ratios spread the sticks
  further apart than ideal.
- The score loops forever; there is no run-end sting beyond the results screen.
- Balance has been tuned against a scripted bot and manual play, not against a population of
  players. Deck 6–8 is likely the difficulty spike.
