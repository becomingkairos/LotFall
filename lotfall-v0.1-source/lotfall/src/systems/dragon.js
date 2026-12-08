// Vaelith. Wild: circles the vale, strafes fights with fire, rests in Ember Hollow.
// Bonded (Dragonmarked omen or a Wyrm Egg in your bag): land beside her and ride.
import * as THREE from 'three';
import { G } from '../state.js';
import { buildDragon, animateDragon } from '../actors/dragonRig.js';
import { damage, addXp } from './contenders.js';
import { damageHorse } from './horses.js';
import { damageBulwark } from './bulwarks.js';
import { FX } from './fx.js';
import { sfx, setAmbience } from '../core/audio.js';
import { angleDiff, clamp, damp, yawTo, lerp } from '../core/math.js';
import { makeFated, makeEgg, makeMelee, makeArmor } from './loot.js';
import { LORE } from '../content/lore.js';

export function spawnDragon(x, z, { wild = true, landed = false, alt = 80 } = {}) {
  const rig = buildDragon();
  const gy = G.world.heightAt(x, z);
  const d = {
    pos: new THREE.Vector3(x, landed ? gy : gy + alt, z), yaw: Math.random() * 6.28, pitch: 0, speed: landed ? 0 : 24, vy: 0,
    hp: 1600, maxHp: 1600, alive: true, landed, rider: null, wild, state: landed ? 'rest' : 'circle', stateT: landed ? 25 : 16,
    rig, anim: { t: 0, flap: 0.4, breath: false, pitch: 0, bank: 0, landed }, fire: 100, breathing: false, target: null, passes: 0,
    orbit: Math.random() * 6.28, seatWorld: new THREE.Vector3(), deadT: 0, lastAttacker: null, fireTick: 0, cycles: 0,
  };
  rig.root.position.copy(d.pos);
  G.scene.add(rig.root);
  G.dragons.push(d);
  return d;
}
export const canBond = c => c.stats.dragonBond || c.inv.bag.some(b => b.key === 'egg');

export function dragonMount(c, d) {
  if (!d.alive || d.rider) return;
  d.rider = c; c.dragon = d; d.wild = false; d.owner = c;
  if (!d.bondedOnce) { d.bondedOnce = true; G.ui?.banner(`${LORE.dragon.toUpperCase()} ACCEPTS YOU`, 'Space to rise · Shift to surge · Attack to breathe fire · C to descend · E to land'); sfx('roar', d.pos, 0.7); }
}
export function dragonDismount(c, fall = false) {
  const d = c.dragon; if (!d) return;
  d.rider = null; c.dragon = null;
  const gy = G.world.heightAt(d.pos.x, d.pos.z);
  if (!d.landed && d.pos.y - gy > 4) {
    c.pos.set(d.pos.x, d.pos.y, d.pos.z); c.airborne = true; c.vel.set(0, 0, 0);
    if (d.alive && !fall) { d.landed = false; d.state = 'idleAir'; }
  } else {
    const rx = -Math.cos(d.yaw), rz = Math.sin(d.yaw);
    c.pos.set(d.pos.x - rx * 3.2, 0, d.pos.z - rz * 3.2); G.world.collide(c.pos, 0.4);
    c.pos.y = G.world.heightAt(c.pos.x, c.pos.z);
  }
  if (fall && c.alive) c.action = { type: 'stagger', t: 0, dur: 1.0 };
}
export function damageDragon(d, dmg, src) {
  if (!d.alive) return;
  const red = 30 / 90;
  const v = Math.max(1, dmg * (1 - red));
  d.hp -= v;
  if (src) d.lastAttacker = src;
  if (src?.isPlayer || d.rider?.isPlayer) G.ui?.float(new THREE.Vector3(d.pos.x, d.pos.y + 4, d.pos.z), Math.round(v), '#ffb070');
  if (d.rider && Math.random() < 0.2) damage(d.rider, dmg * 0.25, src, { type: 'arrow' });
  if (d.hp <= 0) killDragon(d, src);
}
function killDragon(d, src) {
  d.alive = false; d.deadT = 0; d.breathing = false;
  sfx('roar', d.pos, 1.3);
  const r = d.rider; if (r) dragonDismount(r, true);
  G.ui?.banner(`${LORE.dragon.toUpperCase()} HAS FALLEN`, src?.isPlayer ? 'Her hoard is yours. The Wheel remembers.' : `Slain by ${src?.name || 'the vale'}`);
  if (src) addXp(src, 1500);
  d.dropHoard = true;
}

