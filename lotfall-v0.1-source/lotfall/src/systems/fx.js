// Particles (sparks, dust, dragonfire, trails) — two pooled point clouds, additive and normal.
import * as THREE from 'three';
import { G } from '../state.js';

class Pool {
  constructor(max, additive) {
    this.max = max; this.i = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4); this.c1 = new Float32Array(max * 4);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sa = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('rgba', this.ca); g.setAttribute('size', this.sa);
    this.uScale = { value: 400 };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: this.uScale },
      vertexShader: `attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale;
        void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 6;
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, grav = 0, drag = 0) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3);
    this.life[i] = life; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.c0.set(c0, i * 4); this.c1.set(c1, i * 4); this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt) {
    const P = this.pa.array, C = this.ca.array, S = this.sa.array;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { S[i] = 0; continue; }
      this.life[i] -= dt;
      const k = 1 - Math.max(0, this.life[i]) / this.maxLife[i];
      const d = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - this.grav[i] * dt; this.v[i * 3 + 2] *= d;
      for (let a = 0; a < 3; a++) { this.p[i * 3 + a] += this.v[i * 3 + a] * dt; P[i * 3 + a] = this.p[i * 3 + a]; }
      for (let a = 0; a < 4; a++) C[i * 4 + a] = this.c0[i * 4 + a] + (this.c1[i * 4 + a] - this.c0[i * 4 + a]) * k;
      S[i] = this.life[i] > 0 ? this.s0[i] + (this.s1[i] - this.s0[i]) * k : 0;
    }
    this.pa.needsUpdate = this.ca.needsUpdate = this.sa.needsUpdate = true;
  }
}

let add, norm;
const R = Math.random;
export function initFx(scene, quality) {
  add = new Pool(quality.particles, true); norm = new Pool(Math.floor(quality.particles * 0.6), false);
  scene.add(add.points, norm.points);
}
export function resizeFx(h, fov) { const s = h / (2 * Math.tan(fov * Math.PI / 360)); if (add) { add.uScale.value = s; norm.uScale.value = s; } }
export function updateFx(dt) { if (add) { add.update(dt); norm.update(dt); } }

export const FX = {
  sparks(p, n = 14, col = [1, 0.8, 0.4, 1]) {
    for (let i = 0; i < n; i++) add.emit(p.x, p.y, p.z, (R() - 0.5) * 9, R() * 6, (R() - 0.5) * 9, 0.25 + R() * 0.3, 0.09, 0.02, col, [1, 0.3, 0.05, 0], 14, 1);
  },
  blood(p, n = 8) {
    for (let i = 0; i < n; i++) norm.emit(p.x, p.y, p.z, (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.4 + R() * 0.3, 0.07, 0.03, [0.45, 0.03, 0.02, 0.9], [0.25, 0.02, 0.02, 0], 12, 1);
  },
  dust(p, n = 10, col = [0.62, 0.55, 0.45, 0.45]) {
    for (let i = 0; i < n; i++) norm.emit(p.x + (R() - 0.5), p.y + 0.1, p.z + (R() - 0.5), (R() - 0.5) * 3, R() * 1.5, (R() - 0.5) * 3, 0.7 + R() * 0.6, 0.35, 1.3, col, [col[0], col[1], col[2], 0], -0.2, 2);
  },
  splinters(p, n = 14) {
    for (let i = 0; i < n; i++) norm.emit(p.x, p.y, p.z, (R() - 0.5) * 7, R() * 6, (R() - 0.5) * 7, 0.6 + R() * 0.4, 0.09, 0.07, [0.45, 0.32, 0.2, 1], [0.3, 0.2, 0.12, 0], 14, 0.5);
  },
  fire(o, dir, n = 6, speed = 26, carrier = null) {
    const cx = carrier ? carrier.x : 0, cy = carrier ? carrier.y : 0, cz = carrier ? carrier.z : 0;
    for (let i = 0; i < n; i++) {
      const s = speed * (0.8 + R() * 0.4), sp = 0.16;
      const vx = (dir.x + (R() - 0.5) * sp) * s + cx, vy = (dir.y + (R() - 0.5) * sp) * s + cy, vz = (dir.z + (R() - 0.5) * sp) * s + cz;
      add.emit(o.x, o.y, o.z, vx, vy, vz, 0.65 + R() * 0.35, 0.5, 3.2, [1, 0.85, 0.4, 0.9], [0.9, 0.18, 0.02, 0], -2, 1.6);
      if (R() < 0.3) norm.emit(o.x + vx * 0.03, o.y + vy * 0.03, o.z + vz * 0.03, (vx - cx) * 0.6 + cx, (vy - cy) * 0.6 + 2 + cy, (vz - cz) * 0.6 + cz, 1.2, 1.0, 4.0, [0.15, 0.12, 0.1, 0.35], [0.1, 0.1, 0.1, 0], -1.5, 1.2);
    }
  },
  embers(p, n = 6) {
    for (let i = 0; i < n; i++) add.emit(p.x + (R() - 0.5) * 2, p.y + R(), p.z + (R() - 0.5) * 2, (R() - 0.5), 1 + R() * 2, (R() - 0.5), 1 + R(), 0.12, 0.02, [1, 0.6, 0.2, 1], [1, 0.2, 0, 0], -0.5, 0.5);
  },
  trail(p, col = [1, 0.85, 0.5, 0.8]) {
    add.emit(p.x, p.y, p.z, (R() - 0.5) * 0.5, 0.5, (R() - 0.5) * 0.5, 1.4, 1.2, 0.1, col, [col[0], col[1] * 0.6, col[2] * 0.3, 0], 0, 0.5);
  },
  glow(p, col = [1, 0.8, 0.3, 1], n = 20) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28; add.emit(p.x + Math.cos(a) * 0.8, p.y + R() * 1.8, p.z + Math.sin(a) * 0.8, 0, 1.5 + R(), 0, 0.9 + R() * 0.5, 0.18, 0.02, col, [col[0], col[1], col[2], 0], 0, 0.3); }
  },
  splash(p, n = 12) {
    for (let i = 0; i < n; i++) norm.emit(p.x, p.y, p.z, (R() - 0.5) * 3, 2 + R() * 3, (R() - 0.5) * 3, 0.6, 0.15, 0.05, [0.8, 0.9, 1, 0.7], [0.8, 0.9, 1, 0], 12, 0.5);
  },
};
