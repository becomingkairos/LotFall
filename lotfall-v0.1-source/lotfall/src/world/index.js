// World facade: one object every system queries for ground, water, obstacles and places.
import * as THREE from 'three';
import { createTerrain, POI, BRIDGE, WATER, riverX, riverW, roadDist, HALF } from './terrain.js';
import { createSky } from './sky.js';
import { createWater } from './water.js';
import { createFlora } from './flora.js';
import { createSettlements } from './settlements.js';
import { createPaleMesh } from './pale.js';
import { createClouds } from './clouds.js';

export function createWorld(scene, renderer, quality) {
  const terrain = createTerrain(quality);
  scene.add(terrain.mesh);
  const sky = createSky(scene, renderer, quality);
  const water = createWater(); scene.add(water.mesh);

  function isBlocked(x, z, pad = 0, grass = false) {
    const V = POI.village, vd = Math.hypot(x - V.x, z - V.z);
    if (grass) {
      if (roadDist(x, z) < 2.4) return true;
      if (vd < V.r - 8 && ((x * 7.3 + z * 3.1) % 1 + 1) % 1 < 0.7) return true;
      if (Math.hypot(x - POI.hollow.x, z - POI.hollow.z) < POI.hollow.r * 0.9) return true;
      if (Math.hypot(x - POI.ruin.x, z - POI.ruin.z) < 16) return true;
      return false;
    }
    if (vd < V.r + 12 + pad) return true;
    if (Math.hypot(x - POI.ruin.x, z - POI.ruin.z) < 36 + pad) return true;
    if (Math.hypot(x - POI.hollow.x, z - POI.hollow.z) < POI.hollow.r + pad) return true;
    if (Math.abs(x - riverX(z)) < riverW(z) + 4 + pad) return true;
    if (roadDist(x, z) < 3.5 + pad) return true;
    return false;
  }

  const flora = createFlora(scene, terrain, quality, isBlocked);
  const town = createSettlements(scene, terrain);
  const pale = createPaleMesh(); scene.add(pale);
  const clouds = createClouds(sky.sunDir); scene.add(clouds.mesh);
  const circles = [...town.circles, ...flora.rockColliders];

  function waterDepth(x, z) { return WATER - terrain.terrainAt(x, z) - ((x > BRIDGE.x0 && x < BRIDGE.x1 && Math.abs(z - BRIDGE.z) < BRIDGE.hw) ? 99 : 0); }

  // push a circle (x,z,r) out of static obstacles; returns true if it collided
  function collide(p, r, opts = {}) {
    let hit = false;
    for (const t of flora.near(p.x, p.z, r + 1)) {
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), m = r + t.r;
      if (d < m && d > 1e-4) { p.x = t.x + dx / d * m; p.z = t.z + dz / d * m; hit = true; }
    }
    for (const c of circles) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) > c.r + r + 1 || Math.abs(dz) > c.r + r + 1) continue;
      const d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; hit = true; }
    }
    const list = opts.extra ? town.boxes.concat(opts.extra) : town.boxes;
    for (const b of list) {
      if (b.passFoot && !opts.horse) continue;
      const dx = p.x - b.x, dz = p.z - b.z;
      if (Math.abs(dx) > b.hw + b.hd + r + 1 || Math.abs(dz) > b.hw + b.hd + r + 1) continue;
      // into box local space (inverse of yaw rotation)
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const ex = b.hw + r, ez = b.hd + r;
      if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
        const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
        let nx = lx, nz = lz;
        if (px < pz) nx = Math.sign(lx || 1) * ex; else nz = Math.sign(lz || 1) * ez;
        p.x = b.x + nx * b.c + nz * b.s; p.z = b.z - nx * b.s + nz * b.c;
        hit = b; if (opts.onBox) opts.onBox(b);
      }
    }
    const rr = Math.hypot(p.x, p.z);
    if (rr > 530) { p.x *= 530 / rr; p.z *= 530 / rr; hit = true; }
    return hit;
  }

  function update(t, dt, focus) {
    water.update(t);
    flora.update(t, dt, focus);
    if (focus) sky.follow(focus);
    clouds.update(t, focus || { x: 0, z: 0 });
  }

  return {
    terrain, sky, flora, town, pale, water,
    heightAt: terrain.heightAt, terrainAt: terrain.terrainAt, normalAt: terrain.normalAt,
    waterDepth, collide, isBlocked, update, POI, HALF, WATER, minimap: terrain.minimap,
  };
}
