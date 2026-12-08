import * as THREE from 'three';
const cache = new Map();
// Cached standard materials keyed by look, so 16 knights don't make 400 materials.
export function mat(color, o = {}) {
  const key = color + '|' + (o.r ?? 0.8) + '|' + (o.m ?? 0) + '|' + (o.e ?? 0) + '|' + (o.ei ?? 1) + '|' + (o.side ?? 0) + '|' + (o.flat ? 1 : 0);
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.r ?? 0.8, metalness: o.m ?? 0,
      emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1,
      side: o.side ?? THREE.FrontSide, flatShading: !!o.flat,
    });
    cache.set(key, m);
  }
  return m;
}
const geos = new Map();
export const geo = (key, make) => { let g = geos.get(key); if (!g) { g = make(); geos.set(key, g); } return g; };
export function mesh(g, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = false; return o;
}
export function grp(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }
// a box whose top face is shrunk — blades, tapers
export function taperBox(w, h, d, tip = 0.2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * tip);
  g.computeVertexNormals();
  return g;
}
// cylinder between two points
export function limb(a, b, r, m) {
  const len = a.distanceTo(b);
  const o = new THREE.Mesh(geo('limb' + r.toFixed(3), () => new THREE.CylinderGeometry(r, r, 1, 6)), m);
  o.scale.y = len; o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return o;
}
