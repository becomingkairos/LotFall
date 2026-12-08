// Gear bases. Real medieval kit names on purpose — authenticity is part of the look.
export const MELEE = {
  waster:    { name: 'Ashwood Waster', dmg: 13, swing: 0.46, reach: 2.1, pen: 0.0, chop: 1, model: 'waster' },
  hatchet:   { name: 'Hatchet',        dmg: 17, swing: 0.50, reach: 1.9, pen: 0.1, chop: 3, model: 'hatchet' },
  arming:    { name: 'Arming Sword',   dmg: 22, swing: 0.52, reach: 2.3, pen: 0.15, chop: 1, model: 'arming' },
  falchion:  { name: 'Falchion',       dmg: 27, swing: 0.60, reach: 2.2, pen: 0.2, chop: 2, model: 'falchion' },
  longsword: { name: 'Longsword',      dmg: 30, swing: 0.66, reach: 2.7, pen: 0.25, chop: 1, model: 'longsword' },
  warhammer: { name: 'War Hammer',     dmg: 28, swing: 0.72, reach: 2.3, pen: 0.6, chop: 1, model: 'warhammer' },
};
export const MELEE_BY_TIER = [
  { waster: 30, hatchet: 30, arming: 25, falchion: 15 },
  { hatchet: 10, arming: 30, falchion: 25, longsword: 20, warhammer: 15 },
];
export const MELEE_AFFIXES = [
  { name: 'Keen', dmg: 1.08 }, { name: 'Heavy', dmg: 1.15, swing: 1.1 }, { name: 'Balanced', swing: 0.9 },
  { name: 'Notched', dmg: 0.85 }, { name: 'Masterwork', dmg: 1.12, swing: 0.95 }, { name: 'Piercing', pen: 0.2 },
];

export const BOWS = {
  shortbow: { name: 'Shortbow',    dmg: 20, draw: 0.60, speed: 42 },
  huntbow:  { name: 'Hunting Bow', dmg: 26, draw: 0.75, speed: 50 },
  steppe:   { name: 'Steppe Bow',  dmg: 24, draw: 0.50, speed: 52, mounted: true },
  longbow:  { name: 'Longbow',     dmg: 38, draw: 1.05, speed: 62 },
};
export const BOW_AFFIXES = [
  { name: 'Taut', speed: 1.12 }, { name: 'Swift', draw: 0.85 }, { name: 'Warped', dmg: 0.85 }, { name: 'Yew', dmg: 1.1 },
];

export const ARMOR = {
  gambeson:   { name: 'Gambeson',       armor: 10, speedMul: 1.0,  look: 'gambeson' },
  leather:    { name: 'Leather Jerkin', armor: 16, speedMul: 1.0,  look: 'leather' },
  hauberk:    { name: 'Mail Hauberk',   armor: 26, speedMul: 0.96, look: 'mail' },
  brigandine: { name: 'Brigandine',     armor: 32, speedMul: 0.95, look: 'brigandine' },
  plate:      { name: 'Plate Harness',  armor: 42, speedMul: 0.92, look: 'plate' },
};
export const HELMS = {
  hood:      { name: 'Linen Hood', armor: 3, look: 'hood' },
  kettle:    { name: 'Kettle Hat', armor: 7, look: 'kettle' },
  bascinet:  { name: 'Bascinet',   armor: 10, look: 'bascinet' },
  greathelm: { name: 'Great Helm', armor: 14, look: 'greathelm' },
};

// Real medieval horse classes: rouncey (all-purpose), palfrey (smooth riding),
// courser (fast war horse), destrier (the knight's heavy charger).
export const HORSES = {
  rouncey:  { name: 'Rouncey',  speed: 11.5, hp: 180, armor: 0,  stamina: 100 },
  palfrey:  { name: 'Palfrey',  speed: 12.5, hp: 200, armor: 4,  stamina: 130 },
  courser:  { name: 'Courser',  speed: 15.0, hp: 190, armor: 6,  stamina: 120 },
  destrier: { name: 'Destrier', speed: 13.2, hp: 320, armor: 20, stamina: 110, barding: true },
};
export const COATS = [
  { name: 'bay', body: '#6b3f22', mane: '#1a1210', legs: '#2a1a12' },
  { name: 'black', body: '#1c1816', mane: '#0d0b0a', legs: '#141110' },
  { name: 'grey', body: '#9c9a96', mane: '#d8d6d0', legs: '#6b6864' },
  { name: 'chestnut', body: '#8a4a24', mane: '#6a3418', legs: '#7a4020' },
  { name: 'dun', body: '#b08a5a', mane: '#3a2a1a', legs: '#4a3420' },
  { name: 'white', body: '#e4e0d8', mane: '#f2efe8', legs: '#cfcac0' },
];

export const CONSUMABLES = {
  bread:   { name: 'Rye Bread', heal: 25, dur: 3.0 },
  draught: { name: 'Healing Draught', heal: 60, dur: 1.4 },
};

// Or-tier items carry a name. Original names, written for LOTFALL.
export const LEGENDS = {
  melee: ['Gallows Rose', 'Mercy of Halbrecht', 'Thornwake', 'Kingsbane', 'Last Light of Varrow', "Widow's Oath", 'The Long Goodbye', 'Saint Odo\'s Tooth'],
  bow: ['Hawkmother', 'Whisper of Elm', 'The Patient Yew', 'Skylark'],
  armor: ['Harness of the Black Prior', 'Vow of Iron', 'The Gilded Shell'],
  helm: ['Visage of Saint Corm', 'The Owl Helm', 'Brow of Kings'],
};

// Fated tier: one-of-a-kind items that bend the rules — each one is Fortune made physical.
export const FATED = {
  melee: { name: 'Rota, the Wheelblade', base: 'arming', desc: 'Every strike, Fortune draws the damage: 8 to 120.',
    stats: { dmg: 64, dmgMin: 8, dmgMax: 120, swing: 0.5, reach: 2.5, pen: 0.3, chop: 1, wheel: true }, model: 'wheelblade' },
  bow: { name: "Fortuna's Tithe", base: 'steppe', desc: '1 in 3 shots looses three arrows.',
    stats: { dmg: 40, draw: 0.5, speed: 60, mounted: true, split: 0.33 } },
  armor: { name: 'Mantle of the Turning', base: 'plate', desc: '15% of blows simply miss you.',
    stats: { armor: 44, speedMul: 0.97, deflect: 0.15 }, look: 'mantle' },
  helm: { name: 'Crown of Regno', base: 'greathelm', desc: '+25 Luck while worn.',
    stats: { armor: 16, luck: 25 }, look: 'crown' },
  horse: { name: 'Ashmane', base: 'destrier', desc: 'The swiftest, hardest horse in Varrow.',
    stats: { speed: 17, hp: 420, armor: 28, stamina: 170, barding: true } },
};
