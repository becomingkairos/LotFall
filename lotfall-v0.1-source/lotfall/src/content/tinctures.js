// Rarity ladder named after heraldic tinctures — the colours of a medieval coat of arms.
// Familiar colour order (players read it instantly), our own medieval identity.
export const TINCTURES = [
  { key: 'argent',  name: 'Argent',  color: '#d8dde4', glow: 0xb9c2cc, mult: 1.00, weight: 52 },
  { key: 'vert',    name: 'Vert',    color: '#5cc46f', glow: 0x3fbf5a, mult: 1.16, weight: 27 },
  { key: 'azure',   name: 'Azure',   color: '#4b93ff', glow: 0x3a7cff, mult: 1.34, weight: 13 },
  { key: 'purpure', name: 'Purpure', color: '#b06cff', glow: 0x9a4cff, mult: 1.56, weight: 5.5 },
  { key: 'or',      name: 'Or',      color: '#ffc23d', glow: 0xffb000, mult: 1.82, weight: 2.0 },
  { key: 'fated',   name: 'Fated',   color: '#ff4a3d', glow: 0xff2a1a, mult: 2.15, weight: 0.5 },
];
export const tint = i => TINCTURES[Math.max(0, Math.min(5, i | 0))];
