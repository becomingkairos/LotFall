// Contender body: a jointed figure built from primitives, animated procedurally.
// Faces +Z. Left side is +X. Joint rotations are blended toward a target pose every frame.
import * as THREE from 'three';
import { mat, geo, mesh, grp } from './materials.js';
import { buildMelee, buildBow, buildArrowMesh } from './gearMeshes.js';
import { lerp, clamp, ease } from '../core/math.js';

export function buildHuman(look) {
  const root = new THREE.Group();
  const P = { root, look, pose: {}, meleeMesh: null, bowMesh: null };
  const skin = mat(look.skin, { r: 0.65 });
  const cloth = mat(look.cloth, { r: 0.92 }), cloth2 = mat(look.cloth2, { r: 0.92 }), leather = mat('#3a2a1c', { r: 0.82 });
  P.hips = grp(root, 0, 1.0, 0);
  P.pelvis = mesh(geo('pelvis', () => new THREE.BoxGeometry(0.34, 0.2, 0.22)), cloth2); P.hips.add(P.pelvis);
  P.spine = grp(P.hips, 0, 0.08, 0);
  P.torso = mesh(geo('torso', () => new THREE.CapsuleGeometry(0.17, 0.3, 4, 10)), cloth, 0, 0.28, 0); P.torso.scale.set(1.25, 1, 0.78); P.spine.add(P.torso);
  P.skirt = mesh(geo('skirt', () => new THREE.CylinderGeometry(0.2, 0.26, 0.3, 10, 1, true)), cloth, 0, -0.08, 0); P.skirt.scale.set(1, 1, 0.8); P.hips.add(P.skirt);
  P.belt = mesh(geo('belt', () => new THREE.CylinderGeometry(0.205, 0.205, 0.06, 10)), leather, 0, 0.05, 0); P.belt.scale.set(1.05, 1, 0.76); P.spine.add(P.belt);
  P.tabard = mesh(geo('tabard', () => new THREE.BoxGeometry(0.3, 0.62, 0.02)), cloth2, 0, 0.18, 0.15); P.tabard.visible = false; P.spine.add(P.tabard);
  P.head = grp(P.spine, 0, 0.62, 0);
  P.head.add(mesh(geo('neck', () => new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8)), skin, 0, -0.04, 0));
  P.skull = mesh(geo('skull', () => new THREE.SphereGeometry(0.125, 14, 12)), skin, 0, 0.1, 0); P.skull.scale.set(0.95, 1.1, 1); P.head.add(P.skull);
  P.hair = mesh(geo('hair', () => new THREE.SphereGeometry(0.133, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), mat(look.hair, { r: 0.95 }), 0, 0.12, -0.012); P.head.add(P.hair);
  if (look.beard) { const b = mesh(geo('beard', () => new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.5)), mat(look.hair, { r: 0.95 }), 0, 0.06, 0.03); b.scale.set(1, 1.1, 0.9); P.head.add(b); }
  P.head.add(mesh(geo('nose', () => new THREE.BoxGeometry(0.03, 0.05, 0.04)), skin, 0, 0.08, 0.12));
  for (const sx of [1, -1]) P.head.add(mesh(geo('eye', () => new THREE.SphereGeometry(0.014, 6, 4)), mat('#141010'), 0.045 * sx, 0.12, 0.112, false));
  P.helm = grp(P.head, 0, 0.1, 0);
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    const sh = grp(P.spine, 0.235 * sx, 0.5, 0);
    const up = mesh(geo('uarm', () => new THREE.CapsuleGeometry(0.058, 0.2, 4, 8)), cloth, 0, -0.15, 0); sh.add(up);
    const pad = mesh(geo('pad', () => new THREE.SphereGeometry(0.085, 8, 6)), cloth, 0.01 * sx, -0.02, 0); pad.visible = false; sh.add(pad);
    const el = grp(sh, 0, -0.3, 0);
    const fo = mesh(geo('farm', () => new THREE.CapsuleGeometry(0.05, 0.2, 4, 8)), cloth, 0, -0.13, 0); el.add(fo);
    const ha = grp(el, 0, -0.28, 0);
    ha.add(mesh(geo('hand', () => new THREE.SphereGeometry(0.052, 8, 6)), leather));
    const hp = grp(P.hips, 0.1 * sx, -0.06, 0);
    const th = mesh(geo('thigh', () => new THREE.CapsuleGeometry(0.078, 0.28, 4, 8)), cloth2, 0, -0.21, 0); hp.add(th);
    const kn = grp(hp, 0, -0.44, 0);
    const shn = mesh(geo('shin', () => new THREE.CapsuleGeometry(0.062, 0.3, 4, 8)), leather, 0, -0.2, 0); kn.add(shn);
    kn.add(mesh(geo('foot', () => new THREE.BoxGeometry(0.1, 0.07, 0.24)), leather, 0, -0.43, 0.05));
    Object.assign(P, { ['sh' + s]: sh, ['up' + s]: up, ['pad' + s]: pad, ['el' + s]: el, ['fo' + s]: fo, ['ha' + s]: ha, ['hp' + s]: hp, ['th' + s]: th, ['kn' + s]: kn, ['shn' + s]: shn });
  }
  P.weaponMount = grp(P.haR, 0, -0.02, 0.0); P.weaponMount.rotation.x = Math.PI / 2;
  P.bowMount = grp(P.haL, 0, -0.02, 0); P.bowMount.rotation.x = Math.PI / 2;
  P.nock = buildArrowMesh(); P.nock.visible = false; P.haR.add(P.nock); P.nock.position.set(0, -0.02, 0.32);
  return P;
}

