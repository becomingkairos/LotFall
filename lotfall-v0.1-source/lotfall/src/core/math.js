// Conventions: yaw 0 faces +Z. forward = (sin yaw, 0, cos yaw). right = (-cos yaw, 0, sin yaw).
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const dampAngle = (a, b, k, dt) => a + angleDiff(a, b) * (1 - Math.exp(-k * dt));
export const yawTo = (dx, dz) => Math.atan2(dx, dz);
export const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const ease = {
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
};
// distance from point p to segment ab (3D, plain objects or Vector3)
export function segPointDist(ax, ay, az, bx, by, bz, px, py, pz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const l2 = abx * abx + aby * aby + abz * abz || 1e-9;
  let t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / l2;
  t = clamp(t, 0, 1);
  const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
  return { d: Math.hypot(px - cx, py - cy, pz - cz), t, x: cx, y: cy, z: cz };
}
// closest distance between segment (p0->p1) and vertical segment at (vx,vz) from y0 to y1
export function segVsVertical(p0, p1, vx, vz, y0, y1) {
  let best = { d: 1e9, y: 0 };
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const x = p0.x + (p1.x - p0.x) * t, y = p0.y + (p1.y - p0.y) * t, z = p0.z + (p1.z - p0.z) * t;
    const cy = clamp(y, y0, y1);
    const d = Math.hypot(x - vx, y - cy, z - vz);
    if (d < best.d) best = { d, y, x, z };
  }
  return best;
}
