// Rota Fortunae — the Wheel of Fortune that deals your lot. Segment size = real probability.
import { STATIONS } from '../content/lots.js';
import { tint } from '../content/tinctures.js';
import { describe } from '../systems/loot.js';
import { sfx } from '../core/audio.js';
import { ease } from '../core/math.js';

const TAU = Math.PI * 2;
let cv, ctx, size = 400, angle = 0;
// segment spans in canvas angles (0 = +x, clockwise), REGNO centred at the top
const spans = (() => {
  let a = -Math.PI / 2 - STATIONS[0].p * Math.PI;
  return STATIONS.map(s => { const a0 = a; a += s.p * TAU; return { s, a0, a1: a }; });
})();

export function initWheel() {
  cv = document.getElementById('wheel'); ctx = cv.getContext('2d');
  resize(); window.addEventListener('resize', () => { resize(); draw(); });
}
function resize() {
  size = Math.min(560, Math.floor(Math.min(window.innerWidth * 0.86, window.innerHeight * 0.62)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = size * dpr; cv.height = size * dpr; cv.style.width = cv.style.height = size + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function icon(key, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = '#f2dc9a'; ctx.fillStyle = '#f2dc9a'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (key === 'regno') { ctx.moveTo(-r, r * 0.5); ctx.lineTo(-r, -r * 0.3); ctx.lineTo(-r * 0.5, r * 0.1); ctx.lineTo(0, -r * 0.6); ctx.lineTo(r * 0.5, r * 0.1); ctx.lineTo(r, -r * 0.3); ctx.lineTo(r, r * 0.5); ctx.closePath(); ctx.fill(); }
  else if (key === 'regnavi') { ctx.rotate(0.5); ctx.moveTo(-r, r * 0.5); ctx.lineTo(-r, -r * 0.3); ctx.lineTo(-r * 0.5, r * 0.1); ctx.lineTo(0, -r * 0.6); ctx.lineTo(r * 0.2, -r * 0.1); ctx.moveTo(r * 0.4, 0); ctx.lineTo(r, -r * 0.3); ctx.lineTo(r, r * 0.5); ctx.lineTo(-r, r * 0.5); ctx.stroke(); }
  else if (key === 'sine') { ctx.arc(0, -r * 0.1, r * 0.75, 0.15 * Math.PI, 0.85 * Math.PI); ctx.moveTo(-r * 0.75, -r * 0.1); ctx.lineTo(r * 0.75, -r * 0.1); ctx.stroke(); }
  else { ctx.moveTo(0, r * 0.7); ctx.lineTo(0, -r * 0.7); ctx.moveTo(-r * 0.55, -r * 0.15); ctx.lineTo(0, -r * 0.7); ctx.lineTo(r * 0.55, -r * 0.15); ctx.stroke(); }
  ctx.restore();
}
function arcText(text, r, mid, px) {
  ctx.font = `700 ${px}px Cinzel, Georgia, serif`;
  const w = ctx.measureText(text).width + text.length * px * 0.12, span = w / r;
  let a = mid - span / 2;
  for (const ch of text) {
    const cw = ctx.measureText(ch).width + px * 0.12;
    a += cw / r / 2;
    ctx.save(); ctx.translate(Math.cos(a) * r, Math.sin(a) * r); ctx.rotate(a + Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore();
    a += cw / r / 2;
  }
}
export function draw() {
  const c = size / 2, R = c - 10;
  ctx.clearRect(0, 0, size, size);
  ctx.save(); ctx.translate(c, c);
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 30;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fillStyle = '#1a120b'; ctx.fill(); ctx.shadowBlur = 0;
  ctx.rotate(angle);
  for (const { s, a0, a1 } of spans) {
    const g = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R * 0.9);
    g.addColorStop(0, s.color); g.addColorStop(1, s.color2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.86, a0, a1); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * R * 0.86, Math.sin(a0) * R * 0.86); ctx.stroke();
    const mid = (a0 + a1) / 2;
    ctx.fillStyle = '#f6e7bf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    arcText(s.latin, R * 0.72, mid, Math.max(11, size * (s.latin.length > 8 ? 0.032 : 0.042)));
    ctx.fillStyle = 'rgba(246,231,191,.7)';
    arcText(s.english.toUpperCase(), R * 0.6, mid, Math.max(8, size * 0.021));
    icon(s.key, Math.cos(mid) * R * 0.4, Math.sin(mid) * R * 0.4, size * 0.03);
    ctx.fillStyle = 'rgba(246,231,191,.55)'; ctx.font = `600 ${Math.max(9, size * 0.022)}px 'EB Garamond', Georgia, serif`;
    ctx.save(); ctx.translate(Math.cos(mid) * R * 0.26, Math.sin(mid) * R * 0.26); ctx.rotate(mid + Math.PI / 2); ctx.fillText(Math.round(s.p * 100) + '%', 0, 0); ctx.restore();
  }
  ctx.lineWidth = 10; ctx.strokeStyle = '#3a2614'; ctx.beginPath(); ctx.arc(0, 0, R * 0.93, 0, TAU); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = '#d9b45a'; ctx.beginPath(); ctx.arc(0, 0, R * 0.865, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, R * 0.99, 0, TAU); ctx.stroke();
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93, 3.2, 0, TAU); ctx.fillStyle = '#e8c86a'; ctx.fill(); }
  const hg = ctx.createRadialGradient(-4, -4, 2, 0, 0, R * 0.14);
  hg.addColorStop(0, '#f6dc8e'); hg.addColorStop(1, '#6a4a1a');
  ctx.beginPath(); ctx.arc(0, 0, R * 0.13, 0, TAU); ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = '#2a1a0c'; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R * 0.11, Math.sin(a) * R * 0.11); ctx.stroke(); }
  ctx.restore();
}

