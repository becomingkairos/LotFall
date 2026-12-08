// Procedural score and sound — no audio files. Modal medieval music (D Dorian) with a plucked
// lute (Karplus–Strong), recorder, drone and frame drums; positional SFX synthesized live.
// [DAVID] The theme below is a placeholder melody: replace THEME with your own composition.
import { clamp } from './math.js';

let ctx = null, master, musicBus, sfxBus, ambBus, verbSend, noiseBuf;
const pluckCache = new Map();
export const listener = { x: 0, y: 0, z: 0, yaw: 0 };
export const audioState = { ready: false, muted: false };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function gainNode(v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
function impulse(sec, decay) {
  const sr = ctx.sampleRate, len = sr * sec, b = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
  master = gainNode(0.85, comp);
  musicBus = gainNode(0.5, master); sfxBus = gainNode(0.9, master); ambBus = gainNode(0.55, master);
  const verb = ctx.createConvolver(); verb.buffer = impulse(2.6, 2.4); verb.connect(master);
  verbSend = gainNode(0.32, verb);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  audioState.ready = true;
  startAmbience(); startMusic();
}
export function setMuted(m) { audioState.muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05); }

// ---------- voices ----------
function pluckBuf(midi) {
  if (pluckCache.has(midi)) return pluckCache.get(midi);
  const f = mtof(midi), sr = ctx.sampleRate, N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * (midi < 50 ? 2.4 : 1.7));
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
  for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) ring[i] = ring[i] * 0.55 + ring[i - 1] * 0.45;
  const decay = midi > 70 ? 0.993 : 0.9965;
  let idx = 0;
  for (let n = 0; n < len; n++) { const a = ring[idx], b = ring[(idx + 1) % N]; d[n] = a * (n < 40 ? n / 40 : 1); ring[idx] = decay * 0.5 * (a + b); idx = (idx + 1) % N; }
  pluckCache.set(midi, buf);
  return buf;
}
function pluck(midi, t, vol, bus = musicBus, verb = 0.6) {
  const s = ctx.createBufferSource(); s.buffer = pluckBuf(midi);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const g = gainNode(vol); s.connect(lp); lp.connect(g); g.connect(bus); if (verb) { const v = gainNode(verb); g.connect(v); v.connect(verbSend); }
  s.start(t);
}
function flute(midi, t, dur, vol) {
  const f = mtof(midi), o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const vib = ctx.createOscillator(); vib.frequency.value = 5.1; const vg = gainNode(f * 0.0055); vib.connect(vg); vg.connect(o.frequency);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.07); g.gain.setValueAtTime(vol, t + Math.max(0.08, dur - 0.12)); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(lp); lp.connect(g); g.connect(musicBus); const v = gainNode(0.9); g.connect(v); v.connect(verbSend);
  o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}
function brass(midi, t, dur, vol) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(midi);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(2400, t + 0.08); lp.frequency.linearRampToValueAtTime(1200, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(lp); lp.connect(g); g.connect(musicBus); g.connect(verbSend); o.start(t); o.stop(t + dur + 0.05);
}
function noiseBurst(t, dur, vol, freq, type = 'bandpass', bus = sfxBus, q = 1, pan = 0, sweepTo = 0) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const p = ctx.createStereoPanner(); p.pan.value = pan;
  s.connect(f); f.connect(g); g.connect(p); p.connect(bus);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  return g;
}
function tone(t, f0, f1, dur, vol, type = 'sine', bus = sfxBus, pan = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const p = ctx.createStereoPanner(); p.pan.value = pan;
  o.connect(g); g.connect(p); p.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}
function bell(midi, t, vol, bus = musicBus) {
  const f = mtof(midi);
  [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]].forEach(([r, a]) => tone(t, f * r, f * r, 3.2 / r + 0.4, vol * a, 'sine', bus));
}
function drum(t, vol, low) {
  tone(t, low ? 105 : 200, low ? 46 : 95, low ? 0.45 : 0.16, vol, 'sine', musicBus);
  noiseBurst(t, low ? 0.06 : 0.05, vol * 0.45, low ? 700 : 2400, 'bandpass', musicBus, 0.8);
}

