// Coffers (chests) and loot sacks. A chest's contents are drawn by Fortune the moment
// it is opened, using the opener's Luck. A fallen contender's sack holds everything they had.
import * as THREE from 'three';
import { G } from '../state.js';
import { rollItem, takeAll } from './loot.js';
import { tint } from '../content/tinctures.js';
import { mat, geo, mesh, grp } from '../actors/materials.js';
import { sfx } from '../core/audio.js';
import { FX } from './fx.js';
import { randi } from '../core/rng.js';

const beamGeo = () => geo('beam', () => new THREE.CylinderGeometry(0.07, 0.16, 7, 8, 1, true).translate(0, 3.5, 0));
function beam(tier) {
  const m = new THREE.MeshBasicMaterial({ color: tint(tier).glow, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const b = new THREE.Mesh(beamGeo(), m); b.renderOrder = 4; return b;
}

export function spawnChest(spot) {
  const y = G.world.heightAt(spot.x, spot.z);
  const g = new THREE.Group(); g.position.set(spot.x, y, spot.z); g.rotation.y = Math.random() * 6.28;
  const wood = mat('#5a3e26', { r: 0.85 }), iron = mat('#3a3a3c', { r: 0.4, m: 0.9 });
  g.add(mesh(geo('cb', () => new THREE.BoxGeometry(0.95, 0.55, 0.62)), wood, 0, 0.28, 0));
  for (const x of [-0.32, 0.32]) g.add(mesh(geo('cbi', () => new THREE.BoxGeometry(0.06, 0.57, 0.64)), iron, x, 0.28, 0));
  const lid = grp(g, 0, 0.55, -0.31);
  lid.add(mesh(geo('cl', () => new THREE.BoxGeometry(0.97, 0.18, 0.64)), wood, 0, 0.09, 0.31));
  lid.add(mesh(geo('cli', () => new THREE.BoxGeometry(0.98, 0.04, 0.08)), iron, 0, 0.16, 0.6));
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  G.scene.add(g);
  const c = { type: 'chest', pos: new THREE.Vector3(spot.x, y, spot.z), items: [], arrows: 0, wood: 0, opened: false, bias: spot.bias || 0, place: spot.place, mesh: g, lid, lidT: 0, name: 'Coffer', visited: new Set() };
  G.containers.push(c);
  return c;
}

export function spawnSack(t) {
  const items = [t.inv.melee, t.inv.bow, t.inv.armor, t.inv.helm, ...t.inv.bag].filter(Boolean);
  if (!items.length && !t.inv.arrows && !t.inv.wood) return null;
  const best = items.reduce((m, it) => Math.max(m, it.tier | 0), 0);
  const g = new THREE.Group(); g.position.copy(t.pos);
  const s = mesh(geo('sack', () => new THREE.SphereGeometry(0.32, 10, 8)), mat('#6b5638', { r: 0.95 }), 0.6, 0.25, 0); s.scale.set(1, 0.8, 1.1); g.add(s);
  const b = beam(best); b.position.set(0.6, 0, 0); g.add(b);
  G.scene.add(g);
  const c = { type: 'sack', pos: t.pos.clone().add(new THREE.Vector3(0.6, 0, 0)), items, arrows: t.inv.arrows, wood: t.inv.wood, opened: true, name: t.name, mesh: g, beam: b, best, age: 0, visited: new Set() };
  t.inv = { melee: null, bow: null, armor: null, helm: null, arrows: 0, wood: 0, bag: [] };
  G.containers.push(c);
  return c;
}

export function openContainer(opener, c) {
  if (c.opened) return;
  c.opened = true;
  const n = randi(2, 3) + (c.bias >= 1 ? 1 : 0);
  for (let i = 0; i < n; i++) c.items.push(rollItem(opener.luck || 0, c.bias));
  const best = c.items.reduce((m, it) => Math.max(m, it.tier | 0), 0);
  FX.glow(c.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), hexToArr(tint(best).color), 16 + best * 8);
  sfx('loot', c.pos, 1, best);
  c.best = best;
}
export function lootAll(c, container) {
  openContainer(c, container);
  const res = takeAll(c, container);
  container.visited.add(c.id);
  return res;
}
const hexToArr = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1]; };
export const isEmpty = c => c.opened && !c.items.length && !c.arrows && !c.wood;

export function nearestContainer(pos, maxD = 2.6, filter) {
  let best = null, bd = maxD;
  for (const c of G.containers) {
    if (c.dead || (filter && !filter(c))) continue;
    const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
    if (d < bd && Math.abs(c.pos.y - pos.y) < 3) { bd = d; best = c; }
  }
  return best;
}

export function updateContainers(dt, t) {
  for (const c of G.containers) {
    if (c.dead) continue;
    if (c.type === 'chest' && c.opened && c.lidT < 1) { c.lidT = Math.min(1, c.lidT + dt * 3); c.lid.rotation.x = -1.9 * c.lidT; }
    if (c.type === 'sack') {
      c.age += dt;
      if (c.beam) c.beam.material.opacity = 0.32 + Math.sin(t * 3) * 0.12;
      if (isEmpty(c)) c.emptyT = (c.emptyT || 0) + dt;
      if (c.emptyT > 3) { G.scene.remove(c.mesh); c.dead = true; }
      else if (!isEmpty(c) && c.beam) { const best = c.items.reduce((m, it) => Math.max(m, it.tier | 0), 0); if (best !== c.best) { c.best = best; c.beam.material.color.setHex(tint(best).glow); } }
    }
  }
}
export function clearContainers() { for (const c of G.containers) G.scene.remove(c.mesh); G.containers.length = 0; }
