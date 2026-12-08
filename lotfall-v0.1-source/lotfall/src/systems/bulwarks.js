// Bulwarks — LOTFALL's answer to building. Field fortifications from real medieval warfare:
// stakes break cavalry (Agincourt, 1415), the pavise shelters archers, palisades hold ground.
// They cost wood, place instantly, and burn.
import * as THREE from 'three';
import { G } from '../state.js';
import { mat, geo, mesh } from '../actors/materials.js';
import { FX } from './fx.js';
import { sfx } from '../core/audio.js';

export const BULWARKS = {
  stakes:   { key: 'stakes', name: 'Stake Row', cost: 6, hp: 160, w: 3.4, d: 1.0, h: 1.25, passFoot: true, desc: 'Breaks a cavalry charge. Horses that hit it at speed are wounded and stopped.' },
  pavise:   { key: 'pavise', name: 'Pavise', cost: 4, hp: 150, w: 1.4, d: 0.35, h: 1.8, desc: 'A tall planted shield. Stops arrows; hide and shoot.' },
  palisade: { key: 'palisade', name: 'Palisade', cost: 10, hp: 380, w: 4.0, d: 0.7, h: 2.9, desc: 'A log wall. Snaps to a grid like building blocks.' },
};
export const BULWARK_ORDER = ['stakes', 'pavise', 'palisade'];

function buildMesh(type, ghostMat) {
  const g = new THREE.Group();
  const wood = ghostMat || mat('#6b4c2e', { r: 0.9 }), dark = ghostMat || mat('#3e2a1a', { r: 0.9 });
  if (type === 'stakes') {
    for (let i = 0; i < 6; i++) {
      const x = -1.5 + i * 0.6, s = mesh(geo('stk', () => new THREE.CylinderGeometry(0.07, 0.09, 1.7, 6).translate(0, 0.85, 0)), wood, x, 0, 0);
      s.rotation.x = 0.75; g.add(s);
      const tip = mesh(geo('stkt', () => new THREE.ConeGeometry(0.075, 0.3, 6).translate(0, 1.85, 0)), dark, x, 0, 0); tip.rotation.x = 0.75; g.add(tip);
    }
    g.add(mesh(geo('stkb', () => new THREE.BoxGeometry(3.4, 0.12, 0.12)), dark, 0, 0.35, 0.15));
  } else if (type === 'pavise') {
    g.add(mesh(geo('pav', () => new THREE.BoxGeometry(1.3, 1.75, 0.1)), ghostMat || mat('#7a2a22', { r: 0.8 }), 0, 0.88, 0));
    g.add(mesh(geo('pavs', () => new THREE.BoxGeometry(0.3, 1.2, 0.12)), ghostMat || mat('#d8c9a0', { r: 0.8 }), 0, 0.95, 0.03));
    const prop = mesh(geo('pavp', () => new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5)), dark, 0, 0.75, -0.45); prop.rotation.x = 0.5; g.add(prop);
  } else {
    for (let i = 0; i < 8; i++) {
      const h = 2.6 + ((i * 7) % 3) * 0.12;
      g.add(mesh(geo('pal' + h, () => new THREE.CylinderGeometry(0.24, 0.26, h, 7).translate(0, h / 2, 0)), wood, -1.75 + i * 0.5, 0, 0));
      g.add(mesh(geo('palt', () => new THREE.ConeGeometry(0.24, 0.45, 7)), dark, -1.75 + i * 0.5, h + 0.22, 0));
    }
    g.add(mesh(geo('palb', () => new THREE.BoxGeometry(4.0, 0.16, 0.16)), dark, 0, 1.9, 0.27));
  }
  if (!ghostMat) g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

let ghost = null, ghostType = null;
const okMat = new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.38, depthWrite: false });
const badMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.38, depthWrite: false });

