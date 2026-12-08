// Vaelith, the Ember Wyrm: a chained neck and tail, membrane wings, a hinged jaw. Faces +Z.
import * as THREE from 'three';
import { mat, geo, mesh, grp, limb } from './materials.js';
import { lerp } from '../core/math.js';

function wingGeometry(side) {
  const pts = { R: [0, 0, 0], E: [3.0, 0.25, 0.5], W: [5.6, 0.35, 0.2], T1: [8.8, 0, -0.5], T2: [7.8, -0.05, -2.3], T3: [6.0, -0.05, -3.5], T4: [3.4, -0.05, -3.7], B: [0.3, 0, -2.7] };
  const tri = [['R', 'E', 'B'], ['E', 'T4', 'B'], ['E', 'W', 'T4'], ['W', 'T3', 'T4'], ['W', 'T2', 'T3'], ['W', 'T1', 'T2']];
  const pos = [];
  for (const t of tri) for (const k of t) { const p = pts[k]; pos.push(p[0] * side, p[1], p[2]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return { g, pts };
}

export function buildDragon() {
  const root = new THREE.Group();
  const P = { root };
  const scale = mat('#211819', { r: 0.48, m: 0.3 }), belly = mat('#6e2c12', { r: 0.6, e: 0x4a1000, ei: 0.5 });
  const memb = new THREE.MeshStandardMaterial({ color: '#4d1410', roughness: 0.72, side: THREE.DoubleSide, emissive: 0x220400 });
  const horn = mat('#d8c9ac', { r: 0.5 }), eye = mat('#ffcc33', { e: 0xffaa00, ei: 2.5 }), bone = mat('#2a1c1a', { r: 0.5, m: 0.2 });
  P.body = grp(root, 0, 2.6, 0);
  const torso = mesh(geo('dt', () => new THREE.CapsuleGeometry(0.95, 2.6, 6, 14)), scale); torso.rotation.x = Math.PI / 2; torso.scale.set(1, 0.92, 1); P.body.add(torso);
  const bel = mesh(geo('dbl', () => new THREE.CapsuleGeometry(0.72, 2.4, 6, 12)), belly, 0, -0.32, 0.1); bel.rotation.x = Math.PI / 2; P.body.add(bel);
  P.body.add(mesh(geo('dch', () => new THREE.SphereGeometry(1.05, 14, 12)), scale, 0, 0.1, 1.5));
  P.body.add(mesh(geo('dhp', () => new THREE.SphereGeometry(0.92, 14, 12)), scale, 0, 0.05, -1.5));
  for (let i = 0; i < 7; i++) P.body.add(mesh(geo('dsp', () => new THREE.ConeGeometry(0.12, 0.45, 5)), horn, 0, 1.05, 1.6 - i * 0.55));
  // neck chain
  P.neck = []; let parent = P.body, at = [0, 0.55, 2.25];
  for (let i = 0; i < 6; i++) {
    const g = grp(parent, ...at); g.rotation.x = i === 0 ? -0.55 : 0.1;
    const seg = mesh(geo('dn' + i, () => new THREE.SphereGeometry(0.62 - i * 0.045, 10, 8)), scale, 0, 0, 0.34); seg.scale.z = 1.45; g.add(seg);
    g.add(mesh(geo('dsp', () => new THREE.ConeGeometry(0.12, 0.45, 5)), horn, 0, 0.55 - i * 0.04, 0.3));
    P.neck.push(g); parent = g; at = [0, 0, 0.66];
  }
  P.head = grp(parent, 0, 0, 0.7);
  P.head.add(mesh(geo('dsk', () => new THREE.BoxGeometry(0.78, 0.6, 1.0)), scale, 0, 0, 0.3));
  P.head.add(mesh(geo('dsn', () => new THREE.BoxGeometry(0.56, 0.36, 0.85)), scale, 0, -0.04, 1.0));
  P.jaw = grp(P.head, 0, -0.26, 0.2);
  P.jaw.add(mesh(geo('djw', () => new THREE.BoxGeometry(0.5, 0.14, 1.25)), belly, 0, -0.04, 0.6));
  for (const s of [1, -1]) {
    const h = mesh(geo('dhn', () => new THREE.ConeGeometry(0.1, 1.0, 6)), horn, 0.26 * s, 0.3, -0.15); h.rotation.x = -2.25; h.rotation.z = -0.25 * s; P.head.add(h);
    P.head.add(mesh(geo('dey', () => new THREE.SphereGeometry(0.07, 8, 6)), eye, 0.31 * s, 0.13, 0.6, false));
  }
  P.mouth = grp(P.head, 0, -0.15, 1.5);
  // tail chain
  P.tail = []; parent = P.body; at = [0, 0.2, -2.3];
  for (let i = 0; i < 10; i++) {
    const g = grp(parent, ...at); g.rotation.x = i === 0 ? 0.22 : 0.02;
    const seg = mesh(geo('dtl' + i, () => new THREE.SphereGeometry(Math.max(0.12, 0.62 - i * 0.055), 9, 7)), scale, 0, 0, -0.38); seg.scale.z = 1.6; g.add(seg);
    P.tail.push(g); parent = g; at = [0, 0, -0.72];
  }
  const spade = mesh(geo('dspd', () => new THREE.ConeGeometry(0.42, 0.9, 4)), bone, 0, 0, -0.7); spade.rotation.x = -Math.PI / 2; spade.scale.y = 1; spade.scale.x = 0.3; parent.add(spade);
  // legs
  P.legs = [];
  for (const [x, z] of [[0.85, 1.3], [-0.85, 1.3], [0.8, -1.3], [-0.8, -1.3]]) {
    const up = grp(P.body, x, -0.45, z);
    up.add(mesh(geo('dlu', () => new THREE.CapsuleGeometry(0.3, 0.7, 4, 8)), scale, 0, -0.5, 0));
    const kn = grp(up, 0, -1.05, 0);
    kn.add(mesh(geo('dll', () => new THREE.CapsuleGeometry(0.2, 0.6, 4, 8)), scale, 0, -0.4, 0.1));
    kn.add(mesh(geo('dcl', () => new THREE.BoxGeometry(0.42, 0.14, 0.5)), bone, 0, -0.88, 0.22));
    P.legs.push({ up, kn });
  }
  // wings
  P.wings = [];
  for (const side of [1, -1]) {
    const w = grp(P.body, 0.75 * side, 0.75, 0.75);
    const { g, pts } = wingGeometry(side);
    const m = new THREE.Mesh(g, memb); m.castShadow = true; w.add(m);
    const V = k => new THREE.Vector3(pts[k][0] * side, pts[k][1], pts[k][2]);
    for (const [a, b, r] of [['R', 'E', 0.16], ['E', 'W', 0.12], ['W', 'T1', 0.06], ['W', 'T2', 0.05], ['W', 'T3', 0.05], ['E', 'T4', 0.05]]) { const l = limb(V(a), V(b), r, bone); l.castShadow = true; w.add(l); }
    P.wings.push({ g: w, side });
  }
  // saddle for the rider
  P.body.add(mesh(geo('dsad', () => new THREE.BoxGeometry(0.8, 0.2, 1.0)), mat('#3a2616', { r: 0.7 }), 0, 1.0, 1.2));
  P.seat = new THREE.Vector3(0, 2.6 + 1.1, 1.2);
  return P;
}

// s: { flap (0..1 effort), landed, t, breath, pitch, bank, speed }
export function animateDragon(P, s, dt) {
  const k = 1 - Math.exp(-6 * dt);
  const freq = s.landed ? 0 : 2.2 + s.flap * 2.5;
  s.wingPhase = (s.wingPhase || 0) + freq * dt;
  const flap = s.landed ? 0 : Math.sin(s.wingPhase * Math.PI * 2) * (0.25 + 0.55 * s.flap) + 0.1;
  for (const w of P.wings) {
    const fold = s.landed ? 1 : 0;
    w.g.rotation.z = lerp(w.g.rotation.z, w.side * (fold ? 1.2 : flap), s.landed ? k : 0.6);
    w.g.rotation.y = lerp(w.g.rotation.y, w.side * fold * 1.45, k);
    const sc = lerp(w.g.scale.x, fold ? 0.42 : 1, k); w.g.scale.set(sc, 1, lerp(w.g.scale.z, fold ? 0.6 : 1, k));
  }
  P.body.position.y = 2.6 + (s.landed ? 0 : -flap * 0.25);
  P.body.rotation.x = lerp(P.body.rotation.x, s.landed ? 0 : -s.pitch * 0.7, k);
  P.body.rotation.z = lerp(P.body.rotation.z, s.landed ? 0 : s.bank, k);
  P.neck.forEach((g, i) => { g.rotation.y = Math.sin(s.t * 0.9 - i * 0.4) * 0.05; g.rotation.x = (i === 0 ? -0.55 : 0.1) + (s.landed ? 0.04 : -0.02) + (s.breath ? -0.03 : 0); });
  P.tail.forEach((g, i) => { g.rotation.y = Math.sin(s.t * 1.6 - i * 0.5) * 0.09; g.rotation.x = (i === 0 ? (s.landed ? 0.35 : 0.1) : 0.02 + (s.landed ? 0.02 : 0)); });
  P.jaw.rotation.x = lerp(P.jaw.rotation.x, s.breath ? 0.55 : 0.03, 1 - Math.exp(-14 * dt));
  for (const L of P.legs) { L.up.rotation.x = lerp(L.up.rotation.x, s.landed ? 0 : 0.9, k); L.kn.rotation.x = lerp(L.kn.rotation.x, s.landed ? 0 : -0.8, k); }
}
