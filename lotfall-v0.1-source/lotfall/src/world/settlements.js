// Wendmere village, the bridge over the Sallow, Ravensmoor Keep and Ember Hollow.
// Static geometry is merged per material so the whole village costs a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/rng.js';
import { POI, BRIDGE, WATER } from './terrain.js';

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
  return t;
}
const rr = mulberry32(777);
function speckle(ctx, w, h, n, a) { for (let i = 0; i < n; i++) { const v = (rr() * 60) | 0; ctx.fillStyle = `rgba(${v},${v},${v},${a})`; ctx.fillRect(rr() * w, rr() * h, 1 + rr() * 3, 1 + rr() * 3); } }

const TEX = {
  plaster: () => canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#d6c9ae'; x.fillRect(0, 0, w, h); speckle(x, w, h, 2500, 0.08);
    x.fillStyle = '#3b2a1d';
    x.fillRect(0, 0, w, 14); x.fillRect(0, h - 16, w, 16); x.fillRect(0, 0, 14, h); x.fillRect(w - 14, 0, 14, h);
    x.fillRect(w / 2 - 7, 0, 14, h); x.fillRect(0, h * 0.48, w, 11);
    x.lineWidth = 11; x.strokeStyle = '#3b2a1d';
    x.beginPath(); x.moveTo(14, h * 0.48); x.lineTo(w / 2 - 7, 14); x.moveTo(w - 14, h * 0.48); x.lineTo(w / 2 + 7, 14); x.stroke();
    x.fillStyle = '#1b1612'; x.fillRect(w * 0.6, h * 0.58, w * 0.22, h * 0.22); x.fillStyle = '#3b2a1d'; x.fillRect(w * 0.705, h * 0.58, 5, h * 0.22);
    x.fillStyle = 'rgba(255,190,110,0.35)'; x.fillRect(w * 0.6 + 4, h * 0.58 + 4, w * 0.22 - 8, h * 0.22 - 8);
  }),
  thatch: () => canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#7d6a3e'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 80 + rr() * 90; x.strokeStyle = `rgba(${v + 40},${v + 20},${v * 0.5},0.5)`; x.beginPath(); const px = rr() * w, py = rr() * h; x.moveTo(px, py); x.lineTo(px + (rr() - 0.5) * 3, py + 10 + rr() * 16); x.stroke(); }
    for (let y = 0; y < h; y += 32) { x.fillStyle = 'rgba(40,30,15,0.35)'; x.fillRect(0, y, w, 3); }
  }, 2),
  stone: () => canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#7d776d'; x.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 5; col++) {
      const bw = w / 4, bh = h / 8, ox = (row % 2) * bw / 2;
      const g = 95 + rr() * 50; x.fillStyle = `rgb(${g},${g * 0.96},${g * 0.9})`;
      x.fillRect(col * bw - ox + 2, row * bh + 2, bw - 4, bh - 4);
    }
    speckle(x, w, h, 3000, 0.12);
  }, 1),
  planks: () => canvasTex(128, 128, (x, w, h) => {
    for (let i = 0; i < 8; i++) { const g = 70 + rr() * 30; x.fillStyle = `rgb(${g + 20},${g},${g * 0.7})`; x.fillRect(0, i * 16, w, 15); }
    speckle(x, w, h, 600, 0.15);
  }),
};

