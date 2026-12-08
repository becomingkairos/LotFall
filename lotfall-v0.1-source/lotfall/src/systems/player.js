// The player's controller and the third-person camera. Input → the same intent bots use.
import * as THREE from 'three';
import { G } from '../state.js';
import * as IN from '../core/input.js';
import { clamp, damp, yawTo, angleDiff } from '../core/math.js';
import { nearestContainer, isEmpty } from './containers.js';
import { nearestFreeHorse, mount, dismount } from './horses.js';
import { dragonMount, dragonDismount, canBond } from './dragon.js';
import { useHeal, chestPos } from './contenders.js';
import { BULWARKS, BULWARK_ORDER, placementFor, showGhost, hideGhost, placeBulwark } from './bulwarks.js';
import { listener } from '../core/audio.js';
import { tint } from '../content/tinctures.js';
import { LORE } from '../content/lore.js';

export const Cam = { yaw: 0, pitch: 0.28, dist: 4.4, target: new THREE.Vector3(), fov: 62, shake: 0, sens: 1 };
export const PlayerState = { build: null, ctx: null };
const dir = new THREE.Vector3(), tmp = new THREE.Vector3(), aim = new THREE.Vector3();

function context(p) {
  if (p.dragon) return { kind: 'dragonOff', label: p.dragon.landed ? 'Dismount' : 'Land (C) or leap', ok: true };
  if (p.mount) return { kind: 'horseOff', label: 'Dismount', ok: true };
  for (const d of G.dragons) {
    if (!d.alive || d.rider || !d.landed) continue;
    if (Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z) < 7.5) {
      const ok = canBond(p) || d.owner === p;
      return { kind: 'dragon', d, label: ok ? `Ride ${LORE.dragon}` : `${LORE.dragon} does not know you (needs Dragonmarked or a Wyrm Egg)`, ok };
    }
  }
  const h = nearestFreeHorse(p.pos, 2.8);
  if (h) return { kind: 'horse', h, label: `Mount ${tint(h.item.tier).name} ${h.item.name}`, ok: true, tier: h.item.tier };
  const c = nearestContainer(p.pos, 2.6, c => !isEmpty(c));
  if (c) return { kind: 'loot', c, label: c.type === 'chest' ? (c.opened ? 'Search coffer' : 'Open coffer') : `Loot ${c.name}`, ok: true };
  return null;
}

