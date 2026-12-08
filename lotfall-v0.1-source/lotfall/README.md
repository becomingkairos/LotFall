# LOTFALL

> The Wheel decides how you fall. You decide how you rise.

A medieval fortune battle-survival game, from David's dream of Nov 28, 2026.
Sixteen souls fall from the clouds into the vale of Varrow. The Wheel of Fortune deals each a
random lot — beggar or knight, with random gear. You land, loot, fight with sword and bow,
take horses, plant bulwarks, outrun the closing Pale, and maybe bond with the last dragon.

**Prototype v0.1** — one self-contained web page (`dist/index.html`). Runs on PC and phone.

## Play
| PC | Phone |
|---|---|
| WASD move · mouse look | left thumb moves (push to rim = run) · right thumb looks |
| LMB tap = light strike · hold = heavy | Strike (hold = heavy / draw bow) |
| RMB hold = block · block *just before* a hit = **parry** | Block |
| Space = sidestep (dragon: rise) · C = dive | Dodge · Rise / Dive on the dragon |
| Shift = sprint / gallop / surge | Run |
| E = mount · loot · ride · dismount | Use |
| Q / 1 / 2 = sword ↔ bow · F = eat · Tab = bag | Swap · Heal · Bag |
| B = bulwarks (cycle), LMB = plant · R = take all | Build |
| P = Founder's Sandbox tools · H = controls · M = mute | ☰ menu |

## Build
```
npm install
node build.mjs          # → dist/index.html (minified, fonts inlined)
node build.mjs --dev    # unminified
python3 test/smoke.py   # automated gate run in headless Chrome (needs playwright)
```

## What's in v0.1
- **Fortune**: Rota Fortunae deals Station (REGNO / REGNAVI / SUM SINE REGNO / REGNABO, real
  medieval inscriptions, segment size = real odds), Origin trait, Omen, and kit. Cryptographic
  randomness. Lowborn get the most Luck; coffers roll their contents with *your* Luck when opened.
- **Rarity** in heraldic tinctures: Argent → Vert → Azure → Purpure → Or → **Fated** (rule-breaking
  one-offs: *Rota, the Wheelblade* rolls 8–120 damage per strike).
- **Combat**: light/heavy, block, timed parry → riposte (+50%), sidestep i-frames, stamina,
  interrupts, soft-lock. Bows with draw, drop, headshots, horseback shooting.
- **Horses**: rouncey, palfrey, courser, destrier (+ Fated *Ashmane*) with speed/HP/armor/stamina;
  mounted strikes scale with speed; trampling; horses can die under you.
- **Bulwarks** (our answer to Fortnite building): stake rows break cavalry, pavises stop arrows,
  palisades snap to a grid. Wood from trees. Fire burns them.
- **Dragons**: Vaelith wakes mid-match, strafes fights with fire, rests in Ember Hollow. The
  Dragonmarked omen or a Wyrm Egg lets you bond and ride her. Killing her drops her hoard.
- **Match**: 16 contenders, 15 bots + Sir Corvane the Outrider (who hunts you), the Pale closes in
  5 phases, win/lose screens. Bots loot, mount, kite, block, parry, plant pavises and stakes.
- **Score**: generated live in D Dorian (lute, recorder, drone, frame drums) + synthesized SFX.

## Placeholders for David — marked `[DAVID]`
Main theme composition (`src/core/audio.js` THEME) · final title vote · the Wheel's narrator ·
dragon/creature concept art with the sisters · controller vs keyboard priority · lore canon
(`src/content/lore.js`).

See `docs/ARCHITECTURE.md` for how the code is organized and `docs/GOAL_CONTRACT.md` for the gates.