const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
function breathe(d, dir, dt) {
  const m = d.rig.mouth.getWorldPosition(tmp.set(0, 0, 0)).clone();
  FX.fire(m, dir, G.mobile ? 4 : 7, 26, { x: Math.sin(d.yaw) * Math.cos(d.pitch) * d.speed, y: Math.sin(d.pitch) * d.speed + d.vy, z: Math.cos(d.yaw) * Math.cos(d.pitch) * d.speed });
  d.fireTick -= dt;
  if (d.fireTick > 0) return;
  d.fireTick = 0.2;
  const R = 24, cosA = Math.cos(0.36), src = d.rider || null;
  const hits = p => { tmp.copy(p).sub(m); const L = tmp.length(); return L < R && tmp.dot(dir) / (L || 1) > cosA; };
  for (const t of G.contenders) {
    if (!t.alive || t === d.rider || t.dragon === d) continue;
    if (d.wild && t.stats.dragonBond) continue;
    const p = new THREE.Vector3(t.pos.x, t.pos.y + 1, t.pos.z);
    if (hits(p)) { damage(t, 55 * 0.2, src, { type: 'fire' }); FX.embers(p, 3); }
  }
  for (const h of G.horses) if (h.alive && h !== d.rider?.mount && hits(new THREE.Vector3(h.pos.x, h.pos.y + 1.2, h.pos.z))) damageHorse(h, 50 * 0.2, src);
  for (const b of G.bulwarks) if (!b.dead && hits(new THREE.Vector3(b.x, b.y + 1, b.z))) { damageBulwark(b, 90 * 0.2, src); FX.embers(new THREE.Vector3(b.x, b.y + 1, b.z), 4); }
}

export function updateDragons(dt) {
  let fireNear = 0;
  for (const d of G.dragons) {
    d.anim.t += dt;
    const gy = G.world.heightAt(d.pos.x, d.pos.z);
    if (!d.alive) {
      d.deadT += dt;
      if (d.pos.y > gy) { d.vy -= 20 * dt; d.pos.y = Math.max(gy, d.pos.y + d.vy * dt); d.pos.x += Math.sin(d.yaw) * d.speed * dt; d.pos.z += Math.cos(d.yaw) * d.speed * dt; d.speed *= 0.98; }
      else if (d.dropHoard) { d.dropHoard = false; G.hooks.onHoard?.(d); FX.dust(d.pos, 40); sfx('land', d.pos, 1.5); }
      d.anim.landed = true; animateDragon(d.rig, d.anim, dt);
      d.rig.root.position.copy(d.pos); d.rig.root.rotation.set(0, d.yaw, Math.min(1.2, d.deadT));
      continue;
    }
    d.breathing = false;
    if (d.rider) controlRidden(d, dt, gy); else if (d.wild) wildBrain(d, dt, gy); else tameIdle(d, dt, gy);
    if (d.breathing) { fireNear = Math.max(fireNear, 1 / (1 + (d.pos.distanceTo(G.camera.position) / 30) ** 2)); }
    d.fire = d.breathing ? Math.max(0, d.fire - 28 * dt) : Math.min(100, d.fire + 16 * dt);
    d.anim.breath = d.breathing; d.anim.landed = d.landed; d.anim.pitch = d.pitch;
    animateDragon(d.rig, d.anim, dt);
    d.rig.root.position.copy(d.pos);
    d.rig.root.rotation.set(0, d.yaw, 0);
    d.rig.root.updateMatrixWorld();
    d.rig.body.localToWorld(d.seatWorld.set(0, 1.1, 1.2));
    if (d.rider) { d.rider.pos.copy(d.pos); d.rider.vel.set(Math.sin(d.yaw) * d.speed, 0, Math.cos(d.yaw) * d.speed); }
    if (!d.landed && Math.random() < 0.02 && d.anim.flap > 0.5) sfx('whoosh', d.pos, 0.8);
  }
  setAmbience({ ...G.amb, fire: fireNear });
}

