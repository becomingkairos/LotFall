// HUD and panels. Thin, gilded, readable at a glance; item names always wear their tincture.
import * as THREE from 'three';
import { G } from '../state.js';
import { tint } from '../content/tinctures.js';
import { describe, power, BAG_MAX } from '../systems/loot.js';
import { lootAll, isEmpty, openContainer } from '../systems/containers.js';
import { refreshGear, xpNeed, useHeal, chestPos } from '../systems/contenders.js';
import { Tools } from '../systems/match.js';
import { BULWARKS } from '../systems/bulwarks.js';
import { PlayerState, Cam } from '../systems/player.js';
import { sfx, audioState, setMuted } from '../core/audio.js';
import { LORE, FOUNDER_NOTES } from '../content/lore.js';
import { esc } from './wheel.js';
import * as IN from '../core/input.js';

const $ = id => document.getElementById(id);
const V = new THREE.Vector3();
const nums = [];
let bannerT = 0, hurtV = 0, hitT = 0, mmT = 0, hotKey = '', lootC = null, platePool = [], openedFrame = -1;
export const Hooks = { onPanelClose: null, restart: null, toTitle: null, sandbox: null };

function project(p) { V.copy(p).project(G.camera); if (V.z > 1 || V.z < -1) return null; return { x: (V.x * 0.5 + 0.5) * innerWidth, y: (-V.y * 0.5 + 0.5) * innerHeight }; }
const tc = t => tint(t).color;