export function updatePlayer(dt) {
  const p = G.player; if (!p) return;
  const I = p.intent;
  const L = IN.look();
  const sens = (G.mobile ? 0.0045 : 0.0024) * Cam.sens;
  if (!G.modal) { Cam.yaw -= L.dx * sens; Cam.pitch = clamp(Cam.pitch + L.dy * sens, -0.95, 1.2); }
  if (!p.alive || G.modal || G.mode === 'over') {
    I.mx = I.mz = 0; I.attack = I.block = I.sprint = false; I.up = 0; hideGhost(); PlayerState.build = null;
    G.ui?.prompt(null);
    return;
  }
  const ax = IN.axis();
  const fx = Math.sin(Cam.yaw), fz = Math.cos(Cam.yaw), rx = -Math.cos(Cam.yaw), rz = Math.sin(Cam.yaw);
  I.mx = fx * ax.z + rx * ax.x; I.mz = fz * ax.z + rz * ax.x;
  I.sprint = IN.held('sprint');
  I.up = p.dragon ? (IN.held('up') ? 1 : IN.held('down') ? -1 : 0) : 0;
  I.faceYaw = Cam.yaw;
  I.aimPitch = -Cam.pitch + 0.12;
  // aim: where the crosshair meets the world
  G.camera.getWorldDirection(dir);
  let tHit = 240;
  for (let t = 2; t < 240; t += t < 30 ? 1 : 3) { tmp.copy(G.camera.position).addScaledVector(dir, t); if (tmp.y < G.world.heightAt(tmp.x, tmp.z)) { tHit = t; break; } }
  for (const o of G.contenders) {
    if (o === p || !o.alive) continue;
    const cp = chestPos(o); tmp.copy(cp).sub(G.camera.position);
    const along = tmp.dot(dir); if (along < 0 || along > tHit) continue;
    if (tmp.addScaledVector(dir, -along).length() < 0.7) tHit = along;
  }
  aim.copy(G.camera.position).addScaledVector(dir, tHit);
  I.aimDir = p.dragon ? dir.clone() : aim.clone().sub(chestPos(p).add(tmp.set(0, 0.25, 0))).normalize();

  // building
  if (IN.tapped('build') && !p.mount && !p.dragon) {
    const i = BULWARK_ORDER.indexOf(PlayerState.build);
    PlayerState.build = i === BULWARK_ORDER.length - 1 ? null : BULWARK_ORDER[i + 1];
    G.ui?.buildBar(PlayerState.build);
  }
  if (PlayerState.build && (p.mount || p.dragon)) PlayerState.build = null;
  const building = !!PlayerState.build;
  I.attack = IN.held('attack') && !building;
  I.block = IN.held('block') && !building;
  I.dodge = IN.tapped('dodge') && !p.dragon;
  if (building) {
    const pl = placementFor(p, PlayerState.build, Cam.yaw);
    showGhost(PlayerState.build, pl);
    if (IN.tapped('attack') || (IN.held('attack') && !p._bHeld)) {
      if (placeBulwark(p, PlayerState.build, pl)) G.ui?.toast(`${BULWARKS[PlayerState.build].name} planted (−${BULWARKS[PlayerState.build].cost} wood)`, 0, 'wood');
      else G.ui?.toast(p.inv.wood < BULWARKS[PlayerState.build].cost ? `Need ${BULWARKS[PlayerState.build].cost} wood — strike trees to gather it` : 'Can\'t build there', 0);
    }
    p._bHeld = IN.held('attack');
    if (IN.held('block') || IN.tapped('pause')) { PlayerState.build = null; G.ui?.buildBar(null); }
  } else { hideGhost(); p._bHeld = false; }

  // melee soft-lock: turn toward the nearest foe in front when you swing
  if (p.weapon === 'melee' && (I.attack || p.action.type === 'attack')) {
    let best = null, bd = (p.inv.melee?.stats.reach || 2) + 1.8;
    for (const o of G.contenders) {
      if (o === p || !o.alive) continue;
      const dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(angleDiff(Cam.yaw, yawTo(dx, dz))) < 1.2) { bd = d; best = o; }
    }
    if (best) I.faceYaw = yawTo(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
  }
  // weapons + items
  if (IN.tapped('swap') && p.inv.melee && p.inv.bow && !p.dragon) { p.weapon = p.weapon === 'melee' ? 'bow' : 'melee'; p.action = { type: 'idle', t: 0, dur: 0 }; G.ui?.toast(p.weapon === 'bow' ? p.inv.bow.name : p.inv.melee.name, (p.weapon === 'bow' ? p.inv.bow : p.inv.melee).tier); }
  if (IN.tapped('slot1') && p.inv.melee) { p.weapon = 'melee'; p.action = { type: 'idle', t: 0, dur: 0 }; }
  if (IN.tapped('slot2') && p.inv.bow) { p.weapon = 'bow'; p.action = { type: 'idle', t: 0, dur: 0 }; }
  if (IN.tapped('heal')) useHeal(p);
  if (IN.tapped('bag')) G.ui?.toggleInventory();
  if (IN.tapped('tools') && G.sandbox) G.ui?.toggleTools();
  // context action
  const ctx = context(p);
  PlayerState.ctx = ctx;
  G.ui?.prompt(ctx ? ctx.label : null, ctx ? ctx.ok : true, ctx?.tier);
  if (IN.tapped('interact') && ctx) {
    if (ctx.kind === 'dragonOff') {
      const alt = p.dragon.pos.y - G.world.heightAt(p.dragon.pos.x, p.dragon.pos.z);
      if (p.dragon.landed || alt < 8) { if (!p.dragon.landed) { p.dragon.landed = true; p.dragon.speed = 0; } dragonDismount(p); }
      else dragonDismount(p);
    } else if (ctx.kind === 'horseOff') dismount(p);
    else if (ctx.kind === 'dragon' && ctx.ok) dragonMount(p, ctx.d);
    else if (ctx.kind === 'horse') mount(p, ctx.h);
    else if (ctx.kind === 'loot') G.ui?.openLoot(ctx.c);
  }
  IN.setTouchContext({ mode: p.dragon ? 'dragon' : p.mount ? 'horse' : 'foot', use: ctx ? ctx.label.split(' ')[0] : 'Use', attack: p.dragon ? 'Fire' : building ? 'Place' : p.weapon === 'bow' ? 'Draw' : 'Strike' });
}

