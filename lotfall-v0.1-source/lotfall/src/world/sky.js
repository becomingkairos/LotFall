// Golden-hour atmosphere: physical sky, warm sun with shadows, cool skylight, haze.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export function createSky(scene, renderer, quality) {
  const elevation = 11, azimuth = 200;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));

  const makeSky = () => {
    const s = new Sky();
    s.scale.setScalar(4500);
    const u = s.material.uniforms;
    u.turbidity.value = 4.2; u.rayleigh.value = 3.0; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.86;
    u.sunPosition.value.copy(sunDir);
    return s;
  };
  const sky = makeSky();
  scene.add(sky);

  // environment lighting from the same sky → metal swords and armor reflect the dusk
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(makeSky());
  scene.environment = pm.fromScene(envScene, 0, 0.1, 5000).texture;
  scene.environmentIntensity = 0.65;

  // fog mixes after tone mapping, so it is given in display space to match the sky's horizon
  const fogColor = new THREE.Color(0.76, 0.78, 0.80);
  scene.fog = new THREE.FogExp2(fogColor, quality.fog);

  const hemi = new THREE.HemisphereLight(0xc4d4ff, 0x5a4630, 0.8);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffcf98, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 600;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun); scene.add(sun.target);

  function follow(p) {
    // snap to texel grid to stop shadow shimmer
    const step = 140 / quality.shadow;
    const x = Math.round(p.x / step) * step, z = Math.round(p.z / step) * step;
    sun.target.position.set(x, p.y, z);
    sun.position.set(x + sunDir.x * 300, p.y + sunDir.y * 300, z + sunDir.z * 300);
  }
  return { sky, sun, hemi, sunDir, follow, fogColor };
}
