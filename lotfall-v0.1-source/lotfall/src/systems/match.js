// A match ("a Turn of the Wheel"): 16 contenders fall, the Pale closes, the wyrm wakes,
// one rises. Also the Founder's Sandbox tools for testing every mechanic on demand.
import * as THREE from 'three';
import { G } from '../state.js';
import { rollLot, createContender, refreshGear, addXp } from './contenders.js';
import { makeBrain } from './ai.js';
import { spawnHorse, clearHorses, mount } from './horses.js';
import { spawnChest, spawnSack, clearContainers } from './containers.js';
import { spawnDragon, clearDragons, hoardItems } from './dragon.js';
import { clearArrows } from './combat.js';
import { clearBulwarks } from './bulwarks.js';
import { makeHorseItem, makeMelee, makeBow, makeArmor, makeHelm, makeConsumable, makeEgg, makeFated, giveItem } from './loot.js';
import { randi } from '../core/rng.js';
import { sfx, setMusic } from '../core/audio.js';
import { lerp } from '../core/math.js';
import { LORE } from '../content/lore.js';
import { Cam } from './player.js';

export const PALE_PHASES = [
  { wait: 75, to: 400, dur: 50, dps: 3 }, { wait: 40, to: 240, dur: 40, dps: 6 }, { wait: 35, to: 120, dur: 35, dps: 10 },
  { wait: 30, to: 45, dur: 30, dps: 16 }, { wait: 25, to: 0, dur: 40, dps: 25 },
];
export const MATCH_SIZE = 16;

export function clearMatch() {
  for (const c of G.contenders) G.scene.remove(c.rig.root);
  G.contenders.length = 0; clearHorses(); clearContainers(); clearDragons(); clearArrows(); clearBulwarks();
  G.feed.length = 0; G.time = 0; G.player = null; G.god = false; G.overAt = 0; G.outrider = null; G.result = null; G.dragonSpawned = false; G.huntAnnounced = false;
  G.stats = { kills: 0, damage: 0, bestTier: 0, bestName: '', parries: 0, levelMax: 1 };
}

function dropPoint(maxR = 380) {
  for (let i = 0; i < 200; i++) {
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * maxR;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (G.world.heightAt(x, z) < 55 && G.world.waterDepth(x, z) < 0) return { x, z };
  }
  return { x: 60, z: 40 };
}

function makeBot(lot, pos, airborne = true) {
  const b = createContender({ lot, pos });
  const style = lot.origin.key === 'huntress' ? 'archer' : lot.origin.key === 'brawler' ? 'brute' : 'fighter';
  b.ai = makeBrain(0.3 + Math.random() * 0.5, style);
  b.airborne = airborne;
  b.pendingHorse = b.startHorse;
  G.contenders.push(b);
  return b;
}

