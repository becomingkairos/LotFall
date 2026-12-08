// The vale of Varrow: a seeded heightfield with the river Sallow, a village plateau,
// a hill ruin, a dragon hollow, roads, and a mountain ring (the Spine) as the natural border.
import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { mulberry32 } from '../core/rng.js';
import { clamp, lerp, smoothstep, segPointDist } from '../core/math.js';

export const SIZE = 1200, HALF = 600, WATER = 2.0, SEED = 20261128;
const n2 = createNoise2D(mulberry32(SEED));
const n2b = createNoise2D(mulberry32(SEED + 7));
export const noise = n2;

export const POI = {
  village: { x: 120, z: -60, r: 50, h: 6.5 },
  ruin: { x: -250, z: 215, top: 0 },
  hollow: { x: 290, z: 250, r: 42, floor: 0 },
};
export const riverX = z => 70 * Math.sin(z * 0.0042 + 0.6) + 35 * Math.sin(z * 0.0113 + 2.1) - 40;
export const riverW = z => 11 + 4 * Math.sin(z * 0.01 + 1.0);
export const BRIDGE = (() => {
  const z = -60, rx = riverX(z), w = riverW(z);
  return { z, x0: rx - w - 9, x1: rx + w + 9, hw: 3.4, top: WATER + 1.9 };
})();

export const ROADS = [
  [[BRIDGE.x1, -60], [POI.village.x - 30, -60]],
  [[BRIDGE.x0, -60], [-90, 10], [-170, 120], [POI.ruin.x + 25, POI.ruin.z - 30]],
  [[POI.village.x + 20, -35], [200, 70], [POI.hollow.x - 25, POI.hollow.z - 40]],
  [[POI.village.x + 10, -100], [150, -230], [120, -330]],
  [[BRIDGE.x0, -60], [-150, -120], [-260, -160]],
];

function baseHeight(x, z) {
  let h = 0, amp = 19, f = 0.0024;
  for (let o = 0; o < 5; o++) { h += n2(x * f, z * f) * amp; amp *= 0.47; f *= 2.07; }
  h += 9 + 16 * Math.max(0, n2b(x * 0.0017, z * 0.0017));
  if (h < 3.6) h = 3.6 - (3.6 - h) * 0.08;
  const r = Math.hypot(x, z);
  const edge = smoothstep(360, 560, r);
  const ridge = 1 - Math.abs(n2b(x * 0.0045 + 40, z * 0.0045 - 17));
  h += edge * (55 + ridge * ridge * 120);
  return h;
}
POI.ruin.top = baseHeight(POI.ruin.x, POI.ruin.z) + 28;
POI.hollow.floor = Math.max(4.5, baseHeight(POI.hollow.x, POI.hollow.z) - 4);

export function roadDist(x, z) {
  let best = 1e9;
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i], [bx, bz] = road[i + 1];
    const r = segPointDist(ax, 0, az, bx, 0, bz, x, 0, z);
    if (r.d < best) best = r.d;
  }
  return best;
}

export function heightRaw(x, z) {
  let h = baseHeight(x, z);
  // ruin hill with a flat crown
  const R = POI.ruin, rd = Math.hypot(x - R.x, z - R.z);
  h += 28 * Math.pow(1 - smoothstep(0, 130, rd), 1.5);
  h = lerp(R.top, h, smoothstep(26, 46, rd));
  // ember hollow: a scorched bowl
  const H = POI.hollow, hd = Math.hypot(x - H.x, z - H.z);
  h = lerp(H.floor, h, smoothstep(H.r * 0.55, H.r * 1.35, hd));
  // village plateau
  const V = POI.village, vd = Math.hypot(x - V.x, z - V.z);
  h = lerp(V.h, h, smoothstep(V.r + 5, V.r + 45, vd));
  // river valley and channel
  const rx = riverX(z), w = riverW(z), d = Math.abs(x - rx);
  const valley = 3.7 + 1.1 * n2(x * 0.012, z * 0.012);
  h = lerp(valley, h, smoothstep(w + 4, w + 70, d));
  const bed = lerp(-1.4, WATER + 1.3, smoothstep(w * 0.5, w * 1.25, d));
  h = Math.min(h, bed);
  // roads are slightly sunk
  const rdist = roadDist(x, z);
  if (rdist < 4) h -= 0.12 * (1 - rdist / 4);
  return h;
}