export function placementFor(c, type, camYaw) {
  const T = BULWARKS[type];
  let ry = camYaw, dist = 3.4;
  let x = c.pos.x + Math.sin(camYaw) * dist, z = c.pos.z + Math.cos(camYaw) * dist;
  if (type === 'palisade') { ry = Math.round(camYaw / (Math.PI / 4)) * (Math.PI / 4); x = Math.round(x); z = Math.round(z); }
  const y = G.world.heightAt(x, z);
  let ok = G.world.waterDepth(x, z) < 0.35 && G.world.normalAt(x, z).y > 0.8 && c.inv.wood >= T.cost;
  if (ok) for (const b of G.bulwarks) if (!b.dead && Math.hypot(b.x - x, b.z - z) < (T.w + b.hw * 2) * 0.42) { ok = false; break; }
  if (ok) { const p = { x, z }; if (G.world.collide(p, 0.3) && Math.hypot(p.x - x, p.z - z) > 0.01) ok = false; }
  return { x, y, z, ry, ok };
}
export function showGhost(type, pl) {
  if (ghostType !== type) { if (ghost) G.scene.remove(ghost); ghost = buildMesh(type, okMat); ghostType = type; G.scene.add(ghost); }
  ghost.position.set(pl.x, pl.y, pl.z); ghost.rotation.y = pl.ry;
  ghost.traverse(o => { if (o.isMesh) o.material = pl.ok ? okMat : badMat; });
  ghost.visible = true;
}
export function hideGhost() { if (ghost) ghost.visible = false; }

export function placeBulwark(owner, type, pl) {
  const T = BULWARKS[type];
  if (!pl.ok || owner.inv.wood < T.cost) return null;
  owner.inv.wood -= T.cost;
  const m = buildMesh(type); m.position.set(pl.x, pl.y, pl.z); m.rotation.y = pl.ry; G.scene.add(m);
  const b = { type, x: pl.x, y: pl.y, z: pl.z, ry: pl.ry, hw: T.w / 2, hd: T.d / 2, h: T.h, hp: T.hp, maxHp: T.hp, mesh: m, owner, dead: false, shake: 0 };
  b.box = { x: b.x, z: b.z, hw: b.hw, hd: b.hd, ry: b.ry, c: Math.cos(b.ry), s: Math.sin(b.ry), kind: type, passFoot: !!T.passFoot, ref: b };
  G.bulwarks.push(b); G.bulwarkBoxes.push(b.box);
  FX.dust(new THREE.Vector3(b.x, b.y, b.z), 10);
  sfx('build', b);
  return b;
}
export function damageBulwark(b, dmg, src) {
  if (!b || b.dead) return;
  b.hp -= dmg; b.shake = 0.25;
  sfx('wood', b, 0.8);
  if (b.hp <= 0) {
    b.dead = true; G.scene.remove(b.mesh);
    const i = G.bulwarkBoxes.indexOf(b.box); if (i >= 0) G.bulwarkBoxes.splice(i, 1);
    FX.splinters(new THREE.Vector3(b.x, b.y + 1, b.z), 26);
  }
}
// arrow test: is a point inside a bulwark's volume?
export function bulwarkAt(p) {
  for (const b of G.bulwarks) {
    if (b.dead || b.type === 'stakes') continue;
    const dx = p.x - b.x, dz = p.z - b.z;
    if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
    const lx = dx * b.box.c - dz * b.box.s, lz = dx * b.box.s + dz * b.box.c;
    if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd + 0.15 && p.y > b.y && p.y < b.y + b.h) return b;
  }
  return null;
}
export function updateBulwarks(dt) {
  for (const b of G.bulwarks) if (!b.dead && b.shake > 0) { b.shake -= dt; b.mesh.rotation.z = Math.sin(b.shake * 50) * 0.03; }
}
export function clearBulwarks() { for (const b of G.bulwarks) G.scene.remove(b.mesh); G.bulwarks.length = 0; G.bulwarkBoxes.length = 0; hideGhost(); }
