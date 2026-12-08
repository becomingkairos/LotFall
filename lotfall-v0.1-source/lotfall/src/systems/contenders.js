// Contenders: the player and the bots share one model — lot, stats, inventory, body, life.
import * as THREE from 'three';
import { G } from '../state.js';
import { buildHuman, setOutfit, setWeapons, animateHuman } from '../actors/humanRig.js';
import { STATIONS, ORIGINS, OMENS, BOONS, FIRST, EPITHET, SKIN, HAIR, CLOTH } from '../content/lots.js';
import { startingKit } from './loot.js';
import { pick, weighted, chance } from '../core/rng.js';
import { FX } from './fx.js';
import { sfx } from '../core/audio.js';
import { spawnSack } from './containers.js';
import { dismount } from './horses.js';
import { dragonDismount } from './dragon.js';
import { tint } from '../content/tinctures.js';

let ID = 1;
export function rollLot(o = {}) {
  const station = o.station ? STATIONS.find(s => s.key === o.station) : weighted(STATIONS, s => s.p);
  const origin = o.origin ? ORIGINS.find(s => s.key === o.origin) : pick(ORIGINS);
  const omen = o.omen ? OMENS.find(s => s.key === o.omen) : weighted(OMENS, s => s.w);
  const name = o.name || `${pick(FIRST)} ${pick(EPITHET)}`;
  const look = { skin: pick(SKIN), hair: pick(HAIR), cloth: pick(CLOTH), cloth2: pick(CLOTH), beard: chance(0.4), tabard: station.key === 'regno' };
  return { station, origin, omen, name, look };
}
export const baseStats = () => ({ luck: 0, hpBonus: 0, hpMul: 1, armorBonus: 0, stamBonus: 0, swingMul: 1, drawMul: 1, dmgMul: 1, moveMul: 1, horseMul: 1, healMul: 1, parryWindow: 0.2, chopMul: 1, regen: 0, takenMul: 1, arrowSpeedMul: 1, dragonBond: false });
export const emptyIntent = () => ({ mx: 0, mz: 0, sprint: false, faceYaw: null, attack: false, block: false, dodge: false, aimPitch: 0, aimDir: null, up: 0 });

export function createContender({ lot, isPlayer = false, pos, kit: given }) {
  const kit = given || startingKit(lot.station.key, lot.origin.key, lot.station.luck);
  const c = {
    id: ID++, name: lot.name, isPlayer, lot, alive: true,
    pos: new THREE.Vector3(pos.x, pos.y, pos.z), vel: new THREE.Vector3(), yaw: Math.random() * 6.28, speed: 0,
    hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, armor: 0, luck: 0, level: 1, xp: 0, moveMul: 1,
    stats: baseStats(), boons: [], inv: kit.inv, startHorse: kit.horse,
    weapon: 'melee', action: { type: 'idle', t: 0, dur: 0 }, blockStart: -9, stamDelay: 0, attackHeld: 0, prevAttack: false,
    intent: emptyIntent(), mount: null, dragon: null, airborne: false, swim: false,
    rig: buildHuman(lot.look), anim: { phase: 0, flinch: 0, t: Math.random() * 10 },
    kills: 0, dmgDealt: 0, lastHitBy: null, lastHitT: -99, riposteUntil: 0, heal: null, iframes: 0, deadT: 0,
    ai: null, bestTier: 0,
  };
  c.stats.luck += lot.station.luck;
  lot.origin.mod(c.stats);
  lot.omen.mod(c.stats);
  refreshGear(c);
  c.hp = c.maxHp; c.stamina = c.maxStamina;
  c.rig.root.position.copy(c.pos);
  G.scene.add(c.rig.root);
  return c;
}

export function recompute(c) {
  const s = c.stats, inv = c.inv, prev = c.maxHp;
  c.maxHp = Math.round((100 + s.hpBonus + (c.level - 1) * 10) * s.hpMul);
  if (c.maxHp > prev) c.hp += c.maxHp - prev;
  c.hp = Math.min(c.hp, c.maxHp);
  c.maxStamina = 100 + s.stamBonus + (c.level - 1) * 4;
  c.armor = (inv.armor?.stats.armor || 0) + (inv.helm?.stats.armor || 0) + s.armorBonus;
  c.luck = s.luck + (inv.helm?.stats.luck || 0);
  c.moveMul = s.moveMul * (inv.armor?.stats.speedMul ?? 1);
  if (c.weapon === 'bow' && !inv.bow) c.weapon = 'melee';
  if (!inv.melee && inv.bow) c.weapon = 'bow';
}
export function refreshGear(c) {
  setOutfit(c.rig, c.inv.armor, c.inv.helm);
  setWeapons(c.rig, c.inv.melee, c.inv.bow);
  recompute(c);
  for (const it of [c.inv.melee, c.inv.bow, c.inv.armor, c.inv.helm]) if (it && it.tier > c.bestTier) {
    c.bestTier = it.tier;
    if (c.isPlayer && it.tier >= G.stats.bestTier) { G.stats.bestTier = it.tier; G.stats.bestName = it.name; }
  }
}