function fly(d, dt, wantYaw, wantPitch, wantSpeed, turn = 1.4) {
  const diff = angleDiff(d.yaw, wantYaw);
  d.yaw += clamp(diff, -turn * dt, turn * dt);
  d.anim.bank = damp(d.anim.bank, clamp(-diff, -0.8, 0.8) * 0.7, 4, dt);
  d.speed = damp(d.speed, wantSpeed, 1.4, dt);
  d.pitch = damp(d.pitch, clamp(wantPitch, -0.75, 0.65), 2.5, dt);
  d.anim.flap = clamp(0.35 + (wantSpeed > d.speed ? 0.4 : 0) + Math.max(0, d.pitch) * 0.8 + (d.speed < 10 ? 0.4 : 0), 0, 1);
  d.pos.x += Math.sin(d.yaw) * Math.cos(d.pitch) * d.speed * dt;
  d.pos.z += Math.cos(d.yaw) * Math.cos(d.pitch) * d.speed * dt;
  d.pos.y += (Math.sin(d.pitch) * d.speed + d.vy) * dt;
  d.vy = damp(d.vy, 0, 2, dt);
  const gy = G.world.heightAt(d.pos.x, d.pos.z);
  if (d.pos.y < gy + 2.5) { d.pos.y = gy + 2.5; d.pitch = Math.max(d.pitch, 0); }
  d.pos.y = Math.min(d.pos.y, 260);
  const r = Math.hypot(d.pos.x, d.pos.z); if (r > 580) { d.pos.x *= 580 / r; d.pos.z *= 580 / r; }
}

function controlRidden(d, dt, gy) {
  const c = d.rider, I = c.intent, mag = Math.min(1, Math.hypot(I.mx, I.mz));
  if (d.landed) {
    if (I.up > 0 || (I.sprint && mag > 0.2)) { d.landed = false; d.vy = 9; d.speed = 8; sfx('roar', d.pos, 0.6); FX.dust(d.pos, 30); }
    else if (mag > 0.1) { const want = Math.atan2(I.mx, I.mz); d.yaw += clamp(angleDiff(d.yaw, want), -1.5 * dt, 1.5 * dt); d.speed = 3.5 * mag; const p = { x: d.pos.x + Math.sin(d.yaw) * d.speed * dt, z: d.pos.z + Math.cos(d.yaw) * d.speed * dt }; G.world.collide(p, 1.6); d.pos.x = p.x; d.pos.z = p.z; }
    else d.speed = 0;
    d.pos.y = G.world.heightAt(d.pos.x, d.pos.z);
  } else {
    const fwdIn = mag > 0.1 ? (I.mx * Math.sin(I.faceYaw ?? d.yaw) + I.mz * Math.cos(I.faceYaw ?? d.yaw)) / (mag || 1) : 0;
    const want = (I.sprint ? 40 : 26) * (fwdIn > 0.2 ? 1 : 0) + 5;
    fly(d, dt, I.faceYaw ?? d.yaw, d.speed > 8 ? (I.aimPitch || 0) * 0.9 : 0, want, 1.5);
    d.vy = damp(d.vy, I.up * 11, 3, dt);
    if (I.up < 0 && d.pos.y - G.world.heightAt(d.pos.x, d.pos.z) < 4 && d.speed < 14) { d.landed = true; d.speed = 0; d.pitch = 0; FX.dust(d.pos, 30); sfx('land', d.pos, 1.3); }
  }
  if (I.attack && d.fire > 3) {
    d.breathing = true;
    const dir = I.aimDir ? I.aimDir.clone() : fwd.set(Math.sin(d.yaw), -0.25, Math.cos(d.yaw));
    breathe(d, dir.normalize(), dt);
  }
}
function tameIdle(d, dt, gy) {
  if (!d.landed) {
    fly(d, dt, d.yaw + 0.4, -0.25, 10, 0.8);
    if (d.pos.y - G.world.heightAt(d.pos.x, d.pos.z) < 4) { d.landed = true; d.speed = 0; d.pitch = 0; FX.dust(d.pos, 20); }
  } else d.pos.y = gy;
}