// Spin so the pointer (top) lands inside the station Fortune already drew.
export function spinTo(stationKey) {
  const i = spans.findIndex(x => x.s.key === stationKey);
  const { a0, a1 } = spans[i];
  const target = a0 + (a1 - a0) * (0.18 + Math.random() * 0.64);
  let W = -Math.PI / 2 - target;
  const start = angle;
  while (W < start + TAU * 5) W += TAU;
  const dur = 4600, t0 = performance.now();
  let lastStud = Math.floor(start / (TAU / 24));
  return new Promise(res => {
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      angle = start + (W - start) * (1 - Math.pow(1 - k, 4));
      const stud = Math.floor(angle / (TAU / 24));
      if (stud !== lastStud) { lastStud = stud; sfx('tick'); }
      draw();
      if (k < 1) requestAnimationFrame(step); else { angle = W % TAU; sfx('gong'); res(stationUnderPointer()); }
    };
    requestAnimationFrame(step);
  });
}
// verification: which station is under the pointer right now?
export function stationUnderPointer() {
  let a = (-Math.PI / 2 - angle) % TAU;
  for (const sp of spans) for (const k of [-1, 0, 1, 2]) { const x = a + k * TAU; if (x >= sp.a0 && x < sp.a1) return sp.s.key; }
  return null;
}

export function lotCardHTML(lot, kit, luck) {
  const st = lot.station, rows = [];
  const chip = it => `<div class="chip"><span class="dot" style="color:${tint(it.tier).color}"></span><div><span style="color:${tint(it.tier).color}">${esc(it.name)}</span> <small>${esc(describe(it))}</small></div></div>`;
  rows.push(['Origin', `${esc(lot.origin.name)}<small>${esc(lot.origin.desc)}</small>`]);
  rows.push(['Omen', `${esc(lot.omen.name)}<small>${esc(lot.omen.desc)}</small>`]);
  if (luck) rows.push(['Luck', `+${luck}<small>${st.key === 'sine' ? 'The Wheel owes you. Coffers will favor you.' : 'Better tinctures in every coffer you open.'}</small>`]);
  const items = [kit.inv.melee, kit.inv.bow, kit.inv.armor, kit.inv.helm].filter(Boolean);
  let kitHtml = items.map(chip).join('') || '<small>Nothing but your hands.</small>';
  if (kit.horse) kitHtml += chip(kit.horse);
  const extras = [kit.inv.arrows ? `${kit.inv.arrows} arrows` : '', kit.inv.wood ? `${kit.inv.wood} wood` : '', ...kit.inv.bag.map(b => `${b.name}${b.count > 1 ? ' ×' + b.count : ''}`)].filter(Boolean);
  if (extras.length) kitHtml += `<small>${esc(extras.join(' · '))}</small>`;
  rows.push(['Kit', kitHtml]);
  return `<div class="k">YOUR LOT</div><div class="st" style="color:${st.key === 'regno' ? '#f2cf72' : '#f6e7bf'}">${st.latin}</div><div class="en">“${st.english}” — ${st.title}</div>
    <div class="nm">${esc(lot.name)}</div><p class="fl">${esc(st.flavor)}</p>
    ${rows.map(([k, v], i) => `<div class="row" style="animation-delay:${0.15 + i * 0.22}s"><b>${k}</b><div>${v}</div></div>`).join('')}
    <button class="primary" id="bFall">Fall into Varrow</button>`;
}
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
