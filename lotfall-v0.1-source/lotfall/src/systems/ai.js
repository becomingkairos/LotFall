// Bot brains. Each bot only writes an intent — the same intent the player's input produces —
// so bots and player obey identical rules. Bots loot, mount, kite on horseback, block, parry,
// plant pavises under arrow fire, stake against charges, and flee the Pale.
import * as THREE from 'three';
import { G } from '../state.js';
import { yawTo, clamp } from '../core/math.js';
import { lootAll, isEmpty } from './containers.js';
import { mount, nearestFreeHorse } from './horses.js';
import { useHeal, chestPos, refreshGear } from './contenders.js';
import { placementFor, placeBulwark } from './bulwarks.js';
import { STRIKE } from './combat.js';

export function makeBrain(skill, style = 'fighter') {
  return { skill, style, state: 'roam', target: null, goal: null, think: Math.random() * 0.3, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 1,
    attackCD: 1 + Math.random(), reactCD: 0, blockT: 0, parryAt: 0, holdT: 0, drawHold: 0, shootCD: 0.5, aimErr: (1 - skill) * 0.03,
    loot: null, horse: null, lootT: 0, shotBy: null, shotT: -99, hurtBy: null, hunt: false, dropGoal: null, aimV: new THREE.Vector3(),
    lastPos: null, checkT: 1, detourT: 0, detour: 0, stakesT: -99, paviseT: -99 };
}
const hasHeal = b => b.inv.bag.some(i => i.kind === 'consumable');
const pd = (b, o) => Math.hypot(o.x - b.pos.x, o.z - b.pos.z);
const tpos = t => t.dragon ? t.dragon.pos : t.mount ? t.mount.pos : t.pos;

function moveTo(b, x, z, sprint = false) {
  const I = b.intent, dx = x - b.pos.x, dz = z - b.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.5) return d;
  let ang = Math.atan2(dx, dz);
  if (b.ai.detourT > 0) ang += b.ai.detour;
  I.mx = Math.sin(ang); I.mz = Math.cos(ang);
  I.sprint = sprint && d > 10;
  return d;
}
function newGoal(b) {
  const P = G.pale, POI = G.world.POI;
  const opts = [[POI.village.x, POI.village.z], [POI.ruin.x, POI.ruin.z], [POI.hollow.x - 20, POI.hollow.z - 20]];
  let x, z;
  if (P && P.active && Math.random() < 0.7) { const a = Math.random() * 6.28, r = Math.random() * Math.min(P.r, P.next) * 0.6; x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r; }
  else if (Math.random() < 0.35) [x, z] = opts[(Math.random() * opts.length) | 0];
  else { const a = Math.random() * 6.28, r = 60 + Math.random() * 120; x = b.pos.x + Math.cos(a) * r; z = b.pos.z + Math.sin(a) * r; }
  const rr = Math.hypot(x, z); if (rr > 440) { x *= 440 / rr; z *= 440 / rr; }
  b.ai.goal = { x, z };
}

function think(b) {
  const ai = b.ai, P = G.pale;
  if (ai.target && (!ai.target.alive || pd(b, tpos(ai.target)) > 95)) ai.target = null;
  if (ai.hunt && G.player?.alive && !G.player.airborne) ai.target = G.player;
  else {
    const aggro = b.mount ? 70 : (b.inv.bow && b.inv.arrows > 0 ? 55 : 34);
    let best = null, bd = aggro;
    for (const o of G.contenders) {
      if (o === b || !o.alive || o.airborne) continue;
      let d = pd(b, tpos(o));
      if (o === ai.hurtBy || o === ai.shotBy) d *= 0.5;
      if (d < bd) { bd = d; best = o; }
    }
    if (best && (!ai.target || bd < pd(b, tpos(ai.target)) * 0.6)) ai.target = best;
  }
  if (P && P.active) {
    const dc = Math.hypot(b.pos.x - P.x, b.pos.z - P.z), safe = Math.min(P.r, P.next) - 12;
    if (dc > safe && !(ai.target && pd(b, tpos(ai.target)) < 10)) { ai.state = 'pale'; return; }
  }
  if (b.hp < b.maxHp * 0.35 && hasHeal(b) && !(ai.target && pd(b, tpos(ai.target)) < 6)) { ai.state = 'heal'; return; }
  if (ai.target) { ai.state = 'fight'; return; }
  if (!b.mount) { const h = nearestFreeHorse(b.pos, 60); if (h) { ai.horse = h; ai.state = 'mount'; return; } }
  let lb = null, ld = 85;
  for (const c of G.containers) { if (c.dead || c.visited.has(b.id) || isEmpty(c)) continue; const d = pd(b, c.pos); if (d < ld) { ld = d; lb = c; } }
  if (lb) { if (ai.loot !== lb) ai.lootT = 0; ai.loot = lb; ai.state = 'loot'; return; }
  ai.state = 'roam';
}