export function chestPos(c) { return new THREE.Vector3(c.pos.x, c.pos.y + (c.mount ? 2.2 : c.dragon ? 3.9 : 1.35), c.pos.z); }

export function damage(t, amount, src, o = {}) {
  if (!t.alive) return 0;
  if (t.isPlayer && G.god) return 0;
  if (t.iframes > 0 && o.type !== 'pale' && o.type !== 'fire') { if (t.isPlayer || src?.isPlayer) G.ui?.float(chestPos(t), 'evaded', '#bfe8ff'); return 0; }
  const ar = t.inv.armor;
  if (ar?.stats.deflect && o.type !== 'pale' && Math.random() < ar.stats.deflect) { if (t.isPlayer || src?.isPlayer) G.ui?.float(chestPos(t), 'Fortune deflects', '#ff6a5a'); return 0; }
  let dmg = amount;
  if (o.type !== 'pale') { const eff = Math.max(0, t.armor * (1 - (o.pen || 0))); dmg *= 1 - eff / (eff + 60); }
  dmg *= t.stats.takenMul;
  if (o.headshot) dmg *= 1.7;
  dmg = Math.max(1, dmg);
  t.hp -= dmg;
  if (src && src !== t) { t.lastHitBy = src; t.lastHitT = G.time; }
  t.anim.flinch = Math.min(0.35, t.anim.flinch + 0.12 + dmg / 160);
  const cp = chestPos(t);
  if (src && src !== t) {
    src.dmgDealt += dmg; addXp(src, dmg * 0.4);
    if (src.isPlayer) { G.stats.damage += dmg; G.ui?.hitmark(o.headshot); G.test.hits++; }
  }
  if (o.type !== 'pale') { if (src?.isPlayer || t.isPlayer) G.ui?.float(cp, Math.round(dmg) + (o.headshot ? '!' : ''), t.isPlayer ? '#ff6b5e' : o.wheel ? '#ff4a3d' : o.headshot ? '#ffd166' : '#ffffff'); FX.blood(cp, 6 + Math.min(10, dmg / 6)); }
  if (t.isPlayer) G.ui?.hurt(dmg / t.maxHp);
  if (t.hp <= 0) kill(t, src, o);
  return dmg;
}

export function kill(t, src, o = {}) {
  t.alive = false; t.hp = 0; t.deadT = 0; t.action = { type: 'dead', t: 0, dur: 0 }; t.heal = null;
  if (t.mount) dismount(t, true);
  if (t.dragon) dragonDismount(t, true);
  spawnSack(t);
  if (src && src !== t && src.alive) { src.kills++; addXp(src, 100 + 40 * t.level); if (src.isPlayer) G.stats.kills++; }
  G.ui?.feed(src && src !== t ? src : null, t, o);
  sfx('death', t.pos);
  G.hooks.onKill?.(t, src);
}

export const xpNeed = lvl => 110 + lvl * 85;
export function addXp(c, x) {
  if (!c.alive) return;
  c.xp += x;
  while (c.level < 12 && c.xp >= xpNeed(c.level)) { c.xp -= xpNeed(c.level); levelUp(c); }
}
function levelUp(c) {
  c.level++;
  const boon = pick(BOONS);
  boon.mod(c.stats); c.boons.push(boon.name);
  recompute(c);
  c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.3);
  FX.glow(c.pos, [1, 0.85, 0.4, 1], 30);
  if (c.isPlayer) { sfx('level'); G.ui?.levelUp(c.level, boon); G.stats.levelMax = Math.max(G.stats.levelMax, c.level); }
}