const LOOKS = {
  none: l => [mat(l.cloth, { r: 0.92 }), mat(l.cloth, { r: 0.92 }), mat(l.cloth2, { r: 0.92 })],
  gambeson: () => [mat('#b39d76', { r: 0.97 }), mat('#a8936e', { r: 0.97 }), null],
  leather: () => [mat('#6b4a2e', { r: 0.68 }), mat('#5a3e26', { r: 0.7 }), mat('#3e2c1e', { r: 0.75 })],
  mail: () => [mat('#8f959c', { r: 0.42, m: 0.85 }), mat('#8f959c', { r: 0.42, m: 0.85 }), mat('#7d838a', { r: 0.45, m: 0.8 })],
  brigandine: () => [mat('#5c2424', { r: 0.6 }), mat('#8f959c', { r: 0.42, m: 0.85 }), mat('#3e2c1e', { r: 0.75 })],
  plate: () => [mat('#c3c9d1', { r: 0.24, m: 1 }), mat('#c3c9d1', { r: 0.24, m: 1 }), mat('#b4bac2', { r: 0.26, m: 1 })],
  mantle: () => [mat('#2a0d0d', { r: 0.5, m: 0.4, e: 0x6a0a00, ei: 0.35 }), mat('#3a3a40', { r: 0.3, m: 1 }), mat('#3a3a40', { r: 0.3, m: 1 })],
};
const GOLD = () => mat('#d4b46a', { r: 0.28, m: 1 });

export function setOutfit(P, armor, helm) {
  const l = P.look;
  const key = armor ? (armor.look || 'gambeson') : 'none';
  let [t, a, g] = (LOOKS[key] || LOOKS.none)(l);
  if (armor && armor.tier === 4 && (key === 'plate' || key === 'mail')) { t = GOLD(); }
  const base = LOOKS.none(l);
  P.torso.material = t; P.skirt.material = key === 'plate' || key === 'mail' ? (g || base[2]) : t;
  for (const s of ['L', 'R']) {
    P['up' + s].material = a; P['fo' + s].material = a;
    P['th' + s].material = g || base[2];
    P['pad' + s].visible = key === 'plate' || key === 'brigandine' || key === 'mantle'; P['pad' + s].material = key === 'brigandine' ? mat('#8f959c', { r: 0.4, m: 0.85 }) : a;
    P['shn' + s].material = key === 'plate' || key === 'mantle' ? a : mat('#3a2a1c', { r: 0.82 });
  }
  P.tabard.visible = !!l.tabard && key !== 'none';
  // helmet
  P.helm.clear();
  P.hair.visible = true;
  if (helm) {
    const metal = helm.tier >= 4 ? GOLD() : mat('#9aa1a9', { r: 0.3, m: 0.95 });
    switch (helm.look) {
      case 'hood': {
        const h = mesh(geo('hood', () => new THREE.SphereGeometry(0.155, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)), mat(l.cloth2, { r: 0.95 }), 0, 0.0, -0.01); h.scale.set(1, 1.1, 1.08);
        P.helm.add(h); P.helm.add(mesh(geo('cowl', () => new THREE.CylinderGeometry(0.15, 0.22, 0.14, 10, 1, true)), mat(l.cloth2, { r: 0.95 }), 0, -0.16, -0.01)); P.hair.visible = false; break;
      }
      case 'kettle':
        P.helm.add(mesh(geo('kdome', () => new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), metal, 0, 0.03, 0));
        P.helm.add(mesh(geo('kbrim', () => new THREE.CylinderGeometry(0.24, 0.26, 0.02, 16)), metal, 0, 0.03, 0)); break;
      case 'bascinet':
        P.helm.add(mesh(geo('bdome', () => new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6)), metal, 0, 0.0, 0));
        P.helm.add(mesh(geo('bpt', () => new THREE.ConeGeometry(0.1, 0.16, 10)), metal, 0, 0.17, -0.02));
        P.helm.add(mesh(geo('bav', () => new THREE.CylinderGeometry(0.16, 0.23, 0.18, 12, 1, true)), mat('#8f959c', { r: 0.42, m: 0.85 }), 0, -0.15, 0)); P.hair.visible = false; break;
      case 'greathelm': case 'crown': {
        P.helm.add(mesh(geo('gh', () => new THREE.CylinderGeometry(0.155, 0.16, 0.32, 14)), metal, 0, 0.0, 0));
        P.helm.add(mesh(geo('ghs', () => new THREE.BoxGeometry(0.2, 0.025, 0.04)), mat('#0a0a0a'), 0, 0.03, 0.15, false));
        if (helm.look === 'crown') for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; P.helm.add(mesh(geo('cp', () => new THREE.ConeGeometry(0.025, 0.09, 4)), mat('#ffcc44', { r: 0.2, m: 1, e: 0xff5522, ei: 0.6 }), Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14)); }
        P.hair.visible = false; break;
      }
    }
  }
}

