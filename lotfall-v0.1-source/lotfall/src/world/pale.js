// The Pale: a wall of grave-fog that closes on the vale. Outside it, life drains away.
import * as THREE from 'three';

export function createPaleMesh() {
  const geo = new THREE.CylinderGeometry(1, 1, 700, 96, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.86, 0.89, 0.93) } },
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vW; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float a = atan(vW.z, vW.x);
        vec2 p = vec2(a * 40.0, vW.y * 0.05 - uTime * 0.12);
        float f = n(p) * 0.55 + n(p * 2.7 + uTime * 0.05) * 0.3 + n(p * 7.0) * 0.15;
        float low = 1.0 - smoothstep(0.0, 160.0, vW.y);
        float alpha = (0.18 + 0.42 * f) * (0.35 + 0.65 * low);
        gl_FragColor = vec4(uColor * (0.85 + 0.25 * f), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 5; mesh.frustumCulled = false;
  return mesh;
}
