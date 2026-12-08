// A drifting cloud deck the contenders fall through at the start of every match.
import * as THREE from 'three';

export function createClouds(sunDir) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uSun: { value: sunDir.clone() } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(17.0,9.0); a*=0.5; } return s; }
      void main(){
        vec2 p = vW.xz * 0.0011 + vec2(uTime * 0.006, uTime * 0.0025);
        float c = fbm(p);
        float cov = smoothstep(0.57, 0.84, c);
        float lit = fbm(p + uSun.xz * 0.035);
        float d = length(vW.xz - cameraPosition.xz);
        float fade = 1.0 - smoothstep(1400.0, 3200.0, d);
        vec3 shadow = vec3(0.62, 0.62, 0.68), light = vec3(1.0, 0.9, 0.76);
        vec3 col = mix(shadow, light, clamp(0.55 + (c - lit) * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(col, cov * 0.85 * fade);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 200; mesh.renderOrder = 2; mesh.frustumCulled = false;
  return { mesh, update(t, cam) { mat.uniforms.uTime.value = t; mesh.position.x = cam.x; mesh.position.z = cam.z; } };
}
