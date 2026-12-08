// Combat: readable, Witcher-style. Light strike (tap), heavy strike (hold), block (hold),
// parry (block just before the blow lands), sidestep with brief invulnerability, bow with drop.
import * as THREE from 'three';
import { G } from '../state.js';
import { damage, spendStamina, chestPos } from './contenders.js';
import { damageHorse } from './horses.js';
import { damageDragon } from './dragon.js';
import { damageBulwark, bulwarkAt } from './bulwarks.js';
import { FX } from './fx.js';
import { sfx } from '../core/audio.js';
import { buildArrowMesh } from '../actors/gearMeshes.js';
import { angleDiff, yawTo, clamp, segVsVertical, segPointDist } from '../core/math.js';
import { randi } from '../core/rng.js';

const HEAVY_HOLD = 0.28;
export const STRIKE = [0.38, 0.66];
const idle = c => { c.action = { type: 'idle', t: 0, dur: 0 }; };
const free = c => c.action.type === 'idle' || c.action.type === 'block';

export function updateActions(c, dt) {
  const a = c.action, I = c.intent;
  a.t += dt;
  if (!c.alive) return;
  if (c.airborne || c.dragon) { c.prevAttack = I.attack; I.dodge = false; if (a.type !== 'idle') idle(c); return; }
  if ((a.type === 'attack' || a.type === 'stagger' || a.type === 'dodge') && a.t >= a.dur) {
    idle(c);
    if (c.queued && c.weapon === 'melee') { const h = c.queued === 'heavy'; c.queued = null; startAttack(c, h); }
  }
  if (c.action.type === 'attack') updateSwing(c);
  const pressed = I.attack && !c.prevAttack, released = !I.attack && c.prevAttack;
  if (c.weapon === 'melee' && c.inv.melee) {
    if (I.attack) c.attackHeld += dt;
    if (I.attack && c.attackHeld >= HEAVY_HOLD && !c.heavyFired) {
      c.heavyFired = true;
      if (free(c)) startAttack(c, true); else if (c.action.type === 'attack') c.queued = 'heavy';
    }
    if (released) {
      if (!c.heavyFired) { if (free(c)) startAttack(c, false); else if (c.action.type === 'attack' && c.action.t > c.action.dur * 0.45) c.queued = 'light'; }
      c.attackHeld = 0; c.heavyFired = false;
    }
    if (!I.attack && !released) { c.attackHeld = 0; c.heavyFired = false; }
    if (I.block && c.action.type === 'idle') { c.action = { type: 'block', t: 0, dur: 0 }; c.blockStart = G.time; }
    else if (!I.block && c.action.type === 'block') idle(c);
  } else if (c.weapon === 'bow' && c.inv.bow) {
    if (pressed && free(c)) {
      if (c.inv.arrows <= 0) { if (c.isPlayer) G.ui?.toast('No arrows — loot some', 0); }
      else { c.action = { type: 'draw', t: 0, dur: 0, drawTime: c.inv.bow.stats.draw * c.stats.drawMul }; sfx('draw', c.pos); }
    }
    if (c.action.type === 'draw') { if (released) { fireFromDraw(c); idle(c); } else if (I.block && c.isPlayer && !G.mobile) { /* RMB = aim zoom on PC */ } }
  }
  if (I.dodge && free(c) && !c.mount && c.stamina >= 16) startDodge(c);
  I.dodge = false;
  c.prevAttack = I.attack;
}

export function startAttack(c, heavy) {
  const w = c.inv.melee; if (!w) return;
  const cost = heavy ? 24 : 12;
  if (c.stamina < cost * 0.35) { if (c.isPlayer) G.ui?.toast('Too winded to swing', 0); return; }
  spendStamina(c, cost);
  c.variant = (c.variant | 0) ^ 1;
  const dur = (heavy ? w.stats.swing * 1.65 : w.stats.swing) * c.stats.swingMul;
  let side = 0;
  if (c.mount && c.intent.faceYaw != null) side = angleDiff(c.mount.yaw, c.intent.faceYaw) > 0 ? 1 : -1;
  c.action = { type: 'attack', t: 0, dur, heavy, variant: c.variant, side, hit: new Set(), whoosh: false, chopped: false };
}

function updateSwing(c) {
  const a = c.action, k = a.t / a.dur;
  if (k >= STRIKE[0] - 0.04 && !a.whoosh) { a.whoosh = true; sfx('whoosh', c.pos, a.heavy ? 1.2 : 0.8); }
  if (k >= STRIKE[0] && k <= STRIKE[1]) doHits(c, a);
}

