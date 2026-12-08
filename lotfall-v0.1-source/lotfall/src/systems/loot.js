// Items: creation, Fortune rolls, starting kits, comparison, and Ark-style "take everything".
import { TINCTURES } from '../content/tinctures.js';
import * as GEAR from '../content/gear.js';
import { fortune, weighted, pick, chance, rand, randi } from '../core/rng.js';

let UID = 1;
export const BAG_MAX = 10;

// Luck and the source's bias shift weight up the tincture ladder.
export function rollTier(luck = 0, bias = 0, min = 0, max = 5) {
  const lf = Math.max(0.5, 1 + luck / 100) * (1 + 0.6 * bias);
  const idx = [0, 1, 2, 3, 4, 5].filter(i => i >= min && i <= max);
  return weighted(idx, i => TINCTURES[i].weight * Math.pow(lf, i));
}
const keysByWeight = table => weighted(Object.keys(table), k => table[k]);

export function makeFated(kind) {
  const F = GEAR.FATED[kind];
  return { uid: UID++, kind, base: F.base, tier: 5, name: F.name, desc: F.desc, stats: { ...F.stats }, model: F.model, look: F.look, fated: true };
}
export function makeMelee(base, tier, affixName) {
  if (tier >= 5) return makeFated('melee');
  const b = GEAR.MELEE[base], T = TINCTURES[tier];
  let dmg = b.dmg * T.mult * rand(0.93, 1.07), swing = b.swing * (1 - 0.03 * tier), pen = b.pen;
  const af = affixName !== undefined ? GEAR.MELEE_AFFIXES.find(a => a.name === affixName) : (chance(0.45) ? pick(GEAR.MELEE_AFFIXES) : null);
  if (af) { dmg *= af.dmg || 1; swing *= af.swing || 1; pen += af.pen || 0; }
  const legend = tier === 4 ? pick(GEAR.LEGENDS.melee) : null;
  return { uid: UID++, kind: 'melee', base, tier, model: b.model, affix: af?.name || null,
    name: legend || (af ? af.name + ' ' : '') + b.name, sub: legend ? b.name : null,
    stats: { dmg: Math.round(dmg), swing: +swing.toFixed(2), reach: b.reach, pen: +pen.toFixed(2), chop: b.chop } };
}
export function makeBow(base, tier) {
  if (tier >= 5) return makeFated('bow');
  const b = GEAR.BOWS[base], T = TINCTURES[tier];
  let dmg = b.dmg * T.mult * rand(0.93, 1.07), draw = b.draw * (1 - 0.04 * tier), speed = b.speed * (1 + 0.02 * tier);
  const af = chance(0.4) ? pick(GEAR.BOW_AFFIXES) : null;
  if (af) { dmg *= af.dmg || 1; draw *= af.draw || 1; speed *= af.speed || 1; }
  const legend = tier === 4 ? pick(GEAR.LEGENDS.bow) : null;
  return { uid: UID++, kind: 'bow', base, tier, affix: af?.name || null, name: legend || (af ? af.name + ' ' : '') + b.name, sub: legend ? b.name : null,
    stats: { dmg: Math.round(dmg), draw: +draw.toFixed(2), speed: Math.round(speed), mounted: !!b.mounted } };
}
export function makeArmor(base, tier) {
  if (tier >= 5) return makeFated('armor');
  const b = GEAR.ARMOR[base], legend = tier === 4 ? pick(GEAR.LEGENDS.armor) : null;
  return { uid: UID++, kind: 'armor', base, tier, look: b.look, name: legend || b.name, sub: legend ? b.name : null,
    stats: { armor: Math.round(b.armor * TINCTURES[tier].mult), speedMul: b.speedMul } };
}
export function makeHelm(base, tier) {
  if (tier >= 5) return makeFated('helm');
  const b = GEAR.HELMS[base], legend = tier === 4 ? pick(GEAR.LEGENDS.helm) : null;
  return { uid: UID++, kind: 'helm', base, tier, look: b.look, name: legend || b.name, sub: legend ? b.name : null,
    stats: { armor: Math.round(b.armor * TINCTURES[tier].mult) } };
}
export function makeHorseItem(base, tier) {
  if (tier >= 5) { const it = makeFated('horse'); it.coat = { body: '#bdb8b0', mane: '#1a1414', legs: '#3a3632' }; return it; }
  const b = GEAR.HORSES[base], T = TINCTURES[tier];
  return { uid: UID++, kind: 'horse', base, tier, name: b.name, coat: pick(GEAR.COATS),
    stats: { speed: +(b.speed * (1 + 0.035 * tier)).toFixed(1), hp: Math.round(b.hp * T.mult), armor: Math.round(b.armor * T.mult + tier * 2), stamina: b.stamina, barding: !!b.barding } };
}
export const makeConsumable = (key, count = 1) => ({ uid: UID++, kind: 'consumable', key, name: GEAR.CONSUMABLES[key].name, tier: key === 'draught' ? 2 : 0, count, stats: { ...GEAR.CONSUMABLES[key] } });
export const makeEgg = () => ({ uid: UID++, kind: 'relic', key: 'egg', name: 'Wyrm Egg', tier: 5, count: 1, desc: 'Warm to the touch. Vaelith will know you.' });

