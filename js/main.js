// Juara Bola 3D — pemaparan, skrin UI, input (papan kekunci / sentuh / gamepad), aliran perlawanan, ekonomi, liga, piala.
import * as THREE from 'three';
import { TEAMS, teamById, FORMATIONS, FORM_IDS, STYLES, DIFFS, DURS, KITS_SHOP, BALLS, BOOTS, TRAIN_PACKS, SCOUT_PRICE, QUEST_POOL, STAT_KEYS, STAT_NAME, overall, roleGroup, UPG_MAX } from './data.js';
import * as SV from './save.js';
import { buildStadium, PL, PW } from './stadium.js';
import { Match } from './match.js';
import { unlockAudio, setVolumes, musicStart, musicStop, crowdStart, crowdStop, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let S = SV.loadSave(); const ST = SV.loadSettings(); setVolumes(ST);
const save = () => SV.writeSave(S);

// ---------- PEMAPAR ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let quality = ST.quality === 'low' ? 'low' : 'high';
const hiQ = () => quality === 'high';
function applyPixelRatio() { renderer.setPixelRatio(Math.min(devicePixelRatio, hiQ() ? (isTouch ? 1.6 : 2) : (isTouch ? .85 : 1))); renderer.shadowMap.enabled = hiQ(); }
applyPixelRatio();
let scene = null, camera = null, stadium = null, M = null, worldKey = '';
let mode = 'menu'; // menu | match
let forced = false;
const gameW = () => (forced ? innerHeight : innerWidth), gameH = () => (forced ? innerWidth : innerHeight);
function updateOrient() {
  const want = mode === 'match' && ST.autoLand && isTouch && innerHeight > innerWidth;
  document.documentElement.style.setProperty('--gw', innerWidth + 'px'); document.documentElement.style.setProperty('--gh', innerHeight + 'px');
  if (want !== forced) { forced = want; document.documentElement.classList.toggle('forceland', forced); }
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
async function lockLandscape() {
  if (!ST.autoLand || !isTouch) return;
  try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { }
  try { await screen.orientation.lock('landscape'); } catch (e) { }
  setTimeout(resize, 300);
}
function unlockOrient() { try { screen.orientation.unlock(); } catch (e) { } try { if (document.fullscreenElement && !standalone()) document.exitFullscreen(); } catch (e) { } }
function ptrVec(e, el) { const r = el.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); if (forced) [dx, dy] = [dy, -dx]; return [dx, dy, forced ? r.height : r.width]; }
function resize() {
  updateOrient(); const w = gameW(), h = gameH(); renderer.setSize(w, h, false);
  if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));

function buildWorld(night) {
  const key = `${night}|${quality}`; if (scene && key === worldKey) return;
  if (M) { M.dispose(); M = null; }
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, gameW() / gameH(), .3, 2000);
  stadium = buildStadium(scene, { hi: hiQ(), night }); worldKey = key;
  renderer.toneMappingExposure = night ? 1.12 : 1.05;
}
function setQuality(q, live = true) {
  quality = q; applyPixelRatio(); resize();
  if (stadium) stadium.sun.castShadow = hiQ();
  if (live && scene) scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
}

// ---------- UTIL UI ----------
let toastT = 0;
function toast(html, ms = 2200) { const t = $('toast'); t.innerHTML = html; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
function info(title, html) { $('iTitle').textContent = title; $('iBody').innerHTML = html; $('infoCard').classList.remove('hidden'); $('iOk').onclick = () => { $('infoCard').classList.add('hidden'); sfx.click(); }; }
function confirmBox(title, body, yes = 'YA') {
  return new Promise((res) => { $('cTitle').textContent = title; $('cBody').innerHTML = body; $('cYes').textContent = yes; $('confirm').classList.remove('hidden');
    $('cYes').onclick = () => { $('confirm').classList.add('hidden'); sfx.click(); res(true); }; $('cNo').onclick = () => { $('confirm').classList.add('hidden'); sfx.click(); res(false); }; });
}
const kitHTML = (k, big = false) => { const pat = k[3] === 1 ? `repeating-linear-gradient(90deg, ${k[0]} 0 5px, ${k[2] === k[0] ? k[1] : k[2]} 5px 9px)` : k[3] === 2 ? `repeating-linear-gradient(0deg, ${k[0]} 0 6px, ${k[2] === k[0] ? k[1] : k[2]} 6px 9px)` : k[3] === 3 ? `linear-gradient(135deg, ${k[0]} 40%, ${k[2]} 40% 58%, ${k[0]} 58%)` : k[0]; return `<span class="kit${big ? ' big' : ''}" style="background:${pat};--sh:${k[1]}"></span>`; };
const fmt = (n) => Math.round(n).toLocaleString('ms-MY');
const userKit = () => { const t = teamById(S.team); if (S.kit === 'home') return t.home; if (S.kit === 'away') return t.away; return (KITS_SHOP.find((k) => k.id === S.kit) || { c: t.home }).c; };
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const colDist = (a, b) => { const A = hexRGB(a), B = hexRGB(b); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]); };

// ---------- NAVIGASI ----------
const TITLES = { menu: 'MENU', pick: 'PILIH PASUKAN', quick: 'PERLAWANAN PANTAS', league: 'LIGA', cup: 'PIALA', train: 'LATIHAN', squad: 'SKUAD', tactics: 'TAKTIK', shop: 'KEDAI', kits: 'JERSI & BOLA', missions: 'MISI HARIAN', settings: 'TETAPAN' };
let screenId = 'menu';
function go(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
  screenId = id; $(id).classList.remove('hidden');
  $('topbar').classList.toggle('hidden', id === 'menu' && false);
  $('backBtn').style.visibility = id === 'menu' || (id === 'pick' && !S.team) ? 'hidden' : 'visible';
  $('tbTitle').textContent = TITLES[id] || ''; renderTop();
  const r = RENDER[id]; if (r) r();
}
function renderTop() {
  const t = S.team ? teamById(S.team) : null; $('tbTeam').innerHTML = t ? kitHTML(userKit()) + ' ' + esc(t.name) : '—';
  $('tbCoins').textContent = fmt(S.coins); $('tbPts').textContent = S.trainPts;
}
$('backBtn').onclick = () => { sfx.click(); go('menu'); };
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { unlockAudio(); musicStart(); sfx.click(); go(b.dataset.go); };
function segSet(el, val, fn) { for (const b of el.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === String(val)); b.onclick = () => { sfx.click(); fn(b.dataset.v); }; } }