function facingYaw(c) { return c.mount ? (c.intent.faceYaw ?? c.mount.yaw) : c.yaw; }
function meleeDamage(att, a) {
  const w = att.inv.melee.stats;
  let dmg = w.wheel ? randi(w.dmgMin, w.dmgMax) : w.dmg;
  dmg *= att.stats.dmgMul * (1 + 0.03 * (att.level - 1)) * (a.heavy ? 1.8 : 1);
  if (att.mount) dmg += Math.abs(att.mount.speed) * 1.5;
  let riposte = false;
  if (att.riposteUntil > G.time) { dmg *= 1.5; riposte = true; att.riposteUntil = 0; }
  return { dmg, pen: w.pen, wheel: !!w.wheel, riposte };
}

function doHits(att, a) {
  const w = att.inv.melee.stats;
  const reach = w.reach + (att.mount ? 0.9 : 0) + 0.35;
  const yaw = facingYaw(att), cone = att.mount ? 1.95 : 1.05;
  const ap = chestPos(att);
  for (const t of G.contenders) {
    if (t === att || !t.alive || a.hit.has(t)) continue;
    const dx = t.pos.x - att.pos.x, dz = t.pos.z - att.pos.z, d = Math.hypot(dx, dz);
    if (d > reach + (t.mount ? 0.7 : 0)) continue;
    if (Math.abs(angleDiff(yaw, yawTo(dx, dz))) > cone) continue;
    if (Math.abs(chestPos(t).y - ap.y) > 2.1) continue;
    a.hit.add(t);
    resolveHit(att, t, a);
  }
  for (const h of G.horses) {
    if (!h.alive || h === att.mount || a.hit.has(h)) continue;
    const dx = h.pos.x - att.pos.x, dz = h.pos.z - att.pos.z, d = Math.hypot(dx, dz);
    if (d > reach + 0.9 || Math.abs(angleDiff(yaw, yawTo(dx, dz))) > cone) continue;
    if (h.rider && Math.hypot(h.rider.pos.x - att.pos.x, h.rider.pos.z - att.pos.z) <= reach + 0.7 && !a.hit.has(h.rider) && Math.random() < 0.6) continue;
    a.hit.add(h);
    const m = meleeDamage(att, a);
    damageHorse(h, m.dmg * 0.85, att);
    sfx('hit', h.pos);
  }
  for (const dr of G.dragons) {
    if (!dr.alive || dr === att.dragon || a.hit.has(dr)) continue;
    const dx = dr.pos.x - att.pos.x, dz = dr.pos.z - att.pos.z;
    if (Math.hypot(dx, dz) > reach + 3 || dr.pos.y - att.pos.y > 3.5) continue;
    a.hit.add(dr);
    damageDragon(dr, meleeDamage(att, a).dmg, att);
    FX.sparks(new THREE.Vector3(dr.pos.x, dr.pos.y + 2, dr.pos.z), 10);
    sfx('clash', dr.pos);
  }
  for (const b of G.bulwarks) {
    if (b.dead || a.hit.has(b)) continue;
    const dx = b.x - att.pos.x, dz = b.z - att.pos.z;
    if (Math.hypot(dx, dz) > reach + b.hw * 0.7 || Math.abs(angleDiff(yaw, yawTo(dx, dz))) > 1.2) continue;
    a.hit.add(b);
    damageBulwark(b, meleeDamage(att, a).dmg * 1.3, att);
  }
  if (!a.chopped && a.hit.size === 0 && !att.mount && a.t / a.dur > 0.5) {
    a.chopped = true;
    let best = null, bd = reach + 0.5;
    for (const tr of G.world.flora.near(att.pos.x, att.pos.z, 3)) {
      const dx = tr.x - att.pos.x, dz = tr.z - att.pos.z, d = Math.hypot(dx, dz) - tr.r;
      if (d < bd && Math.abs(angleDiff(yaw, yawTo(dx, dz))) < 0.9) { bd = d; best = tr; }
    }
    if (best) {
      const n = Math.round(w.chop * att.stats.chopMul * (a.heavy ? 2 : 1));
      att.inv.wood += n;
      G.world.flora.shake(best);
      FX.splinters(new THREE.Vector3(best.x, att.pos.y + 1.2, best.z), 8);
      sfx('wood', att.pos);
      if (att.isPlayer) G.ui?.toast(`+${n} wood`, 0, 'wood');
    }
  }
}

function faces(def, att) {
  const yaw = def.mount ? (def.intent.faceYaw ?? def.mount.yaw) : def.yaw;
  return Math.abs(angleDiff(yaw, yawTo(att.pos.x - def.pos.x, att.pos.z - def.pos.z))) < 1.45;
}