export function setWeapons(P, melee, bow) {
  if (P.meleeMesh) P.weaponMount.remove(P.meleeMesh);
  if (P.bowMesh) P.bowMount.remove(P.bowMesh);
  P.meleeMesh = melee ? buildMelee(melee) : null;
  P.bowMesh = bow ? buildBow(bow) : null;
  if (P.meleeMesh) P.weaponMount.add(P.meleeMesh);
  if (P.bowMesh) P.bowMount.add(P.bowMesh);
}

// ---------- pose blending ----------
const J = ['hipsY', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'shLX', 'shLY', 'shLZ', 'elL', 'shRX', 'shRY', 'shRZ', 'elR', 'haRX', 'haRZ', 'hpLX', 'hpLZ', 'knL', 'hpRX', 'hpRZ', 'knR'];
const GUARD = { shRX: -0.7, shRZ: 0.12, elR: -1.15, haRX: 0.25 };
const SLASH = [
  { wind: { spY: 0.6, shRX: -1.35, shRZ: -1.05, elR: -0.55, haRX: -0.2 }, hit: { spY: -0.65, shRX: -1.45, shRZ: 0.55, elR: -0.15, haRX: 0.1 } },
  { wind: { spY: -0.55, shRX: -1.35, shRZ: 0.6, elR: -1.25, haRX: 0.2 }, hit: { spY: 0.55, shRX: -1.35, shRZ: -0.95, elR: -0.25, haRX: -0.1 } },
];
const HEAVY = { wind: { spX: -0.25, shRX: -2.85, shRZ: -0.15, elR: -0.55, haRX: 0.3 }, hit: { spX: 0.42, shRX: -0.45, shRZ: 0.1, elR: -0.1, haRX: 0.1 } };
const BLOCK = { spY: 0.18, shRX: -1.3, shRZ: 0.8, elR: -1.3, haRX: 0.2, haRZ: 1.35, shLX: -1.0, shLZ: -0.2, elL: -1.2 };

function mix(dst, src, w) { for (const k in src) dst[k] = lerp(dst[k] || 0, src[k], w); }