function itemRow(it, actions = '') {
  if (!it) return '';
  const t = it.tier | 0;
  return `<div class="it" style="--t:${tc(t)}"><div class="grow"><div class="nm">${esc(it.name)}${it.count > 1 ? ' ×' + it.count : ''}</div><div class="ds">${esc(tint(t).name)}${it.sub ? ' ' + esc(it.sub) : ''} · ${esc(describe(it))}${it.desc && it.fated ? ' — ' + esc(it.desc) : ''}</div></div>${actions}</div>`;
}
function openPanel(html, name) {
  G.modal = name; openedFrame = G.frame;
  IN.exitLock();
  const p = $('panel'); p.innerHTML = html; p.classList.remove('hidden');
}
export function closePanel() {
  $('panel').classList.add('hidden'); $('panel').innerHTML = '';
  const was = G.modal; G.modal = null; G.paused = false; lootC = null;
  Hooks.onPanelClose?.(was);
}
function controlsHTML() {
  return `<div class="card"><h2>Controls</h2><div class="sub2">PC: mouse and keyboard. Phone: thumbs.</div>
  <div class="ctl">
  <div><kbd>WASD</kbd> move · <kbd>Mouse</kbd> look</div><div><kbd>Shift</kbd> sprint · gallop · surge</div>
  <div><kbd>LMB</kbd> tap: light strike</div><div><kbd>LMB</kbd> hold: heavy strike</div>
  <div><kbd>RMB</kbd> hold: block</div><div>Block <i>just</i> before a blow = <b>parry</b></div>
  <div><kbd>Space</kbd> sidestep</div><div><kbd>E</kbd> mount · loot · ride · dismount</div>
  <div><kbd>Q</kbd> swap sword / bow · <kbd>1</kbd><kbd>2</kbd></div><div>Bow: hold <kbd>LMB</kbd> to draw, release</div>
  <div><kbd>F</kbd> eat / drink</div><div><kbd>R</kbd> take all · <kbd>Tab</kbd> bag</div>
  <div><kbd>B</kbd> bulwarks (cycle), <kbd>LMB</kbd> plant</div><div>Dragon: <kbd>Space</kbd> rise · <kbd>C</kbd> dive · <kbd>LMB</kbd> fire</div>
  <div><kbd>P</kbd> sandbox tools</div><div><kbd>M</kbd> mute · <kbd>H</kbd> this card</div>
  </div><p class="sub2" style="margin-top:12px">Phone: left thumb moves (push to the rim to run), right thumb looks. Strike (hold = heavy or draw), Block, Dodge, Use, Swap, Heal, Build, Bag.</p>
  <div class="row2"><button data-a="close">Close</button></div></div>`;
}
function notesHTML() {
  return `<div class="card"><h2>Field notes</h2><div class="sub2">From your co-founder, the night of the dream.</div>
  ${FOUNDER_NOTES.map(([k, v]) => `<p><b class="cz" style="color:var(--gold);font-size:13px;letter-spacing:.12em">${esc(k)}</b><br>${esc(v)}</p>`).join('')}
  <div class="row2"><button data-a="close">Close</button></div></div>`;
}
function bindPanel() {
  $('panel').querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); sfx('ui'); act(b.dataset.a, b.dataset.v); }));
}
function act(a, v) {
  const p = G.player;
  switch (a) {
    case 'close': closePanel(); break;
    case 'take': { const it = lootC?.items.find(x => x.uid == v); if (!it) break; const i = lootC.items.indexOf(it); lootC.items.splice(i, 1); const res = lootAll(p, { items: [it], arrows: 0, wood: 0, visited: new Set(), opened: true }); if (!res.length) { lootC.items.push(it); UI.toast('Bag is full', 0); } res.forEach(r => UI.toast(r.msg, r.tier)); refreshGear(p); renderLoot(); break; }
    case 'takeall': UI.takeAll(); break;
    case 'equip': { const it = p.inv.bag.find(x => x.uid == v); if (!it) break; p.inv.bag.splice(p.inv.bag.indexOf(it), 1); const cur = p.inv[it.kind]; p.inv[it.kind] = it; if (cur) p.inv.bag.push(cur); refreshGear(p); sfx('loot', null, 1, it.tier | 0); renderInv(); break; }
    case 'use': closePanel(); useHeal(p); break;
    case 'tool': { const [fn, arg] = v.split(':'); if (fn === 'give') Tools.give(arg); else if (fn === 'horse') Tools.horse(arg, arg === 'destrier' ? 5 : 2); else Tools[fn]?.(); if (!['god', 'heal', 'xp'].includes(fn) && fn !== 'give') closePanel(); else if (fn === 'give') closePanel(); break; }
    case 'tools': closePanel(); UI.toggleTools(); break;
    case 'controls': openPanel(controlsHTML(), 'help'); bindPanel(); break;
    case 'notes': openPanel(notesHTML(), 'help'); bindPanel(); break;
    case 'restart': closePanel(); Hooks.restart?.(); break;
    case 'title': closePanel(); Hooks.toTitle?.(); break;
    case 'mute': setMuted(!audioState.muted); UI.openPause(); break;
    case 'sens': Cam.sens = Math.max(0.3, Math.min(3, Cam.sens * (v === '+' ? 1.2 : 1 / 1.2))); UI.openPause(); break;
  }
}
function renderLoot() {
  const c = lootC; if (!c) return;
  if (isEmpty(c)) { closePanel(); return; }
  const extra = [c.arrows ? `${c.arrows} arrows` : '', c.wood ? `${c.wood} wood` : ''].filter(Boolean).join(' · ');
  $('panel').innerHTML = `<div class="card"><h2>${esc(c.type === 'chest' ? 'Coffer' : c.name)}</h2><div class="sub2">${c.type === 'chest' ? 'Fortune drew these with your Luck.' : 'Everything they carried. Take it all.'}${extra ? ' · ' + esc(extra) : ''}</div>
    <div class="items">${c.items.map(it => itemRow(it, `<button data-a="take" data-v="${it.uid}">Take</button>`)).join('')}</div>
    <div class="row2"><button class="primary" data-a="takeall">Take all (R)</button><button data-a="close">Close (E)</button></div></div>`;
  bindPanel();
}
function renderInv() {
  const p = G.player, inv = p.inv, l = p.lot;
  const slot = (label, it) => it ? itemRow(it).replace('<div class="grow">', `<div class="grow"><small class="cz" style="color:var(--dim);font-size:10px;letter-spacing:.14em">${label}</small>`) : `<div class="it" style="--t:#444"><div class="grow"><small class="cz" style="color:var(--dim);font-size:10px;letter-spacing:.14em">${label}</small><div class="ds">empty</div></div></div>`;
  $('panel').innerHTML = `<div class="card"><h2>${esc(p.name)}</h2><div class="sub2">${esc(l.station.latin)} · ${esc(l.origin.name)} · ${esc(l.omen.name)}</div>
    <div class="grid2">${slot('WEAPON', inv.melee)}${slot('BOW', inv.bow)}${slot('ARMOR', inv.armor)}${slot('HELM', inv.helm)}${p.mount ? slot('HORSE', p.mount.item) : ''}</div>
    <h3 class="cz" style="font-size:14px;margin:14px 0 6px;color:var(--gold)">Bag ${inv.bag.length}/${BAG_MAX}</h3>
    <div class="items">${inv.bag.map(it => itemRow(it, it.kind === 'consumable' ? `<button data-a="use" data-v="${it.uid}">Use</button>` : ['melee', 'bow', 'armor', 'helm'].includes(it.kind) ? `<button data-a="equip" data-v="${it.uid}">${power(it) > power(inv[it.kind]) ? 'Equip ▲' : 'Equip'}</button>` : '')).join('') || '<div class="ds">Empty.</div>'}</div>
    <div class="kv" style="margin-top:14px"><b>LEVEL</b><span>${p.level}</span><b>HEALTH</b><span>${Math.ceil(p.hp)} / ${p.maxHp}</span><b>ARMOR</b><span>${p.armor}</span><b>LUCK</b><span>${p.luck}</span><b>WOOD</b><span>${inv.wood}</span><b>ARROWS</b><span>${inv.arrows}</span><b>BOONS</b><span>${esc(p.boons.join(', ') || '—')}</span></div>
    <div class="row2"><button data-a="close">Close (Tab)</button></div></div>`;
  bindPanel();
}