const RENDER = {};
// ---------- PILIH PASUKAN ----------
RENDER.pick = () => {
  $('pickGrid').innerHTML = TEAMS.map((t) => `<button class="tcard" data-id="${t.id}">${kitHTML(t.home)}<div><b>${esc(t.name)}</b><small>Penilaian ${SV.teamRating(SV.squadFor(null, t.id).players)}</small></div></button>`).join('');
  for (const b of $('pickGrid').querySelectorAll('.tcard')) b.onclick = async () => {
    if (S.team && !(await confirmBox('Tukar pasukan?', 'Skuad, naik taraf pemain, liga & piala semasa akan diset semula. Duit & barang kedai kekal.', 'TUKAR'))) return;
    SV.chooseTeam(S, b.dataset.id); S.kit = 'home'; save(); sfx.coin(); toast(`Selamat datang ke <b>${esc(teamById(S.team).name)}</b>!`); startDemo(); go('menu');
    if (!S.tutorial) { S.tutorial = true; save(); setTimeout(showTutorial, 500); }
  };
};
// ---------- MENU ----------
RENDER.menu = () => {
  const L = S.league; $('mLeagueSub').textContent = L ? (L.done ? 'Musim tamat' : `Perlawanan ${L.round + 1}/${L.rounds.length}`) : 'Mula musim';
  const C = S.cup; $('mCupSub').textContent = C ? (C.done ? (C.won ? 'Juara! 🏆' : 'Tersingkir') : SV.CUP_ROUNDS[C.round]) : 'Kalah mati 8 pasukan';
  SV.ensureDaily(S); const ready = S.daily.ids.filter((id) => !S.daily.claimed.includes(id) && SV.questProgress(S, id) >= QUEST_POOL.find((q) => q.id === id).need).length;
  $('msBadge').textContent = ready; $('msBadge').classList.toggle('on', ready > 0);
  $('sqBadge').textContent = S.trainPts; $('sqBadge').classList.toggle('on', S.trainPts >= 3);
};
// ---------- PERLAWANAN PANTAS ----------
let qOpp = null, qNight = 0;
RENDER.quick = () => {
  const me = teamById(S.team); if (!qOpp || qOpp === S.team) qOpp = TEAMS.filter((t) => t.id !== S.team)[(Math.random() * 15) | 0].id;
  const o = teamById(qOpp);
  $('qUser').innerHTML = `${kitHTML(userKit(), true)}<div>${esc(me.name)}<small>Penilaian ${SV.teamRating(SV.squadFor(S, S.team).players)}</small></div>`;
  $('qOpp').innerHTML = `${kitHTML(o.home, true)}<div>${esc(o.name)}<small>Penilaian ${SV.teamRating(SV.squadFor(null, o.id).players)}</small></div>`;
  $('qGrid').innerHTML = TEAMS.filter((t) => t.id !== S.team).map((t) => `<button class="tcard${t.id === qOpp ? ' on' : ''}" data-id="${t.id}">${kitHTML(t.home)}<div><b>${esc(t.name)}</b><small>${t.rat}</small></div></button>`).join('');
  for (const b of $('qGrid').querySelectorAll('.tcard')) b.onclick = () => { sfx.click(); qOpp = b.dataset.id; RENDER.quick(); };
  const dEl = $('qDiff'); dEl.innerHTML = DIFFS.map((d, i) => `<button data-v="${i}">${d.name}</button>`).join(''); segSet(dEl, S.diff, (v) => { S.diff = +v; save(); RENDER.quick(); });
  const tEl = $('qDur'); tEl.innerHTML = DURS.map((d, i) => `<button data-v="${i}">${d.name}</button>`).join(''); segSet(tEl, S.dur, (v) => { S.dur = +v; save(); RENDER.quick(); });
  segSet($('qTime'), qNight, (v) => { qNight = +v; RENDER.quick(); });
  $('qPlay').onclick = () => startMatch({ kind: 'quick', opp: qOpp, night: !!qNight });
};
// ---------- LIGA ----------
RENDER.league = () => {
  const B = $('leagueBody'); const L = S.league;
  if (!L) { B.innerHTML = `<h2>LIGA JUARA</h2><p class="mut">8 pasukan, 2 pusingan (14 perlawanan). Menang = 3 mata, seri = 1. Juara liga dapat <b>10,000</b> <span class="coin"></span> + 15 ⭐.</p><div class="opt-row"><label>Tahap</label><div class="seg" id="lDiff"></div></div><button class="big-btn" id="lNew">MULA MUSIM ▶</button>`;
    const dEl = $('lDiff'); dEl.innerHTML = DIFFS.map((d, i) => `<button data-v="${i}">${d.name}</button>`).join(''); segSet(dEl, S.diff, (v) => { S.diff = +v; save(); RENDER.league(); });
    $('lNew').onclick = () => { SV.newLeague(S); S.league.diff = S.diff; save(); sfx.coin(); RENDER.league(); }; return; }
  const tbl = SV.sortedTable(L); const fx = SV.leagueUserFixture(S);
  let h = '';
  if (L.done) { const champ = tbl[0][0]; h += `<h2>${champ === S.team ? '🏆 JUARA LIGA!' : 'MUSIM TAMAT'}</h2><p class="mut">Juara: <b>${esc(teamById(champ).name)}</b>. Kedudukan anda: <b>${tbl.findIndex((r) => r[0] === S.team) + 1}</b></p><button class="big-btn" id="lNew">MUSIM BAHARU ▶</button>`; }
  else { const [a, b] = fx; const A = teamById(a), Bt = teamById(b);
    h += `<h4>Perlawanan ${L.round + 1} / ${L.rounds.length} · ${DIFFS[L.diff ?? S.diff].name}</h4><div class="fixture"><div>${kitHTML(a === S.team ? userKit() : A.home)} <b>${esc(A.name)}</b></div><div class="vs">VS</div><div><b>${esc(Bt.name)}</b> ${kitHTML(b === S.team ? userKit() : Bt.home)}</div><button class="big-btn" style="width:auto;margin:0" id="lPlay">MAIN ▶</button></div>`; }
  h += `<table class="ltable"><tr><th>#</th><th>Pasukan</th><th>M</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Mata</th></tr>${tbl.map(([id, r], i) => `<tr class="${id === S.team ? 'me' : ''}"><td>${i + 1}</td><td>${esc(teamById(id).name)}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table>`;
  const last = L.results[L.results.length - 1]; if (last) h += `<h4>Keputusan pusingan lepas</h4><div class="results">${last.map(([a, b, x, y]) => `<div>${esc(teamById(a).name)} <b>${x} - ${y}</b> ${esc(teamById(b).name)}</div>`).join('')}</div>`;
  B.innerHTML = h;
  if ($('lPlay')) $('lPlay').onclick = () => { const opp = fx[0] === S.team ? fx[1] : fx[0]; startMatch({ kind: 'league', opp, night: L.round % 3 === 2, diff: L.diff ?? S.diff }); };
  if ($('lNew')) $('lNew').onclick = () => { S.league = null; save(); RENDER.league(); };
};
// ---------- PIALA ----------
RENDER.cup = () => {
  const B = $('cupBody'); const C = S.cup;
  if (!C) { B.innerHTML = `<h2>PIALA JUARA</h2><p class="mut">8 pasukan, kalah mati: suku akhir → separuh akhir → final. Seri = terus sepakan penalti. Juara dapat <b>8,000</b> <span class="coin"></span> + 10 ⭐.</p><div class="opt-row"><label>Tahap</label><div class="seg" id="cDiff"></div></div><button class="big-btn" id="cNew">MULA PIALA ▶</button>`;
    const dEl = $('cDiff'); dEl.innerHTML = DIFFS.map((d, i) => `<button data-v="${i}">${d.name}</button>`).join(''); segSet(dEl, S.diff, (v) => { S.diff = +v; save(); RENDER.cup(); });
    $('cNew').onclick = () => { SV.newCup(S); S.cup.diff = S.diff; save(); sfx.coin(); RENDER.cup(); }; return; }
  let h = '';
  if (C.done) h += `<h2>${C.won ? '🏆 JUARA PIALA!' : 'TERSINGKIR'}</h2><button class="big-btn" id="cNew">PIALA BAHARU ▶</button>`;
  else { const tie = SV.cupUserTie(S); const opp = tie[0] === S.team ? tie[1] : tie[0]; const O = teamById(opp);
    h += `<h4>${SV.CUP_ROUNDS[C.round]} · ${DIFFS[C.diff ?? S.diff].name}</h4><div class="fixture"><div>${kitHTML(userKit())} <b>${esc(teamById(S.team).name)}</b></div><div class="vs">VS</div><div><b>${esc(O.name)}</b> ${kitHTML(O.home)}</div><button class="big-btn" style="width:auto;margin:0" id="cPlay">MAIN ▶</button></div>`; }
  h += '<div class="bracket">';
  for (let r = 0; r < 3; r++) {
    h += `<div class="rnd"><h4>${SV.CUP_ROUNDS[r]}</h4>`;
    const hist = C.history[r];
    if (hist) for (const [a, b, x, y, p, w0] of hist.res) { const w = w0 || (x > y ? a : b); h += `<div class="tie"><span class="${w === a ? 'w' : ''} ${a === S.team ? 'me' : ''}">${esc(teamById(a).name)}</span> ${x}-${y} <span class="${w === b ? 'w' : ''} ${b === S.team ? 'me' : ''}">${esc(teamById(b).name)}</span> <small>${esc(p || '')}</small></div>`; }
    else if (r === C.round && !C.done) for (const [a, b] of C.ties) h += `<div class="tie"><span class="${a === S.team ? 'me' : ''}">${esc(teamById(a).name)}</span> vs <span class="${b === S.team ? 'me' : ''}">${esc(teamById(b).name)}</span></div>`;
    else h += '<div class="tie mut">—</div>';
    h += '</div>';
  }
  B.innerHTML = h + '</div>';
  if ($('cPlay')) $('cPlay').onclick = () => { const tie = SV.cupUserTie(S); const opp = tie[0] === S.team ? tie[1] : tie[0]; startMatch({ kind: 'cup', opp, night: C.round === 2, diff: C.diff ?? S.diff }); };
  if ($('cNew')) $('cNew').onclick = () => { S.cup = null; save(); RENDER.cup(); };
};
RENDER.train = () => { $('trPlay').onclick = () => startMatch({ kind: 'train', opp: TEAMS.find((t) => t.id !== S.team).id, night: false }); };
// ---------- SKUAD ----------
let sqSel = -1, sqView = 0;
RENDER.squad = () => {
  const roles = FORMATIONS[S.formation]; const bench = S.squad.map((_, i) => i).filter((i) => !S.lineup.includes(i));
  const row = (i, slot) => { const p = S.squad[i]; const pos = slot >= 0 ? roles[slot][0] : p.pos; const g = roleGroup(pos);
    return `<button class="prow${sqSel === slot && slot >= 0 ? ' sel' : ''}${sqView === i ? ' view' : ''}" data-i="${i}" data-slot="${slot}"><span class="pos ${g}">${pos}</span><span class="num">${p.num}</span><span>${esc(p.name)}${p.star ? ' 🌟' : ''}</span><span class="ovr">${overall({ ...p, pos })}</span></button>`; };
  $('sqList').innerHTML = '<div class="sq-sep">KESEBELASAN UTAMA</div>' + S.lineup.map((i, s) => row(i, s)).join('') + '<div class="sq-sep">SIMPANAN</div>' + bench.map((i) => row(i, -1)).join('');
  for (const b of $('sqList').querySelectorAll('.prow')) b.onclick = () => {
    sfx.click(); const i = +b.dataset.i, slot = +b.dataset.slot; sqView = i;
    if (slot >= 0) { if (sqSel >= 0 && sqSel !== slot) { const t = S.lineup[sqSel]; S.lineup[sqSel] = S.lineup[slot]; S.lineup[slot] = t; sqSel = -1; save(); } else sqSel = sqSel === slot ? -1 : slot; }
    else if (sqSel >= 0) { S.lineup[sqSel] = i; sqSel = -1; save(); toast('Pemain ditukar'); }
    RENDER.squad();
  };
  const p = S.squad[sqView] || S.squad[0]; const slot = S.lineup.indexOf(sqView); const pos = slot >= 0 ? roles[slot][0] : p.pos; const cost = SV.upgradeCost(p);
  const keys = roleGroup(p.pos) === 'GK' ? ['gk', 'phys', 'pass'] : STAT_KEYS;
  $('sqCard').innerHTML = `<div style="display:flex;align-items:center;gap:12px"><div class="ovr-big">${overall({ ...p, pos })}</div><div><b>${esc(p.name)}</b>${p.star ? ' 🌟' : ''}<div class="mut">#${p.num} · Asal ${p.pos} · Main ${pos}</div></div></div>
    <div class="mut small" style="margin:8px 0">⭐ Mata latihan: <b>${S.trainPts}</b> · Kos +1: <b>${cost}</b></div>
    ${keys.map((k) => `<div class="stat"><span>${STAT_NAME[k]}</span><span class="bar"><i style="width:${p.st[k]}%"></i></span><b>${p.st[k]}</b><button data-k="${k}" ${S.trainPts < cost || p.st[k] >= UPG_MAX ? 'disabled' : ''}>+</button></div>`).join('')}`;
  for (const b of $('sqCard').querySelectorAll('button[data-k]')) b.onclick = () => { if (S.trainPts < cost) return; S.trainPts -= cost; p.st[b.dataset.k]++; S.stats.trainUps++; save(); sfx.coin(); renderTop(); RENDER.squad(); };
};
// ---------- TAKTIK ----------
RENDER.tactics = () => {
  const fEl = $('tForm'); fEl.innerHTML = FORM_IDS.map((f) => `<button data-v="${f}">${f}</button>`).join(''); segSet(fEl, S.formation, (v) => { S.formation = v; save(); RENDER.tactics(); });
  const sEl = $('tStyle'); sEl.innerHTML = STYLES.map((s) => `<button data-v="${s.id}">${s.name}</button>`).join(''); segSet(sEl, S.style, (v) => { S.style = v; save(); RENDER.tactics(); });
  $('tPitch').innerHTML = FORMATIONS[S.formation].map(([r, fx, fz], k) => { const p = S.squad[S.lineup[k]]; return `<div class="dot" style="left:${5 + fx * 88}%;top:${50 + fz * 42}%"><i>${p.num}</i>${r} · ${esc(p.short)}</div>`; }).join('');
};
// ---------- KEDAI ----------
let shopTab = 'train';
for (const b of $('shopTabs').querySelectorAll('button')) b.onclick = () => { sfx.click(); shopTab = b.dataset.t; RENDER.shop(); };
function buy(price, fn) { if (S.coins < price) { sfx.error(); toast('Duit tidak cukup'); return; } S.coins -= price; fn(); save(); sfx.coin(); renderTop(); RENDER[screenId] && RENDER[screenId](); }
RENDER.shop = () => {
  for (const b of $('shopTabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.t === shopTab);
  const G = $('shopGrid'); let h = '';
  if (shopTab === 'train') h = TRAIN_PACKS.map((p) => `<div class="item"><div class="ic">⭐</div><b>+${p.pts} mata latihan</b><small>Naik taraf statistik pemain di SKUAD</small><button class="buy" data-buy="${p.id}"><span class="coin"></span> ${fmt(p.price)}</button></div>`).join('');
  if (shopTab === 'star') h = `<div class="item" style="grid-column:1/-1"><div class="ic">🌟</div><b>Cari Pemain Bintang</b><small>Pemain rekaan rawak, penilaian 82-90, terus masuk simpanan skuad anda. (${S.squad.length}/26 pemain)</small><button class="buy" id="scoutBtn" ${S.squad.length >= 26 ? 'disabled' : ''}><span class="coin"></span> ${fmt(SCOUT_PRICE)}</button></div>`;
  if (shopTab === 'boots') h = BOOTS.map((b) => { const own = S.bootsOwned.includes(b.id); return `<div class="item${S.boots === b.id ? ' on' : ''}"><div class="ic" style="color:${b.color}">👟</div><b>${b.name}</b><small>${b.pace || b.shoot ? `+${b.pace} laju, +${b.shoot} tendang (semua pemain)` : 'Tiada bonus'}</small><button class="buy${own ? ' use' : ''}" data-boot="${b.id}">${own ? (S.boots === b.id ? 'DIPAKAI' : 'PAKAI') : `<span class="coin"></span> ${fmt(b.price)}`}</button></div>`; }).join('');
  if (shopTab === 'ball') h = BALLS.map((b) => { const own = S.ballsOwned.includes(b.id); return `<div class="item${S.ball === b.id ? ' on' : ''}"><span class="ballic" style="background:radial-gradient(circle at 35% 30%, ${b.a} 40%, ${b.b})"></span><b>${b.name}</b><button class="buy${own ? ' use' : ''}" data-ball="${b.id}">${own ? (S.ball === b.id ? 'DIGUNA' : 'GUNA') : `<span class="coin"></span> ${fmt(b.price)}`}</button></div>`; }).join('');
  if (shopTab === 'kit') h = KITS_SHOP.filter((k) => k.price).map((k) => { const own = S.kitsOwned.includes(k.id); return `<div class="item${S.kit === k.id ? ' on' : ''}">${kitHTML(k.c, true)}<b>${k.name}</b><button class="buy${own ? ' use' : ''}" data-kit="${k.id}">${own ? (S.kit === k.id ? 'DIPAKAI' : 'PAKAI') : `<span class="coin"></span> ${fmt(k.price)}`}</button></div>`; }).join('');
  G.innerHTML = h;
  for (const b of G.querySelectorAll('[data-buy]')) b.onclick = () => { const p = TRAIN_PACKS.find((x) => x.id === b.dataset.buy); buy(p.price, () => { S.trainPts += p.pts; toast(`+${p.pts} ⭐ mata latihan`); }); };
  if ($('scoutBtn')) $('scoutBtn').onclick = () => buy(SCOUT_PRICE, () => { const p = SV.scoutStar(S); info('🌟 PEMAIN BINTANG', `<p><b>${esc(p.name)}</b> (${p.pos}, #${p.num}) menyertai skuad anda!</p><p>Penilaian: <b>${overall(p)}</b>. Masukkan ke kesebelasan utama di <b>SKUAD</b>.</p>`); });
  const own = (list, id, key, ownKey) => { const it = list.find((x) => x.id === id); if (S[ownKey].includes(id)) { S[key] = id; save(); sfx.click(); RENDER[screenId](); renderTop(); } else buy(it.price, () => { S[ownKey].push(id); S[key] = id; }); };
  for (const b of G.querySelectorAll('[data-boot]')) b.onclick = () => own(BOOTS, b.dataset.boot, 'boots', 'bootsOwned');
  for (const b of G.querySelectorAll('[data-ball]')) b.onclick = () => own(BALLS, b.dataset.ball, 'ball', 'ballsOwned');
  for (const b of G.querySelectorAll('[data-kit]')) b.onclick = () => own(KITS_SHOP, b.dataset.kit, 'kit', 'kitsOwned');
};
// ---------- JERSI & BOLA ----------
RENDER.kits = () => {
  const t = teamById(S.team); const kits = [{ id: 'home', name: 'Jersi Rumah', c: t.home }, { id: 'away', name: 'Jersi Pelawat', c: t.away }, ...KITS_SHOP.filter((k) => k.price && S.kitsOwned.includes(k.id))];
  $('kitGrid').innerHTML = kits.map((k) => `<button class="item${S.kit === k.id ? ' on' : ''}" data-k="${k.id}">${kitHTML(k.c, true)}<b>${esc(k.name)}</b><small>${S.kit === k.id ? 'Dipakai' : 'Ketik untuk pakai'}</small></button>`).join('') + `<button class="item" data-shop="kit"><div class="ic">🛒</div><b>Lagi jersi</b><small>Di kedai</small></button>`;
  $('ballGrid').innerHTML = BALLS.filter((b) => S.ballsOwned.includes(b.id)).map((b) => `<button class="item${S.ball === b.id ? ' on' : ''}" data-b="${b.id}"><span class="ballic" style="background:radial-gradient(circle at 35% 30%, ${b.a} 40%, ${b.b})"></span><b>${b.name}</b></button>`).join('') + `<button class="item" data-shop="ball"><div class="ic">🛒</div><b>Lagi bola</b></button>`;
  $('bootGrid').innerHTML = BOOTS.filter((b) => S.bootsOwned.includes(b.id)).map((b) => `<button class="item${S.boots === b.id ? ' on' : ''}" data-bt="${b.id}"><div class="ic" style="color:${b.color}">👟</div><b>${b.name}</b></button>`).join('') + `<button class="item" data-shop="boots"><div class="ic">🛒</div><b>Lagi kasut</b></button>`;
  for (const b of document.querySelectorAll('#kits [data-k]')) b.onclick = () => { S.kit = b.dataset.k; save(); sfx.click(); renderTop(); RENDER.kits(); };
  for (const b of document.querySelectorAll('#kits [data-b]')) b.onclick = () => { S.ball = b.dataset.b; save(); sfx.click(); RENDER.kits(); };
  for (const b of document.querySelectorAll('#kits [data-bt]')) b.onclick = () => { S.boots = b.dataset.bt; save(); sfx.click(); RENDER.kits(); };
  for (const b of document.querySelectorAll('#kits [data-shop]')) b.onclick = () => { shopTab = b.dataset.shop; go('shop'); };
};
// ---------- MISI ----------
RENDER.missions = () => {
  const D = SV.ensureDaily(S); save(); $('msDate').textContent = 'Misi baharu setiap hari · ' + D.date;
  $('msList').innerHTML = D.ids.map((id) => { const q = QUEST_POOL.find((x) => x.id === id); const pr = SV.questProgress(S, id); const got = D.claimed.includes(id);
    return `<div class="quest"><div class="qtxt"><b>${q.text}</b><div class="mut small">${pr}/${q.need} · Ganjaran <span class="coin"></span> ${fmt(q.reward)} + 1 ⭐</div><div class="qbar"><i style="width:${pr / q.need * 100}%"></i></div></div><button data-q="${id}" ${got || pr < q.need ? 'disabled' : ''}>${got ? '✔' : 'TUNTUT'}</button></div>`; }).join('');
  for (const b of $('msList').querySelectorAll('[data-q]')) b.onclick = () => { const q = QUEST_POOL.find((x) => x.id === b.dataset.q); D.claimed.push(q.id); S.coins += q.reward; S.trainPts += 1; save(); sfx.coin(); renderTop(); RENDER.missions(); toast(`+${fmt(q.reward)} duit`); };
  const s = S.stats; const rec = [['Perlawanan', s.matches], ['Menang', s.wins], ['Seri', s.draws], ['Kalah', s.losses], ['Gol', s.goals], ['Bolos', s.conceded], ['Tiada bolos', s.cleanSheets], ['Hantaran tepat', s.passes], ['Rembatan tepat', s.shotsOn], ['Terjahan', s.tackles], ['Gol tandukan', s.headers], ['Juara liga', s.leagueTitles], ['Juara piala', s.cupTitles]];
  $('recGrid').innerHTML = rec.map(([a, b]) => `<div class="rec"><b>${fmt(b)}</b>${a}</div>`).join('');
};
// ---------- TETAPAN ----------
function bindSettings(root, attr) {
  for (const el of root.querySelectorAll(`[${attr}]`)) { const k = el.getAttribute(attr); const val = typeof ST[k] === 'boolean' ? (ST[k] ? '1' : '0') : String(ST[k]);
    segSet(el, val, (v) => { ST[k] = typeof ST[k] === 'boolean' ? v === '1' : (k === 'cam' ? +v : v); SV.writeSettings(ST); applySettings(k); bindSettings(root, attr); }); }
}
function applySettings(k) {
  setVolumes(ST);
  if (k === 'quality') setQuality(ST.quality === 'low' ? 'low' : 'high');
  if (k === 'cam' && M) M.camMode = ST.cam;
  if (k === 'music') { if (ST.music && mode === 'menu') musicStart(); }
  if (k === 'assist' && M) M.o.assist = ST.assist;
  updateTouchUI(); resize();
}
RENDER.settings = () => {
  bindSettings($('settings'), 'data-set');
  for (const [id, k] of [['sMusVol', 'musicVol'], ['sSfxVol', 'sfxVol']]) { $(id).value = ST[k]; $(id).oninput = () => { ST[k] = +$(id).value; setVolumes(ST); SV.writeSettings(ST); }; }
  $('installNote').innerHTML = installHint();
};
$('changeTeamBtn').onclick = () => go('pick');
$('resetBtn').onclick = async () => { if (!(await confirmBox('Padam semua progres?', 'Duit, skuad, naik taraf, liga, piala & rekod akan dipadam. Tetapan kekal.', 'PADAM'))) return; S = SV.newSave(); save(); go('pick'); };
// kekunci
let waitKey = null;
function renderKeys() {
  $('keysList').innerHTML = Object.keys(SV.KEY_NAMES).map((a) => `<span>${SV.KEY_NAMES[a]}</span>` + [0, 1].map((s) => `<button data-a="${a}" data-s="${s}" class="${waitKey && waitKey[0] === a && waitKey[1] === s ? 'wait' : ''}">${waitKey && waitKey[0] === a && waitKey[1] === s ? '…' : (ST.keys[a][s] || '—').replace(/^Key|^Digit/, '')}</button>`).join('')).join('');
  for (const b of $('keysList').querySelectorAll('button')) b.onclick = () => { waitKey = [b.dataset.a, +b.dataset.s]; renderKeys(); };
}
const openKeys = () => { waitKey = null; renderKeys(); $('keysCard').classList.remove('hidden'); };
$('keysBtn').onclick = openKeys; $('keysBtn2').onclick = openKeys;
$('keysOk').onclick = () => { waitKey = null; $('keysCard').classList.add('hidden'); SV.writeSettings(ST); };
$('keysReset').onclick = () => { ST.keys = JSON.parse(JSON.stringify(SV.DEFAULT_KEYS)); SV.writeSettings(ST); renderKeys(); };
// panel kawalan & bunyi pantas
function openCtlCard() { bindSettings($('ctlCard'), 'data-ctl'); $('ctlCard').classList.remove('hidden'); sfx.click(); }
$('ctlBtn').onclick = openCtlCard; $('ctlOk').onclick = () => { $('ctlCard').classList.add('hidden'); sfx.click(); };
function renderSoundCard() {
  for (const [id, k] of [['qSound', 'sound'], ['qMusic', 'music']]) segSet($(id), ST[k] ? '1' : '0', (v) => { ST[k] = v === '1'; setVolumes(ST); SV.writeSettings(ST); if (k === 'music' && ST.music && mode === 'menu') musicStart(); renderSoundCard(); });
  for (const [id, k] of [['qMusVol', 'musicVol'], ['qSfxVol', 'sfxVol']]) { $(id).value = ST[k]; $(id).oninput = () => { ST[k] = +$(id).value; setVolumes(ST); SV.writeSettings(ST); }; }
}
$('soundBtn').onclick = () => { unlockAudio(); if (mode === 'menu') musicStart(); renderSoundCard(); $('soundCard').classList.remove('hidden'); sfx.click(); };
$('soundOk').onclick = () => { $('soundCard').classList.add('hidden'); sfx.click(); };
$('rotOk').onclick = () => $('rotate').classList.add('hidden');
function showTutorial() {
  const k = (a) => ST.keys[a].filter(Boolean).map((c) => c.replace(/^Key|^Digit/, '')).join(' / ');
  info('❓ CARA BERMAIN', `<p><b>Matlamat:</b> jaringkan lebih banyak gol daripada lawan. Menang = duit + ⭐ mata latihan untuk naik taraf pemain.</p>
  <table><tr><td>Gerak</td><td>Joystick kiri · ${k('up')} ${k('left')} ${k('down')} ${k('right')}</td></tr>
  <tr><td>HANTAR</td><td>Hantaran bumi ke arah joystick · ${k('pass')}<br><i>Bertahan: tahan = tekan lawan, ketik dekat = terjah</i></td></tr>
  <tr><td>TENDANG</td><td>Tahan untuk kuasa, lepas untuk rembat (terlalu penuh = tinggi) · ${k('shoot')}<br><i>Bertahan: terjahan gelongsor (hati-hati kad!)</i></td></tr>
  <tr><td>TEROBOS</td><td>Hantaran ke ruang depan penyerang · ${k('through')}<br><i>Bertahan: rakan sepasukan bantu tekan</i></td></tr>
  <tr><td>LAMBUNG</td><td>Hantaran tinggi / lintang ke kotak · ${k('lob')}</td></tr>
  <tr><td>PECUT</td><td>Lari laju (stamina berkurang) · ${k('sprint')}</td></tr>
  <tr><td>TUKAR</td><td>Tukar ke pemain paling dekat bola · ${k('swap')}</td></tr>
  <tr><td>SKIL</td><td>Gelecek elak terjahan · ${k('skill')}</td></tr>
  <tr><td>Set piece</td><td>Halakan joystick, kemudian HANTAR / LAMBUNG / TENDANG</td></tr>
  <tr><td>Penalti</td><td>Halakan joystick kiri/kanan + TENDANG. Jaga gol: tahan joystick ke arah terjun.</td></tr></table>
  <p class="mut">Tekan sebelum bola sampai = sentuhan pertama (rembatan/hantaran terus). Gamepad juga disokong (A hantar, B tendang, X lambung, Y terobos, RB pecut, LB tukar).</p>`);
}
$('tutBtn').onclick = () => { sfx.click(); showTutorial(); };

// ---------- PASANG PWA ----------
let deferred = null;
const PAGES_URL = 'https://cw-fyp.github.io/football-sim-3d/';
const inPreview = () => { try { return window.self !== window.top || location.hostname.includes('claude'); } catch (e) { return true; } };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHint() {
  if (standalone()) return '✅ Game ini sedang berjalan sebagai app yang dipasang.';
  if (deferred) return 'Tekan butang Pasang — pelayar akan tanya untuk pasang.';
  if (inPreview()) return `Dalam pratonton Claude, pemasangan tidak dibenarkan. Buka <code>${PAGES_URL}</code> di phone dahulu.`;
  return isIOS ? 'iPhone/iPad: Safari → butang Kongsi ⬆ → "Add to Home Screen".' : 'Android: Chrome → menu ⋮ → "Install app".';
}
async function doInstall() {
  unlockAudio(); sfx.click();
  if (standalone()) { info('📲 DAH DIPASANG', '<p>Game ini sudah berjalan sebagai app di skrin utama. 🎉</p>'); return; }
  if (deferred) { deferred.prompt(); const c = await deferred.userChoice; deferred = null; if (c.outcome === 'accepted') toast('📲 Game dipasang!'); return; }
  const steps = isIOS ? '<ol><li>Buka game dalam <b>Safari</b>.</li><li>Tekan butang <b>Kongsi</b> ⬆.</li><li>Pilih <b>"Add to Home Screen"</b>.</li><li>Tekan <b>Add</b>.</li></ol>'
    : '<ol><li>Buka game dalam <b>Chrome</b>.</li><li>Tekan menu <b>⋮</b>.</li><li>Pilih <b>"Install app"</b> / "Add to Home screen".</li><li>Tekan <b>Install</b>.</li></ol>';
  info('📲 PASANG DI PHONE', (inPreview() ? `<p>Pratonton Claude tidak membenarkan pemasangan. Buka alamat ini di phone dahulu:<br><code>${PAGES_URL}</code></p>` : '') + steps + '<p>Lepas dipasang, game buka skrin penuh dan boleh dimain offline.</p>');
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
$('installMenuBtn').onclick = doInstall; $('installSetBtn').onclick = doInstall;

// ---------- INPUT ----------
const held = {}, pressed = {}, released = {};
const keyAct = (code) => { for (const a in ST.keys) if (ST.keys[a].includes(code)) return a; return null; };
addEventListener('keydown', (e) => {
  if (waitKey) { e.preventDefault(); if (e.code !== 'Escape') { const [a, s] = waitKey; for (const x in ST.keys) ST.keys[x] = ST.keys[x].map((c) => c === e.code ? '' : c); ST.keys[a][s] = e.code; } waitKey = null; renderKeys(); return; }
  const a = keyAct(e.code); if (!a) return; if (mode === 'match') e.preventDefault();
  if (e.repeat) return; if (!held[a]) pressed[a] = true; held[a] = true;
  if (mode === 'match') { if (a === 'pause') togglePause(); if (a === 'cam') cycleCam(); }
});
addEventListener('keyup', (e) => { const a = keyAct(e.code); if (!a) return; if (held[a]) released[a] = true; held[a] = false; });
// sentuh
const touchSt = { jx: 0, jy: 0 };
(function setupTouch() {
  const joy = $('joy'), knob = $('knob'); let jid = null;
  const mv = (e) => { const [dx, dy, w] = ptrVec(e, joy); const r = w / 2; let x = dx / r, y = dy / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touchSt.jx = Math.abs(x) < .12 ? 0 : x; touchSt.jy = Math.abs(y) < .12 ? 0 : -y; knob.style.transform = `translate(${(forced ? -y : x) * r * .55}px, ${(forced ? x : y) * r * .55}px)`; };
  joy.addEventListener('pointerdown', (e) => { unlockAudio(); jid = e.pointerId; joy.setPointerCapture(jid); mv(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) mv(e); });
  const up = (e) => { if (e.pointerId !== jid) return; jid = null; touchSt.jx = touchSt.jy = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
  for (const b of document.querySelectorAll('#touch .tb')) {
    const a = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); b.setPointerCapture(e.pointerId); if (!held[a]) pressed[a] = true; held[a] = true; b.classList.add('down'); });
    const rel = () => { if (held[a]) released[a] = true; held[a] = false; b.classList.remove('down'); };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel);
  }
  addEventListener('contextmenu', (e) => { if (mode === 'match') e.preventDefault(); });
})();
function updateTouchUI() {
  const on = ST.touchCtl === 'on' || (ST.touchCtl === 'auto' && isTouch);
  $('touch').classList.toggle('hidden', !on); document.body.classList.toggle('touchui', on); document.body.classList.toggle('ctl-right', ST.side === 'right');
  $('radar').classList.toggle('hidden', !ST.radar);
}
// gamepad
const padPrev = {};
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; const p = [...pads].find((x) => x && x.connected); if (!p) return null;
  const map = { pass: 0, shoot: 1, lob: 2, through: 3, swap: 4, sprint: 5, skill: 10, pause: 9, cam: 8 };
  for (const a in map) { const v = !!(p.buttons[map[a]] && p.buttons[map[a]].pressed) || (a === 'sprint' && p.buttons[7] && p.buttons[7].value > .4);
    if (v && !padPrev[a]) { pressed[a] = true; if (mode === 'match' && a === 'pause') togglePause(); if (mode === 'match' && a === 'cam') cycleCam(); }
    if (!v && padPrev[a]) released[a] = true; if (v !== padPrev[a]) held[a] = v; padPrev[a] = v; }
  const x = p.axes[0] || 0, y = p.axes[1] || 0; return Math.hypot(x, y) > .18 ? [x, -y] : [0, 0];
}
function readInput() {
  const pad = pollPad();
  let jx = touchSt.jx, jy = touchSt.jy;
  const kx = (held.right ? 1 : 0) - (held.left ? 1 : 0), ky = (held.up ? 1 : 0) - (held.down ? 1 : 0);
  if (kx || ky) { const l = Math.hypot(kx, ky); jx = kx / l; jy = ky / l; }
  if (pad && (pad[0] || pad[1])) { jx = pad[0]; jy = pad[1]; }
  // tukar arah skrin → dunia ikut kamera
  let mv = [0, 0];
  if (camera && (jx || jy)) { const f = new THREE.Vector3(); camera.getWorldDirection(f); let fx = f.x, fz = f.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl; const rx = -fz, rz = fx; mv = [rx * jx + fx * jy, rz * jx + fz * jy]; }
  const inp = { mv, held: { ...held }, pressed: { ...pressed }, released: { ...released } };
  for (const k in pressed) delete pressed[k]; for (const k in released) delete released[k];
  return inp;
}