function useBow(b, t, d, dt) {
  const ai = b.ai, I = b.intent;
  if (b.weapon !== 'bow') { b.weapon = 'bow'; b.action = { type: 'idle', t: 0, dur: 0 }; return; }
  ai.shootCD -= dt;
  if (b.action.type === 'idle' && ai.drawHold <= 0 && ai.shootCD <= 0) {
    ai.drawHold = b.inv.bow.stats.draw * b.stats.drawMul * (0.95 + Math.random() * 0.45) + 0.12;
    ai.shootCD = 0.5 + Math.random() * 1.3;
  }
  if (ai.drawHold > 0) {
    const s = b.inv.bow.stats, speed = s.speed * b.stats.arrowSpeedMul, tt = d / speed;
    const tp = tpos(t);
    const vx = t.mount ? Math.sin(t.mount.yaw) * t.mount.speed : t.dragon ? Math.sin(t.dragon.yaw) * t.dragon.speed : t.vel.x;
    const vz = t.mount ? Math.cos(t.mount.yaw) * t.mount.speed : t.dragon ? Math.cos(t.dragon.yaw) * t.dragon.speed : t.vel.z;
    const tc = chestPos(t);
    const px = tp.x + vx * tt, pz = tp.z + vz * tt, py = tc.y + 0.5 * 9.8 * tt * tt;
    const o = chestPos(b); o.y += 0.25;
    const err = (1 - ai.skill) * 2.4 * (0.4 + d / 30);
    ai.aimV.set(px - o.x + (Math.random() - 0.5) * err, py - o.y + (Math.random() - 0.5) * err * 0.5, pz - o.z + (Math.random() - 0.5) * err).normalize();
    I.aimDir = ai.aimV; I.faceYaw = yawTo(px - b.pos.x, pz - b.pos.z);
    I.aimPitch = Math.asin(clamp(ai.aimV.y, -1, 1));
  }
}

function fight(b, dt) {
  const ai = b.ai, I = b.intent, t = ai.target, tp = tpos(t);
  const dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, d = Math.max(0.01, Math.hypot(dx, dz)), yawT = yawTo(dx, dz);
  I.faceYaw = yawT; I.strafe = true;
  const hasBow = b.inv.bow && b.inv.arrows > 0;
  if (t.dragon && !t.dragon.landed) {
    if (hasBow) { useBow(b, t, Math.hypot(d, tp.y - b.pos.y), dt); I.mx = -dz / d * ai.strafe * 0.5; I.mz = dx / d * ai.strafe * 0.5; }
    else { I.mx = -dx / d; I.mz = -dz / d; I.sprint = true; }
    return;
  }
  if (b.mount) {
    if (hasBow && (ai.style === 'archer' || d > 24)) {
      const ang = yawT + ai.strafe * 1.3 + (d < 16 ? ai.strafe * 0.6 : d > 32 ? -ai.strafe * 0.6 : 0);
      I.mx = Math.sin(ang); I.mz = Math.cos(ang); I.sprint = true;
      useBow(b, t, d, dt);
    } else {
      if (b.weapon !== 'melee' && b.inv.melee) { b.weapon = 'melee'; b.action = { type: 'idle', t: 0, dur: 0 }; }
      I.mx = dx / d; I.mz = dz / d; I.sprint = d > 5;
      ai.attackCD -= dt;
      if (b.inv.melee && d < b.inv.melee.stats.reach + 1.6 && ai.attackCD <= 0 && b.action.type === 'idle') { ai.holdT = 0.05; ai.attackCD = 0.9 + Math.random(); }
    }
    return;
  }
  if (hasBow && d > 13 && ai.style !== 'brute') {
    const want = d > 38 ? 1 : d < 16 ? -1 : 0;
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafe = -ai.strafe; ai.strafeT = 1.5 + Math.random() * 2; }
    I.mx = (-dz / d * ai.strafe) * 0.7 + dx / d * want; I.mz = (dx / d * ai.strafe) * 0.7 + dz / d * want;
    useBow(b, t, d, dt);
    if (ai.shotBy && G.time - ai.shotT < 2 && b.inv.wood >= 4 && G.time - ai.paviseT > 12) {
      const sp = tpos(ai.shotBy), pl = placementFor(b, 'pavise', yawTo(sp.x - b.pos.x, sp.z - b.pos.z));
      if (pl.ok && placeBulwark(b, 'pavise', pl)) ai.paviseT = G.time;
    }
    return;
  }
  if (b.weapon !== 'melee' && b.inv.melee) { b.weapon = 'melee'; b.action = { type: 'idle', t: 0, dur: 0 }; ai.drawHold = 0; }
  if (!b.inv.melee) { I.mx = -dx / d; I.mz = -dz / d; I.sprint = true; return; }
  if (t.mount && Math.abs(t.mount.speed) > 7 && d < 22 && b.inv.wood >= 6 && G.time - ai.stakesT > 10) {
    const pl = placementFor(b, 'stakes', yawT);
    if (pl.ok && placeBulwark(b, 'stakes', pl)) ai.stakesT = G.time;
  }
  const reach = b.inv.melee.stats.reach;
  if (d > reach + 0.2) { I.mx = dx / d; I.mz = dz / d; I.sprint = d > 7; }
  else {
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafe = -ai.strafe; ai.strafeT = 1 + Math.random() * 2; }
    const back = d < reach * 0.55 ? -0.6 : 0;
    I.mx = -dz / d * ai.strafe * 0.45 + dx / d * back; I.mz = dx / d * ai.strafe * 0.45 + dz / d * back;
  }
  const ta = t.action;
  ai.reactCD -= dt;
  if (ta.type === 'attack' && d < (t.inv.melee?.stats.reach || 2) + 1.0 && ai.reactCD <= 0) {
    const tts = (STRIKE[0] - ta.t / ta.dur) * ta.dur;
    if (tts > 0 && tts < 0.4) {
      ai.reactCD = 0.7;
      const r = Math.random();
      if (r < ai.skill * 0.42) { ai.parryAt = G.time + Math.max(0, tts - b.stats.parryWindow * 0.5); ai.blockT = tts + 0.3; }
      else if (r < ai.skill * 0.85) { ai.parryAt = G.time; ai.blockT = tts + 0.45; }
      else if (r < ai.skill * 0.85 + 0.12) I.dodge = true;
    }
  }
  ai.attackCD -= dt;
  if (d <= reach + 0.3 && ai.attackCD <= 0 && b.action.type === 'idle' && ai.blockT <= 0) {
    const heavy = Math.random() < 0.28 || (t.action.type === 'block' && Math.random() < 0.5);
    ai.holdT = heavy ? 0.38 : 0.05;
    ai.attackCD = (0.75 + Math.random() * 1.1) / (0.55 + ai.skill);
  }
}