const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const COL = {
  grassA: srgb(0.32, 0.42, 0.15), grassB: srgb(0.47, 0.50, 0.19), dry: srgb(0.62, 0.55, 0.29),
  dirt: srgb(0.37, 0.29, 0.19), sand: srgb(0.50, 0.45, 0.33), mud: srgb(0.24, 0.21, 0.16),
  rock: srgb(0.42, 0.40, 0.37), rockDark: srgb(0.25, 0.24, 0.23), snow: srgb(0.93, 0.95, 0.98),
  scorch: srgb(0.10, 0.08, 0.07), ember: srgb(0.28, 0.10, 0.04),
};

export function createTerrain(quality) {
  const N = quality.terrainN;
  const cell = SIZE / N, W1 = N + 1;
  const heights = new Float32Array(W1 * W1);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++)
    heights[j * W1 + i] = heightRaw(-HALF + i * cell, -HALF + j * cell);

  function gridH(i, j) { i = clamp(i, 0, N); j = clamp(j, 0, N); return heights[j * W1 + i]; }
  function terrainAt(x, z) {
    const fx = clamp((x + HALF) / cell, 0, N - 1e-4), fz = clamp((z + HALF) / cell, 0, N - 1e-4);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const ha = gridH(i, j), hb = gridH(i + 1, j), hc = gridH(i, j + 1), hd = gridH(i + 1, j + 1);
    if (u + v <= 1) return ha + (hb - ha) * u + (hc - ha) * v;
    return hd + (hc - hd) * (1 - u) + (hb - hd) * (1 - v);
  }
  const B = BRIDGE;
  const bW = terrainAt(B.x0, B.z), bE = terrainAt(B.x1, B.z);
  B.hW = bW; B.hE = bE;
  function deckAt(x) {
    if (x < B.x0 + 7) return lerp(bW, B.top, (x - B.x0) / 7);
    if (x > B.x1 - 7) return lerp(B.top, bE, (x - (B.x1 - 7)) / 7);
    return B.top;
  }
  function heightAt(x, z) {
    const t = terrainAt(x, z);
    if (x > B.x0 && x < B.x1 && Math.abs(z - B.z) < B.hw) return Math.max(t, deckAt(x));
    return t;
  }
  function normalAt(x, z, out = new THREE.Vector3()) {
    const e = 1.5;
    return out.set(terrainAt(x - e, z) - terrainAt(x + e, z), 2 * e, terrainAt(x, z - e) - terrainAt(x, z + e)).normalize();
  }

  // mesh
  const pos = new Float32Array(W1 * W1 * 3), col = new Float32Array(W1 * W1 * 3), uv = new Float32Array(W1 * W1 * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * W1 + i, x = -HALF + i * cell, z = -HALF + j * cell;
    pos[k * 3] = x; pos[k * 3 + 1] = heights[k]; pos[k * 3 + 2] = z;
    uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
  }
  const idx = new Uint32Array(N * N * 6);
  let p = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * W1 + i, b = a + 1, c = a + W1, d = c + 1;
    idx[p++] = a; idx[p++] = c; idx[p++] = b;
    idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal.array;
  const tmp = new THREE.Color();
  const V = POI.village, H = POI.hollow;
  for (let k = 0; k < W1 * W1; k++) {
    const x = pos[k * 3], h = pos[k * 3 + 1], z = pos[k * 3 + 2], ny = nrm[k * 3 + 1];
    tmp.copy(COL.grassA).lerp(COL.grassB, 0.5 + 0.5 * n2(x * 0.021, z * 0.021));
    tmp.lerp(COL.dry, 0.65 * smoothstep(0.25, 0.8, n2b(x * 0.007 + 5, z * 0.007)));
    const bank = 1 - smoothstep(WATER + 0.5, WATER + 1.9, h);
    if (bank > 0) tmp.lerp(h < WATER ? COL.mud : COL.sand, bank);
    const vd = Math.hypot(x - V.x, z - V.z);
    if (vd < V.r + 10) tmp.lerp(COL.dirt, (1 - smoothstep(V.r - 20, V.r + 10, vd)) * (0.45 + 0.4 * n2(x * 0.06, z * 0.06)));
    const rd = roadDist(x, z);
    if (rd < 4.5) tmp.lerp(COL.dirt, 0.9 * (1 - smoothstep(1.8, 4.5, rd)));
    let rock = smoothstep(0.84, 0.64, ny);
    rock = Math.max(rock, smoothstep(65, 110, h) * 0.85);
    if (rock > 0) { const rc = COL.rock.clone().lerp(COL.rockDark, 0.5 + 0.5 * n2(x * 0.03, z * 0.03)); tmp.lerp(rc, rock); }
    const snow = smoothstep(122, 150, h) * smoothstep(0.5, 0.78, ny);
    if (snow > 0) tmp.lerp(COL.snow, snow);
    const hd = Math.hypot(x - H.x, z - H.z);
    if (hd < H.r * 1.3) { const s = 1 - smoothstep(H.r * 0.4, H.r * 1.3, hd); tmp.lerp(COL.scorch, s * (0.7 + 0.3 * n2(x * 0.1, z * 0.1))); if (s > 0.6 && n2(x * 0.3, z * 0.3) > 0.55) tmp.lerp(COL.ember, 0.6); }
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, map: detailTexture() });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';

  // tiny colour map for the minimap
  const mm = document.createElement('canvas'); mm.width = mm.height = 256;
  const mctx = mm.getContext('2d'); const img = mctx.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const x = -HALF + (i + 0.5) * SIZE / 256, z = -HALF + (j + 0.5) * SIZE / 256;
    const gi = Math.round((x + HALF) / cell), gj = Math.round((z + HALF) / cell);
    const k = clamp(gj, 0, N) * W1 + clamp(gi, 0, N);
    const h = heights[k];
    let r = col[k * 3], g = col[k * 3 + 1], b = col[k * 3 + 2];
    if (h < WATER) { r = 0.05; g = 0.13; b = 0.2; }
    const shade = clamp(0.75 + (gridH(gi - 1, gj) - gridH(gi + 1, gj)) * 0.04, 0.5, 1.2);
    const o = (j * 256 + i) * 4;
    img.data[o] = Math.pow(clamp(r * shade, 0, 1), 1 / 2.2) * 255;
    img.data[o + 1] = Math.pow(clamp(g * shade, 0, 1), 1 / 2.2) * 255;
    img.data[o + 2] = Math.pow(clamp(b * shade, 0, 1), 1 / 2.2) * 255;
    img.data[o + 3] = 255;
  }
  mctx.putImageData(img, 0, 0);

  return { mesh, heightAt, terrainAt, normalAt, minimap: mm, cell, N };
}

function detailTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(236,236,236)'; ctx.fillRect(0, 0, 256, 256);
  const r = mulberry32(99);
  for (let i = 0; i < 2600; i++) {
    const x = r() * 256, y = r() * 256, s = 0.6 + r() * 2.6, v = 180 + r() * 75;
    ctx.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.25 + r() * 0.35})`;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      ctx.beginPath(); ctx.ellipse(x + ox, y + oy, s, s * (0.4 + r() * 0.8), r() * 3, 0, 6.3); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
