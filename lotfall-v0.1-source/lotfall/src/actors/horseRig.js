// Horse body with walk / trot / gallop gaits. Faces +Z.
import * as THREE from 'three';
import { mat, geo, mesh, grp } from './materials.js';
import { tint } from '../content/tinctures.js';
import { clamp, lerp } from '../core/math.js';

export function buildHorse(coat, item) {
  const root = new THREE.Group();
  const P = { root };
  const body = mat(coat.body, { r: 0.55 }), mane = mat(coat.mane, { r: 0.9 }), legs = mat(coat.legs, { r: 0.6 }), hoof = mat('#1d1712', { r: 0.6 });
  P.body = grp(root, 0, 1.28, 0);
  const barrel = mesh(geo('hb', () => new THREE.CapsuleGeometry(0.42, 1.1, 6, 12)), body); barrel.rotation.x = Math.PI / 2; barrel.scale.set(0.86, 1, 1); P.body.add(barrel);
  const chest = mesh(geo('hc', () => new THREE.SphereGeometry(0.45, 12, 10)), body, 0, 0.04, 0.66); chest.scale.set(0.86, 1, 1); P.body.add(chest);
  const rump = mesh(geo('hr', () => new THREE.SphereGeometry(0.47, 12, 10)), body, 0, 0.03, -0.64); rump.scale.set(0.9, 1, 1); P.body.add(rump);
  P.neck = grp(P.body, 0, 0.24, 0.82); P.neck.rotation.x = 0.62;
  const nk = mesh(geo('hn', () => new THREE.CapsuleGeometry(0.19, 0.6, 4, 10)), body, 0, 0.36, 0); nk.scale.set(0.8, 1, 1.45); P.neck.add(nk);
  P.neck.add(mesh(geo('hm', () => new THREE.BoxGeometry(0.06, 0.82, 0.14)), mane, 0, 0.4, -0.22));
  P.head = grp(P.neck, 0, 0.76, 0.04); P.head.rotation.x = 1.55;
  P.head.add(mesh(geo('hh', () => new THREE.BoxGeometry(0.24, 0.56, 0.3)), body, 0, 0.24, 0));
  P.head.add(mesh(geo('hmz', () => new THREE.BoxGeometry(0.19, 0.24, 0.26)), body, 0, 0.55, -0.02));
  for (const s of [1, -1]) {
    const ear = mesh(geo('he', () => new THREE.ConeGeometry(0.04, 0.14, 5)), body, 0.07 * s, -0.04, -0.12); ear.rotation.x = -2.6; P.head.add(ear);
    P.head.add(mesh(geo('hey', () => new THREE.SphereGeometry(0.03, 6, 5)), mat('#0b0908', { r: 0.2 }), 0.12 * s, 0.14, -0.06, false));
  }
  P.tail = grp(P.body, 0, 0.2, -1.08); P.tail.rotation.x = 2.55;
  const tl = mesh(geo('ht', () => new THREE.ConeGeometry(0.11, 0.85, 7)), mane, 0, 0.42, 0); tl.rotation.x = Math.PI; P.tail.add(tl);
  P.legs = [];
  for (const [x, z, front] of [[0.21, 0.72, true], [-0.21, 0.72, true], [0.21, -0.68, false], [-0.21, -0.68, false]]) {
    const up = grp(P.body, x, -0.18, z);
    const th = mesh(geo(front ? 'hlu' : 'hlh', () => new THREE.CapsuleGeometry(front ? 0.1 : 0.13, 0.3, 4, 8)), body, 0, -0.24, 0); th.scale.z = front ? 1.1 : 1.35; up.add(th);
    const kn = grp(up, 0, -0.5, 0);
    kn.add(mesh(geo('hll', () => new THREE.CapsuleGeometry(0.055, 0.36, 4, 6)), legs, 0, -0.22, 0));
    kn.add(mesh(geo('hhf', () => new THREE.CylinderGeometry(0.07, 0.08, 0.08, 8)), hoof, 0, -0.47, 0.01));
    P.legs.push({ up, kn, front });
  }
  // tack
  const T = item ? item.tier | 0 : 0;
  P.body.add(mesh(geo('hsad', () => new THREE.BoxGeometry(0.5, 0.12, 0.62)), mat('#3a2616', { r: 0.7 }), 0, 0.44, -0.05));
  P.body.add(mesh(geo('hbl', () => new THREE.BoxGeometry(0.92, 0.04, 0.78)), mat(tint(T).color, { r: 0.9 }), 0, 0.39, -0.05));
  if (item && item.stats.barding) {
    const cloth = mat(T >= 4 ? '#1a1414' : '#5e1f1a', { r: 0.9, side: THREE.DoubleSide });
    const skirt = mesh(geo('hsk', () => new THREE.CylinderGeometry(0.55, 0.62, 0.52, 14, 1, true)), cloth, 0, -0.08, 0); skirt.scale.set(0.95, 1, 2.3); P.body.add(skirt);
    P.head.add(mesh(geo('hchf', () => new THREE.BoxGeometry(0.26, 0.5, 0.06)), mat(T >= 4 ? '#d4b46a' : '#a9afb7', { r: 0.25, m: 1 }), 0, 0.3, 0.16));
  }
  P.seat = new THREE.Vector3(0, 1.28 + 0.5, -0.05);
  return P;
}

// gait: 0 idle → 1 walk → 2 trot → 3 gallop, phase in cycles
export function animateHorse(P, s, dt) {
  const v = Math.abs(s.speed);
  const amp = v < 0.3 ? 0 : v < 4 ? 0.32 : v < 9 ? 0.45 : 0.72;
  const offs = v < 4 ? [0, 0.5, 0.75, 0.25] : v < 9 ? [0, 0.5, 0.5, 0] : [0, 0.12, 0.55, 0.65];
  const k = 1 - Math.exp(-10 * dt);
  P.legs.forEach((L, i) => {
    const ph = (s.phase + offs[i]) * Math.PI * 2;
    const swing = Math.sin(ph) * amp;
    const bend = Math.max(0, Math.sin(ph + 1.3)) * amp * 1.5;
    L.up.rotation.x = lerp(L.up.rotation.x, swing, k);
    L.kn.rotation.x = lerp(L.kn.rotation.x, L.front ? bend : -bend * 0.8, k);
  });
  const bob = Math.sin(s.phase * Math.PI * 4) * 0.045 * amp;
  P.body.position.y = 1.28 + bob;
  P.body.rotation.x = lerp(P.body.rotation.x, v > 9 ? Math.sin(s.phase * Math.PI * 2) * 0.06 : 0, k);
  const graze = s.graze || 0;
  P.neck.rotation.x = lerp(P.neck.rotation.x, 0.62 + Math.sin(s.phase * Math.PI * 2) * 0.12 * amp + graze * 1.1 - (v > 9 ? 0.15 : 0), k);
  P.tail.rotation.x = 2.55 - (v > 9 ? 0.5 : 0) + Math.sin(s.t * 2) * 0.05;
  P.tail.rotation.z = Math.sin(s.t * 1.3) * 0.15;
}