// ---------- music ----------
const CHORD = { Dm: [38, [50, 53, 57, 62]], C: [36, [48, 52, 55, 60]], G: [43, [50, 55, 59, 62]], F: [41, [48, 53, 57, 60]], Am: [45, [52, 57, 60, 64]], Bb: [46, [50, 53, 58, 62]], A: [45, [49, 52, 57, 61]], D: [38, [50, 54, 57, 62]] };
const PROG = {
  title: ['Dm', 'G', 'C', 'F', 'Am', 'G', 'Dm', 'Dm'],
  calm: ['Dm', 'Dm', 'C', 'G', 'Dm', 'F', 'C', 'Am'],
  tension: ['Dm', 'Bb', 'Dm', 'C'],
  combat: ['Dm', 'Bb', 'C', 'A'],
  victory: ['D', 'G', 'D', 'A', 'D', 'G', 'A', 'D'],
  death: ['Dm', 'Bb', 'Dm', 'Dm'],
  wheel: ['Dm', 'C', 'Bb', 'A'],
};
// main theme, 6/8, [midi, eighths] per bar
const THEME = [
  [[62, 3], [69, 3]], [[67, 2], [65, 1], [64, 2], [62, 1]], [[60, 3], [62, 2], [64, 1]], [[65, 3], [69, 3]],
  [[72, 3], [71, 2], [69, 1]], [[67, 3], [69, 2], [71, 1]], [[69, 2], [67, 1], [65, 2], [64, 1]], [[62, 6]],
];
const M = { state: 'title', want: 'title', step: 0, bar: 0, next: 0, drone: null, phrase: null };
const TEMPO = { title: 66, calm: 70, tension: 84, combat: 104, victory: 92, death: 54, wheel: 120 };