// ---------- PERLAWANAN ----------
let cfg = null, hudT = 0, demo = false;
const GK_KITS = [['#22c55e', '#14532d', '#22c55e', 0], ['#f97316', '#111111', '#f97316', 0], ['#a855f7', '#111111', '#a855f7', 0], ['#06b6d4', '#0c4a6e', '#06b6d4', 0], ['#e5e7eb', '#111111', '#e5e7eb', 0]];
function pickKits(userK, opp) {
  let ok = opp.home; if (colDist(userK[0], ok[0]) < 170 || colDist(userK[1], ok[1]) < 60 && colDist(userK[0], ok[0]) < 250) ok = opp.away;
  if (colDist(userK[0], ok[0]) < 140) ok = ['#ffffff', '#ffffff', '#ffffff', 0].map((c, i) => i < 3 ? (colDist(userK[0], '#ffffff') < 200 ? '#202020' : c) : 0);
  const gks = GK_KITS.filter((g) => colDist(g[0], userK[0]) > 180 && colDist(g[0], ok[0]) > 180);
  return { ok, gk1: gks[0] || GK_KITS[0], gk2: gks[1] || GK_KITS[1] };
}
function teamCfg(id, user, kit, gkKit) {
  const t = teamById(id); const sq = SV.squadFor(user ? S : null, id);
  return { id, name: t.name, short: id, kit, gkKit, players: sq.players, bench: sq.bench, formation: sq.formation, style: sq.style, user };
}
function startMatch(c) {
  unlockAudio(); musicStop(); sfx.click(); cfg = c; demo = false;
  $('loading').classList.remove('hidden'); $('ldBar').style.width = '30%'; $('ldText').textContent = 'Menyediakan stadium…';
  setTimeout(() => {
    try {
      lockLandscape(); mode = 'match'; resize();
      buildWorld(!!c.night); $('ldBar').style.width = '70%';
      if (M) { M.dispose(); M = null; }
      const uk = userKit(); const opp = teamById(c.opp); const { ok, gk1, gk2 } = pickKits(uk, opp);
      const diff = DIFFS[c.diff ?? S.diff]; const bt = BOOTS.find((b) => b.id === S.boots); const bl = BALLS.find((b) => b.id === S.ball);
      M = new Match(scene, camera, { teams: [teamCfg(S.team, true, uk, gk1), teamCfg(c.opp, false, ok, gk2)], diff, durMin: c.kind === 'train' ? 99 : DURS[S.dur].m,
        mode: c.kind === 'cup' ? 'cup' : c.kind === 'train' ? 'train' : 'match', hi: hiQ(), ball: bl, boots: bt.pace || bt.shoot ? bt : { ...bt, pace: 0, shoot: 0 }, cam: ST.cam, assist: ST.assist, onEvent: onMatchEvent });
      M.stadium = stadium; M.camSnap = true;
      for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden'); $('topbar').classList.add('hidden');
      $('hud').classList.remove('hidden'); $('trainBar').classList.toggle('hidden', c.kind !== 'train'); $('soBar').classList.add('hidden');
      $('hT0').textContent = S.team; $('hT1').textContent = c.opp; $('hK0').style.background = uk[0]; $('hK1').style.background = ok[0];
      updateTouchUI(); crowdStart();
      if (isTouch && innerHeight > innerWidth && !ST.autoLand) $('rotate').classList.remove('hidden');
      matchStats = { headers: 0 };
      hint(c.kind === 'train' ? 'Latihan: cuba gelecek, rembat & set piece' : 'Sepak mula — tekan HANTAR', 2500);
    } catch (e) { console.error(e); toast('Ralat: ' + e.message); }
    $('loading').classList.add('hidden');
  }, 60);
}
let matchStats = { headers: 0 };
let bnT = 0, hintT = 0;
function banner(text, sub = '', ms = 1700) { $('bnText').textContent = text; $('bnSub').textContent = sub; $('banner').classList.add('show'); clearTimeout(bnT); bnT = setTimeout(() => $('banner').classList.remove('show'), ms); }
function hint(text, ms = 2000) { $('hint').textContent = text; $('hint').classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => $('hint').classList.remove('show'), ms); }
function onMatchEvent(type, d) {
  if (demo) return;
  if (type === 'banner') banner(d.text, d.sub || '');
  else if (type === 'goal') {
    const mine = d.team.user; $('goalSub').textContent = (d.scorer ? d.scorer.data.short : '') + (d.own ? ' (bunuh diri)' : '') + (M.mode === 'train' ? '' : ` ${d.minute}'`);
    $('goalFx').classList.remove('hidden'); setTimeout(() => $('goalFx').classList.add('hidden'), 2600);
    if (mine && d.header && !d.own) matchStats.headers++;
  } else if (type === 'half') banner('SEPARUH MASA', `${M.teams[0].score} - ${M.teams[1].score}`, 2800);
  else if (type === 'save') banner(d.catch ? 'TANGKAPAN!' : 'SELAMATAN!', d.gk.data.short, 1100);
  else if (type === 'post') banner('KENA TIANG!', '', 1000);
  else if (type === 'replay') $('replayTag').classList.toggle('hidden', !d);
  else if (type === 'setpiece') {
    const user = d.taker.T.user; const nm = { kickoff: 'SEPAK MULA', corner: 'SEPAKAN SUDUT', goalkick: 'SEPAKAN GOL', throw: 'BALINGAN', free: 'SEPAKAN PERCUMA', penalty: 'PENALTI' }[d.type];
    if (d.type === 'penalty') hint(user ? 'Halakan joystick kiri/kanan, tahan & lepas TENDANG' : 'Jaga gol: tahan joystick ke arah terjun!', 2600);
    else if (user && d.type !== 'kickoff') hint(`${nm}: halakan joystick, tekan HANTAR / LAMBUNG / TENDANG`, 2200);
  }
  else if (type === 'shootout') renderShootout(d);
  else if (type === 'end') setTimeout(() => finishMatch(d), 1600);
}
function renderShootout(so) {
  const el = $('soBar'); el.classList.remove('hidden');
  const row = (i) => { const k = so.kicks[i]; let h = ''; for (let j = 0; j < Math.max(5, k.length); j++) h += `<span class="pk ${k[j] === 1 ? 'g' : k[j] === 0 ? 'm' : ''}"></span>`; return h; };
  el.innerHTML = `${M.teams[0].id} ${row(0)} <b>${so.score[0]}</b><br>${M.teams[1].id} ${row(1)} <b>${so.score[1]}</b>`;
}
function finishMatch(sum) {
  if (!M || mode !== 'match') return;
  const [U, O] = sum.teams; let ug = U.score, og = O.score; const so = sum.shootout;
  const won = ug > og || (so && so.score[0] > so.score[1]); const draw = ug === og && !so; const diff = DIFFS[cfg.diff ?? S.diff];
  // ganjaran
  let coins = (won ? 1500 : draw ? 600 : 300) + ug * 150 + (og === 0 ? 300 : 0); coins = Math.round(coins * diff.mult / 10) * 10;
  let pts = won ? 2 : 1; const extra = [];
  const st = S.stats; st.matches++; if (won) st.wins++; else if (draw) st.draws++; else st.losses++;
  st.goals += ug; st.conceded += og; st.passes += U.stats.passes; st.shotsOn += U.stats.on; st.tackles += U.stats.tackles; st.headers += matchStats.headers; if (og === 0) st.cleanSheets++;
  let title = '';
  if (cfg.kind === 'league' && S.league) {
    SV.leagueFinishRound(S, ug, og);
    if (S.league.done) { const champ = SV.sortedTable(S.league)[0][0]; if (champ === S.team) { coins += 10000; pts += 15; st.leagueTitles++; title = '🏆 JUARA LIGA!'; extra.push('Bonus juara liga'); } }
  }
  if (cfg.kind === 'cup' && S.cup) {
    SV.cupFinishRound(S, ug, og, won, so ? so.score : null);
    if (S.cup.done && S.cup.won) { coins += 8000; pts += 10; st.cupTitles++; title = '🏆 JUARA PIALA!'; extra.push('Bonus juara piala'); }
  }
  S.coins += coins; S.trainPts += pts; save();
  const head = title || (won ? 'MENANG!' : draw ? 'SERI' : 'KALAH');
  const sc = (T) => T.scorers.map((s) => `⚽ ${esc(s.name)} ${s.min}'`).join('<br>') || '—';
  const rows = [['Penguasaan bola', U.stats.possPct + '%', O.stats.possPct + '%'], ['Rembatan', U.stats.shots, O.stats.shots], ['Tepat ke gol', U.stats.on, O.stats.on], ['Hantaran tepat', U.stats.passes, O.stats.passes], ['Terjahan', U.stats.tackles, O.stats.tackles], ['Kekasaran', U.stats.fouls, O.stats.fouls], ['Sepakan sudut', U.stats.corners, O.stats.corners], ['Ofsaid', U.stats.offside, O.stats.offside], ['Kad kuning / merah', `${U.stats.yellow}/${U.stats.red}`, `${O.stats.yellow}/${O.stats.red}`]];
  $('resBody').innerHTML = `<div class="res-head ${won ? '' : draw ? 'draw' : 'lose'}">${head}</div>
    <div class="res-score"><span>${kitHTML(userKit())} ${esc(U.name)}</span><b>${ug} - ${og}</b><span>${esc(O.name)}</span></div>${so ? `<div class="mut" style="text-align:center">Penalti ${so.score[0]} - ${so.score[1]}</div>` : ''}
    <div class="res-sc"><div>${sc(U)}</div><div>${sc(O)}</div></div>
    <table class="st-table">${rows.map((r) => `<tr><td><b>${r[1]}</b></td><td>${r[0]}</td><td><b>${r[2]}</b></td></tr>`).join('')}</table>
    <div class="reward"><span><span class="coin"></span> +${fmt(coins)}</span><span>⭐ +${pts}</span>${extra.map((e) => `<span>${e}</span>`).join('')}</div>`;
  $('result').classList.remove('hidden'); won ? sfx.fanfare() : sfx.click();
  $('resOk').onclick = () => { $('result').classList.add('hidden'); quitToMenu(cfg.kind === 'league' ? 'league' : cfg.kind === 'cup' ? 'cup' : 'menu'); };
}
function quitToMenu(to = 'menu') {
  mode = 'menu'; unlockOrient(); $('hud').classList.add('hidden'); $('pause').classList.add('hidden'); $('rotate').classList.add('hidden'); crowdStop();
  if (M) { M.dispose(); M = null; } startDemo(); resize(); if (ST.music) musicStart(); go(to);
}
function togglePause() {
  if (!M || mode !== 'match' || !$('result').classList.contains('hidden')) return;
  M.paused = !M.paused; $('pause').classList.toggle('hidden', !M.paused); $('pExtra').innerHTML = ''; sfx.click();
  $('pCamName').textContent = ['LEBAR', 'DEKAT', 'BELAKANG'][M.camMode];
}
function cycleCam() { if (!M) return; M.camMode = (M.camMode + 1) % 3; ST.cam = M.camMode; SV.writeSettings(ST); $('pCamName').textContent = ['LEBAR', 'DEKAT', 'BELAKANG'][M.camMode]; toast('🎥 Kamera: ' + ['LEBAR', 'DEKAT', 'BELAKANG'][M.camMode], 1200); }
$('pauseBtn').onclick = togglePause; $('pResume').onclick = togglePause; $('camBtn').onclick = cycleCam; $('pCam').onclick = cycleCam;
$('pSound').onclick = () => { renderSoundCard(); $('soundCard').classList.remove('hidden'); };
$('pCtl').onclick = openCtlCard;
$('skipRp').onclick = () => M && M.skipReplay();
for (const b of document.querySelectorAll('#trainBar button')) b.onclick = () => { if (!M) return; sfx.click(); if (b.dataset.tr === 'reset') M.trainReset(); else M.trainSet(b.dataset.tr); };
$('pQuit').onclick = async () => {
  const comp = cfg && (cfg.kind === 'league' || cfg.kind === 'cup');
  if (!(await confirmBox('Keluar perlawanan?', comp ? 'Perlawanan liga/piala akan dikira <b>kalah 0-3</b>.' : 'Keputusan perlawanan ini tidak disimpan.', 'KELUAR'))) return;
  if (comp) { if (cfg.kind === 'league') SV.leagueFinishRound(S, 0, 3); else SV.cupFinishRound(S, 0, 3, false, null); S.stats.matches++; S.stats.losses++; S.stats.conceded += 3; save(); }
  quitToMenu(comp ? cfg.kind : 'menu');
};
$('pTactic').onclick = () => {
  const T = M.teams[0];
  $('pExtra').innerHTML = `<h4>Formasi</h4><div class="seg" id="pxF">${FORM_IDS.map((f) => `<button data-v="${f}">${f}</button>`).join('')}</div><h4>Gaya</h4><div class="seg" id="pxS">${STYLES.map((s) => `<button data-v="${s.id}">${s.name}</button>`).join('')}</div>`;
  const rf = () => segSet($('pxF'), T.formation, (v) => { M.setTactics(T, v); S.formation = v; save(); rf(); });
  const rs = () => segSet($('pxS'), T.styleO.id, (v) => { M.setTactics(T, null, v); S.style = v; save(); rs(); }); rf(); rs();
};
$('pSub').onclick = () => {
  const T = M.teams[0]; let out = null;
  const draw = () => {
    const bench = T.bench.filter((b) => !T.players.some((p) => p.data === b));
    $('pExtra').innerHTML = `<h4>Tukar pemain (${T.subs}/5) — pilih keluar, kemudian masuk</h4><div class="sq-list">${T.players.map((p, i) => p.sentOff ? '' : `<button class="prow${out === i ? ' sel' : ''}" data-o="${i}"><span class="pos ${roleGroup(p.role)}">${p.role}</span><span class="num">${p.data.num}</span><span>${esc(p.data.short)} <small class="mut">stamina ${Math.round(p.stamina * 100)}%</small></span><span class="ovr">${overall({ ...p.data, pos: p.role })}</span></button>`).join('')}<div class="sq-sep">SIMPANAN</div>${bench.map((b, i) => `<button class="prow" data-in="${i}"><span class="pos ${roleGroup(b.pos)}">${b.pos}</span><span class="num">${b.num}</span><span>${esc(b.short)}</span><span class="ovr">${overall(b)}</span></button>`).join('')}</div>`;
    for (const b of $('pExtra').querySelectorAll('[data-o]')) b.onclick = () => { out = +b.dataset.o; draw(); };
    for (const b of $('pExtra').querySelectorAll('[data-in]')) b.onclick = () => {
      if (out === null) { toast('Pilih pemain keluar dahulu'); return; } if (T.subs >= 5) { toast('Had 5 pertukaran'); return; }
      const inP = bench[+b.dataset.in]; const prev = T.players[out].data; if (M.substitute(T, T.players[out], inP)) { T.bench = T.bench.filter((x) => x !== inP).concat([prev]); toast(`🔁 ${esc(inP.short)} masuk`); out = null; draw(); }
    };
  };
  draw();
};

