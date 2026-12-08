// LOTFALL — bootstrap, screens, and the frame loop. Systems run in a fixed, explicit order.
import * as THREE from 'three';
import { G } from './state.js';
import { createWorld } from './world/index.js';
import { riverX } from './world/terrain.js';
import { initFx, updateFx, resizeFx } from './systems/fx.js';
import { initAudio, setMusic, setMuted, audioState, sfx } from './core/audio.js';
import * as IN from './core/input.js';
import { UI, updateHud, initHud, closePanel, Hooks } from './ui/hud.js';
import { initWheel, draw as drawWheel, spinTo, lotCardHTML } from './ui/wheel.js';
import { rollLot, baseStats, updateVitals, syncRig } from './systems/contenders.js';
import { startingKit } from './systems/loot.js';
import { prepareMatch, updateMatch, clearMatch, Tools } from './systems/match.js';
import { updatePlayer, updateCamera, Cam, PlayerState } from './systems/player.js';
import { updateBot } from './systems/ai.js';
import { updateActions, updateArrows } from './systems/combat.js';
import { updateFoot } from './systems/locomotion.js';
import { updateHorses } from './systems/horses.js';
import { updateDragons } from './systems/dragon.js';
import { updateBulwarks } from './systems/bulwarks.js';
import { updateContainers } from './systems/containers.js';
import { LORE } from './content/lore.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches || (('ontouchstart' in window) && Math.min(innerWidth, innerHeight) < 820);
const low = location.hash === '#low';
G.mobile = touch;
const Q = G.quality = (touch || low)
  ? { terrainN: 160, shadow: 1024, fog: 0.0026, treeTries: 7000, rocks: 260, grassR: 30, grassPer: 2, particles: 700, pixelRatio: 1.25, aa: false }
  : { terrainN: 240, shadow: 2048, fog: 0.0020, treeTries: 12000, rocks: 520, grassR: 50, grassPer: 6, particles: 1400, pixelRatio: 1.75, aa: true };

let renderer, canvas, pixelRatio;
function boot() {
  canvas = $('c');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
  pixelRatio = Math.min(devicePixelRatio || 1, Q.pixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  G.renderer = renderer;
  G.scene = new THREE.Scene();
  G.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2600);
  G.world = createWorld(G.scene, renderer, Q);
  initFx(G.scene, Q); resizeFx(innerHeight, 62);
  initHud(); initWheel();
  IN.initInput(canvas, touch, onLock);
  if (touch) document.body.classList.add('touch');
  window.addEventListener('resize', onResize);
  window.addEventListener('pointerdown', () => { initAudio(); }, { once: false });
  canvas.addEventListener('click', () => { if (G.mode === 'play' && !G.modal) IN.requestLock(canvas); });
  $('menuBtn').addEventListener('click', () => { if (G.mode === 'play' && !G.modal) UI.openPause(); });
  $('tagline').textContent = LORE.tagline; $('intro').textContent = LORE.intro;
  $('bPlay').onclick = () => { initAudio(); sfx('ui'); startWheel(); };
  $('bSandbox').onclick = () => { initAudio(); sfx('ui'); startSandbox(); };
  $('bNotes').onclick = () => { sfx('ui'); UI.showNotes(); };
  $('bControls').onclick = () => { sfx('ui'); UI.showHelp(); };
  $('bSound').onclick = () => { initAudio(); setMuted(!audioState.muted); $('bSound').textContent = audioState.muted ? 'Sound: off' : 'Sound: on'; };
  Hooks.onPanelClose = was => { if (G.mode === 'play' && !touch && was !== 'help-title') IN.requestLock(canvas); };
  Hooks.restart = () => startWheel();
  Hooks.toTitle = () => toTitle();
  Hooks.sandbox = () => startSandbox();
  toTitle();
  $('loading').classList.add('hidden');
  requestAnimationFrame(loop);
}

function onLock(locked) {
  if (!locked && G.mode === 'play' && !G.modal && !touch) UI.openPause();
}
function onResize() {
  renderer.setSize(innerWidth, innerHeight);
  G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix();
  resizeFx(innerHeight, G.camera.fov);
}
function show(id, on) { $(id).classList.toggle('hidden', !on); }

function toTitle() {
  clearMatch();
  G.mode = 'title'; G.modal = null; G.paused = false;
  show('title', true); show('wheelScreen', false); show('hud', false); show('over', false); show('panel', false);
  IN.showTouch(false); $('menuBtn').style.display = 'none';
  G.world.pale.visible = false;
  setMusic('title');
}

