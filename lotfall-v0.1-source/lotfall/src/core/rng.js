// Fortune lives here.
// Gameplay luck (lots, loot, boons) uses the device's cryptographic randomness —
// not a predictable formula — so no two falls are ever the same.
// World generation uses a seeded generator so the map is learnable, like a real BR map.

const buf = new Uint32Array(128);
let bi = buf.length;
export function fortune() {
  if (bi >= buf.length) { crypto.getRandomValues(buf); bi = 0; }
  return buf[bi++] / 4294967296;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rand = (a = 0, b = 1, r = fortune) => a + (b - a) * r();
export const randi = (a, b, r = fortune) => Math.floor(a + (b - a + 1) * r());
export const pick = (arr, r = fortune) => arr[Math.floor(r() * arr.length)];
export const chance = (p, r = fortune) => r() < p;
export function weighted(items, wf, r = fortune) {
  let tot = 0;
  for (const it of items) tot += Math.max(0, wf(it));
  let x = r() * tot;
  for (const it of items) { x -= Math.max(0, wf(it)); if (x <= 0) return it; }
  return items[items.length - 1];
}
