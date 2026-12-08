// Horses: riderless ones graze and wander; ridden ones steer toward where the rider wants to go.
// Gallop drains horse stamina. Hitting stakes at speed hurts the horse. A fast horse tramples.
import * as THREE from 'three';
import { G } from '../state.js';
import { buildHorse, animateHorse } from '../actors/horseRig.js';
import { damage, chestPos } from './contenders.js';
import { FX } from './fx.js';
import { sfx } from '../core/audio.js';
import { angleDiff, clamp, damp, lerp, yawTo } from '../core/math.js';
import { damageBulwark } from './bulwarks.js';

let ID = 1;
export function spawnHorse(item, x, z, yaw = Math.random() * 6.28) {
  const rig = buildHorse(item.coat, item);
  const y = G.world.heightAt(x, z);
  const h = {
    id: ID++, item, pos: new THREE.Vector3(x, y, z), yaw, speed: 0,
    hp: item.stats.hp, maxHp: item.stats.hp, armor: item.stats.armor, stamina: item.stats.stamina, maxStamina: item.stats.stamina, maxSpeed: item.stats.speed,
    rider: null, alive: true, rig, phase: 0, t: Math.random() * 10, seatWorld: new THREE.Vector3(x, y + 1.8, z),
    home: { x, z }, wander: { t: Math.random() * 4, x, z }, fleeT: 0, fleeYaw: 0, graze: 0, deadT: 0, lastHoof: 0, trampled: new Map(),
  };
  rig.root.position.copy(h.pos);
  G.scene.add(rig.root);
  G.horses.push(h);
  return h;
}
export function mount(c, h) {
  if (!h.alive || h.rider) return false;
  h.rider = c; c.mount = h; c.action = { type: 'idle', t: 0, dur: 0 };
  c.speed = 0; h.wander.t = 0;
  sfx('neigh', h.pos, 0.8);
  if (c.isPlayer) G.ui?.toast(`Mounted ${h.item.name} — ${h.item.stats.speed} m/s, ${h.maxHp} HP`, h.item.tier);
  return true;
}
export function dismount(c, fall = false) {
  const h = c.mount; if (!h) return;
  h.rider = null; c.mount = null;
  const rx = -Math.cos(h.yaw), rz = Math.sin(h.yaw);
  c.pos.set(h.pos.x - rx * 1.3, 0, h.pos.z - rz * 1.3);
  G.world.collide(c.pos, 0.4);
  c.pos.y = G.world.heightAt(c.pos.x, c.pos.z);
  c.yaw = h.yaw;
  if (fall && c.alive) { c.action = { type: 'stagger', t: 0, dur: 1.0 }; FX.dust(c.pos, 14); }
}
export function damageHorse(h, dmg, src) {
  if (!h.alive) return;
  const red = h.armor / (h.armor + 60);
  const d = Math.max(1, dmg * (1 - red));
  h.hp -= d;
  FX.blood(new THREE.Vector3(h.pos.x, h.pos.y + 1.3, h.pos.z), 6);
  if (src?.isPlayer || h.rider?.isPlayer) G.ui?.float(new THREE.Vector3(h.pos.x, h.pos.y + 1.9, h.pos.z), Math.round(d), h.rider?.isPlayer ? '#ff9f6b' : '#e6d3b0');
  if (!h.rider) { h.fleeT = 5; h.fleeYaw = src ? yawTo(h.pos.x - src.pos.x, h.pos.z - src.pos.z) : Math.random() * 6.28; }
  if (h.hp <= 0) killHorse(h);
}
function killHorse(h) {
  h.alive = false; h.deadT = 0;
  sfx('neigh', h.pos, 1.2);
  const r = h.rider;
  if (r) { dismount(r, true); damage(r, 8, null, { type: 'pale' }); if (r.isPlayer) G.ui?.banner('YOUR HORSE HAS FALLEN', 'On your feet — block and strike.'); }
}

