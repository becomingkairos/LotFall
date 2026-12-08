// Moving on foot, swimming, and falling from the sky at the start of a match.
import { G } from '../state.js';
import { damp, dampAngle, clamp } from '../core/math.js';
import { FX } from './fx.js';
import { sfx } from '../core/audio.js';

export function updateFoot(c, dt) {
  if (!c.alive || c.mount || c.dragon) return;
  if (c.airborne) return updateFall(c, dt);
  const I = c.intent, a = c.action;
  const mag = Math.min(1, Math.hypot(I.mx, I.mz));
  let speed = 4.3 * c.moveMul;
  const sprint = I.sprint && mag > 0.5 && c.stamina > 1 && a.type === 'idle';
  if (sprint) { speed = 6.9 * c.moveMul; c.stamina = Math.max(0, c.stamina - 9 * dt); c.stamDelay = 0.5; }
  if (a.type === 'block' || a.type === 'draw') speed = 2.2;
  if (a.type === 'attack') speed = 1.3;
  if (a.type === 'stagger') speed = 0.6;
  if (c.heal) speed = Math.min(speed, 3.0);
  if (c.slowT > 0) { c.slowT -= dt; speed *= 0.45; }
  const depth = G.world.waterDepth(c.pos.x, c.pos.z);
  const wasSwim = c.swim;
  c.swim = depth > 1.0;
  if (c.swim) speed = 2.4; else if (depth > 0.3) speed *= 0.7;
  if (c.swim !== wasSwim && c.isPlayer) FX.splash({ x: c.pos.x, y: G.world.WATER, z: c.pos.z }, 14);
  let vx = mag > 0.01 ? I.mx / Math.max(mag, 1e-6) * speed * mag : 0, vz = mag > 0.01 ? I.mz / Math.max(mag, 1e-6) * speed * mag : 0;
  if (a.type === 'dodge') { const k = 1 - a.t / a.dur; vx = a.dx * 9.5 * (0.35 + k); vz = a.dz * 9.5 * (0.35 + k); }
  if (a.type === 'attack' && a.t > a.dur * 0.3 && a.t < a.dur * 0.55) { vx += Math.sin(c.yaw) * 2.4; vz += Math.cos(c.yaw) * 2.4; }
  const kd = a.type === 'dodge' ? 30 : 12;
  c.vel.x = damp(c.vel.x, vx, kd, dt); c.vel.z = damp(c.vel.z, vz, kd, dt);
  let mvx = c.vel.x, mvz = c.vel.z;
  if (c.kb) { mvx += c.kb.x; mvz += c.kb.z; c.kb.x *= Math.exp(-8 * dt); c.kb.z *= Math.exp(-8 * dt); if (Math.abs(c.kb.x) + Math.abs(c.kb.z) < 0.05) c.kb = null; }
  const nx = c.pos.x + mvx * dt, nz = c.pos.z + mvz * dt;
  const h0 = G.world.heightAt(c.pos.x, c.pos.z), h1 = G.world.heightAt(nx, nz), step = Math.hypot(mvx, mvz) * dt;
  if (step > 1e-5 && (h1 - h0) / step > 1.3 && h1 - h0 > 0.04) { c.vel.x *= 0.2; c.vel.z *= 0.2; }
  else { c.pos.x = nx; c.pos.z = nz; }
  G.world.collide(c.pos, 0.38, { extra: G.bulwarkBoxes });
  for (const b of G.bulwarkBoxes) if (b.passFoot) {
    const dx = c.pos.x - b.x, dz = c.pos.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) c.slowT = 0.2;
  }
  for (const o of G.contenders) {
    if (o === c || !o.alive || o.mount || o.dragon || o.airborne) continue;
    const dx = c.pos.x - o.pos.x, dz = c.pos.z - o.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.8 && d > 1e-4) { const p = (0.8 - d) * 0.5; c.pos.x += dx / d * p; c.pos.z += dz / d * p; }
  }
  for (const h of G.horses) {
    if (!h.alive) continue;
    const dx = c.pos.x - h.pos.x, dz = c.pos.z - h.pos.z, d = Math.hypot(dx, dz);
    if (d < 1.2 && d > 1e-4) { c.pos.x = h.pos.x + dx / d * 1.2; c.pos.z = h.pos.z + dz / d * 1.2; }
  }
  c.pos.y = G.world.heightAt(c.pos.x, c.pos.z);
  if (c.swim) c.pos.y = Math.max(c.pos.y, G.world.WATER - 0.35);
  c.speed = Math.hypot(c.vel.x, c.vel.z);
  const strafing = a.type === 'block' || a.type === 'draw' || a.type === 'attack' || I.strafe;
  if (I.faceYaw != null && strafing) c.yaw = dampAngle(c.yaw, I.faceYaw, a.type === 'attack' ? 22 : 16, dt);
  else if (c.speed > 0.6 && a.type !== 'dodge') c.yaw = dampAngle(c.yaw, Math.atan2(c.vel.x, c.vel.z), 10, dt);
  if (c.isPlayer && c.speed > 1 && !c.swim) {
    c.stepT = (c.stepT || 0) + dt * c.speed * 0.45;
    if (c.stepT > 1) { c.stepT = 0; sfx('step', null, 0.6); }
  }
}

export function updateFall(c, dt) {
  const I = c.intent;
  const gy = G.world.heightAt(c.pos.x, c.pos.z);
  const alt = c.pos.y - gy;
  const glide = alt < 45;
  c.vel.y = damp(c.vel.y, glide ? -7 : -26, glide ? 3 : 1.5, dt);
  const sp = glide ? 9 : 17;
  c.vel.x = damp(c.vel.x, I.mx * sp, 2, dt); c.vel.z = damp(c.vel.z, I.mz * sp, 2, dt);
  c.pos.x += c.vel.x * dt; c.pos.z += c.vel.z * dt; c.pos.y += c.vel.y * dt;
  const r = Math.hypot(c.pos.x, c.pos.z); if (r > 500) { c.pos.x *= 500 / r; c.pos.z *= 500 / r; }
  if (Math.hypot(c.vel.x, c.vel.z) > 1) c.yaw = dampAngle(c.yaw, Math.atan2(c.vel.x, c.vel.z), 4, dt);
  c.speed = 0;
  if (Math.random() < 0.7) FX.trail({ x: c.pos.x, y: c.pos.y + 1, z: c.pos.z }, c.isPlayer ? [1, 0.85, 0.5, 0.9] : [0.9, 0.75, 0.55, 0.6]);
  const ng = G.world.heightAt(c.pos.x, c.pos.z);
  if (c.pos.y <= ng) {
    c.pos.y = ng; c.airborne = false; c.vel.set(0, 0, 0);
    if (G.world.waterDepth(c.pos.x, c.pos.z) > 0.2) FX.splash({ x: c.pos.x, y: G.world.WATER, z: c.pos.z }, 20); else FX.dust(c.pos, 26);
    sfx('land', c.pos);
    G.hooks.onLand?.(c);
  }
}