export function createSettlements(scene, terrain) {
  const tex = { plaster: TEX.plaster(), thatch: TEX.thatch(), stone: TEX.stone(), planks: TEX.planks() };
  const mats = {
    plaster: new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.95 }),
    thatch: new THREE.MeshStandardMaterial({ map: tex.thatch, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.92 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.planks, color: '#9a8a78', roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2e2219', roughness: 0.9 }),
    hay: new THREE.MeshStandardMaterial({ color: '#b8973e', roughness: 1 }),
    bone: new THREE.MeshStandardMaterial({ color: '#d8cfbd', roughness: 0.7 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d9a62e', roughness: 0.25, metalness: 1, emissive: 0x3a2400, emissiveIntensity: 0.6 }),
    cloth: new THREE.MeshStandardMaterial({ color: '#8a2e24', roughness: 0.9, side: THREE.DoubleSide }),
  };
  const bins = {}; Object.keys(mats).forEach(k => bins[k] = []);
  const boxes = [], circles = [], chestSpots = [], stableSpots = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  function put(bin, geo, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E); M.compose(P.set(x, y, z), Q, S);
    g.applyMatrix4(M); bins[bin].push(g);
  }
  // local->world helper for an object frame
  function frame(ox, oy, oz, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    return (lx, ly, lz) => [ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c];
  }
  function box(bin, w, h, d, f, lx, ly, lz, ry, rx = 0, rz = 0) { const [x, y, z] = f(lx, ly, lz); put(bin, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz); }

  // ---------- Wendmere ----------
  const V = POI.village;
  function house(x, z, ry, W, D, H, roofH) {
    const y = terrain.heightAt(x, z) - 0.15, f = frame(x, y, z, ry);
    box('plaster', W, H, D, f, 0, H / 2, 0, ry);
    const shape = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, roofH)]);
    const gable = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-W / 2, H, 0);
    { const [gx, gy, gz] = f(0, 0, 0); put('plaster', gable, gx, gy - y + y, gz, ry); }
    const a = Math.atan2(roofH, D / 2), L = Math.hypot(D / 2, roofH) + 0.6;
    for (const s of [1, -1]) box('thatch', W + 0.8, 0.25, L, f, 0, H + roofH / 2 + 0.08, s * (D / 4 + 0.08), ry, s * a);
    box('stone', 0.7, roofH + 1.4, 0.7, f, W * 0.3, H + roofH * 0.55, -D * 0.12, ry);
    box('dark', 1.15, 2.05, 0.1, f, 0, 1.02, D / 2 + 0.05, ry);
    box('dark', W + 0.1, 0.18, D + 0.1, f, 0, 0.09, 0, ry);
    boxes.push({ x, z, hw: W / 2 + 0.1, hd: D / 2 + 0.1, ry, kind: 'house' });
    const [cx, , cz] = f(1.6, 0, D / 2 + 1.3);
    return { door: [cx, cz] };
  }
  const ring = [[-2.55, 30], [-2.0, 26], [-0.95, 33], [-0.38, 26], [0.3, 34], [1.55, 27], [2.15, 34], [2.7, 27]];
  ring.forEach(([ang, rad], i) => {
    const x = V.x + Math.cos(ang) * rad, z = V.z + Math.sin(ang) * rad;
    const ry = Math.atan2(V.x - x, V.z - z);
    const W = 6 + rr() * 2.5, D = 5 + rr() * 1.5;
    const h = house(x, z, ry, W, D, 3.0 + rr() * 0.5, 2.2 + rr() * 0.8);
    if (i % 4 !== 3) chestSpots.push({ x: h.door[0], z: h.door[1], bias: 0, place: 'Wendmere' });
  });
  // tavern
  house(V.x + 6, V.z - 14, 0.35, 10, 7, 3.8, 3.2);
  chestSpots.push({ x: V.x + 4, z: V.z - 9.5, bias: 0.5, place: 'Wendmere tavern' });
  // well
  { const y = terrain.heightAt(V.x, V.z); put('stone', new THREE.CylinderGeometry(1.2, 1.3, 1.0, 14, 1, true), V.x, y + 0.5, V.z);
    put('dark', new THREE.CylinderGeometry(1.0, 1.0, 0.1, 14), V.x, y + 0.2, V.z);
    for (const s of [1, -1]) put('wood', new THREE.BoxGeometry(0.18, 2.6, 0.18), V.x + s * 1.1, y + 1.3, V.z);
    put('thatch', new THREE.ConeGeometry(1.8, 1.2, 4), V.x, y + 3.0, V.z, Math.PI / 4);
    circles.push({ x: V.x, z: V.z, r: 1.4 }); }
  // stable (open shed) + hay
  { const sx = V.x + 34, sz = V.z + 30, ry = -0.8, y = terrain.heightAt(sx, sz), f = frame(sx, y, sz, ry);
    for (const [px, pz] of [[-4, -2.5], [4, -2.5], [-4, 2.5], [4, 2.5], [0, -2.5]]) box('wood', 0.25, 3, 0.25, f, px, 1.5, pz, ry);
    box('thatch', 9.4, 0.25, 6.4, f, 0, 3.1, 0, ry, 0.12);
    box('wood', 8, 0.15, 0.1, f, 0, 1.0, -2.5, ry);
    for (let k = 0; k < 3; k++) { const [hx, hy, hz] = f(-2.5 + k * 2.2, 0.5, 4.5); put('hay', new THREE.CylinderGeometry(0.7, 0.7, 1.1, 12), hx, hy, hz, 0, 0, Math.PI / 2); }
    stableSpots.push(f(-2, 0, 0), f(2, 0, 0), f(0, 0, 6)); }
  // market stall
  { const mx = V.x - 8, mz = V.z + 6, ry = 1.2, y = terrain.heightAt(mx, mz), f = frame(mx, y, mz, ry);
    for (const [px, pz] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) box('wood', 0.12, 2.4, 0.12, f, px, 1.2, pz, ry);
    box('wood', 3.4, 0.12, 1.4, f, 0, 0.9, 0, ry);
    box('cloth', 3.8, 0.06, 2.6, f, 0, 2.45, 0, ry, 0.15); }
  // fences around fields east of the village
  for (let k = 0; k < 14; k++) {
    const x = V.x + 58 + k * 2.4, z = V.z - 22, y = terrain.heightAt(x, z);
    put('wood', new THREE.BoxGeometry(0.15, 1.1, 0.15), x, y + 0.55, z);
    put('wood', new THREE.BoxGeometry(2.4, 0.1, 0.06), x + 1.2, y + 0.85, z);
  }

  // ---------- Bridge over the Sallow ----------
  { const B = BRIDGE, step = 1.2;
    for (let x = B.x0; x < B.x1; x += step) {
      const x2 = Math.min(B.x1, x + step), y1 = terrain.heightAt(x, B.z), y2 = terrain.heightAt(x2 - 0.01, B.z);
      const ang = Math.atan2(y2 - y1, x2 - x);
      put('wood', new THREE.BoxGeometry(Math.hypot(x2 - x, y2 - y1) + 0.05, 0.25, B.hw * 2), (x + x2) / 2, (y1 + y2) / 2 - 0.13, B.z, 0, 0, ang);
    }
    for (let x = B.x0 + 3; x < B.x1 - 2; x += 3) {
      const y = terrain.heightAt(x, B.z);
      for (const s of [1, -1]) {
        put('dark', new THREE.BoxGeometry(0.2, 1.1, 0.2), x, y + 0.5, B.z + s * (B.hw - 0.15));
        put('wood', new THREE.BoxGeometry(3.05, 0.12, 0.12), x + 1.5, y + 1.0, B.z + s * (B.hw - 0.15));
      }
      if (y > WATER + 0.5 && terrain.terrainAt(x, B.z) < WATER) put('dark', new THREE.BoxGeometry(0.4, y - WATER + 3, 0.4), x, (y + WATER - 3) / 2, B.z);
    }
  }

  // ---------- Ravensmoor Keep ----------
  { const R = POI.ruin, y = R.top - 0.3, f = frame(R.x, y, R.z, 0.3);
    const walls = [[0, -9, 22, 1.4, 5.5], [-11, 0, 1.4, 18, 4.2], [11, -4, 1.4, 10, 6.0], [11, 7, 1.4, 4, 2.4], [-6, 9, 10, 1.4, 3.2], [7, 9, 4, 1.4, 1.8]];
    for (const [lx, lz, w, d, h] of walls) {
      box('stone', w, h, d, f, lx, h / 2, lz, 0.3);
      const [wx, , wz] = f(lx, 0, lz); boxes.push({ x: wx, z: wz, hw: w / 2, hd: d / 2, ry: 0.3, kind: 'wall' });
      for (let k = 0; k < Math.max(w, d) / 2.2; k++) {
        const along = -Math.max(w, d) / 2 + 1 + k * 2.2;
        if (rr() < 0.55) box('stone', 0.9, 0.8, 0.9, f, w > d ? lx + along : lx, h + 0.4, w > d ? lz : lz + along, 0.3);
      }
    }
    const [tx, , tz] = f(-11, 0, -9);
    put('stone', new THREE.CylinderGeometry(3.4, 3.8, 13, 16), tx, y + 6.5, tz);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; if (k % 3 !== 1) put('stone', new THREE.BoxGeometry(1.1, 1.2, 0.9), tx + Math.cos(a) * 3.1, y + 13.5, tz + Math.sin(a) * 3.1, -a); }
    circles.push({ x: tx, z: tz, r: 3.9 });
    for (const [lx, lz, b] of [[-5, -4, 1], [4, 2, 1], [-7, 5, 1.5], [6, -6, 1]]) { const [cx, , cz] = f(lx, 0, lz); chestSpots.push({ x: cx, z: cz, bias: b, place: 'Ravensmoor Keep' }); }
    // banner
    const [bx, , bz] = f(0, 0, 0); put('dark', new THREE.CylinderGeometry(0.07, 0.07, 7), bx, y + 3.5, bz); put('cloth', new THREE.PlaneGeometry(1.6, 2.4), bx + 0.85, y + 5.6, bz);
  }

  // ---------- Ember Hollow (the dragon's hoard) ----------
  { const H = POI.hollow, y = H.floor;
    for (let k = 0; k < 7; k++) { // rib arcs of an old giant
      const lz = -6 + k * 2.2, s = 1 - Math.abs(k - 3) * 0.12;
      for (const side of [1, -1]) for (let j = 0; j < 5; j++) {
        const a = j / 5 * Math.PI * 0.5;
        put('bone', new THREE.CapsuleGeometry(0.22 * s, 1.4 * s, 3, 6), H.x + 8 + side * (Math.sin(a) * 3.2 * s), y + Math.cos(a) * 3.4 * s, H.z + lz, 0, 0, side * (a + 0.3));
      }
    }
    put('bone', new THREE.SphereGeometry(2.2, 10, 8), H.x - 9, y + 1.1, H.z + 6);
    for (let k = 0; k < 26; k++) { const a = rr() * 6.28, d = rr() * 10; put('gold', new THREE.CylinderGeometry(0.6 + rr() * 1.2, 1.2 + rr() * 1.6, 0.3 + rr() * 0.7, 9), H.x + Math.cos(a) * d - 2, y + 0.15, H.z + Math.sin(a) * d - 3); }
    for (const [lx, lz] of [[-4, -8], [5, -9], [-1, 7]]) chestSpots.push({ x: H.x + lx, z: H.z + lz, bias: 2, place: 'Ember Hollow' });
  }

  // merge + add
  for (const k in bins) if (bins[k].length) {
    const geo = mergeGeometries(bins[k]);
    const mesh = new THREE.Mesh(geo, mats[k]); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  }
  boxes.forEach(b => { b.c = Math.cos(b.ry); b.s = Math.sin(b.ry); });
  return { boxes, circles, chestSpots, stableSpots, mats };
}