export function updateHorses(dt) {
  for (const h of G.horses) {
    h.t += dt;
    if (!h.alive) {
      h.deadT += dt;
      const k = Math.min(1, h.deadT / 0.8);
      h.rig.root.rotation.set(0, h.yaw, Math.PI / 2 * k * k, 'YXZ');
      h.rig.root.position.set(h.pos.x, h.pos.y + 0.45 * k, h.pos.z);
      if (h.deadT > 40) h.rig.root.visible = false;
      continue;
    }
    const r = h.rider;
    let target = 0, want = h.yaw, gallop = false;
    if (r) {
      const I = r.intent, mag = Math.min(1, Math.hypot(I.mx, I.mz));
      if (mag > 0.12) {
        want = Math.atan2(I.mx, I.mz);
        gallop = I.sprint && h.stamina > 4;
        target = (gallop ? h.maxSpeed : Math.min(8.5, h.maxSpeed * 0.62)) * mag * r.stats.horseMul;
      }
      if (gallop && h.speed > 8) h.stamina = Math.max(0, h.stamina - 11 * dt); else h.stamina = Math.min(h.maxStamina, h.stamina + 7 * dt);
      h.graze = 0;
    } else {
      if (h.fleeT > 0) { h.fleeT -= dt; target = h.maxSpeed * 0.8; want = h.fleeYaw; h.graze = 0; }
      else {
        h.wander.t -= dt;
        if (h.wander.t <= 0) {
          h.wander.t = 5 + Math.random() * 9;
          if (Math.random() < 0.55) { const a = Math.random() * 6.28, d = Math.random() * 22; h.wander.x = h.home.x + Math.cos(a) * d; h.wander.z = h.home.z + Math.sin(a) * d; h.wander.go = true; }
          else h.wander.go = false;
        }
        const dx = h.wander.x - h.pos.x, dz = h.wander.z - h.pos.z;
        if (h.wander.go && Math.hypot(dx, dz) > 2) { target = 1.6; want = yawTo(dx, dz); h.graze = Math.max(0, h.graze - dt * 2); }
        else h.graze = Math.min(1, h.graze + dt * 0.8);
      }
    }
    const ratio = clamp(Math.abs(h.speed) / h.maxSpeed, 0, 1);
    const turn = lerp(2.7, 1.25, ratio) * (r ? 1 : 0.8);
    const diff = angleDiff(h.yaw, want);
    h.yaw += clamp(diff, -turn * dt, turn * dt);
    if (Math.abs(diff) > 1.7) target *= 0.35;
    const depth = G.world.waterDepth(h.pos.x, h.pos.z);
    if (depth > 0.9) target = Math.min(target, 3.6);
    h.speed = damp(h.speed, target, target > h.speed ? 1.6 : 3.2, dt);
    // move with slope + obstacle checks
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    const nx = h.pos.x + fx * h.speed * dt, nz = h.pos.z + fz * h.speed * dt;
    const h0 = G.world.heightAt(h.pos.x, h.pos.z), h1 = G.world.heightAt(nx, nz), step = Math.abs(h.speed * dt);
    if (step > 1e-4 && (h1 - h0) / step > 1.05) { h.speed *= 0.3; }
    else {
      const p = { x: nx, z: nz };
      let impaled = null;
      const hit = G.world.collide(p, 0.85, { horse: true, extra: G.bulwarkBoxes, onBox: b => { if (b.kind === 'stakes') impaled = b; } });
      if (impaled && Math.abs(h.speed) > 4) {
        damageHorse(h, 70, impaled.ref.owner);
        damageBulwark(impaled.ref, 45, null);
        FX.splinters(new THREE.Vector3(p.x, h.pos.y + 1, p.z), 18);
        if (h.rider) { h.rider.action = { type: 'stagger', t: 0, dur: 0.8 }; if (h.rider.isPlayer) G.ui?.banner('STAKES!', 'Your charge broke on the bulwark.'); }
        h.speed = 0;
      } else if (hit) {
        const want = Math.abs(h.speed * dt), got = Math.hypot(p.x - h.pos.x, p.z - h.pos.z);
        h.speed *= 0.6 + 0.4 * Math.min(1, want > 1e-4 ? got / want : 1);
      }
      h.pos.x = p.x; h.pos.z = p.z;
    }
    h.pos.y = G.world.heightAt(h.pos.x, h.pos.z) - (depth > 1.3 ? Math.min(depth - 0.9, 1.0) : 0);
    // trample
    if (Math.abs(h.speed) > 7.5) {
      for (const t of G.contenders) {
        if (!t.alive || t === h.rider || t.mount || t.dragon) continue;
        const dx = t.pos.x - h.pos.x, dz = t.pos.z - h.pos.z;
        if (Math.hypot(dx, dz) > 1.5 || dx * fx + dz * fz < 0) continue;
        if ((h.trampled.get(t.id) || -9) > G.time - 0.8) continue;
        h.trampled.set(t.id, G.time);
        damage(t, 14 + h.speed * 1.2, h.rider, { type: 'melee', pen: 0.2 });
        t.kb = { x: fx * 7, z: fz * 7 }; t.action = { type: 'stagger', t: 0, dur: 0.7 };
        FX.dust(t.pos, 12); sfx('hit', t.pos);
      }
    }
    // gait and sound
    const prev = h.phase;
    h.phase += dt * (Math.abs(h.speed) * 0.13 + (Math.abs(h.speed) > 0.3 ? 0.55 : 0));
    if (Math.abs(h.speed) > 1 && Math.floor(prev * 2) !== Math.floor(h.phase * 2)) { sfx('hoof', h.pos, Math.min(1, Math.abs(h.speed) / 8)); if (Math.abs(h.speed) > 9) sfx('hoof', h.pos, 0.6); if (Math.abs(h.speed) > 9 && Math.random() < 0.5) FX.dust(h.pos, 3); }
    animateHorse(h.rig, { speed: h.speed, phase: h.phase, t: h.t, graze: h.graze }, dt);
    h.rig.root.position.copy(h.pos);
    h.rig.root.rotation.set(0, h.yaw, 0);
    h.rig.root.updateMatrixWorld();
    h.rig.body.localToWorld(h.seatWorld.set(0, 0.5, -0.05));
    if (r) { r.pos.copy(h.pos); r.vel.set(Math.sin(h.yaw) * h.speed, 0, Math.cos(h.yaw) * h.speed); r.speed = Math.abs(h.speed); }
  }
}
export function nearestFreeHorse(pos, maxD = 2.8) {
  let best = null, bd = maxD;
  for (const h of G.horses) { if (!h.alive || h.rider) continue; const d = Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z); if (d < bd) { bd = d; best = h; } }
  return best;
}
export function clearHorses() { for (const h of G.horses) G.scene.remove(h.rig.root); G.horses.length = 0; }