let currentLot = null, currentKit = null;
function startWheel() {
  clearMatch();
  G.mode = 'wheel'; G.modal = null; G.paused = false;
  show('title', false); show('over', false); show('hud', false); show('wheelScreen', true); show('lotCard', false); show('panel', false);
  IN.showTouch(false); $('menuBtn').style.display = 'none';
  const lot = rollLot();
  const kit = startingKit(lot.station.key, lot.origin.key, lot.station.luck);
  const s = baseStats(); s.luck += lot.station.luck; lot.origin.mod(s); lot.omen.mod(s);
  currentLot = lot; currentKit = kit;
  setMusic('wheel');
  drawWheel();
  setTimeout(async () => {
    const landed = await spinTo(lot.station.key);
    G.test.wheelLanded = landed; G.test.wheelWanted = lot.station.key;
    if (landed !== lot.station.key) console.warn('wheel/lot mismatch', landed, lot.station.key);
    const card = $('lotCard'); card.innerHTML = lotCardHTML(lot, kit, s.luck); show('lotCard', true);
    setMusic('title');
    $('bFall').onclick = () => { sfx('ui'); startPlay(lot, kit, false); };
  }, 450);
}
function startSandbox() {
  const lot = rollLot();
  startPlay(lot, startingKit(lot.station.key, lot.origin.key, lot.station.luck), true);
  setTimeout(() => UI.banner("FOUNDER'S SANDBOX", G.mobile ? 'Tap ☰ → Founder\'s tools: summon Vaelith, horses, duelists, Fated gear.' : 'Press P for tools: summon Vaelith, horses, duelists, Fated gear.'), 300);
}
function startPlay(lot, kit, sandbox) {
  prepareMatch(lot, { sandbox, kit });
  G.mode = 'play'; G.modal = null; G.paused = false;
  show('wheelScreen', false); show('title', false); show('over', false); show('hud', true); show('panel', false);
  IN.showTouch(touch); $('menuBtn').style.display = touch ? 'block' : 'none';
  PlayerState.build = null; UI.buildBar(null);
  setMusic('calm');
  if (!sandbox) UI.banner('THE WHEEL CASTS YOU DOWN', touch ? 'Steer your fall with your left thumb.' : 'Steer your fall with WASD. Click to capture the mouse.');
  IN.requestLock(canvas);
}

// ---------- loop ----------
let last = performance.now(), frameAcc = 0, frames = 0, titleA = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now;
  G.realTime += dt; G.dt = dt; G.frame++;
  if (G.mode === 'title' || G.mode === 'wheel') { titleCam(dt); updateFx(dt); }
  else if (G.mode === 'play' || G.mode === 'over') { const n = G.speed || 1; for (let i = 0; i < n; i++) { safeStep(dt); if (i === 0) IN.endFrame(); } }
  renderer.render(G.scene, G.camera);
  IN.endFrame();
  // adaptive resolution: protect the frame rate on phones and older PCs
  frameAcc += dt; frames++;
  if (frameAcc > 2.5) { const avg = frameAcc / frames; if (avg > 0.034 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); } frameAcc = 0; frames = 0; }
}
function titleCam(dt) {
  titleA += dt * 0.035;
  const cx = 40, cz = -40, R = 175;
  const x = cx + Math.cos(titleA) * R, z = cz + Math.sin(titleA) * R;
  const y = Math.max(G.world.heightAt(x, z) + 24, 42);
  G.camera.position.set(x, y, z);
  G.camera.lookAt(60, 8, -55);
  G.world.update(G.realTime, dt, { x: G.camera.position.x, y: 0, z: G.camera.position.z });
  G.amb = { wind: 0.12, river: 0.3, birds: true };
  updateDragons(dt);
}

// one bad frame must never freeze the game: report each distinct error once, keep running
const seenErrors = new Set();
function safeStep(dt) {
  try { step(dt); } catch (e) { const k = String(e && e.message); if (!seenErrors.has(k)) { seenErrors.add(k); console.error('LOTFALL frame error:', e); } }
}
function step(dt) {
  G.hooks.testStep?.();
  const sdt = G.paused ? 0 : dt;
  if (!G.paused) G.time += dt;
  const p = G.player;
  if (IN.tapped('mute')) setMuted(!audioState.muted);
  updatePlayer(dt);
  for (const c of G.contenders) if (c.ai) updateBot(c, sdt);
  for (const c of G.contenders) { updateActions(c, sdt); updateFoot(c, sdt); }
  updateHorses(sdt);
  updateDragons(sdt);
  for (const c of G.contenders) { updateVitals(c, sdt); syncRig(c, sdt); }
  updateArrows(sdt); updateBulwarks(sdt); updateContainers(sdt, G.time); updateFx(dt);
  updateMatch(sdt);
  updateCamera(dt);
  const focus = p.dragon ? p.dragon.pos : p.mount ? p.mount.pos : p.pos;
  G.world.update(G.time, dt, focus);
  // ambience and music follow danger
  const riverD = Math.abs(focus.x - riverX(focus.z));
  let threat = 0;
  for (const c of G.contenders) {
    if (c === p || !c.alive || c.airborne) continue;
    const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
    if ((c.ai?.target === p && d < 40) || d < 14) threat = 2; else if (d < 60 && threat < 1) threat = 1;
  }
  if (G.time - p.lastHitT < 5) threat = 2;
  for (const d of G.dragons) if (d.alive && d.wild && d.target === p && d.state === 'strafe') threat = 2;
  const P = G.pale, nearPale = P && P.active ? Math.max(0, 1 - Math.abs(Math.hypot(focus.x - P.x, focus.z - P.z) - P.r) / 60) : 0;
  G.amb = { river: Math.max(0, 1 - riverD / 70), pale: p.outside ? 1 : nearPale * 0.6, wind: 0.08 + (focus.y > 40 ? 0.12 : 0), birds: threat === 0, falling: p.airborne ? 1 : 0 };
  if (G.mode === 'play') setMusic(!p.alive ? 'death' : p.airborne ? 'calm' : threat === 2 ? 'combat' : threat === 1 ? 'tension' : 'calm');
  updateHud(dt);
}

// test + debug handle (used by the automated verification run)
window.__LF = { G, Tools, IN, UI, Cam, start: () => startWheel(), sandbox: () => startSandbox(), play: (lot, kit, sb) => startPlay(lot, kit, sb), rollLot, startingKit, closePanel };
boot();