function resolveHit(att, def, a) {
  const m = meleeDamage(att, a);
  const contact = chestPos(def).lerp(chestPos(att), 0.4);
  if (def.action.type === 'block' && faces(def, att)) {
    const since = G.time - def.blockStart;
    const win = def.stats.parryWindow * (a.heavy ? 0.65 : 1);
    if (since <= win) {
      att.action = { type: 'stagger', t: 0, dur: 0.95 };
      def.riposteUntil = G.time + 1.4;
      def.stamina = Math.min(def.maxStamina, def.stamina + 12);
      FX.sparks(contact, 30, [1, 0.95, 0.7, 1]);
      sfx('parry', contact);
      if (def.isPlayer) { G.stats.parries++; G.test.parries++; G.ui?.banner('PARRY', 'Riposte ready — strike now for +50%'); }
      if (att.isPlayer) G.ui?.toast('Parried!', 0);
      return;
    }
    spendStamina(def, a.heavy ? 34 : 16);
    FX.sparks(contact, 12);
    sfx('clash', contact);
    if (def.stamina <= 0) { def.action = { type: 'stagger', t: 0, dur: 1.1 }; if (def.isPlayer || att.isPlayer) G.ui?.float(chestPos(def), 'guard broken', '#ffb347'); }
    damage(def, m.dmg * (a.heavy ? 0.4 : 0.1), att, { pen: m.pen, type: 'melee' });
    return;
  }
  damage(def, m.dmg, att, { pen: m.pen, type: 'melee', wheel: m.wheel });
  if (m.riposte && att.isPlayer) G.ui?.float(chestPos(def), 'riposte', '#ffd166');
  sfx('hit', contact);
  if (def.alive) {
    const da = def.action;
    if (da.type === 'attack' && da.t < da.dur * STRIKE[0] && !(da.heavy && da.t > da.dur * 0.3)) def.action = { type: 'stagger', t: 0, dur: 0.32 };
    else if (a.heavy && da.type !== 'attack') def.action = { type: 'stagger', t: 0, dur: 0.42 };
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z, l = Math.hypot(dx, dz) || 1;
    def.kb = { x: dx / l * (a.heavy ? 6 : 3), z: dz / l * (a.heavy ? 6 : 3) };
    if (def.ai) def.ai.hurtBy = att;
  }
}

function startDodge(c) {
  spendStamina(c, 16);
  let dx = c.intent.mx, dz = c.intent.mz;
  if (Math.hypot(dx, dz) < 0.2) { dx = -Math.sin(c.yaw); dz = -Math.cos(c.yaw); }
  const l = Math.hypot(dx, dz);
  c.action = { type: 'dodge', t: 0, dur: 0.42, dx: dx / l, dz: dz / l };
  c.iframes = 0.32;
  sfx('whoosh', c.pos, 0.6);
}

// ---------- arrows ----------
const pool = [];
function arrowMesh() { const m = pool.pop() || buildArrowMesh(); m.visible = true; G.scene.add(m); return m; }
function freeArrow(A) { G.scene.remove(A.mesh); pool.push(A.mesh); }

