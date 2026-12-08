// River Sallow: one reflective plane at water level with drifting, tileable ripple normals.
import * as THREE from 'three';
import { SIZE, WATER } from './terrain.js';

function rippleNormals() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d'), img = ctx.createImageData(S, S);
  const waves = [[3, 1, 0.0], [1, 4, 1.3], [5, -2, 2.1], [-2, 6, 0.7], [7, 3, 2.9], [9, -7, 1.1], [-11, 4, 0.2]];
  const h = (u, v) => waves.reduce((a, [kx, ky, ph], i) => a + Math.sin(2 * Math.PI * (kx * u + ky * v) + ph) / (1 + i * 0.6), 0);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, e = 1 / S;
    const dx = (h(u + e, v) - h(u - e, v)) * 0.6, dy = (h(u, v + e) - h(u, v - e)) * 0.6;
    const l = Math.hypot(dx, dy, 1);
    const o = (y * S + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(SIZE / 14, SIZE / 14);
  return t;
}

export function createWater() {
  const normalMap = rippleNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(0.09, 0.17, 0.19, THREE.SRGBColorSpace),
    roughness: 0.07, metalness: 0.0, transparent: true, opacity: 0.84,
    normalMap, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = WATER; mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { mesh, update(t) { normalMap.offset.set(t * 0.006, t * 0.021); } };
}