export const UI = {
  toast(msg, tier = 0) {
    const box = $('toasts'), el = document.createElement('div');
    el.textContent = msg; el.style.setProperty('--t', tc(tier)); box.appendChild(el);
    setTimeout(() => el.remove(), 3400);
    while (box.children.length > 5) box.firstChild.remove();
  },
  float(pos, text, color) {
    if (nums.length > 26) { const o = nums.shift(); o.el.remove(); }
    const el = document.createElement('div'); el.className = 'num'; el.textContent = text; el.style.color = color;
    $('nums').appendChild(el); nums.push({ el, p: pos.clone(), t: 0, dx: (Math.random() - 0.5) * 30 });
  },
  hitmark(head) { hitT = 0.18; $('hitm').style.filter = head ? 'drop-shadow(0 0 4px #ffd166) sepia(1) saturate(5)' : ''; },
  hurt(f) { hurtV = Math.min(1, hurtV + f * 3.5); Cam.shake = Math.min(0.5, Cam.shake + f * 2); },
  feed(k, v, o) {
    const box = $('feed'), el = document.createElement('div');
    const name = c => `<span style="color:${c.isPlayer ? '#ffd166' : c.outrider ? '#ff7a6b' : '#efe6d4'}">${esc(c.name)}</span>`;
    el.innerHTML = k ? `${name(k)} <span style="color:var(--gold)">⚔</span> ${name(v)}` : `${name(v)} ${o.type === 'pale' ? 'was taken by the Pale' : o.type === 'fire' ? 'burned' : 'fell'}`;
    box.appendChild(el); setTimeout(() => el.remove(), 7000);
    while (box.children.length > 5) box.firstChild.remove();
  },
  banner(t, s = '') { const b = $('banner'); b.querySelector('.t').textContent = t; b.querySelector('.s').textContent = s; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; bannerT = 3.8; },
  prompt(text, ok = true, tier) {
    const el = $('prompt');
    if (!text) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden'); el.classList.toggle('bad', !ok);
    const html = (ok ? `<kbd>${G.mobile ? 'Use' : 'E'}</kbd>` : '') + esc(text);
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.style.borderColor = tier != null ? tc(tier) : '';
  },
  levelUp(lvl, boon) { UI.banner(`LEVEL ${lvl}`, `The Wheel grants ${boon.name}: ${boon.desc}`); },
  buildBar(type) {
    const el = $('buildBar');
    if (!type) { el.classList.add('hidden'); return; }
    const T = BULWARKS[type];
    el.innerHTML = `<b>${esc(T.name)}</b> · ${T.cost} wood (you have ${G.player.inv.wood}) — ${esc(T.desc)}<br><small>${G.mobile ? 'Place to plant · Build to cycle · Block to cancel' : 'LMB plant · B next · RMB cancel'}</small>`;
    el.classList.remove('hidden');
  },
  openLoot(c) {
    lootC = c;
    if (c.type === 'chest' && !c.opened) openContainer(G.player, c);
    openPanel('', 'loot'); renderLoot();
  },
  takeAll() {
    const c = lootC; if (!c) return;
    const res = lootAll(G.player, c);
    res.forEach(r => { UI.toast(r.msg, r.tier); });
    if (res.length) sfx('loot', null, 1, Math.max(...res.map(r => r.tier)));
    refreshGear(G.player);
    if (isEmpty(c)) closePanel(); else renderLoot();
  },
  toggleInventory() { if (G.modal === 'inv') { closePanel(); return; } if (G.modal) return; openPanel('', 'inv'); renderInv(); },
  toggleTools() {
    if (G.modal === 'tools') { closePanel(); return; } if (G.modal) return;
    const B = (fn, label, cls = '') => `<button class="${cls}" data-a="tool" data-v="${fn}">${label}</button>`;
    openPanel(`<div class="card"><h2>Founder's Sandbox</h2><div class="sub2">Summon anything from the dream and test it. No Pale, no clock.</div>
      <div class="grid2">${B('dragon', `Summon ${LORE.dragon} (bonded)`, 'primary')}${B('wildDragon', 'Wake the wild wyrm')}${B('horse:courser', 'Summon an Azure Courser')}${B('horse:destrier', 'Summon Ashmane (Fated)')}
      ${B('duelist', 'Spawn a sword duelist')}${B('rider', 'Spawn the hunting rider')}${B('brawl', 'Start a 4-way brawl')}${B('give:wheel', 'Give Rota, the Wheelblade')}
      ${B('give:longbow', 'Longbow + 40 arrows')}${B('give:tithe', "Fortuna's Tithe (Fated bow)")}${B('give:plate', 'Or plate + great helm')}${B('give:wood', '40 wood (bulwarks)')}
      ${B('give:heals', 'Bread + draughts')}${B('give:egg', 'Wyrm Egg')}${B('xp', '+400 XP (level up)')}${B('heal', 'Full heal')}${B('god', G.god ? 'Turn mortal' : 'Invulnerable')}</div>
      <div class="row2"><button data-a="close">Close (P)</button></div></div>`, 'tools');
    bindPanel();
  },
  openPause() {
    G.paused = true;
    openPanel(`<div class="card" style="text-align:center"><h2>Paused</h2><div class="sub2">${G.sandbox ? 'Founder\'s Sandbox' : 'The Wheel waits.'}</div>
      <div class="row2"><button class="primary" data-a="close">Resume</button>${G.sandbox ? '<button class="primary" data-a="tools">Founder\'s tools</button>' : ''}<button data-a="controls">Controls</button><button data-a="notes">Field notes</button></div>
      <div class="row2"><button data-a="restart">Cast a new lot</button><button data-a="title">Title</button><button data-a="mute">${audioState.muted ? 'Sound: off' : 'Sound: on'}</button></div>
      <div class="row2"><button data-a="sens" data-v="-">Look slower</button><button data-a="sens" data-v="+">Look faster</button></div></div>`, 'pause');
    G.paused = true;
    bindPanel();
  },
  showHelp() { if (G.modal) return; openPanel(controlsHTML(), 'help'); bindPanel(); },
  showNotes() { openPanel(notesHTML(), 'help'); bindPanel(); },
  showOver(r) {
    IN.exitLock();
    const p = G.player, el = $('over');
    const m = Math.floor(G.time / 60), s = Math.floor(G.time % 60);
    el.innerHTML = r?.won
      ? `<div class="big">REGNO</div><div class="en">“I reign.” The Wheel raises you above Varrow.</div>`
      : `<div class="big">THE WHEEL TURNS</div><div class="en">${G.sandbox ? 'You fell in the sandbox.' : `Fallen ${ordinal(r?.place || 0)} of 16 — slain by ${esc(r?.killer || 'the vale')}.`}</div>`;
    el.innerHTML += `<div class="stats"><div><b>${G.stats.kills}</b><small>kills</small></div><div><b>${Math.round(G.stats.damage)}</b><small>damage</small></div><div><b>${G.stats.levelMax}</b><small>level reached</small></div>
      <div><b>${G.stats.parries}</b><small>parries</small></div><div><b>${m}:${String(s).padStart(2, '0')}</b><small>survived</small></div><div><b style="color:${tc(G.stats.bestTier)};font-size:15px">${esc(G.stats.bestName || '—')}</b><small>best find</small></div></div>
      <div class="menu"><button class="primary" id="oAgain">Spin the Wheel again</button><button id="oSand">Founder's Sandbox</button><button id="oTitle">Title</button></div>`;
    el.classList.remove('hidden');
    $('oAgain').onclick = () => { sfx('ui'); Hooks.restart?.(); };
    $('oSand').onclick = () => { sfx('ui'); Hooks.sandbox?.(); };
    $('oTitle').onclick = () => { sfx('ui'); Hooks.toTitle?.(); };
  },
};
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