export function prepareMatch(playerLot, { sandbox = false, kit } = {}) {
  clearMatch();
  G.sandbox = sandbox;
  const s = sandbox ? { x: G.world.POI.village.x + 40, z: G.world.POI.village.z + 48 } : dropPoint(360);
  const p = createContender({ lot: playerLot, isPlayer: true, kit, pos: { x: s.x, y: sandbox ? G.world.heightAt(s.x, s.z) : 290, z: s.z } });
  p.airborne = !sandbox;
  p.pendingHorse = p.startHorse;
  G.player = p; G.contenders.push(p);
  if (!sandbox) {
    const POI = G.world.POI, hot = [[POI.village.x, POI.village.z], [POI.ruin.x, POI.ruin.z], [POI.hollow.x - 25, POI.hollow.z - 25]];
    for (let i = 0; i < MATCH_SIZE - 2; i++) {
      const d = dropPoint(400);
      const b = makeBot(rollLot(), { x: d.x, y: 250 + Math.random() * 60, z: d.z });
      b.ai.dropGoal = Math.random() < 0.35 ? (([x, z]) => ({ x: x + (Math.random() - 0.5) * 30, z: z + (Math.random() - 0.5) * 30 }))(hot[i % 3]) : { x: d.x + (Math.random() - 0.5) * 120, z: d.z + (Math.random() - 0.5) * 120 };
    }
    // the Outrider — the stronger rider from the dream
    const o = dropPoint(380);
    const lot = rollLot({ station: 'regno', origin: 'veteran', omen: 'none', name: LORE.outrider });
    lot.look.cloth = '#1c1a1e'; lot.look.cloth2 = '#3a1414';
    const R = makeBot(lot, { x: o.x, y: 280, z: o.z });
    R.inv.melee = makeMelee('longsword', 2); R.inv.bow = makeBow('steppe', 1); R.inv.arrows = 18;
    R.inv.armor = makeArmor('brigandine', 2); R.inv.helm = makeHelm('bascinet', 2);
    R.pendingHorse = makeHorseItem(Math.random() < 0.5 ? 'courser' : 'destrier', 3);
    R.ai.skill = 0.78; R.ai.style = 'fighter'; R.outrider = true; R.ai.dropGoal = { x: o.x, z: o.z };
    refreshGear(R); R.hp = R.maxHp;
    G.outrider = R;
    if (playerLot.omen.key === 'hunted') R.ai.huntAt = 0; else R.ai.huntAt = 40;
  }
  // loose horses: three in Wendmere's stable, three grazing the meadows
  for (const sp of G.world.town.stableSpots) spawnHorse(makeHorseItem(['rouncey', 'palfrey', 'courser'][randi(0, 2)], randi(0, 2)), sp[0], sp[2]);
  for (let i = 0; i < 3; i++) { const d = dropPoint(300); spawnHorse(makeHorseItem(['rouncey', 'palfrey', 'courser', 'destrier'][randi(0, 3)], randi(0, 3)), d.x, d.z); }
  for (const sp of G.world.town.chestSpots) spawnChest(sp);
  for (let i = 0; i < 14; i++) { const d = dropPoint(420); if (!G.world.isBlocked(d.x, d.z, 0)) spawnChest({ x: d.x, z: d.z, bias: 0, place: 'the wilds' }); }
  const a = Math.random() * 6.28, cr = Math.random() * 110;
  G.pale = { active: !sandbox, x: Math.cos(a) * cr, z: Math.sin(a) * cr, r: 640, next: 640, i: 0, stage: 'wait', timer: PALE_PHASES[0].wait, dps: 2, nx: 0, nz: 0 };
  pickNextCenter();
  G.world.pale.visible = !sandbox;
  G.dragonAt = sandbox ? Infinity : 110;
  Cam.yaw = Math.random() * 6.28; Cam.pitch = sandbox ? 0.3 : 1.0;
  Cam.target.copy(p.pos);
}

function pickNextCenter() {
  const P = G.pale, ph = PALE_PHASES[P.i]; if (!ph) return;
  const slack = Math.max(0, (P.r - ph.to) * 0.75);
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * 6.28, r = Math.random() * slack;
    const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
    if (Math.hypot(x, z) + ph.to < 470 || k === 29) { P.nx = x; P.nz = z; break; }
  }
}

G.hooks.onLand = c => {
  if (c.pendingHorse) { const h = spawnHorse(c.pendingHorse, c.pos.x + 2.2, c.pos.z + 0.5, c.yaw); mount(c, h); c.pendingHorse = null; }
  if (c.isPlayer) Cam.pitch = 0.3;
  if (c.isPlayer && !G.sandbox) G.ui?.banner('YOU HAVE FALLEN INTO VARROW', `${G.contenders.filter(x => x.alive).length} souls remain. Loot, rise, survive the Pale.`);
};
G.hooks.onHoard = d => {
  spawnSack({ pos: d.pos.clone(), name: `Hoard of ${LORE.dragon}`, inv: { melee: null, bow: null, armor: null, helm: null, arrows: 30, wood: 0, bag: hoardItems() } });
};
G.hooks.onKill = (t, src) => {
  if (G.sandbox || !G.player) return;
  const alive = G.contenders.filter(c => c.alive);
  if (t === G.player && !G.overAt) { G.result = { won: false, place: alive.length + 1, killer: src?.name || (t.outside ? LORE.pale : 'the vale') }; G.overAt = G.realTime + 2.8; }
  else if (G.player.alive && alive.length === 1 && !G.overAt) { G.result = { won: true, place: 1 }; G.overAt = G.realTime + 2.0; }
};