export function fireFromDraw(c) {
  const a = c.action, bow = c.inv.bow; if (!bow) return;
  const frac = clamp(a.t / a.drawTime, 0, 1);
  if (frac < 0.22 || c.inv.arrows <= 0) return;
  c.inv.arrows--;
  const s = bow.stats;
  const speed = s.speed * (0.45 + 0.55 * frac) * c.stats.arrowSpeedMul;
  const dmg = s.dmg * (0.35 + 0.65 * frac) * c.stats.dmgMul;
  const o = chestPos(c); o.y += 0.25;
  const dir = c.intent.aimDir ? c.intent.aimDir.clone() : new THREE.Vector3(Math.sin(c.yaw), Math.sin(c.intent.aimPitch || 0), Math.cos(c.yaw));
  dir.normalize();
  o.addScaledVector(dir, 0.6);
  const spread = (c.mount && !s.mounted ? 0.035 : 0.006) + (c.ai ? c.ai.aimErr || 0 : 0);
  const shots = s.split && Math.random() < s.split ? [-0.07, 0, 0.07] : [0];
  for (const off of shots) {
    const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off + (Math.random() - 0.5) * spread * 2);
    d.y += (Math.random() - 0.5) * spread * 2;
    fireArrow(c, o.clone(), d.normalize(), speed, dmg);
  }
  sfx('release', c.pos);
}
export function fireArrow(shooter, origin, dir, speed, dmg) {
  const m = arrowMesh(); m.position.copy(origin);
  G.arrows.push({ pos: origin, vel: dir.multiplyScalar(speed), shooter, dmg, life: 6, stuck: false, mesh: m });
  if (G.arrows.length > 160) { const old = G.arrows.findIndex(x => x.stuck); if (old >= 0) { freeArrow(G.arrows[old]); G.arrows.splice(old, 1); } }
}
const tmpV = new THREE.Vector3();
export function updateArrows(dt) {
  for (let i = G.arrows.length - 1; i >= 0; i--) {
    const A = G.arrows[i];
    A.life -= dt;
    if (A.life <= 0) { freeArrow(A); G.arrows.splice(i, 1); continue; }
    if (A.stuck) continue;
    const p0 = A.pos.clone();
    A.vel.y -= 9.8 * dt;
    A.pos.addScaledVector(A.vel, dt);
    let done = false;
    for (const t of G.contenders) {
      if (t === A.shooter || !t.alive) continue;
      const bx = t.mount ? t.mount.seatWorld.x : t.dragon ? t.dragon.seatWorld.x : t.pos.x;
      const bz = t.mount ? t.mount.seatWorld.z : t.dragon ? t.dragon.seatWorld.z : t.pos.z;
      const base = t.mount ? t.mount.seatWorld.y - 1.0 : t.dragon ? t.dragon.seatWorld.y - 1.0 : t.pos.y + (t.swim ? -0.9 : 0);
      if (Math.abs(bx - A.pos.x) > 4 || Math.abs(bz - A.pos.z) > 4) continue;
      const top = base + 1.85, bottom = base + (t.mount ? 0.75 : 0.1);
      const r = segVsVertical(p0, A.pos, bx, bz, bottom, top);
      if (r.d < 0.42) {
        const head = r.y > top - 0.32;
        damage(t, A.dmg, A.shooter, { type: 'arrow', headshot: head, pen: 0.15 });
        if (A.shooter?.isPlayer) G.test.arrowHits++;
        if (t.ai) { t.ai.shotBy = A.shooter; t.ai.shotT = G.time; }
        sfx('thunk', A.pos);
        done = true; break;
      }
    }
    if (!done) for (const h of G.horses) {
      if (!h.alive || h === A.shooter?.mount) continue;
      if (Math.abs(h.pos.x - A.pos.x) > 4 || Math.abs(h.pos.z - A.pos.z) > 4) continue;
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), y = h.pos.y + 1.3;
      const r = segPointDist(h.pos.x - fx * 1.0, y, h.pos.z - fz * 1.0, h.pos.x + fx * 1.0, y, h.pos.z + fz * 1.0, A.pos.x, A.pos.y, A.pos.z);
      if (r.d < 0.6) { damageHorse(h, A.dmg, A.shooter); sfx('thunk', A.pos); done = true; break; }
    }
    if (!done) for (const dr of G.dragons) {
      if (!dr.alive || dr === A.shooter?.dragon) continue;
      tmpV.set(dr.pos.x, dr.pos.y + 2.6, dr.pos.z);
      if (tmpV.distanceTo(A.pos) < 2.8) { damageDragon(dr, A.dmg, A.shooter); sfx('thunk', A.pos); done = true; break; }
    }
    if (!done) { const b = bulwarkAt(A.pos); if (b) { damageBulwark(b, A.dmg * 0.25, A.shooter); A.stuck = true; A.life = 8; sfx('wood', A.pos, 0.6); } }
    if (!done && !A.stuck) for (const tr of G.world.flora.near(A.pos.x, A.pos.z, 2)) {
      if (Math.hypot(tr.x - A.pos.x, tr.z - A.pos.z) < tr.r + 0.1 && A.pos.y < tr.y + tr.h * 0.85) { A.stuck = true; A.life = 8; break; }
    }
    if (!done && !A.stuck) { const gh = G.world.heightAt(A.pos.x, A.pos.z); if (A.pos.y < gh) { A.pos.y = gh + 0.05; A.stuck = true; A.life = 8; if (G.world.waterDepth(A.pos.x, A.pos.z) > 0) { FX.splash(A.pos, 5); A.life = 0.2; } } }
    if (done) { freeArrow(A); G.arrows.splice(i, 1); continue; }
    A.mesh.position.copy(A.pos);
    if (!A.stuck) A.mesh.lookAt(tmpV.copy(A.pos).add(A.vel));
  }
}
export function clearArrows() { for (const A of G.arrows) freeArrow(A); G.arrows.length = 0; }