export function updateCamera(dt) {
  const p = G.player;
  const cam = G.camera;
  if (!p) return;
  let tx, ty, tz, dist, shoulder = 0.38;
  const aiming = p.action.type === 'draw' || (p.weapon === 'bow' && IN.held('block') && !G.mobile);
  if (p.dragon) { tx = p.dragon.pos.x; ty = p.dragon.pos.y + 4.8; tz = p.dragon.pos.z; dist = 15; shoulder = 0; }
  else if (p.mount) { tx = p.mount.pos.x; ty = p.mount.pos.y + 2.9; tz = p.mount.pos.z; dist = aiming ? 4 : 6.3; shoulder = aiming ? 0.7 : 0.3; }
  else if (p.airborne) { tx = p.pos.x; ty = p.pos.y + 1.5; tz = p.pos.z; dist = 10; shoulder = 0; }
  else { tx = p.pos.x; ty = p.pos.y + (p.swim ? 0.9 : 1.62); tz = p.pos.z; dist = aiming ? 2.5 : 4.3; shoulder = aiming ? 0.6 : 0.38; }
  if (!p.alive) { dist = 7; shoulder = 0; }
  const k = p.airborne || p.dragon ? 8 : 20;
  Cam.target.x = damp(Cam.target.x, tx, k, dt); Cam.target.y = damp(Cam.target.y, ty, k, dt); Cam.target.z = damp(Cam.target.z, tz, k, dt);
  if (Cam.target.distanceTo(tmp.set(tx, ty, tz)) > 25) Cam.target.set(tx, ty, tz);
  Cam.dist = damp(Cam.dist, dist, 6, dt);
  const cp = Math.cos(Cam.pitch), sp = Math.sin(Cam.pitch);
  const rx = -Math.cos(Cam.yaw), rz = Math.sin(Cam.yaw);
  let x = Cam.target.x - Math.sin(Cam.yaw) * cp * Cam.dist + rx * shoulder;
  let z = Cam.target.z - Math.cos(Cam.yaw) * cp * Cam.dist + rz * shoulder;
  let y = Cam.target.y + sp * Cam.dist;
  // keep trees from swallowing the camera: pull in to the first canopy/trunk on the line of sight
  if (!p.dragon && !p.airborne) {
    const tx0 = Cam.target.x + rx * shoulder, tz0 = Cam.target.z + rz * shoulder, ty0 = Cam.target.y;
    let best = 1;
    for (const tr of G.world.flora.near((tx0 + x) / 2, (tz0 + z) / 2, Cam.dist / 2 + 4)) {
      const cr = (tr.pine ? 1.9 : 2.7) * tr.s, cy = tr.y + tr.h * (tr.pine ? 0.55 : 0.68);
      for (let k = 0.2; k <= 1.0001; k += 0.1) {
        const px = tx0 + (x - tx0) * k, py = ty0 + (y - ty0) * k, pz = tz0 + (z - tz0) * k;
        const inCanopy = Math.hypot(px - tr.x, (py - cy) * 1.3, pz - tr.z) < cr;
        const inTrunk = Math.hypot(px - tr.x, pz - tr.z) < tr.r + 0.25 && py < cy;
        if (inCanopy || inTrunk) { best = Math.min(best, k - 0.1); break; }
      }
    }
    if (best < 1) { const k = Math.max(0.15, best); x = tx0 + (x - tx0) * k; y = ty0 + (y - ty0) * k; z = tz0 + (z - tz0) * k; }
  }
  const gh = G.world.heightAt(x, z) + 0.45;
  if (y < gh) y = gh;
  if (Cam.shake > 0) { Cam.shake = Math.max(0, Cam.shake - dt * 2); x += (Math.random() - 0.5) * Cam.shake; y += (Math.random() - 0.5) * Cam.shake; }
  cam.position.set(x, y, z);
  cam.lookAt(Cam.target.x + rx * shoulder, Cam.target.y, Cam.target.z + rz * shoulder);
  const fast = (p.mount && Math.abs(p.mount.speed) > 10) || (p.dragon && p.dragon.speed > 28) || (p.speed > 6);
  const fov = aiming ? 52 : fast ? 70 : 62;
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); }
  listener.x = cam.position.x; listener.y = cam.position.y; listener.z = cam.position.z; listener.yaw = Cam.yaw;
}