export function animateHuman(P, s, dt) {
  const T = {}; for (const k of J) T[k] = 0;
  const a = clamp(s.speed / 4.5, 0, 1.3) * 0.55;
  if (s.mounted) {
    Object.assign(T, { hpLX: -1.25, hpLZ: 0.42, knL: 1.45, hpRX: -1.25, hpRZ: -0.42, knR: 1.45, spX: 0.05 + Math.sin(s.phase * 2) * 0.03 });
  } else if (s.swim) {
    const p = s.t * 3;
    Object.assign(T, { spX: 0.9, shLX: -2.4 + Math.sin(p) * 0.9, shRX: -2.4 - Math.sin(p) * 0.9, hpLX: Math.sin(p) * 0.4, hpRX: -Math.sin(p) * 0.4, hdX: -0.8 });
  } else if (s.airborne) {
    Object.assign(T, { shLZ: 1.2, shRZ: -1.2, hpLX: -0.3, hpRX: 0.2, knL: 0.5, knR: 0.3, spX: 0.2 });
  } else {
    const p = s.phase;
    T.hpLX = Math.sin(p) * a; T.hpRX = -Math.sin(p) * a;
    T.knL = Math.max(0, -Math.sin(p + 0.6)) * a * 1.7 + 0.04; T.knR = Math.max(0, Math.sin(p + 0.6)) * a * 1.7 + 0.04;
    T.shLX = -Math.sin(p) * a * 0.85; T.shRX = Math.sin(p) * a * 0.85;
    T.spX = 0.13 * clamp(s.speed / 7, 0, 1) + Math.sin(s.t * 1.6) * 0.015;
    T.hipsY = Math.abs(Math.cos(p)) * 0.07 * a - 0.02;
  }
  T.shLZ = (T.shLZ || 0) + 0.08; T.shRZ = (T.shRZ || 0) - 0.08;
  // upper body: weapon stance and actions
  const act = s.action;
  if (s.weapon === 'melee' && !s.swim) mix(T, GUARD, 1);
  if (s.weapon === 'bow' && !s.swim) mix(T, { shLX: -0.55, elL: -0.35 }, 1);
  if (act === 'attack') {
    const K = s.heavy ? HEAVY : SLASH[s.variant | 0];
    const k = s.k;
    if (k < 0.38) { mix(T, K.wind, ease.outCubic(k / 0.38)); }
    else if (k < 0.62) { mix(T, K.wind, 1); mix(T, K.hit, ease.inOut((k - 0.38) / 0.24)); }
    else { mix(T, K.hit, 1); mix(T, GUARD, ease.inOut((k - 0.62) / 0.38)); }
    if (s.mounted && s.side) T.spY += s.side * 0.4;
  } else if (act === 'block') {
    mix(T, BLOCK, 1);
  } else if (act === 'draw') {
    const d = s.draw, ap = s.aimPitch || 0;
    mix(T, { spY: 0.35, hdY: -0.35, shLX: -1.55 - ap, shLZ: -0.05, elL: 0, shRX: -1.5 - ap, shRZ: 0.3, elR: -0.35 - 1.9 * d, haRX: 0 }, 1);
  } else if (act === 'stagger') {
    mix(T, { spX: -0.45, shLZ: 0.9, shRZ: -0.9, elL: -0.4, elR: -0.4 }, 1);
  } else if (act === 'dodge') {
    mix(T, { spX: 0.55, knL: 0.9, knR: 0.9, hpLX: -0.5, hpRX: -0.5, hipsY: -0.18 }, 1);
  } else if (act === 'eat') {
    mix(T, { shRX: -1.9, elR: -2.0 }, 1);
  } else if (act === 'chop') {
    mix(T, HEAVY.hit, 1);
  }
  if (s.flinch > 0) T.spX -= s.flinch * 1.2;
  T.spY += s.twist || 0;
  T.hdX += -(s.aimPitch || 0) * 0.4;

  // blend
  const k = act === 'attack' ? 28 : 14;
  const f = 1 - Math.exp(-k * dt);
  const Po = P.pose;
  for (const j of J) Po[j] = lerp(Po[j] ?? T[j], T[j], f);
  P.hips.position.y = 1.0 + Po.hipsY;
  P.spine.rotation.set(Po.spX, Po.spY, Po.spZ);
  P.head.rotation.set(Po.hdX, Po.hdY, 0);
  P.shL.rotation.set(Po.shLX, Po.shLY, Po.shLZ); P.elL.rotation.x = Po.elL;
  P.shR.rotation.set(Po.shRX, Po.shRY, Po.shRZ); P.elR.rotation.x = Po.elR;
  P.haR.rotation.set(Po.haRX, 0, Po.haRZ);
  P.hpL.rotation.set(Po.hpLX, 0, Po.hpLZ); P.knL.rotation.x = Po.knL;
  P.hpR.rotation.set(Po.hpRX, 0, Po.hpRZ); P.knR.rotation.x = Po.knR;
  if (P.meleeMesh) P.meleeMesh.visible = s.weapon === 'melee';
  if (P.bowMesh) P.bowMesh.visible = s.weapon === 'bow';
  P.nock.visible = act === 'draw';
}
