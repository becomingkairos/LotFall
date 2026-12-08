# Architecture

Three.js + plain ES modules, bundled by esbuild into one HTML file. No framework, no assets on
disk: every model, texture, sound and note is generated in code — so the prototype ships as one
link and every look is a parameter we can tune.

## Principles (carry these into any engine port)
1. **One state object** (`src/state.js`). Systems read/write it explicitly; nothing hides state.
2. **Intent pattern.** Player input and bot brains both write the same `contender.intent`
   (move, face, attack, block, dodge, aim). One combat/locomotion code path serves both —
   bots can't cheat, and multiplayer later means sending intents over the network.
3. **Content is data** (`src/content/`). Stations, origins, omens, boons, gear, tinctures, lore.
   Adding a sword = one line in `gear.js`.
4. **Fortune is isolated** (`src/core/rng.js`). Gameplay luck = `crypto.getRandomValues`;
   world generation = seeded (`SEED = 20261128`) so the map is learnable.
5. **Fixed frame order** (`main.js → step`): player → bots → actions → foot movement →
   horses → dragons → vitals → rigs → arrows → bulwarks → containers → particles → match →
   camera → world → audio/music → HUD.

## Map
```
src/
  main.js              boot, screens, frame loop, error-resilient step
  state.js             the single game state
  core/   rng · math · input (keys/mouse/touch → actions) · audio (score + SFX)
  content/ tinctures · lots (stations/origins/omens/boons/names) · gear · lore
  world/  terrain (heightfield, river, roads) · sky · water · clouds · flora · settlements · pale
  actors/ materials · gearMeshes · humanRig · horseRig · dragonRig   (procedural bodies + animation)
  systems/
    contenders  lot → stats → body; damage, death (Ark-style loot sack), XP, boons, healing
    loot        item factories, tier rolls, starting kits, compare, take-all
    containers  coffers (rolled on open with opener's Luck) and loot sacks
    combat      swings, block/parry/riposte, interrupts, dodge, arrows
    locomotion  on foot, swimming, the fall from the sky
    horses      riding, gaits, trample, stakes, death
    dragon      wild brain (circle/strafe/rest), bonded flight, fire
    bulwarks    stakes/pavise/palisade placement, collision, damage
    ai          bot brains (think 4×/s, act every frame)
    match       16-contender setup, the Pale, Outrider hunt, wyrm event, win/lose, sandbox tools
    player      input → intent, interaction context, building, third-person camera
    fx          pooled particles
  ui/     hud (HUD + panels) · wheel (Rota Fortunae + lot card)
test/smoke.py          headless gate run, screenshots in test/shots/
```

## Turning it official
- **Keep the web build** as the instant-play funnel (like Keepsake's free Roblox version → premium).
- **Production client**: Unreal Engine 5 (Nanite/Lumen get the Witcher-grade realism the dream
  describes) or Unity if the team is small. Port systems 1:1 — the intent pattern, data tables and
  frame order above map directly to UE components/Data Tables.
- **Multiplayer**: authoritative server simulates the same systems; clients send intents.
- **Art**: replace procedural rigs with skinned, motion-captured characters; keep the tincture,
  bulwark and Wheel identities as the brand.
