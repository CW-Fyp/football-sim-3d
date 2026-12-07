// Simpanan progres & tetapan (localStorage), misi harian, liga & piala.
import { TEAMS, teamById, makeSquad, START_COINS, QUEST_POOL, overall, rng, STAT_KEYS, roleGroup } from './data.js';

export const SAVE_KEY = 'juaraBola.v1', SET_KEY = 'juaraBola.set';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

export function newSave() {
  return {
    v: 1, coins: START_COINS, team: null, squad: [], lineup: [], formation: '4-2-3-1', style: 'bal',
    kit: 'home', kitsOwned: ['k0'], ball: 'b0', ballsOwned: ['b0'], boots: 'bt0', bootsOwned: ['bt0'], trainPts: 5,
    stats: { matches: 0, wins: 0, draws: 0, losses: 0, goals: 0, conceded: 0, passes: 0, shotsOn: 0, tackles: 0, headers: 0, cleanSheets: 0, trainUps: 0, leagueTitles: 0, cupTitles: 0 },
    league: null, cup: null, daily: null, diff: 1, dur: 1, tutorial: false, scouted: 0,
  };
}
export function loadSave() {
  const s = load(SAVE_KEY); if (!s || s.v !== 1) return newSave();
  const b = newSave(); for (const k in b) if (s[k] === undefined) s[k] = b[k];
  for (const k in b.stats) if (s.stats[k] === undefined) s.stats[k] = 0;
  return s;
}
export const writeSave = (s) => store(SAVE_KEY, s);

// Pilih pasukan: salin skuad (pemain boleh dinaik taraf)
export function chooseTeam(S, id) {
  const t = teamById(id); S.team = id; S.squad = makeSquad(t); S.formation = t.form; S.lineup = [...Array(11).keys()];
  S.league = null; S.cup = null;
}
// Skuad sesuatu pasukan untuk perlawanan (pemain sendiri ikut susunan pengguna)
export function squadFor(S, id) {
  if (S && S.team === id) return { players: S.lineup.map((i) => S.squad[i]), bench: S.squad.filter((_, i) => !S.lineup.includes(i)), formation: S.formation, style: S.style };
  const t = teamById(id); const sq = makeSquad(t);
  return { players: sq.slice(0, 11), bench: sq.slice(11), formation: t.form, style: 'bal' };
}
export const teamRating = (players) => Math.round(players.reduce((a, p) => a + overall(p), 0) / players.length);

export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], pass: ['KeyJ', 'Space'], shoot: ['KeyK', ''], through: ['KeyL', ''], lob: ['KeyU', ''], sprint: ['ShiftLeft', 'ShiftRight'], swap: ['KeyQ', ''], skill: ['KeyE', ''], cam: ['KeyC', ''], pause: ['Escape', 'KeyP'] };
export const KEY_NAMES = { up: 'Atas', down: 'Bawah', left: 'Kiri', right: 'Kanan', pass: 'Hantar / Terjah', shoot: 'Tendang / Gelongsor', through: 'Hantaran Terobos / Tekan', lob: 'Lambung / Lintang', sprint: 'Pecut', swap: 'Tukar Pemain', skill: 'Gelecek Skil', cam: 'Kamera', pause: 'Jeda' };
export function loadSettings() {
  const st = Object.assign({ quality: 'auto', sound: true, music: true, musicVol: .6, sfxVol: .85, crowd: true, touchCtl: 'auto', side: 'left', autoLand: true, cam: 0, assist: true, names: true, radar: true }, load(SET_KEY) || {});
  st.keys = Object.assign(JSON.parse(JSON.stringify(DEFAULT_KEYS)), st.keys || {});
  return st;
}
export const writeSettings = (st) => store(SET_KEY, st);

// Naik taraf pemain: 1 mata latihan = +1 stat
export function upgradeCost(p) { return 1 + Math.floor(Math.max(0, overall(p) - 70) / 8); }

// Pemain bintang rawak dari kedai
export function scoutStar(S) {
  const r = rng(Date.now() & 0xffffff); const g = ['GK', 'CB', 'CM', 'CAM', 'ST', 'LW', 'RW'][Math.floor(r() * 7)];
  const t = TEAMS[Math.floor(r() * TEAMS.length)]; const base = makeSquad(t);
  const p = JSON.parse(JSON.stringify(base[Math.floor(r() * base.length)]));
  p.pos = g; p.id = 'STAR' + Date.now(); p.num = 17 + (S.scouted++ % 80);
  const top = 82 + Math.floor(r() * 9);
  const prof = { GK: { gk: 8, pace: -15, shoot: -25, def: -5 }, CB: { def: 6, phys: 4, shoot: -14 }, CM: { pass: 6, drib: 3 }, CAM: { pass: 5, drib: 6, shoot: 2 }, ST: { shoot: 7, pace: 4, def: -20 }, LW: { pace: 7, drib: 6, def: -18 }, RW: { pace: 7, drib: 6, def: -18 } }[g];
  for (const k of [...STAT_KEYS, 'gk']) p.st[k] = Math.max(30, Math.min(97, top + (prof[k] || 0) + Math.round((r() - .5) * 8) - (k === 'gk' && g !== 'GK' ? 50 : 0)));
  p.star = true; S.squad.push(p); return p;
}

