// Forests, boulders and a world-anchored grass field that follows the player.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/rng.js';
import { smoothstep } from '../core/math.js';
import { WATER, noise as n2 } from './terrain.js';

const timeU = { value: 0 };
function windify(mat, strength, from) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = timeU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #endif
      float sw = sin(uTime * 1.4 + ip.x * 0.11 + ip.z * 0.07) + 0.4 * sin(uTime * 3.1 + ip.z * 0.3);
      float k = max(0.0, position.y - ${from.toFixed(2)}) * ${strength.toFixed(3)};
      transformed.x += sw * k; transformed.z += sw * k * 0.5;`);
  };
  return mat;
}

function jitter(geo, amt, r) {
  const p = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
    const j = seen.get(key);
    p.setXYZ(i, p.getX(i) + j[0], p.getY(i) + j[1], p.getZ(i) + j[2]);
  }
  geo.computeVertexNormals();
  return geo;
}
const prep = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };

export function createFlora(scene, terrain, quality, isBlocked) {
  const r = mulberry32(4242);
  // geometries
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 7).translate(0, 0.5, 0);
  const pineParts = [[2.3, 3.4, 3.0], [1.85, 3.0, 4.7], [1.4, 2.6, 6.1], [0.9, 2.1, 7.3]].map(([rad, h, y]) =>
    prep(new THREE.ConeGeometry(rad, h, 8).translate(0, y, 0)));
  const pineGeo = jitter(mergeGeometries(pineParts), 0.35, r);
  const oakParts = [[2.6, 0, 5.3, 0], [1.9, 1.5, 4.7, 0.5], [1.8, -1.3, 5.0, -0.6], [1.6, 0.2, 6.5, -0.4], [1.5, -0.3, 4.6, 1.3]].map(([rad, x, y, z]) =>
    prep(new THREE.IcosahedronGeometry(rad, 1).translate(x, y, z)));
  const oakGeo = jitter(mergeGeometries(oakParts), 0.5, r);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3726', roughness: 0.95 });
  const pineMat = windify(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), 0.012, 2.5);
  const oakMat = windify(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, flatShading: true }), 0.016, 3.0);

  const trees = [];
  const tries = quality.treeTries;
  for (let i = 0; i < tries; i++) {
    const x = (r() - 0.5) * 1080, z = (r() - 0.5) * 1080;
    if (Math.hypot(x, z) > 515) continue;
    const f = n2(x * 0.0055 + 11, z * 0.0055 - 3);
    if (!(f > 0.12 ? r() < 0.8 : r() < 0.025)) continue;
    const h = terrain.heightAt(x, z);
    if (h < WATER + 1.2 || h > 108) continue;
    if (terrain.normalAt(x, z).y < 0.8) continue;
    if (isBlocked(x, z, 4)) continue;
    const pine = h > 34 || n2(x * 0.01, z * 0.01) > 0.15;
    trees.push({ x, z, y: h - 0.2, pine, s: 0.75 + r() * 0.75, rot: r() * 6.28, hue: r(), shake: 0 });
  }
  const pines = trees.filter(t => t.pine), oaks = trees.filter(t => !t.pine);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const pineIM = new THREE.InstancedMesh(pineGeo, pineMat, Math.max(1, pines.length));
  const oakIM = new THREE.InstancedMesh(oakGeo, oakMat, Math.max(1, oaks.length));
  for (const im of [trunks, pineIM, oakIM]) { im.castShadow = true; im.receiveShadow = true; }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  const pineCols = ['#2c4a2a', '#26402a', '#34502c', '#3a4f2a'], oakCols = ['#4a6a2a', '#5a7230', '#6a7a32', '#7a7a34', '#8a6a2a'];
  function writeTree(t, tilt = 0) {
    e.set(tilt, t.rot, tilt * 0.5); q.setFromEuler(e);
    const th = t.pine ? 2.8 * t.s : 4.4 * t.s;
    m4.compose(v.set(t.x, t.y, t.z), q, sc.set(t.s * (t.pine ? 1 : 1.35), th, t.s * (t.pine ? 1 : 1.35)));
    trunks.setMatrixAt(t.ti, m4);
    m4.compose(v.set(t.x, t.y, t.z), q, sc.set(t.s, t.s, t.s));
    (t.pine ? pineIM : oakIM).setMatrixAt(t.fi, m4);
  }
  trees.forEach((t, i) => { t.ti = i; t.r = 0.32 * t.s + 0.12; t.h = (t.pine ? 8.4 : 7.6) * t.s; });
  pines.forEach((t, i) => { t.fi = i; c.set(pineCols[(t.hue * pineCols.length) | 0]); pineIM.setColorAt(i, c); });
  oaks.forEach((t, i) => { t.fi = i; c.set(oakCols[(t.hue * oakCols.length) | 0]); oakIM.setColorAt(i, c); });
  trees.forEach(t => writeTree(t));
  scene.add(trunks, pineIM, oakIM);

  // spatial hash for collisions / chopping
  const GRID = 10, grid = new Map();
  const key = (i, j) => i * 10007 + j;
  trees.forEach((t, i) => {
    const k = key(Math.floor(t.x / GRID), Math.floor(t.z / GRID));
    if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  });
  function near(x, z, rad = 3) {
    const out = [];
    const i0 = Math.floor((x - rad) / GRID), i1 = Math.floor((x + rad) / GRID), j0 = Math.floor((z - rad) / GRID), j1 = Math.floor((z + rad) / GRID);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = grid.get(key(i, j)); if (a) for (const ti of a) out.push(trees[ti]); }
    return out;
  }
  const shaking = new Set();
  function shake(t) { t.shake = 0.45; shaking.add(t); }

  // boulders
  const rockGeo = jitter(prep(new THREE.DodecahedronGeometry(1, 1)), 0.35, r);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true });
  const rocks = [];
  for (let i = 0; i < quality.rocks * 3 && rocks.length < quality.rocks; i++) {
    const x = (r() - 0.5) * 1100, z = (r() - 0.5) * 1100;
    if (Math.hypot(x, z) > 540) continue;
    const h = terrain.heightAt(x, z);
    if (h < WATER - 0.5) continue;
    if (isBlocked(x, z, 3)) continue;
    const ny = terrain.normalAt(x, z).y;
    const big = h > 60 || ny < 0.85 ? 1.8 : 1;
    rocks.push({ x, z, y: h, s: (0.35 + Math.pow(r(), 2.2) * 2.6) * big, rot: r() * 6.3, g: 0.75 + r() * 0.35 });
  }
  const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
  rocks.forEach((k, i) => {
    e.set(r() * 0.5, k.rot, r() * 0.5); q.setFromEuler(e);
    m4.compose(v.set(k.x, k.y - k.s * 0.35, k.z), q, sc.set(k.s * (0.9 + r() * 0.5), k.s * (0.6 + r() * 0.4), k.s));
    rockIM.setMatrixAt(i, m4); c.setRGB(0.42 * k.g, 0.40 * k.g, 0.37 * k.g, THREE.SRGBColorSpace); rockIM.setColorAt(i, c);
  });
  rockIM.castShadow = rockIM.receiveShadow = true;
  scene.add(rockIM);
  const rockColliders = rocks.filter(k => k.s > 1.1).map(k => ({ x: k.x, z: k.z, r: k.s * 0.85 }));

  // grass: world-anchored cells so nothing slides as you move
  const blade = [];
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.3, h = 0.45 + (b % 3) * 0.14, lean = 0.12 + (b % 2) * 0.1;
    const cx = Math.cos(a) * 0.06, cz = Math.sin(a) * 0.06, px = -Math.sin(a) * 0.045, pz = Math.cos(a) * 0.045;
    blade.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
  const gn = [], gc = [];
  for (let i = 0; i < blade.length / 3; i++) { gn.push(0, 1, 0); const tip = i % 3 === 2; gc.push(tip ? 1.15 : 0.45, tip ? 1.15 : 0.5, tip ? 1.0 : 0.4); }
  gGeo.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3));
  gGeo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const gMat = windify(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), 0.22, 0.0);
  const GR = quality.grassR, CELL = 2.0, PER = quality.grassPer;
  const maxG = Math.ceil(Math.PI * (GR / CELL) ** 2 * PER * 1.05);
  const grass = new THREE.InstancedMesh(gGeo, gMat, maxG);
  grass.receiveShadow = true; grass.frustumCulled = false; grass.count = 0;
  scene.add(grass);
  const gA = new THREE.Color('#6f9334'), gB = new THREE.Color('#9fa03c'), gDry = new THREE.Color('#bba658');
  let lastCx = 1e9, lastCz = 1e9;
  const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function placeGrass(px, pz) {
    let n = 0;
    const ci0 = Math.floor((px - GR) / CELL), ci1 = Math.floor((px + GR) / CELL), cj0 = Math.floor((pz - GR) / CELL), cj1 = Math.floor((pz + GR) / CELL);
    for (let i = ci0; i <= ci1; i++) for (let j = cj0; j <= cj1; j++) {
      for (let k = 0; k < PER; k++) {
        if (n >= maxG) break;
        const x = (i + hash(i, j, k * 3 + 1)) * CELL, z = (j + hash(i, j, k * 3 + 2)) * CELL;
        const d = Math.hypot(x - px, z - pz);
        if (d > GR) continue;
        const h = terrain.terrainAt(x, z);
        if (h < WATER + 0.25 || h > 95) continue;
        if (isBlocked(x, z, 0, true)) continue;
        const ny = terrain.normalAt(x, z, v).y;
        if (ny < 0.82) continue;
        const s = (0.7 + hash(i, j, k + 99) * 0.9) * smoothstep(GR, GR * 0.7, d);
        e.set(0, hash(i, j, k + 7) * 6.28, 0); q.setFromEuler(e);
        m4.compose(sc.set(x, h - 0.03, z), q, v.set(s, s * (0.8 + 0.6 * hash(i, j, k + 5)), s));
        grass.setMatrixAt(n, m4);
        c.copy(gA).lerp(gB, 0.5 + 0.5 * n2(x * 0.021, z * 0.021)).lerp(gDry, 0.5 * Math.max(0, n2(x * 0.009 + 3, z * 0.009)));
        grass.setColorAt(n, c);
        n++;
      }
    }
    grass.count = n;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  }

  function update(t, dt, focus) {
    timeU.value = t;
    if (focus && Math.hypot(focus.x - lastCx, focus.z - lastCz) > 7) { lastCx = focus.x; lastCz = focus.z; placeGrass(focus.x, focus.z); }
    if (shaking.size) {
      for (const tr of shaking) {
        tr.shake -= dt;
        writeTree(tr, tr.shake > 0 ? Math.sin(tr.shake * 40) * 0.05 * tr.shake : 0);
        if (tr.shake <= 0) shaking.delete(tr);
      }
      trunks.instanceMatrix.needsUpdate = pineIM.instanceMatrix.needsUpdate = oakIM.instanceMatrix.needsUpdate = true;
    }
  }
  return { trees, near, shake, rockColliders, update };
}