export function initHud() {
  G.ui = UI;
  $('panel').addEventListener('click', e => { if (e.target.id === 'panel' && G.modal !== 'pause') closePanel(); });
}

const MM = 200;
function drawMinimap() {
  const cv = $('minimap'), ctx = cv.getContext('2d'), p = G.player; if (!p) return;
  const s = MM / 1200, X = x => (x + 600) * s, Z = z => (z + 600) * s;
  ctx.drawImage(G.world.minimap, 0, 0, MM, MM);
  const P = G.pale;
  if (P && P.active) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, MM, MM); ctx.arc(X(P.x), Z(P.z), Math.max(0, P.r) * s, 0, 6.3, true); ctx.fillStyle = 'rgba(225,232,240,.38)'; ctx.fill('evenodd'); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(P.x), Z(P.z), Math.max(0, P.r) * s, 0, 6.3); ctx.stroke();
    if (P.stage === 'wait') { ctx.setLineDash([3, 3]); ctx.strokeStyle = '#ffd166'; ctx.beginPath(); ctx.arc(X(P.nx), Z(P.nz), P.next * s, 0, 6.3); ctx.stroke(); ctx.setLineDash([]); }
  }
  const POI = G.world.POI;
  ctx.font = '600 9px Cinzel, serif'; ctx.fillStyle = 'rgba(255,240,200,.85)'; ctx.textAlign = 'center';
  ctx.fillText('WENDMERE', X(POI.village.x), Z(POI.village.z) - 6); ctx.fillText('RAVENSMOOR', X(POI.ruin.x), Z(POI.ruin.z) - 6); ctx.fillText('EMBER HOLLOW', X(POI.hollow.x), Z(POI.hollow.z) + 12);
  for (const h of G.horses) if (h.alive && !h.rider && Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 160) { ctx.fillStyle = '#c99a5b'; ctx.fillRect(X(h.pos.x) - 1.5, Z(h.pos.z) - 1.5, 3, 3); }
  for (const c of G.containers) if (c.type === 'sack' && !c.dead && !isEmpty(c) && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 120) { ctx.fillStyle = tc(c.best | 0); ctx.beginPath(); ctx.arc(X(c.pos.x), Z(c.pos.z), 2, 0, 6.3); ctx.fill(); }
  if (p.lot.omen.key === 'raven') for (const o of G.contenders) if (o !== p && o.alive && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 150) { ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(X(o.pos.x), Z(o.pos.z), 2.4, 0, 6.3); ctx.fill(); }
  for (const d of G.dragons) if (d.alive) { ctx.save(); ctx.translate(X(d.pos.x), Z(d.pos.z)); ctx.rotate(Math.PI / 4); ctx.fillStyle = d.wild ? '#ff3b2a' : '#ffb070'; ctx.fillRect(-3.5, -3.5, 7, 7); ctx.restore(); }
  const pp = p.dragon ? p.dragon.pos : p.mount ? p.mount.pos : p.pos;
  ctx.save(); ctx.translate(X(pp.x), Z(pp.z)); ctx.rotate(-Cam.yaw + Math.PI);
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(0, 2.5); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}