// ---------- Misi harian ----------
export function ensureDaily(S) {
  const d = new Date(); const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  if (S.daily && S.daily.date === key) return S.daily;
  let seed = 7; for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = QUEST_POOL.map((q) => q.id); const ids = [];
  while (ids.length < 3) { seed = (seed * 1664525 + 1013904223) >>> 0; ids.push(pool.splice(seed % pool.length, 1)[0]); }
  S.daily = { date: key, ids, base: Object.fromEntries(ids.map((id) => [id, S.stats[QUEST_POOL.find((q) => q.id === id).stat] || 0])), claimed: [] };
  return S.daily;
}
export function questProgress(S, id) { const q = QUEST_POOL.find((x) => x.id === id); return Math.min(q.need, (S.stats[q.stat] || 0) - (S.daily.base[id] || 0)); }

// ---------- Simulasi keputusan perlawanan lain (liga/piala) ----------
export function simScore(ra, rb) {
  const lam = (a, b) => Math.max(.2, 1.35 + (a - b) * .06);
  const pois = (l) => { let k = 0, p = Math.exp(-l), s = p, u = Math.random(); while (u > s && k < 9) { k++; p *= l / k; s += p; } return k; };
  return [pois(lam(ra, rb)), pois(lam(rb, ra))];
}
export function ratingOf(S, id) { return teamRating(squadFor(S, id).players); }

// ---------- Liga (8 pasukan, 2 pusingan = 14 perlawanan) ----------
export function newLeague(S) {
  const others = TEAMS.filter((t) => t.id !== S.team).sort(() => Math.random() - .5).slice(0, 7).map((t) => t.id);
  const ids = [S.team, ...others];
  // jadual round-robin (kaedah bulatan)
  const n = ids.length; const rounds = []; const arr = ids.slice();
  for (let r = 0; r < n - 1; r++) {
    const m = []; for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; m.push(r % 2 ? [b, a] : [a, b]); }
    rounds.push(m); arr.splice(1, 0, arr.pop());
  }
  const all = rounds.concat(rounds.map((m) => m.map(([a, b]) => [b, a])));
  const table = Object.fromEntries(ids.map((id) => [id, { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  S.league = { ids, rounds: all, round: 0, table, results: [], done: false };
}
export function addResult(T, a, b, ga, gb) {
  const A = T[a], B = T[b]; A.p++; B.p++; A.gf += ga; A.ga += gb; B.gf += gb; B.ga += ga;
  if (ga > gb) { A.w++; B.l++; A.pts += 3; } else if (ga < gb) { B.w++; A.l++; B.pts += 3; } else { A.d++; B.d++; A.pts++; B.pts++; }
}
export function sortedTable(L) { return Object.entries(L.table).sort((x, y) => y[1].pts - x[1].pts || (y[1].gf - y[1].ga) - (x[1].gf - x[1].ga) || y[1].gf - x[1].gf); }
export function leagueUserFixture(S) { const L = S.league; if (!L || L.done) return null; return L.rounds[L.round].find((m) => m.includes(S.team)); }
export function leagueFinishRound(S, ug, og) {
  const L = S.league; const fx = L.rounds[L.round]; const res = [];
  for (const [a, b] of fx) {
    let ga, gb;
    if (a === S.team) [ga, gb] = [ug, og]; else if (b === S.team) [ga, gb] = [og, ug]; else [ga, gb] = simScore(ratingOf(S, a), ratingOf(S, b));
    addResult(L.table, a, b, ga, gb); res.push([a, b, ga, gb]);
  }
  L.results.push(res); L.round++; if (L.round >= L.rounds.length) L.done = true;
  return res;
}

// ---------- Piala (8 pasukan kalah mati) ----------
export const CUP_ROUNDS = ['Suku Akhir', 'Separuh Akhir', 'Final'];
export function newCup(S) {
  const others = TEAMS.filter((t) => t.id !== S.team).sort(() => Math.random() - .5).slice(0, 7).map((t) => t.id);
  const ids = [S.team, ...others].sort(() => Math.random() - .5);
  S.cup = { round: 0, alive: ids, ties: [], history: [], done: false, won: false };
  cupDraw(S.cup);
}
function cupDraw(C) { C.ties = []; for (let i = 0; i < C.alive.length; i += 2) C.ties.push([C.alive[i], C.alive[i + 1]]); }
export function cupUserTie(S) { const C = S.cup; if (!C || C.done) return null; return C.ties.find((t) => t.includes(S.team)) || null; }
// winner of user tie decided by match (incl. penalties)
export function cupFinishRound(S, ug, og, userWon, pens) {
  const C = S.cup; const res = []; const next = [];
  for (const [a, b] of C.ties) {
    let ga, gb, w, p = '';
    if (a === S.team || b === S.team) { const ua = a === S.team; ga = ua ? ug : og; gb = ua ? og : ug; w = userWon ? S.team : (ua ? b : a); p = pens ? `(pen ${ua ? pens[0] : pens[1]}-${ua ? pens[1] : pens[0]})` : ''; }
    else { [ga, gb] = simScore(ratingOf(S, a), ratingOf(S, b)); if (ga === gb) { w = Math.random() < .5 ? a : b; p = w === a ? '(pen 5-4)' : '(pen 4-5)'; } else w = ga > gb ? a : b; }
    res.push([a, b, ga, gb, p, w]); next.push(w);
  }
  C.history.push({ name: CUP_ROUNDS[C.round], res }); C.alive = next; C.round++;
  if (!next.includes(S.team)) { C.done = true; C.won = false; }
  else if (next.length === 1) { C.done = true; C.won = true; }
  else cupDraw(C);
  return res;
}
export { roleGroup };