// ---------- HUD ----------
const radarCtx = $('radar').getContext('2d');
const tmpV = new THREE.Vector3();
function updateHUD(dt) {
  if (!M) return; const T0 = M.teams[0], T1 = M.teams[1];
  $('hS0').textContent = T0.score; $('hS1').textContent = T1.score;
  const cl = M.mode === 'train' ? 0 : M.clock; const mm = Math.floor(cl), ss = Math.floor((cl - mm) * 60);
  $('hClock').textContent = M.mode === 'train' ? 'LATIHAN' : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  // tag nama pemain dikawal
  const c = M.ctl; const tag = $('tag');
  if (c && !c.sentOff && ST.names && M.state !== 'replay') {
    tmpV.set(c.x, 2.7, c.z).project(camera); const x = (tmpV.x * .5 + .5) * gameW(), y = (-tmpV.y * .5 + .5) * gameH();
    tag.style.display = tmpV.z < 1 ? 'block' : 'none'; tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    $('tagName').textContent = `${c.data.num} ${c.data.short}`; $('tagSta').style.width = c.stamina * 100 + '%';
  } else tag.style.display = 'none';
  // bar kuasa
  const showP = M.power > .02 && (M.ball.owner === M.ctl || M.state === 'setpiece');
  $('powerBar').classList.toggle('hidden', !showP); if (showP) $('powerFill').style.width = M.power * 100 + '%';
  // label butang ikut situasi
  const def = M.ball.owner && M.ball.owner.T !== T0;
  $('lbPass').textContent = def ? 'TEKAN' : 'HANTAR'; $('lbShoot').textContent = def ? 'GELONGSOR' : 'TENDANG'; $('lbThr').textContent = def ? 'BANTU' : 'TEROBOS';
  // radar
  hudT += dt; if (hudT > .08 && ST.radar) { hudT = 0; drawRadar(); }
}
function drawRadar() {
  const g = radarCtx, W = 210, H = 136; g.clearRect(0, 0, W, H); g.fillStyle = '#0b3d1cc8'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffffff70'; g.lineWidth = 1; g.strokeRect(3, 3, W - 6, H - 6); g.beginPath(); g.moveTo(W / 2, 3); g.lineTo(W / 2, H - 3); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 12, 0, 7); g.stroke();
  g.strokeRect(3, H / 2 - 26, 22, 52); g.strokeRect(W - 25, H / 2 - 26, 22, 52);
  const X = (x) => 3 + (x + PL) / (2 * PL) * (W - 6), Z = (z) => 3 + (z + PW) / (2 * PW) * (H - 6);
  for (const T of M.teams) { g.fillStyle = T.kit[0]; for (const p of T.players) { if (p.sentOff) continue; g.beginPath(); g.arc(X(p.x), Z(p.z), p === M.ctl ? 4.5 : 3.2, 0, 7); g.fill(); if (p === M.ctl) { g.strokeStyle = '#ffe600'; g.lineWidth = 2; g.stroke(); } } }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(X(M.ball.x), Z(M.ball.z), 2.4, 0, 7); g.fill();
}