export function useHeal(c) {
  if (c.heal || !c.alive) return false;
  const bag = c.inv.bag;
  const it = (c.hp < c.maxHp * 0.45 && bag.find(b => b.key === 'draught')) || bag.find(b => b.key === 'bread') || bag.find(b => b.key === 'draught');
  if (!it) { if (c.isPlayer) G.ui?.toast('Nothing to eat or drink', 0); return false; }
  it.count--; if (it.count <= 0) bag.splice(bag.indexOf(it), 1);
  const amt = it.stats.heal * c.stats.healMul;
  c.heal = { left: amt, rate: amt / it.stats.dur };
  sfx('eat', c.pos);
  if (c.isPlayer) G.ui?.toast(`${it.name}: +${Math.round(amt)} health`, it.tier);
  return true;
}

export function updateVitals(c, dt) {
  if (!c.alive) { c.deadT += dt; return; }
  c.iframes = Math.max(0, c.iframes - dt);
  c.anim.flinch = Math.max(0, c.anim.flinch - dt * 1.6);
  if (c.heal) { const a = Math.min(c.heal.left, c.heal.rate * dt); c.hp = Math.min(c.maxHp, c.hp + a); c.heal.left -= a; if (c.heal.left <= 0.01) c.heal = null; }
  if (c.stats.regen) c.hp = Math.min(c.maxHp, c.hp + c.stats.regen * dt);
  c.stamDelay -= dt;
  const busy = c.action.type === 'attack' || c.intent.sprint && c.speed > 4.5 && !c.mount;
  if (c.stamDelay <= 0 && !busy) c.stamina = Math.min(c.maxStamina, c.stamina + (c.action.type === 'block' ? 7 : 24) * dt);
  // the Pale
  const P = G.pale;
  if (P && P.active) {
    const d = Math.hypot(c.pos.x - P.x, c.pos.z - P.z);
    c.outside = d > P.r;
    if (c.outside) { c.paleTick = (c.paleTick || 0) + dt; if (c.paleTick > 0.5) { c.paleTick = 0; damage(c, P.dps * 0.5, null, { type: 'pale' }); } }
  }
}
export function spendStamina(c, v) { c.stamina = Math.max(0, c.stamina - v); c.stamDelay = 0.7; }

export function syncRig(c, dt) {
  const R = c.rig;
  c.anim.t += dt;
  if (!c.alive) {
    const k = Math.min(1, c.deadT / 0.6);
    R.root.rotation.set(-Math.PI / 2 * (k * k), c.yaw, 0, 'YXZ');
    R.root.position.set(c.pos.x, c.pos.y + 0.12 * k, c.pos.z);
    if (c.deadT > 25) R.root.visible = false;
    return;
  }
  if (!c.mount && !c.dragon) c.anim.phase += dt * (c.speed * 1.75 + 0.01);
  else if (c.mount) c.anim.phase = c.mount.phase * Math.PI;
  const a = c.action;
  let twist = 0;
  if (c.mount && c.intent.faceYaw != null && (a.type === 'draw' || a.type === 'attack' || a.type === 'block')) {
    let d = c.intent.faceYaw - c.mount.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    twist = Math.max(-1.3, Math.min(1.3, d));
  }
  animateHuman(R, {
    speed: c.speed, phase: c.anim.phase, t: c.anim.t, weapon: c.weapon, mounted: !!(c.mount || c.dragon), swim: c.swim, airborne: c.airborne,
    action: a.type, k: a.dur ? Math.min(1, a.t / a.dur) : 0, heavy: a.heavy, variant: a.variant, side: a.side,
    draw: a.type === 'draw' ? Math.min(1, a.t / Math.max(0.1, a.drawTime || 1)) : 0, aimPitch: c.intent.aimPitch || 0,
    flinch: c.anim.flinch, twist,
  }, dt);
  const yaw = c.mount ? c.mount.yaw : c.dragon ? c.dragon.yaw : c.yaw;
  R.root.rotation.set(0, yaw, 0);
  if (c.mount) { const s = c.mount.seatWorld; R.root.position.set(s.x, s.y - 1.0, s.z); }
  else if (c.dragon) { const s = c.dragon.seatWorld; R.root.position.set(s.x, s.y - 1.0, s.z); R.root.rotation.set(c.dragon.rig.body.rotation.x, yaw, c.dragon.rig.body.rotation.z, 'YXZ'); }
  else R.root.position.set(c.pos.x, c.pos.y + (c.swim ? -0.9 : 0), c.pos.z);
}

export function tierColor(t) { return tint(t).color; }