function startMusic() {
  // drone: open fifth on D, bowed and breathing
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  const dg = gainNode(0.0, lp); lp.connect(musicBus);
  for (const [m, det] of [[38, -4], [45, 3], [50, 6]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(dg); o.start(); }
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = gainNode(120); lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  M.drone = dg;
  M.next = ctx.currentTime + 0.2;
  setInterval(schedule, 25);
}
export function setMusic(state) { M.want = state; }

function schedule() {
  if (!ctx) return;
  while (M.next < ctx.currentTime + 0.15) {
    if (M.step === 0 && M.want !== M.state) { M.state = M.want; M.bar = 0; }
    playStep(M.next);
    const eighth = 60 / TEMPO[M.state] / 3;
    M.next += eighth;
    M.step = (M.step + 1) % 6;
    if (M.step === 0) M.bar++;
  }
}
function playStep(t) {
  const st = M.state, prog = PROG[st], ch = CHORD[prog[M.bar % prog.length]], [bass, tones] = ch, s = M.step;
  const droneLv = { title: 0.03, calm: 0.024, tension: 0.04, combat: 0.055, victory: 0.03, death: 0.05, wheel: 0.045 }[st];
  M.drone.gain.setTargetAtTime(droneLv, t, 0.6);
  const eighth = 60 / TEMPO[st] / 3;
  if (st === 'title' || st === 'calm') {
    const pat = [0, 1, 2, 3, 2, 1];
    if (s === 0) pluck(bass, t, 0.3);
    if (!(st === 'calm' && Math.random() < 0.18)) pluck(tones[pat[s]] + (s === 3 ? 0 : 0), t, st === 'title' ? 0.16 : 0.12);
    if (st === 'title') {
      if (s === 0) { const bar = THEME[M.bar % THEME.length]; let tt = t; for (const [m, d] of bar) { flute(m + 12, tt, d * eighth * 0.96, 0.07); tt += d * eighth; } }
    } else if (s === 0 && M.bar % 2 === 0 && Math.random() < 0.5) {
      const rhythms = [[3, 3], [2, 1, 3], [1, 1, 1, 3], [3, 2, 1], [6]];
      const r = rhythms[(Math.random() * rhythms.length) | 0];
      let tt = t, last = tones[(Math.random() * 4) | 0] + 12;
      const scale = [62, 64, 65, 67, 69, 71, 72, 74, 76];
      for (const d of r) { flute(last, tt, d * eighth * 0.95, 0.05); tt += d * eighth; const i = scale.indexOf(last); last = scale[clamp((i < 0 ? 3 : i) + ((Math.random() * 5) | 0) - 2, 0, scale.length - 1)]; }
    }
  } else if (st === 'tension') {
    if (s === 0) { drum(t, 0.32, true); pluck(bass, t, 0.28); }
    if (s === 1) drum(t, 0.16, true);
    if (s === 3 || s === 5) pluck(tones[s === 3 ? 2 : 1], t, 0.09);
  } else if (st === 'combat' || st === 'wheel') {
    const pat = [0, 2, 3, 2, 1, 2];
    pluck(tones[pat[s]], t, 0.13, musicBus, 0.3);
    if (s === 0) { drum(t, 0.5, true); pluck(bass, t, 0.32); }
    if (s === 2 || s === 4) drum(t, 0.22, false);
    if (s === 3) drum(t, 0.3, true);
    if (s === 5) drum(t, 0.12, false);
    if (st === 'combat' && s === 0 && M.bar % 4 === 0) brass(tones[3] + 12, t, eighth * 5.5, 0.035);
  } else if (st === 'victory') {
    pluck(tones[[0, 1, 2, 3, 2, 1][s]] + 12, t, 0.14);
    if (s === 0) { pluck(bass, t, 0.3); drum(t, 0.35, true); if (M.bar % 2 === 0) brass(tones[3] + 12, t, eighth * 5.5, 0.05); }
  } else if (st === 'death') {
    if (s === 0 && M.bar % 2 === 0) bell(bass + 12, t, 0.12);
    if (s === 0) pluck(bass, t, 0.2);
  }
}

// ---------- ambience ----------
const AMB = { river: null, wind: null, pale: null, fire: null };
function loopNoise(type, freq, q, vol, bus = ambBus) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = gainNode(vol); s.connect(f); f.connect(g); g.connect(bus); s.start();
  return { g, f };
}
function startAmbience() {
  AMB.wind = loopNoise('lowpass', 420, 0.7, 0.10);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = gainNode(260); lfo.connect(lg); lg.connect(AMB.wind.f.frequency); lfo.start();
  AMB.river = loopNoise('bandpass', 900, 0.4, 0);
  AMB.pale = loopNoise('bandpass', 1800, 2.5, 0);
  AMB.fire = loopNoise('lowpass', 900, 0.8, 0, sfxBus);
  setInterval(() => { if (audioState.ready && Math.random() < 0.35 && AMB.birds) chirp(); }, 2500);
}
function chirp() {
  const t = ctx.currentTime, base = 2600 + Math.random() * 1600, n = 2 + (Math.random() * 3 | 0), pan = Math.random() * 1.6 - 0.8;
  for (let i = 0; i < n; i++) tone(t + i * 0.11, base, base * (1.2 + Math.random() * 0.3), 0.07, 0.025, 'sine', ambBus, pan);
}
export function setAmbience({ river = 0, pale = 0, fire = 0, wind = 0.1, birds = false, falling = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  AMB.river.g.gain.setTargetAtTime(river * 0.22, t, 0.3);
  AMB.pale.g.gain.setTargetAtTime(pale * 0.12, t, 0.3);
  AMB.fire.g.gain.setTargetAtTime(fire * 0.5, t, 0.08);
  AMB.wind.g.gain.setTargetAtTime(wind + falling * 0.35, t, 0.3);
  AMB.wind.f.Q.value = 0.7;
  AMB.birds = birds;
}

// ---------- positional sfx ----------
function spatial(pos, range = 60) {
  if (!pos) return { v: 1, pan: 0 };
  const dx = pos.x - listener.x, dz = pos.z - listener.z, dy = (pos.y || 0) - listener.y;
  const d = Math.hypot(dx, dy, dz);
  if (d > range * 2.2) return null;
  const v = 1 / (1 + (d / (range * 0.25)) ** 2);
  // listener right = (-cos yaw, sin yaw)
  const rx = -Math.cos(listener.yaw), rz = Math.sin(listener.yaw);
  const pan = d < 0.5 ? 0 : clamp((dx * rx + dz * rz) / d, -1, 1) * 0.75;
  return { v, pan };
}
export function sfx(name, pos, vol = 1, extra = 0) {
  if (!ctx || !audioState.ready || audioState.muted) return;
  const sp = spatial(pos, name === 'roar' || name === 'horn' ? 400 : 70);
  if (!sp) return;
  const v = sp.v * vol, p = sp.pan, t = ctx.currentTime;
  switch (name) {
    case 'whoosh': noiseBurst(t, 0.2, 0.22 * v, 500, 'bandpass', sfxBus, 1.2, p, 1800); break;
    case 'clash': [1800, 2650, 3900, 5150].forEach(f => tone(t, f * (0.92 + Math.random() * 0.16), f, 0.35, 0.05 * v, 'sine', sfxBus, p)); noiseBurst(t, 0.06, 0.25 * v, 4000, 'highpass', sfxBus, 0.7, p); break;
    case 'parry': [2100, 3150, 4400, 6200].forEach(f => tone(t, f, f * 0.99, 1.1, 0.07 * v, 'sine', sfxBus, p)); noiseBurst(t, 0.08, 0.35 * v, 5000, 'highpass', sfxBus, 0.7, p); break;
    case 'hit': tone(t, 140, 55, 0.14, 0.5 * v, 'sine', sfxBus, p); noiseBurst(t, 0.09, 0.3 * v, 600, 'lowpass', sfxBus, 0.7, p); break;
    case 'wood': tone(t, 240, 160, 0.09, 0.35 * v, 'triangle', sfxBus, p); noiseBurst(t, 0.06, 0.2 * v, 900, 'bandpass', sfxBus, 1.5, p); break;
    case 'draw': noiseBurst(t, 0.45, 0.05 * v, 300, 'bandpass', sfxBus, 6, p, 750); break;
    case 'release': pluck(45, t, 0.35 * v, sfxBus, 0); noiseBurst(t, 0.12, 0.15 * v, 1500, 'bandpass', sfxBus, 1, p, 400); break;
    case 'thunk': tone(t, 190, 90, 0.08, 0.35 * v, 'triangle', sfxBus, p); noiseBurst(t, 0.05, 0.2 * v, 400, 'lowpass', sfxBus, 1, p); break;
    case 'hoof': tone(t, 75 + Math.random() * 15, 45, 0.08, 0.32 * v, 'sine', sfxBus, p); noiseBurst(t, 0.04, 0.1 * v, 500, 'lowpass', sfxBus, 1, p); break;
    case 'step': noiseBurst(t, 0.05, 0.06 * v, 650, 'lowpass', sfxBus, 1, p); break;
    case 'neigh': { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(880, t + 0.25); o.frequency.linearRampToValueAtTime(430, t + 0.9);
      const vib = ctx.createOscillator(); vib.frequency.value = 22; const vg = gainNode(60); vib.connect(vg); vg.connect(o.frequency);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * v, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 0.95);
      const pn = ctx.createStereoPanner(); pn.pan.value = p; o.connect(bp); bp.connect(g); g.connect(pn); pn.connect(sfxBus); o.start(t); vib.start(t); o.stop(t + 1); vib.stop(t + 1); break; }
    case 'roar': {
      noiseBurst(t, 2.4, 0.6 * v, 380, 'lowpass', sfxBus, 1.5, p, 160);
      for (const d of [0, 7, -9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(70, t + 0.6); o.frequency.linearRampToValueAtTime(48, t + 2.3); o.detune.value = d * 10;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 2.4);
        o.connect(lp); lp.connect(g); g.connect(sfxBus); g.connect(verbSend); o.start(t); o.stop(t + 2.5); }
      break; }
    case 'horn': { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(196, t + 0.35);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * Math.max(0.35, v), t + 0.3); g.gain.setValueAtTime(0.12 * Math.max(0.35, v), t + 1.4); g.gain.linearRampToValueAtTime(0, t + 2.1);
      o.connect(lp); lp.connect(g); g.connect(sfxBus); g.connect(verbSend); o.start(t); o.stop(t + 2.2); break; }
    case 'loot': { const notes = [[74], [74, 78], [74, 78, 81], [74, 77, 81, 86], [74, 78, 81, 86, 90], [74, 78, 81, 86, 90, 93]][extra] || [74];
      notes.forEach((m, i) => pluck(m, t + i * 0.07, 0.18, sfxBus, 0.8)); if (extra >= 4) bell(86, t + 0.3, 0.06, sfxBus); break; }
    case 'level': [62, 66, 69, 74, 78].forEach((m, i) => pluck(m, t + i * 0.08, 0.2, sfxBus, 0.8)); bell(86, t + 0.4, 0.06, sfxBus); break;
    case 'tick': noiseBurst(t, 0.025, 0.25, 3200, 'highpass', sfxBus, 0.7); pluck(86, t, 0.04, sfxBus, 0); break;
    case 'gong': bell(50, t, 0.3, sfxBus); bell(62, t + 0.02, 0.12, sfxBus); drum(t, 0.6, true); break;
    case 'land': tone(t, 80, 40, 0.3, 0.5 * v, 'sine', sfxBus, p); noiseBurst(t, 0.35, 0.3 * v, 300, 'lowpass', sfxBus, 0.7, p); break;
    case 'build': [0, 0.12].forEach(d => { tone(t + d, 260, 170, 0.1, 0.4, 'triangle', sfxBus, p); noiseBurst(t + d, 0.05, 0.25, 1000, 'bandpass', sfxBus, 1.4, p); }); break;
    case 'death': tone(t, 110, 40, 0.6, 0.4 * v, 'sine', sfxBus, p); noiseBurst(t, 0.3, 0.2 * v, 400, 'lowpass', sfxBus, 0.7, p); break;
    case 'ui': noiseBurst(t, 0.02, 0.12, 2400, 'highpass', sfxBus, 0.7); break;
    case 'eat': noiseBurst(t, 0.3, 0.08, 1200, 'bandpass', sfxBus, 2); break;
    case 'whisper': noiseBurst(t, 1.2, 0.08, 2200, 'bandpass', sfxBus, 4, p, 900); break;
  }
}