export function updateMatch(dt) {
  const P = G.pale;
  if (P && P.active) {
    const ph = PALE_PHASES[P.i];
    if (ph) {
      if (P.stage === 'wait') { P.timer -= dt; P.next = ph.to; if (P.timer <= 0) { P.stage = 'shrink'; P.timer = ph.dur; P.r0 = P.r; P.x0 = P.x; P.z0 = P.z; P.dps = ph.dps; G.ui?.banner('THE PALE ADVANCES', 'Get inside the white ring on your map.'); sfx('whisper', null, 1); } }
      else { P.timer -= dt; const k = 1 - Math.max(0, P.timer) / ph.dur; P.r = lerp(P.r0, ph.to, k); P.x = lerp(P.x0, P.nx, k); P.z = lerp(P.z0, P.nz, k); if (P.timer <= 0) { P.i++; const n = PALE_PHASES[P.i]; if (n) { P.stage = 'wait'; P.timer = n.wait; pickNextCenter(); } } }
    }
    const pm = G.world.pale; pm.scale.set(Math.max(P.r, 0.5), 1, Math.max(P.r, 0.5)); pm.position.set(P.x, 0, P.z); pm.material.uniforms.uTime.value = G.time;
  }
  const R = G.outrider;
  if (R && R.alive && R.ai && !G.huntAnnounced && G.time >= R.ai.huntAt && !R.airborne) {
    G.huntAnnounced = true; R.ai.hunt = true;
    G.ui?.banner('A HORN SOUNDS', `${LORE.outrider} rides for you.`); sfx('horn', R.pos, 1);
  }
  if (!G.dragonSpawned && G.time >= G.dragonAt) {
    G.dragonSpawned = true;
    const a = Math.random() * 6.28;
    spawnDragon(Math.cos(a) * 430, Math.sin(a) * 430, { wild: true, alt: 90 });
    G.ui?.banner('A SHADOW CROSSES THE SUN', `${LORE.dragon}, ${LORE.dragonTitle}, wakes.`);
    sfx('roar', null, 0.8);
  }
  if (G.overAt && G.realTime >= G.overAt && G.mode !== 'over') { G.mode = 'over'; setMusic(G.result?.won ? 'victory' : 'death'); G.ui?.showOver(G.result); }
}

// ---------- Founder's Sandbox ----------
function near(dist) { const p = G.player, a = Math.random() * 6.28; return { x: p.pos.x + Math.cos(a) * dist, z: p.pos.z + Math.sin(a) * dist }; }
export const Tools = {
  horse(base = 'courser', tier = 2) { const p = G.player, f = { x: p.pos.x + Math.sin(Cam.yaw) * 4, z: p.pos.z + Math.cos(Cam.yaw) * 4 }; return spawnHorse(makeHorseItem(base, tier), f.x, f.z, Cam.yaw); },
  dragon() { const p = G.player, d = spawnDragon(p.pos.x + Math.sin(Cam.yaw) * 9, p.pos.z + Math.cos(Cam.yaw) * 9, { wild: false, landed: true }); d.owner = p; d.yaw = Cam.yaw + Math.PI; return d; },
  wildDragon() { const p = G.player; spawnDragon(p.pos.x + 160, p.pos.z + 40, { wild: true, alt: 70 }); sfx('roar', null, 0.8); },
  duelist(skill = 0.6) { const d = near(9); const b = makeBot(rollLot({ station: 'regnabo' }), { x: d.x, y: G.world.heightAt(d.x, d.z), z: d.z }, false); b.ai.skill = skill; b.inv.bow = null; b.ai.target = G.player; b.ai.state = 'fight'; refreshGear(b); return b; },
  rider() { const d = near(45); const b = makeBot(rollLot({ station: 'regno' }), { x: d.x, y: G.world.heightAt(d.x, d.z), z: d.z }, false); b.inv.bow = makeBow('steppe', 1); b.inv.arrows = 20; refreshGear(b); const h = spawnHorse(makeHorseItem('courser', 2), d.x + 2, d.z); mount(b, h); b.ai.target = G.player; b.ai.skill = 0.65; b.pendingHorse = null; return b; },
  brawl(n = 4) { const out = []; for (let i = 0; i < n; i++) { const d = near(22 + Math.random() * 8); out.push(makeBot(rollLot(), { x: d.x, y: G.world.heightAt(d.x, d.z), z: d.z }, false)); } out.forEach((b, i) => { b.ai.target = out[(i + 1) % out.length]; b.pendingHorse = null; }); return out; },
  give(kind) {
    const p = G.player, its = {
      wheel: [makeFated('melee')], longbow: [makeBow('longbow', 3), { kind: 'arrows', name: 'Arrows', tier: 0, count: 40 }],
      plate: [makeArmor('plate', 4), makeHelm('greathelm', 4)], wood: [{ kind: 'wood', name: 'Wood', tier: 0, count: 40 }],
      heals: [makeConsumable('draught', 3), makeConsumable('bread', 3)], egg: [makeEgg()], tithe: [makeFated('bow'), { kind: 'arrows', name: 'Arrows', tier: 0, count: 40 }],
    }[kind] || [];
    for (const it of its) { const r = giveItem(p, it); if (r) G.ui?.toast(r.msg, it.tier | 0); }
    refreshGear(p);
  },
  heal() { const p = G.player; p.hp = p.maxHp; p.stamina = p.maxStamina; },
  god() { G.god = !G.god; G.ui?.toast(G.god ? 'Invulnerable' : 'Mortal again', 0); },
  xp() { addXp(G.player, 400); },
};