export function updateHud(dt) {
  const p = G.player; if (!p) return;
  $('hpFill').style.transform = `scaleX(${Math.max(0, p.hp / p.maxHp)})`;
  $('hpTxt').textContent = `${Math.ceil(Math.max(0, p.hp))}`;
  $('stFill').style.transform = `scaleX(${p.stamina / p.maxStamina})`;
  $('xpFill').style.transform = `scaleX(${p.level >= 12 ? 1 : p.xp / xpNeed(p.level)})`;
  $('lvl').textContent = p.level;
  const hb = $('horseBar');
  if (p.mount) { hb.classList.remove('hidden'); $('horseFill').style.transform = `scaleX(${p.mount.hp / p.mount.maxHp})`; $('horseTxt').textContent = `${p.mount.item.name} · ${Math.round(Math.abs(p.mount.speed))} m/s`; }
  else hb.classList.add('hidden');
  const db = $('dragonBar');
  if (p.dragon) { db.classList.remove('hidden'); $('fireFill').style.transform = `scaleX(${p.dragon.fire / 100})`; $('dhpFill').style.transform = `scaleX(${p.dragon.hp / p.dragon.maxHp})`; } else db.classList.add('hidden');
  // hotbar
  const inv = p.inv, key = [inv.melee?.uid, inv.bow?.uid, inv.arrows, inv.wood, p.weapon, inv.bag.map(b => b.uid + ':' + b.count).join(',')].join('|');
  if (key !== hotKey) {
    hotKey = key;
    const heals = inv.bag.filter(b => b.kind === 'consumable').reduce((a, b) => a + b.count, 0);
    const egg = inv.bag.some(b => b.key === 'egg');
    $('hotbar').innerHTML = `<div class="slot ${p.weapon === 'melee' ? 'on' : ''}" style="--t:${inv.melee ? tc(inv.melee.tier) : '#555'}"><b>1 · BLADE</b><span style="color:${inv.melee ? tc(inv.melee.tier) : '#888'}">${esc(inv.melee?.name || 'fists')}</span></div>
      <div class="slot ${p.weapon === 'bow' ? 'on' : ''}" style="--t:${inv.bow ? tc(inv.bow.tier) : '#555'}"><b>2 · BOW</b><span style="color:${inv.bow ? tc(inv.bow.tier) : '#888'}">${esc(inv.bow?.name || '—')}</span> ${inv.bow ? `· ${inv.arrows}` : ''}</div>
      <div class="slot" style="--t:#8a6a44"><b>WOOD</b>${inv.wood}</div><div class="slot" style="--t:#c8432f"><b>F · HEAL</b>${heals}</div>${egg ? `<div class="slot" style="--t:var(--fated)"><b>RELIC</b><span style="color:var(--fated)">Wyrm Egg</span></div>` : ''}`;
  }
  // top
  const alive = G.contenders.filter(c => c.alive).length;
  $('remain').textContent = G.sandbox ? "FOUNDER'S SANDBOX · P for tools" : `${alive} REMAIN`;
  const P = G.pale;
  if (P && P.active) {
    const t = Math.max(0, Math.ceil(P.timer)), mm = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('paleInfo').textContent = P.i >= 5 ? 'The Pale has closed' : P.stage === 'wait' ? `The Pale advances in ${mm}` : `The Pale is closing · ${mm}`;
  } else $('paleInfo').textContent = '';
  $('paleTint').style.opacity = p.outside ? 1 : 0;
  hurtV = Math.max(0, hurtV - dt * 1.4);
  $('hurt').style.opacity = Math.max(hurtV, p.hp / p.maxHp < 0.3 ? 0.35 + Math.sin(G.realTime * 4) * 0.1 : 0);
  hitT -= dt; $('hitm').style.opacity = hitT > 0 ? 1 : 0;
  const draw = p.action.type === 'draw' ? Math.min(1, p.action.t / p.action.drawTime) : 0;
  const ring = $('ring'); ring.style.opacity = draw > 0 ? 1 : 0; ring.style.transform = `scale(${1.6 - draw * 0.9})`; ring.style.borderColor = draw >= 1 ? '#ffd166' : 'rgba(255,255,255,.7)';
  $('cross').style.display = p.alive && !G.modal ? 'block' : 'none';
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.add('hidden'); }
  $('hint').textContent = p.airborne ? 'WASD to steer your fall' : PlayerState.build ? '' : p.dragon ? 'Space rise · C dive · LMB breathe fire · E dismount when low' : '';
  if (PlayerState.build) UI.buildBar(PlayerState.build);
  // floating numbers
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i]; n.t += dt;
    if (n.t > 1.0) { n.el.remove(); nums.splice(i, 1); continue; }
    V.copy(n.p); V.y += n.t * 1.2;
    const s = project(V);
    if (!s) { n.el.style.display = 'none'; continue; }
    n.el.style.display = 'block'; n.el.style.left = (s.x + n.dx * n.t) + 'px'; n.el.style.top = s.y + 'px'; n.el.style.opacity = 1 - n.t * n.t;
  }
  // nameplates
  const near = G.contenders.filter(c => c !== p && c.alive && !c.airborne).map(c => [c, Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z)]).filter(x => x[1] < 34).sort((a, b) => a[1] - b[1]).slice(0, 6);
  while (platePool.length < near.length) { const el = document.createElement('div'); el.className = 'plate'; el.innerHTML = '<div class="pn"></div><div class="pb"><i></i></div>'; $('plates').appendChild(el); platePool.push(el); }
  platePool.forEach((el, i) => {
    const e = near[i];
    if (!e) { el.style.display = 'none'; return; }
    const c = e[0], cp = chestPos(c); cp.y += 1.0;
    const s = project(cp);
    if (!s) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.style.opacity = Math.min(1, (34 - e[1]) / 8);
    const nm = `${c.name} · ${c.level}`;
    if (el.dataset.n !== nm) { el.querySelector('.pn').textContent = nm; el.dataset.n = nm; el.querySelector('.pn').style.color = c.outrider ? '#ff8a7a' : '#efe6d4'; }
    el.querySelector('i').style.transform = `scaleX(${Math.max(0, c.hp / c.maxHp)})`;
  });
  mmT -= dt; if (mmT <= 0) { mmT = 0.1; drawMinimap(); }
  if (G.frame === openedFrame) return;
  if (G.modal === 'loot' && lootC) { if (Math.hypot(lootC.pos.x - p.pos.x, lootC.pos.z - p.pos.z) > 4 || !p.alive) closePanel(); else if (IN.tapped('takeall')) UI.takeAll(); else if (IN.tapped('interact') || IN.tapped('pause')) closePanel(); }
  else if (G.modal === 'inv' && (IN.tapped('bag') || IN.tapped('pause'))) closePanel();
  else if (G.modal === 'tools' && (IN.tapped('tools') || IN.tapped('pause'))) closePanel();
  else if (G.modal === 'help' && (IN.tapped('help') || IN.tapped('pause'))) closePanel();
  else if (!G.modal && IN.tapped('help')) UI.showHelp();
}