export function rollItem(luck = 0, bias = 0) {
  if (chance(bias >= 2 ? 0.06 : 0.006 * (1 + luck / 50))) return makeEgg();
  const kind = weighted(['melee', 'bow', 'armor', 'helm', 'consumable', 'arrows', 'wood'], k => ({ melee: 24, bow: 14, armor: 14, helm: 10, consumable: 18, arrows: 12, wood: 8 })[k]);
  const tier = rollTier(luck, bias);
  switch (kind) {
    case 'melee': return makeMelee(keysByWeight(GEAR.MELEE_BY_TIER[tier === 0 ? 0 : 1]), tier);
    case 'bow': return makeBow(weighted(['shortbow', 'huntbow', 'steppe', 'longbow'], k => ({ shortbow: 34, huntbow: 34, steppe: 18, longbow: 14 })[k]), tier);
    case 'armor': return makeArmor(weighted(Object.keys(GEAR.ARMOR), k => ({ gambeson: 30, leather: 28, hauberk: 22, brigandine: 13, plate: 7 })[k]), tier);
    case 'helm': return makeHelm(weighted(Object.keys(GEAR.HELMS), k => ({ hood: 30, kettle: 32, bascinet: 24, greathelm: 14 })[k]), tier);
    case 'consumable': return makeConsumable(chance(0.3 + bias * 0.15) ? 'draught' : 'bread', chance(0.3) ? 2 : 1);
    case 'arrows': return { uid: UID++, kind: 'arrows', name: 'Arrows', tier: 0, count: randi(6, 14) };
    default: return { uid: UID++, kind: 'wood', name: 'Wood', tier: 0, count: randi(5, 12) };
  }
}

export function startingKit(station, origin, luck) {
  const inv = { melee: null, bow: null, armor: null, helm: null, arrows: 0, wood: randi(0, 4), bag: [] };
  let horse = null;
  const t = (bias, min = 0, max = 5) => rollTier(luck, bias, min, max);
  switch (station) {
    case 'sine':
      inv.melee = makeMelee(chance(0.7) ? 'waster' : 'hatchet', 0, null);
      if (chance(0.4)) inv.armor = makeArmor('gambeson', 0);
      if (chance(0.15)) { inv.bow = makeBow('shortbow', 0); inv.arrows = 6; }
      if (chance(0.6)) inv.bag.push(makeConsumable('bread', randi(1, 2)));
      break;
    case 'regnabo':
      inv.melee = makeMelee(pick(['arming', 'hatchet', 'falchion']), t(0, 0, 2));
      if (chance(0.45)) { inv.bow = makeBow(pick(['shortbow', 'huntbow']), t(0, 0, 2)); inv.arrows = 10; }
      inv.armor = makeArmor(pick(['gambeson', 'leather']), t(0, 0, 2));
      inv.bag.push(makeConsumable('bread', randi(1, 2)));
      inv.wood += 3;
      break;
    case 'regnavi':
      inv.melee = makeMelee(pick(['arming', 'longsword']), t(0, 0, 1), 'Notched');
      inv.armor = makeArmor(pick(['hauberk', 'brigandine']), t(1, 0, 4));
      if (chance(0.7)) inv.helm = makeHelm(pick(['kettle', 'bascinet']), t(0, 0, 3));
      if (chance(0.3)) { inv.bow = makeBow('huntbow', t(0, 0, 2)); inv.arrows = 8; }
      if (chance(0.35)) horse = makeHorseItem(pick(['rouncey', 'palfrey']), t(0, 0, 2));
      inv.bag.push(makeConsumable('draught', 1));
      break;
    case 'regno':
      inv.melee = makeMelee(pick(['longsword', 'arming', 'warhammer']), t(1, 1, 4));
      if (chance(0.55)) { inv.bow = makeBow(pick(['huntbow', 'steppe', 'longbow']), t(0, 0, 3)); inv.arrows = 14; }
      inv.armor = makeArmor(pick(['brigandine', 'plate']), t(1, 1, 4));
      inv.helm = makeHelm(pick(['bascinet', 'greathelm']), t(1, 0, 4));
      if (chance(0.75)) horse = makeHorseItem(pick(['palfrey', 'courser', 'destrier']), t(1, 0, 4));
      inv.bag.push(makeConsumable('draught', 1), makeConsumable('bread', 1));
      break;
  }
  if (origin === 'woodcutter') inv.wood += 10;
  if (origin === 'huntress' && !inv.bow) { inv.bow = makeBow('shortbow', 0); inv.arrows = 8; }
  return { inv, horse };
}