// ---------- DEMO MENU (AI lawan AI di latar) ----------
function startDemo() {
  demo = true; buildWorld(false); if (M) { M.dispose(); M = null; }
  const a = S.team || 'MAS'; const others = TEAMS.filter((t) => t.id !== a); const b = others[(Math.random() * others.length) | 0];
  const ak = S.team ? userKit() : teamById(a).home; const { ok, gk1, gk2 } = pickKits(ak, b);
  M = new Match(scene, camera, { teams: [teamCfg(a, false, ak, gk1), teamCfg(b.id, false, ok, gk2)], diff: DIFFS[2], durMin: 10, mode: 'demo', hi: hiQ(), ball: BALLS.find((x) => x.id === S.ball), cam: 0, onEvent: (t) => { if (t === 'end') setTimeout(() => { if (demo && mode === 'menu') startDemo(); }, 1500); } });
  M.stadium = stadium; M.camSnap = true;
}

// ---------- KITARAN ----------
let last = performance.now(), fpsAvg = 60, lowT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; fpsAvg = fpsAvg * .95 + (1 / Math.max(dt, .001)) * .05;
  const inp = readInput();
  if (M) { if (mode === 'match' && !demo) M.setInput(inp); M.update(dt); }
  if (stadium) stadium.update(dt, now / 1000);
  if (mode === 'match') updateHUD(dt);
  if (ST.quality === 'auto' && hiQ() && mode === 'match' && !window.__noAuto) { if (fpsAvg < 28) lowT += dt; else lowT = Math.max(0, lowT - dt); if (lowT > 4) { lowT = 0; setQuality('low'); toast('Grafik diturunkan ke RENDAH supaya lebih lancar'); } }
  if (scene && camera) renderer.render(scene, camera);
}
function boot() {
  resize(); updateTouchUI(); $('ldBar').style.width = '50%';
  setTimeout(() => {
    try { startDemo(); } catch (e) { console.error(e); }
    $('loading').classList.add('hidden');
    if (!S.team) go('pick'); else go('menu');
    requestAnimationFrame(frame);
  }, 50);
  if ('serviceWorker' in navigator && !inPreview() && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  const first = () => { unlockAudio(); if (mode === 'menu' && ST.music) musicStart(); removeEventListener('pointerdown', first); };
  addEventListener('pointerdown', first);
}
addEventListener('error', (e) => console.error(e.error || e.message));

// antara muka ujian
window.__game = { get S() { return S; }, ST, get M() { return M; }, startMatch, go, setQuality, held, pressed, released, touchSt, get fps() { return fpsAvg; }, quitToMenu, togglePause,
  sim: (sec, step = 1 / 30) => { for (let t = 0; t < sec && M; t += step) { M.update(step); } } };
boot();
