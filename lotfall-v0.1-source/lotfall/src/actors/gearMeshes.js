// Weapon models, built from the item so every tincture and Fated item looks different.
import * as THREE from 'three';
import { mat, geo, mesh, grp, taperBox } from './materials.js';
import { tint } from '../content/tinctures.js';

const steel = (tier) => tier >= 4 ? mat('#e2c46e', { r: 0.25, m: 1, e: tint(tier).glow, ei: tier === 5 ? 0.7 : 0.18 })
  : mat(['#c9cfd6', '#cfd6d2', '#c8d2e0', '#d2c9e0'][tier] || '#c9cfd6', { r: 0.28, m: 0.95, e: tier >= 2 ? tint(tier).glow : 0, ei: tier >= 2 ? 0.08 : 1 });
const wood = () => mat('#6b4a2c', { r: 0.8 });
const grip = () => mat('#2a1c14', { r: 0.9 });

// all melee models: grip at origin, blade toward +y
export function buildMelee(item) {
  const g = new THREE.Group();
  const T = item.tier | 0;
  switch (item.model || item.base) {
    case 'waster':
      g.add(mesh(geo('wb', () => taperBox(0.05, 0.78, 0.035, 0.5)), wood(), 0, 0.5, 0));
      g.add(mesh(geo('wg', () => new THREE.BoxGeometry(0.17, 0.035, 0.05)), wood(), 0, 0.1, 0));
      g.add(mesh(geo('wh', () => new THREE.CylinderGeometry(0.02, 0.022, 0.2, 6)), grip(), 0, 0, 0));
      break;
    case 'hatchet':
      g.add(mesh(geo('hh', () => new THREE.CylinderGeometry(0.018, 0.022, 0.62, 6)), wood(), 0, 0.22, 0));
      g.add(mesh(geo('hx', () => taperBox(0.16, 0.1, 0.025, 1.6)), steel(T), 0.06, 0.48, 0));
      break;
    case 'warhammer':
      g.add(mesh(geo('wmh', () => new THREE.CylinderGeometry(0.02, 0.022, 0.9, 6)), wood(), 0, 0.35, 0));
      g.add(mesh(geo('wmx', () => new THREE.BoxGeometry(0.2, 0.09, 0.09)), steel(T), 0.02, 0.78, 0));
      g.add(mesh(geo('wms', () => new THREE.ConeGeometry(0.035, 0.14, 4)), steel(T), -0.12, 0.78, 0).rotateZ(Math.PI / 2));
      break;
    default: {
      const long = item.base === 'longsword', fal = item.base === 'falchion', wheel = item.model === 'wheelblade';
      const L = long ? 1.0 : fal ? 0.72 : 0.8, W = fal ? 0.085 : 0.048;
      g.add(mesh(geo('bl' + item.base, () => taperBox(W, L, 0.012, fal ? 0.55 : 0.15)), steel(T), fal ? 0.01 : 0, 0.13 + L / 2, 0));
      g.add(mesh(geo('fu' + item.base, () => new THREE.BoxGeometry(W * 0.25, L * 0.8, 0.016)), mat('#8a9098', { r: 0.4, m: 0.9 }), 0, 0.13 + L * 0.42, 0));
      g.add(mesh(geo('gd', () => new THREE.BoxGeometry(0.2, 0.03, 0.04)), T >= 4 ? steel(T) : mat('#6a6258', { r: 0.4, m: 0.9 }), 0, 0.11, 0));
      g.add(mesh(geo('gp' + long, () => new THREE.CylinderGeometry(0.018, 0.02, long ? 0.26 : 0.16, 6)), grip(), 0, long ? -0.03 : 0.02, 0));
      g.add(mesh(geo('pm', () => new THREE.SphereGeometry(0.03, 8, 6)), T >= 4 ? steel(T) : mat('#6a6258', { r: 0.4, m: 0.9 }), 0, long ? -0.17 : -0.07, 0));
      if (wheel) {
        const ring = mesh(geo('wr', () => new THREE.TorusGeometry(0.07, 0.012, 6, 16)), mat('#ffcc55', { r: 0.2, m: 1, e: 0xff3322, ei: 0.9 }), 0, 0.17, 0);
        g.add(ring);
      }
    }
  }
  return g;
}

// bow: grip at origin, limbs vertical (+y up), belly toward +z
export function buildBow(item) {
  const g = new THREE.Group();
  const T = item.tier | 0, long = item.base === 'longbow', R = long ? 0.78 : item.base === 'shortbow' ? 0.5 : 0.6;
  const arc = Math.PI * 0.72;
  const limbs = new THREE.TorusGeometry(R, long ? 0.02 : 0.017, 5, 18, arc);
  limbs.rotateZ(-arc / 2).translate(-R, 0, 0).rotateY(-Math.PI / 2);
  const m = T >= 4 ? mat('#d8b45a', { r: 0.35, m: 0.6, e: tint(T).glow, ei: T === 5 ? 0.6 : 0.15 }) : mat(['#7a5532', '#6b5a3a', '#5a4a6a', '#5a3a5a'][T] || '#7a5532', { r: 0.6 });
  g.add(mesh(limbs, m));
  const tipZ = -R + R * Math.cos(arc / 2), tipY = R * Math.sin(arc / 2);
  const str = mesh(geo('str' + R, () => new THREE.CylinderGeometry(0.004, 0.004, tipY * 2, 3)), mat('#e8e0cc', { r: 0.8 }), 0, 0, tipZ, false);
  g.add(str);
  g.add(mesh(geo('bg', () => new THREE.CylinderGeometry(0.024, 0.024, 0.12, 6)), grip(), 0, 0, 0));
  g.userData.string = str;
  return g;
}

export function arrowGeometry() {
  return geo('arrow', () => {
    const shaft = new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4).rotateX(Math.PI / 2);
    return shaft;
  });
}
export function buildArrowMesh() {
  const g = new THREE.Group();
  g.add(mesh(arrowGeometry(), mat('#8a6a44', { r: 0.8 }), 0, 0, 0, false));
  const tip = mesh(geo('atip', () => new THREE.ConeGeometry(0.018, 0.07, 4).rotateX(Math.PI / 2)), mat('#9aa0a8', { r: 0.4, m: 0.9 }), 0, 0, 0.42, false);
  const fl = mesh(geo('afl', () => new THREE.BoxGeometry(0.06, 0.003, 0.12)), mat('#e8e2d6', { r: 0.9 }), 0, 0, -0.34, false);
  const fl2 = fl.clone(); fl2.rotation.z = Math.PI / 2;
  g.add(tip, fl, fl2);
  return g;
}