export function power(it) {
  if (!it || !it.stats) return -1;
  const s = it.stats;
  switch (it.kind) {
    case 'melee': return s.dmg / s.swing * (1 + s.pen * 0.6) * Math.sqrt(s.reach / 2.3);
    case 'bow': return s.dmg * (s.speed / 50) / Math.sqrt(s.draw) * (s.split ? 1.4 : 1);
    case 'armor': case 'helm': return s.armor + (s.luck || 0) * 0.2 + (s.deflect ? 10 : 0);
    case 'horse': return s.speed * 8 + s.hp / 8 + s.armor;
  }
  return 0;
}

// Give one item to a contender. Better gear auto-equips; the old piece goes to the bag.
// Returns { msg, equipped } or null when there's no room.
export function giveItem(c, it) {
  const inv = c.inv;
  if (it.kind === 'arrows') { inv.arrows += it.count; return { msg: `+${it.count} arrows` }; }
  if (it.kind === 'wood') { inv.wood += it.count; return { msg: `+${it.count} wood` }; }
  if (it.kind === 'consumable' || it.kind === 'relic') {
    const s = inv.bag.find(b => b.kind === it.kind && b.key === it.key);
    if (s) s.count += it.count || 1;
    else { if (inv.bag.length >= BAG_MAX) return null; inv.bag.push({ ...it, count: it.count || 1 }); }
    return { msg: `+ ${it.name}${(it.count || 1) > 1 ? ' ×' + it.count : ''}` };
  }
  const cur = inv[it.kind];
  if (!cur || power(it) > power(cur)) {
    inv[it.kind] = it;
    if (cur) { if (inv.bag.length < BAG_MAX) inv.bag.push(cur); }
    return { msg: `Equipped ${it.name}`, equipped: true };
  }
  if (inv.bag.length >= BAG_MAX) return null;
  inv.bag.push(it);
  return { msg: `+ ${it.name}` };
}
export function takeAll(c, container) {
  const out = [];
  if (container.arrows) { c.inv.arrows += container.arrows; out.push({ msg: `+${container.arrows} arrows`, tier: 0 }); container.arrows = 0; }
  if (container.wood) { c.inv.wood += container.wood; out.push({ msg: `+${container.wood} wood`, tier: 0 }); container.wood = 0; }
  const keep = [];
  for (const it of container.items) { const r = giveItem(c, it); if (r) out.push({ ...r, tier: it.tier | 0, item: it }); else keep.push(it); }
  container.items = keep;
  return out;
}
export function describe(it) {
  if (!it) return '';
  const s = it.stats || {};
  switch (it.kind) {
    case 'melee': return s.wheel ? `Damage ${s.dmgMin}–${s.dmgMax} · Swing ${s.swing}s · Reach ${s.reach}m` : `Damage ${s.dmg} · Swing ${s.swing}s · Reach ${s.reach}m${s.pen ? ` · Pierce ${Math.round(s.pen * 100)}%` : ''}`;
    case 'bow': return `Damage ${s.dmg} · Draw ${s.draw}s · ${s.speed} m/s${s.mounted ? ' · Horseback' : ''}${s.split ? ' · Splits' : ''}`;
    case 'armor': return `Armor ${s.armor}${s.deflect ? ' · 15% evade' : ''}`;
    case 'helm': return `Armor ${s.armor}${s.luck ? ` · +${s.luck} Luck` : ''}`;
    case 'horse': return `${s.speed} m/s · ${s.hp} HP · Armor ${s.armor}`;
    case 'consumable': return `Heals ${s.heal}`;
    case 'relic': return it.desc;
  }
  return '';
}