export function updateBot(b, dt) {
  const ai = b.ai, I = b.intent;
  if (!b.alive) return;
  if (b.airborne) {
    const g = ai.dropGoal;
    if (g) { const dx = g.x - b.pos.x, dz = g.z - b.pos.z, d = Math.hypot(dx, dz); I.mx = d > 3 ? dx / d : 0; I.mz = d > 3 ? dz / d : 0; }
    return;
  }
  I.mx = 0; I.mz = 0; I.sprint = false; I.faceYaw = null; I.strafe = false; I.aimDir = null; I.aimPitch = 0;
  ai.think -= dt;
  if (ai.think <= 0) { think(b); ai.think = 0.25 + Math.random() * 0.2; }
  ai.detourT -= dt;
  switch (ai.state) {
    case 'pale': moveTo(b, G.pale.x, G.pale.z, true); break;
    case 'heal': {
      if (!b.heal) useHeal(b);
      if (ai.target) { const tp = tpos(ai.target); moveTo(b, b.pos.x * 2 - tp.x, b.pos.z * 2 - tp.z, true); }
      break;
    }
    case 'fight': if (ai.target) fight(b, dt); break;
    case 'mount': {
      const h = ai.horse;
      if (!h || !h.alive || h.rider) { ai.state = 'roam'; break; }
      if (moveTo(b, h.pos.x, h.pos.z, true) < 2.5) { mount(b, h); ai.state = 'roam'; }
      break;
    }
    case 'loot': {
      const c = ai.loot;
      if (!c || c.dead || isEmpty(c)) { ai.state = 'roam'; break; }
      if (moveTo(b, c.pos.x, c.pos.z, true) < (b.mount ? 2.6 : 1.9)) {
        ai.lootT += dt;
        if (ai.lootT > 0.7) { lootAll(b, c); refreshGear(b); ai.loot = null; ai.state = 'roam'; }
      }
      break;
    }
    default: {
      if (!ai.goal || moveTo(b, ai.goal.x, ai.goal.z) < 6) newGoal(b);
    }
  }
  // stuck → take a detour
  ai.checkT -= dt;
  if (ai.checkT <= 0) {
    ai.checkT = 0.9;
    const moving = Math.hypot(I.mx, I.mz) > 0.3;
    if (ai.lastPos && moving && Math.hypot(b.pos.x - ai.lastPos.x, b.pos.z - ai.lastPos.z) < 0.6) { ai.detourT = 1.3; ai.detour = (Math.random() < 0.5 ? 1 : -1) * (1.0 + Math.random() * 0.8); if (ai.state === 'roam') newGoal(b); }
    ai.lastPos = { x: b.pos.x, z: b.pos.z };
  }
  // timed inputs
  if (ai.blockT > 0) { ai.blockT -= dt; I.block = G.time >= ai.parryAt; } else I.block = false;
  if (ai.holdT > 0) ai.holdT -= dt;
  if (ai.drawHold > 0) ai.drawHold -= dt;
  I.attack = ai.holdT > 0 || ai.drawHold > 0;
}
