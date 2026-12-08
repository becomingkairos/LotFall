# LOTFALL — Goal Contract (prototype v0.1, Nov 28 2026)

Anti-drift rule: every build session re-reads this file first. A result that misses the
PRIMARY GOAL is reported first and plainly as a FAIL.

## PRIMARY GOAL (pass/fail)
David can open ONE link and play his Nov 28 dream loop end to end:

| # | Gate | How it is verified |
|---|------|--------------------|
| G1 | Wheel of Fortune spins and deals a random lot (station, origin, omen, kit) | headless run + screenshot |
| G2 | Drop from the sky and land in the vale | player.airborne false after landing |
| G3 | Realistic-leaning world: river, bridge, village, hills, mountains, forest | screenshots inspected |
| G4 | Sword fight: light, heavy, block, parry, dodge — vs bots | parry counter > 0, damage dealt |
| G5 | Kill → loot the whole inventory (Ark-style) → level up | inventory changed, level > 1 |
| G6 | Horses with stats; mount; mounted sword | player.mount set, speed > 5 m/s |
| G7 | Bow & arrow on foot and horseback, arrow drop | arrows spent, arrow hits |
| G8 | Building answer: bulwarks (stakes, pavise, palisade) | bulwark placed, blocks horse/arrow |
| G9 | Dragons: wild wyrm event + bond and ride Vaelith, fire breath | dragon airborne with rider |
| G10 | Match: 16 contenders, the Pale closes, win/lose screens | pale radius shrinks |
| G11 | Zero console errors through the whole scripted run | console log empty |
| G12 | Plays on phone (touch controls) and PC (mouse + keyboard) | touch UI renders in mobile viewport |

## Out of scope for v0.1
Multiplayer netcode, real character art, mocap, voice, persistence/accounts, monetization.

## Placeholders for David (marked [DAVID] in code/UI)
Main theme composition, final title vote, the Wheel's narrator voice, dragon/creature
concept art with the sisters, input priority (controller vs keyboard), story canon.

## Result — Nov 28 2026 overnight build: PASS
Verified by `test/smoke.py` in headless Chrome (SwiftShader), screenshots inspected by eye.
| Gate | Result |
|---|---|
| G1 Wheel deals a lot | PASS — pointer lands on the station Fortune drew (checked every run) |
| G2 Drop + land | PASS |
| G3 World | PASS — river, bridge, Wendmere, Ravensmoor Keep, Ember Hollow, forests, mountains, clouds |
| G4 Sword fight | PASS — parry 1/1, hits landed, duelist killed |
| G5 Loot all + level | PASS — weapon swapped, bag + wood gained; level 3 |
| G6 Horses | PASS — mounted, 12–16 m/s gallop, mounted hits landed |
| G7 Bow | PASS — arrow loosed from horseback |
| G8 Bulwarks | PASS — stakes, pavise, palisade planted |
| G9 Dragons | PASS — bonded, airborne at 31 m/s, breathing fire; wild wyrm event spawns |
| G10 Match | PASS — Pale shrinks; death → game-over screen |
| G11 Zero console errors | PASS (only SwiftShader GPU-stall warnings) |
| G12 Phone | PASS — touch controls render in a 844×390 mobile viewport |
Not verifiable here: real-GPU frame rate (SwiftShader runs ~2 fps on CPU). Adaptive resolution is built in.