function wildBrain(d, dt, gy) {
  d.stateT -= dt;
  const P = G.pale, cx = P && P.active ? P.x : 0, cz = P && P.active ? P.z : 0;
  if (d.state === 'circle') {
    d.orbit += dt * 0.12;
    const R = 170, tx = cx + Math.cos(d.orbit) * R, tz = cz + Math.sin(d.orbit) * R;
    const ty = G.world.heightAt(tx, tz) + 75;
    fly(d, dt, yawTo(tx - d.pos.x, tz - d.pos.z), clamp((ty - d.pos.y) * 0.02, -0.4, 0.4), 24);
    if (d.stateT <= 0) {
      d.cycles++;
      if (d.cycles % 3 === 0) { d.state = 'rest'; d.stateT = 60; d.landed = false; }
      else {
        const cands = G.contenders.filter(t => t.alive && !t.stats.dragonBond && Math.hypot(t.pos.x - d.pos.x, t.pos.z - d.pos.z) < 320);
        const pref = d.lastAttacker?.alive && cands.includes(d.lastAttacker) ? d.lastAttacker : null;
        d.target = pref || (cands.length ? cands[(Math.random() * cands.length) | 0] : null);
        if (d.target) { d.state = 'strafe'; d.stateT = 14; d.passes = 0; d.passed = false; } else d.stateT = 10;
      }
    }
  } else if (d.state === 'strafe') {
    const t = d.target;
    if (!t || !t.alive) { d.state = 'circle'; d.stateT = 12; return; }
    const tp = t.dragon ? t.dragon.pos : t.pos;
    const dx = tp.x - d.pos.x, dz = tp.z - d.pos.z, dist = Math.hypot(dx, dz);
    const ahead = Math.abs(angleDiff(d.yaw, yawTo(dx, dz))) < 0.6;
    const ty = tp.y + (dist < 55 && ahead ? 10 : 24);
    fly(d, dt, d.passed && dist < 45 ? d.yaw : yawTo(dx, dz), clamp((ty - d.pos.y) * 0.04, -0.6, 0.45), 30, 1.3);
    if (dist < 34 && ahead) {
      d.breathing = true;
      const dir = new THREE.Vector3(tp.x - d.pos.x, tp.y + 1 - (d.pos.y + 2.6), tp.z - d.pos.z).normalize();
      breathe(d, dir, dt);
    }
    if (dist < 12) d.passed = true;
    if (d.passed && dist > 60) { d.passes++; d.passed = false; if (d.passes >= 2) { d.state = 'circle'; d.stateT = 14 + Math.random() * 8; } }
    if (d.stateT <= 0) { d.state = 'circle'; d.stateT = 14; }
  } else if (d.state === 'rest') {
    const H = G.world.POI.hollow;
    if (!d.landed) {
      const dx = H.x - d.pos.x, dz = H.z - d.pos.z, dist = Math.hypot(dx, dz);
      const ty = H.floor + (dist > 40 ? 40 : 2);
      fly(d, dt, yawTo(dx, dz), clamp((ty - d.pos.y) * 0.03, -0.6, 0.4), dist > 40 ? 24 : Math.max(4, dist * 0.5), 1.2);
      if (dist < 10 && d.pos.y - G.world.heightAt(d.pos.x, d.pos.z) < 5) { d.landed = true; d.speed = 0; d.pitch = 0; d.stateT = 24; FX.dust(d.pos, 40); sfx('land', d.pos, 1.5); }
    } else {
      d.pos.y = gy;
      if (d.stateT <= 0) { d.landed = false; d.vy = 10; d.state = 'circle'; d.stateT = 16; sfx('roar', d.pos, 0.9); }
    }
  } else if (d.state === 'idleAir') { d.state = 'circle'; d.stateT = 12; }
}
export function clearDragons() { for (const d of G.dragons) G.scene.remove(d.rig.root); G.dragons.length = 0; }
export function hoardItems() { return [makeFated(Math.random() < 0.5 ? 'melee' : 'armor'), makeMelee('longsword', 4), makeArmor('plate', 4), makeEgg()]; }
