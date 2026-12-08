// Input: keyboard + mouse (pointer lock) on PC, virtual joystick + buttons on phones.
// Everything is read through named actions, so tests and touch drive the same paths.
const KEYS = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'], dodge: ['Space'], up: ['Space'], down: ['KeyC', 'ControlLeft'],
  interact: ['KeyE'], swap: ['KeyQ'], heal: ['KeyF'], build: ['KeyB'], bag: ['Tab', 'KeyI'], takeall: ['KeyR'],
  slot1: ['Digit1'], slot2: ['Digit2'], help: ['KeyH'], tools: ['KeyP'], pause: ['Escape'], mute: ['KeyM'],
};
const S = { keys: new Set(), tapQ: new Set(), mouseL: false, mouseR: false, dx: 0, dy: 0, wheel: 0, locked: false,
  joy: { x: 0, z: 0, id: null, ox: 0, oy: 0 }, lookId: null, lx: 0, ly: 0, btn: {}, virtual: {}, touch: false };
export const InputState = S;

export function initInput(canvas, touch, onLockChange) {
  S.touch = touch;
  window.addEventListener('keydown', e => {
    if (e.code === 'Tab') e.preventDefault();
    if (e.code === 'Space' && document.activeElement === document.body) e.preventDefault();
    if (!e.repeat) S.tapQ.add(e.code);
    S.keys.add(e.code);
  });
  window.addEventListener('keyup', e => S.keys.delete(e.code));
  window.addEventListener('blur', () => { S.keys.clear(); S.mouseL = S.mouseR = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('mousedown', e => {
    if (!S.locked && !(S.noLock && e.target === canvas)) return;
    if (e.button === 0) S.mouseL = true; if (e.button === 2) S.mouseR = true;
  });
  window.addEventListener('mouseup', e => { if (e.button === 0) S.mouseL = false; if (e.button === 2) S.mouseR = false; });
  // if a viewer frame refuses pointer lock, fall back to plain mouse-move look over the canvas
  window.addEventListener('mousemove', e => { if (S.locked || (S.noLock && e.target === canvas)) { S.dx += e.movementX || 0; S.dy += e.movementY || 0; } });
  document.addEventListener('pointerlockerror', () => { S.noLock = true; });
  window.addEventListener('wheel', e => { if (S.locked || S.noLock) S.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { S.locked = document.pointerLockElement === canvas; if (!S.locked) { S.mouseL = S.mouseR = false; } onLockChange?.(S.locked); });
  if (touch) buildTouch();
}
export function requestLock(canvas) {
  if (S.touch || S.locked) return;
  if (S.noLock) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { S.noLock = true; }); } catch (e) { S.noLock = true; }
}
export function exitLock() { if (S.locked) document.exitPointerLock(); }

const keyDown = a => (KEYS[a] || []).some(k => S.keys.has(k));
export function held(a) {
  if (S.virtual[a] !== undefined) return !!S.virtual[a];
  if (a === 'attack') return S.mouseL || !!S.btn.attack;
  if (a === 'block') return S.mouseR || !!S.btn.block;
  if (a === 'sprint') return keyDown('sprint') || !!S.btn.sprint || Math.hypot(S.joy.x, S.joy.z) > 0.96;
  if (a === 'up') return keyDown('up') || !!S.btn.up;
  if (a === 'down') return keyDown('down') || !!S.btn.down;
  return keyDown(a) || !!S.btn[a];
}
export function tapped(a) {
  const v = 'v:' + a;
  if (S.tapQ.has(v)) return true;
  if ((KEYS[a] || []).some(k => S.tapQ.has(k))) return true;
  return S.tapQ.has('btn:' + a);
}
export function virtualTap(a) { S.tapQ.add('v:' + a); }
export function axis() {
  let x = 0, z = 0;
  if (S.virtual.mx !== undefined) return { x: S.virtual.mx, z: S.virtual.mz };
  if (keyDown('fwd')) z += 1; if (keyDown('back')) z -= 1; if (keyDown('right')) x += 1; if (keyDown('left')) x -= 1;
  if (S.joy.id !== null) { x = S.joy.x; z = S.joy.z; }
  const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  return { x, z };
}
export function look() { const r = { dx: S.dx + S.lx, dy: S.dy + S.ly, wheel: S.wheel }; S.dx = S.dy = S.lx = S.ly = S.wheel = 0; return r; }
export function endFrame() { S.tapQ.clear(); }

// ---------- touch ----------
let touchRoot, joyBase, joyKnob, btnEls = {};
function buildTouch() {
  touchRoot = document.getElementById('touch');
  touchRoot.innerHTML = `<div id="joyZone"></div><div id="lookZone"></div><div id="joyBase"><div id="joyKnob"></div></div>
    <div class="tb big" data-b="attack">Strike</div><div class="tb" data-b="block">Block</div><div class="tb" data-b="dodge">Dodge</div>
    <div class="tb" data-b="interact">Use</div><div class="tb sm" data-b="swap">Swap</div><div class="tb sm" data-b="heal">Heal</div>
    <div class="tb sm" data-b="build">Build</div><div class="tb sm" data-b="bag">Bag</div><div class="tb sm" data-b="sprint">Run</div>
    <div class="tb dr" data-b="up">Rise</div><div class="tb dr" data-b="down">Dive</div>`;
  joyBase = document.getElementById('joyBase'); joyKnob = document.getElementById('joyKnob');
  touchRoot.querySelectorAll('.tb').forEach(el => {
    const b = el.dataset.b; btnEls[b] = el;
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); S.btn[b] = true; S.tapQ.add('btn:' + b); el.classList.add('on'); el.setPointerCapture(e.pointerId); });
    const up = e => { S.btn[b] = false; el.classList.remove('on'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  const jz = document.getElementById('joyZone'), lz = document.getElementById('lookZone');
  jz.addEventListener('pointerdown', e => { e.preventDefault(); S.joy.id = e.pointerId; S.joy.ox = e.clientX; S.joy.oy = e.clientY; jz.setPointerCapture(e.pointerId); joyBase.style.display = 'block'; joyBase.style.left = e.clientX + 'px'; joyBase.style.top = e.clientY + 'px'; joyKnob.style.transform = 'translate(-50%,-50%)'; });
  jz.addEventListener('pointermove', e => {
    if (e.pointerId !== S.joy.id) return;
    let dx = e.clientX - S.joy.ox, dy = e.clientY - S.joy.oy; const R = 56, l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    S.joy.x = dx / R; S.joy.z = -dy / R;
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  });
  const jEnd = e => { if (e.pointerId !== S.joy.id) return; S.joy.id = null; S.joy.x = S.joy.z = 0; joyBase.style.display = 'none'; };
  jz.addEventListener('pointerup', jEnd); jz.addEventListener('pointercancel', jEnd);
  let last = null;
  lz.addEventListener('pointerdown', e => { e.preventDefault(); S.lookId = e.pointerId; last = [e.clientX, e.clientY]; lz.setPointerCapture(e.pointerId); });
  lz.addEventListener('pointermove', e => { if (e.pointerId !== S.lookId || !last) return; S.lx += (e.clientX - last[0]) * 1.6; S.ly += (e.clientY - last[1]) * 1.6; last = [e.clientX, e.clientY]; });
  const lEnd = e => { if (e.pointerId === S.lookId) { S.lookId = null; last = null; } };
  lz.addEventListener('pointerup', lEnd); lz.addEventListener('pointercancel', lEnd);
}
export function setTouchContext(ctx) {
  if (!touchRoot) return;
  touchRoot.dataset.ctx = ctx.mode || 'foot';
  if (btnEls.interact) btnEls.interact.textContent = ctx.use || 'Use';
  if (btnEls.attack) btnEls.attack.textContent = ctx.attack || 'Strike';
}
export function showTouch(on) { if (touchRoot) touchRoot.style.display = on ? 'block' : 'none'; }
