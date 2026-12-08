// The Lot: what the Wheel of Fortune (Rota Fortunae) deals you at the start of every fall.
// Stations are the four real inscriptions on the medieval Wheel of Fortune.
// Order = clockwise on the wheel, starting at the top.
export const STATIONS = [
  { key: 'regno', latin: 'REGNO', english: 'I reign', title: 'The Crowned', p: 0.13, luck: 0,
    color: '#a87a26', color2: '#3d2708',
    flavor: 'You fall in steel and silk. Every eye in the vale will find you.' },
  { key: 'regnavi', latin: 'REGNAVI', english: 'I have reigned', title: 'The Fallen', p: 0.22, luck: 6,
    color: '#5b4878', color2: '#1d1529',
    flavor: 'Good mail, a broken blade, and a name nobody bows to anymore.' },
  { key: 'sine', latin: 'SUM SINE REGNO', english: 'I am without reign', title: 'The Lowborn', p: 0.35, luck: 25,
    color: '#474c55', color2: '#121418',
    flavor: 'A stick of ashwood and the clothes on your back. The Wheel owes you.' },
  { key: 'regnabo', latin: 'REGNABO', english: 'I shall reign', title: 'The Rising', p: 0.30, luck: 12,
    color: '#3d6838', color2: '#10210c',
    flavor: 'Plain steel and a hungry heart. Nothing yet — everything ahead.' },
];

export const ORIGINS = [
  { key: 'huntress', name: 'Huntress', desc: 'Draws bows 25% faster', mod: s => { s.drawMul *= 0.75; } },
  { key: 'horsethief', name: 'Horse-Thief', desc: 'Horses run 12% faster for you', mod: s => { s.horseMul *= 1.12; } },
  { key: 'veteran', name: 'Old Veteran', desc: 'Parry window doubled', mod: s => { s.parryWindow *= 2; } },
  { key: 'woodcutter', name: "Woodcutter's Child", desc: 'Double wood from trees, +10 wood', mod: s => { s.chopMul *= 2; } },
  { key: 'smith', name: "Smith's Apprentice", desc: '+12% weapon damage', mod: s => { s.dmgMul *= 1.12; } },
  { key: 'pilgrim', name: 'Pilgrim', desc: 'Healing is 50% stronger', mod: s => { s.healMul *= 1.5; } },
  { key: 'brawler', name: 'Tavern Brawler', desc: '+20 max health', mod: s => { s.hpBonus += 20; } },
  { key: 'gambler', name: 'Gambler', desc: '+20 Luck, −10 max health', mod: s => { s.luck += 20; s.hpBonus -= 10; } },
  { key: 'runner', name: 'Night-Runner', desc: '+12% speed on foot', mod: s => { s.moveMul *= 1.12; } },
];

export const OMENS = [
  { key: 'none', name: 'A Quiet Sky', desc: 'No omen. The Wheel watches.', w: 26, mod: () => {} },
  { key: 'raven', name: "Raven's Favor", desc: 'Nearby foes appear on your map.', w: 14, mod: () => {} },
  { key: 'bloodmoon', name: 'Blood Moon', desc: '+20 Luck. Foes strike you 10% harder.', w: 12, mod: s => { s.luck += 20; s.takenMul *= 1.1; } },
  { key: 'hunted', name: 'Hunted', desc: 'The Outrider rides for you from the first breath.', w: 12, mod: () => {} },
  { key: 'blessed', name: "Saint's Blessing", desc: 'You slowly regain health.', w: 12, mod: s => { s.regen += 1.2; } },
  { key: 'cursed', name: 'Cursed Coin', desc: '−25% max health, +40 Luck.', w: 9, mod: s => { s.hpMul *= 0.75; s.luck += 40; } },
  { key: 'gale', name: 'Galeborn', desc: 'Your arrows fly 20% faster.', w: 10, mod: s => { s.arrowSpeedMul *= 1.2; } },
  { key: 'dragonmarked', name: 'Dragonmarked', desc: 'Vaelith will not burn you — and will let you ride.', w: 5, mod: s => { s.dragonBond = true; } },
];

// Level-up: a small wheel spins and grants one boon at random.
export const BOONS = [
  { name: 'Iron Hide', desc: '+6 armor', mod: s => { s.armorBonus += 6; } },
  { name: 'Second Wind', desc: '+20 max stamina', mod: s => { s.stamBonus += 20; } },
  { name: 'Hearty', desc: '+15 max health', mod: s => { s.hpBonus += 15; } },
  { name: 'Quick Hands', desc: 'Swing 8% faster', mod: s => { s.swingMul *= 0.92; } },
  { name: 'Keen Eye', desc: 'Draw 10% faster', mod: s => { s.drawMul *= 0.9; } },
  { name: 'Lucky Coin', desc: '+12 Luck', mod: s => { s.luck += 12; } },
  { name: 'Brute', desc: '+8% damage', mod: s => { s.dmgMul *= 1.08; } },
  { name: 'Horse-Whisperer', desc: 'Horses 8% faster', mod: s => { s.horseMul *= 1.08; } },
  { name: 'Field Medic', desc: 'Heal 25% more', mod: s => { s.healMul *= 1.25; } },
];

export const FIRST = ['Aldric', 'Bryn', 'Cedric', 'Edda', 'Godwin', 'Hild', 'Isolde', 'Jory', 'Kaspar', 'Linnea', 'Marek',
  'Osric', 'Perrin', 'Rowan', 'Sabine', 'Tobias', 'Ulric', 'Wynn', 'Yara', 'Brannoc', 'Elske', 'Garrick', 'Maud', 'Tamsin',
  'Wystan', 'Ivo', 'Agna', 'Corin', 'Fenna', 'Hale'];
export const EPITHET = ['the Red', 'of Ashford', 'Halfhand', 'Crowfoot', 'the Lame', 'of Wendmere', 'the Quiet', 'Ironjaw',
  'the Unlucky', 'of the Sallow', 'Two-Coins', 'the Younger', 'Oakheart', 'the Bastard', 'of Ravensmoor', 'Stonebrow',
  'the Pious', 'Mudfoot', 'the Bold', 'Greycloak'];

export const SKIN = ['#e8c4a6', '#d9a98a', '#c08a68', '#a8714f', '#8a5a3c', '#6b4430', '#f0d2bb'];
export const HAIR = ['#2a1d14', '#4a3020', '#7a5230', '#b88a4a', '#1a1412', '#8c8c8c', '#a3402a', '#d9c49a'];
export const CLOTH = ['#6e2b25', '#2f4a3a', '#3b4a6b', '#6b5a3a', '#4a3b5c', '#7a6a4a', '#2e3438', '#5c3a2a', '#8a7a5c', '#3a5258'];
