// Data game: pasukan negara generik (pemain rekaan, tiada logo rasmi), formasi, taktik, kedai, misi.

// Rawak berbiji (supaya nama pemain sama setiap kali)
export function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Kumpulan nama rekaan ikut rantau
const NAMES = {
  my: { f: ['Amir', 'Hafiz', 'Faiz', 'Danial', 'Irfan', 'Syafiq', 'Aiman', 'Haziq', 'Zul', 'Khairul', 'Rizal', 'Azlan', 'Hakim', 'Nazmi', 'Fikri', 'Arif'], l: ['Rahman', 'Ismail', 'Hamzah', 'Yusof', 'Razak', 'Kamal', 'Salleh', 'Halim', 'Anuar', 'Zainal', 'Latif', 'Ghani', 'Rosli', 'Hashim', 'Majid', 'Shukor'] },
  id: { f: ['Budi', 'Eko', 'Rizky', 'Dimas', 'Agus', 'Fajar', 'Yoga', 'Bayu', 'Hendra', 'Arya', 'Gilang', 'Teguh'], l: ['Santoso', 'Pratama', 'Wijaya', 'Saputra', 'Nugroho', 'Hidayat', 'Kurnia', 'Setiawan', 'Purnomo', 'Lestari'] },
  th: { f: ['Somchai', 'Anan', 'Kittisak', 'Narong', 'Prasit', 'Wichai', 'Chaiya', 'Thana', 'Surin', 'Kriang'], l: ['Srisuk', 'Boonma', 'Chaiyo', 'Thongdee', 'Kaewmanee', 'Saelim', 'Ruangsri', 'Pholsri'] },
  vn: { f: ['Minh', 'Tuan', 'Hung', 'Duc', 'Quang', 'Long', 'Phuc', 'Thanh', 'Khoa', 'Bao'], l: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Vu', 'Dang', 'Bui', 'Do', 'Ngo'] },
  jp: { f: ['Haruto', 'Ren', 'Sota', 'Yuto', 'Kaito', 'Riku', 'Daiki', 'Kenta', 'Shun', 'Takumi'], l: ['Sato', 'Suzuki', 'Tanaka', 'Watanabe', 'Ito', 'Yamada', 'Nakamura', 'Kobayashi', 'Kato', 'Mori'] },
  kr: { f: ['Minjun', 'Jiho', 'Seojun', 'Hyun', 'Dong', 'Sungmin', 'Jaewon', 'Taeyang', 'Woojin', 'Kyung'], l: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Yoon', 'Jang', 'Lim', 'Han'] },
  br: { f: ['Thiago', 'Lucas', 'Mateus', 'Rafael', 'Bruno', 'Caio', 'Diego', 'Felipe', 'Gustavo', 'Leandro', 'Murilo', 'Renan'], l: ['Silva', 'Souza', 'Costa', 'Pereira', 'Almeida', 'Rocha', 'Barbosa', 'Moura', 'Teixeira', 'Ramos'] },
  ar: { f: ['Matias', 'Nicolas', 'Joaquin', 'Facundo', 'Tomas', 'Agustin', 'Lautaro', 'Bruno', 'Franco', 'Emiliano'], l: ['Gomez', 'Fernandez', 'Lopez', 'Diaz', 'Romero', 'Sosa', 'Benitez', 'Acosta', 'Medina', 'Herrera'] },
  de: { f: ['Lukas', 'Jonas', 'Felix', 'Leon', 'Paul', 'Max', 'Niklas', 'Tim', 'Florian', 'Jan'], l: ['Muller', 'Schmidt', 'Becker', 'Wagner', 'Hoffmann', 'Koch', 'Richter', 'Wolf', 'Braun', 'Krause'] },
  fr: { f: ['Hugo', 'Louis', 'Theo', 'Jules', 'Adrien', 'Nathan', 'Enzo', 'Mathis', 'Yanis', 'Bastien'], l: ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Leroy', 'Roux', 'Fournier'] },
  es: { f: ['Pablo', 'Alvaro', 'Sergio', 'Javier', 'Adrian', 'Daniel', 'Marcos', 'Ivan', 'Raul', 'Hector'], l: ['Garcia', 'Martinez', 'Sanchez', 'Ruiz', 'Navarro', 'Moreno', 'Jimenez', 'Alonso', 'Castro', 'Ortega'] },
  en: { f: ['Jack', 'Harry', 'Oliver', 'George', 'Charlie', 'Jacob', 'Ryan', 'Callum', 'Mason', 'Lewis'], l: ['Smith', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Walker', 'Hughes', 'Wright', 'Hall', 'Clarke'] },
  it: { f: ['Marco', 'Luca', 'Matteo', 'Andrea', 'Davide', 'Simone', 'Fabio', 'Stefano', 'Lorenzo', 'Riccardo'], l: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Greco', 'Bruno'] },
  pt: { f: ['Joao', 'Tiago', 'Rui', 'Andre', 'Nuno', 'Pedro', 'Goncalo', 'Diogo', 'Vasco', 'Miguel'], l: ['Santos', 'Ferreira', 'Oliveira', 'Rodrigues', 'Martins', 'Sousa', 'Lopes', 'Marques', 'Pinto', 'Carvalho'] },
  nl: { f: ['Daan', 'Sem', 'Lars', 'Bram', 'Thijs', 'Ruben', 'Jesse', 'Milan', 'Stijn', 'Koen'], l: ['de Vries', 'Jansen', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'Bos', 'Vos'] },
  sa: { f: ['Faisal', 'Khalid', 'Omar', 'Saad', 'Nasser', 'Turki', 'Fahad', 'Yasser', 'Majed', 'Sultan'], l: ['Al-Harbi', 'Al-Qahtani', 'Al-Ghamdi', 'Al-Otaibi', 'Al-Dosari', 'Al-Shehri', 'Al-Zahrani', 'Al-Malki'] },
};

// Pasukan negara generik: nama negara + warna jersi umum (tiada lambang/logo rasmi)
// kit: [baju, seluar, stoking, corak] corak: 0 kosong, 1 jalur tegak, 2 jalur melintang, 3 selempang
export const TEAMS = [
  { id: 'MAS', name: 'Malaysia', reg: 'my', rat: 66, home: ['#f5c400', '#111111', '#f5c400', 0], away: ['#1d1d1d', '#1d1d1d', '#f5c400', 0], form: '4-2-3-1' },
  { id: 'IDN', name: 'Indonesia', reg: 'id', rat: 65, home: ['#d4161c', '#ffffff', '#d4161c', 0], away: ['#ffffff', '#ffffff', '#ffffff', 0], form: '4-3-3' },
  { id: 'THA', name: 'Thailand', reg: 'th', rat: 67, home: ['#1b3f9e', '#1b3f9e', '#1b3f9e', 0], away: ['#ffffff', '#ffffff', '#ffffff', 0], form: '4-3-3' },
  { id: 'VIE', name: 'Vietnam', reg: 'vn', rat: 66, home: ['#d71920', '#d71920', '#d71920', 0], away: ['#ffffff', '#ffffff', '#ffffff', 0], form: '3-5-2' },
  { id: 'JPN', name: 'Jepun', reg: 'jp', rat: 78, home: ['#16235e', '#ffffff', '#16235e', 0], away: ['#ffffff', '#16235e', '#ffffff', 0], form: '4-2-3-1' },
  { id: 'KOR', name: 'Korea', reg: 'kr', rat: 77, home: ['#d6001c', '#1a1a1a', '#d6001c', 0], away: ['#ffffff', '#ffffff', '#ffffff', 0], form: '4-4-2' },
  { id: 'KSA', name: 'Arab Saudi', reg: 'sa', rat: 72, home: ['#006c35', '#ffffff', '#006c35', 0], away: ['#ffffff', '#006c35', '#ffffff', 0], form: '4-2-3-1' },
  { id: 'BRA', name: 'Brazil', reg: 'br', rat: 86, home: ['#ffdc02', '#1d48b8', '#ffffff', 0], away: ['#1d48b8', '#ffffff', '#1d48b8', 0], form: '4-3-3' },
  { id: 'ARG', name: 'Argentina', reg: 'ar', rat: 87, home: ['#7cc3ee', '#141c38', '#ffffff', 1], away: ['#1f2a4d', '#1f2a4d', '#1f2a4d', 0], form: '4-3-3' },
  { id: 'GER', name: 'Jerman', reg: 'de', rat: 84, home: ['#f7f7f7', '#111111', '#f7f7f7', 0], away: ['#2b2b2b', '#2b2b2b', '#2b2b2b', 0], form: '4-2-3-1' },
  { id: 'FRA', name: 'Perancis', reg: 'fr', rat: 87, home: ['#1a2b6d', '#ffffff', '#d6001c', 0], away: ['#ffffff', '#1a2b6d', '#ffffff', 0], form: '4-3-3' },
  { id: 'ESP', name: 'Sepanyol', reg: 'es', rat: 86, home: ['#c8102e', '#1a2b6d', '#1a2b6d', 0], away: ['#f2e6c9', '#f2e6c9', '#f2e6c9', 0], form: '4-3-3' },
  { id: 'ENG', name: 'Inggeris', reg: 'en', rat: 85, home: ['#ffffff', '#1a2b6d', '#ffffff', 0], away: ['#b5121b', '#b5121b', '#b5121b', 0], form: '4-2-3-1' },
  { id: 'ITA', name: 'Itali', reg: 'it', rat: 83, home: ['#1f5fbf', '#ffffff', '#1f5fbf', 0], away: ['#ffffff', '#ffffff', '#ffffff', 0], form: '3-5-2' },
  { id: 'POR', name: 'Portugal', reg: 'pt', rat: 85, home: ['#9b1b30', '#1d6b3a', '#9b1b30', 0], away: ['#f2f2f2', '#f2f2f2', '#f2f2f2', 0], form: '4-3-3' },
  { id: 'NED', name: 'Belanda', reg: 'nl', rat: 84, home: ['#f36c21', '#f36c21', '#f36c21', 0], away: ['#1a2b6d', '#1a2b6d', '#1a2b6d', 0], form: '4-3-3' },
];
export const teamById = (id) => TEAMS.find((t) => t.id === id);

// Formasi: [peranan, kedalaman 0(gol sendiri)..1(depan), lebar -1(kiri)..1(kanan)]
export const FORMATIONS = {
  '4-4-2': [['GK', 0, 0], ['LB', .27, -.82], ['CB', .2, -.3], ['CB', .2, .3], ['RB', .27, .82], ['LM', .56, -.8], ['CM', .5, -.25], ['CM', .5, .25], ['RM', .56, .8], ['ST', .86, -.22], ['ST', .86, .22]],
  '4-3-3': [['GK', 0, 0], ['LB', .27, -.82], ['CB', .2, -.3], ['CB', .2, .3], ['RB', .27, .82], ['CM', .48, -.42], ['CDM', .42, 0], ['CM', .48, .42], ['LW', .8, -.72], ['ST', .9, 0], ['RW', .8, .72]],
  '4-2-3-1': [['GK', 0, 0], ['LB', .27, -.82], ['CB', .2, -.3], ['CB', .2, .3], ['RB', .27, .82], ['CDM', .42, -.25], ['CDM', .42, .25], ['LM', .66, -.72], ['CAM', .68, 0], ['RM', .66, .72], ['ST', .9, 0]],
  '3-5-2': [['GK', 0, 0], ['CB', .2, -.48], ['CB', .18, 0], ['CB', .2, .48], ['LM', .52, -.88], ['CM', .47, -.32], ['CDM', .4, 0], ['CM', .47, .32], ['RM', .52, .88], ['ST', .86, -.22], ['ST', .86, .22]],
  '5-3-2': [['GK', 0, 0], ['LB', .3, -.88], ['CB', .19, -.42], ['CB', .17, 0], ['CB', .19, .42], ['RB', .3, .88], ['CM', .48, -.4], ['CM', .46, 0], ['CM', .48, .4], ['ST', .84, -.2], ['ST', .84, .2]],
};
export const FORM_IDS = Object.keys(FORMATIONS);
export const roleGroup = (r) => r === 'GK' ? 'GK' : ['CB', 'LB', 'RB'].includes(r) ? 'DEF' : ['ST', 'LW', 'RW'].includes(r) ? 'FWD' : 'MID';

// Gaya taktik
export const STYLES = [
  { id: 'def', name: 'Bertahan', push: -7, width: .9, press: .6 },
  { id: 'bal', name: 'Seimbang', push: 0, width: 1, press: 1 },
  { id: 'att', name: 'Menyerang', push: 7, width: 1.08, press: 1.25 },
  { id: 'cnt', name: 'Serang Balas', push: -4, width: 1, press: .8, counter: true },
];

// Penjana skuad 16 pemain untuk satu pasukan
const STAT_BY_GROUP = {
  GK: { pace: -18, shoot: -30, pass: -8, drib: -20, def: -10, phys: 0, gk: 6 },
  DEF: { pace: -2, shoot: -16, pass: -4, drib: -8, def: 6, phys: 4, gk: -60 },
  MID: { pace: 0, shoot: -4, pass: 6, drib: 3, def: -6, phys: -2, gk: -60 },
  FWD: { pace: 5, shoot: 7, pass: -3, drib: 4, def: -22, phys: 0, gk: -60 },
};
export const STAT_KEYS = ['pace', 'shoot', 'pass', 'drib', 'def', 'phys'];
export const STAT_NAME = { pace: 'Laju', shoot: 'Tendang', pass: 'Hantar', drib: 'Gelecek', def: 'Bertahan', phys: 'Fizikal', gk: 'Penjaga' };
export function overall(p) {
  const s = p.st; const g = roleGroup(p.pos);
  if (g === 'GK') return Math.round(s.gk * .8 + s.phys * .1 + s.pass * .1);
  if (g === 'DEF') return Math.round(s.def * .42 + s.phys * .2 + s.pace * .15 + s.pass * .15 + s.drib * .08);
  if (g === 'MID') return Math.round(s.pass * .35 + s.drib * .2 + s.def * .12 + s.shoot * .13 + s.pace * .1 + s.phys * .1);
  return Math.round(s.shoot * .38 + s.pace * .22 + s.drib * .25 + s.phys * .08 + s.pass * .07);
}
export function makeSquad(team) {
  let seed = 0; for (const ch of team.id) seed = seed * 131 + ch.charCodeAt(0);
  const r = rng(seed); const N = NAMES[team.reg]; const used = new Set();
  const roles = FORMATIONS[team.form].map((x) => x[0]).concat(['GK', 'CB', 'CM', 'CM', 'ST']);
  const nums = [1, 2, 4, 5, 3, 6, 8, 7, 10, 11, 9, 12, 13, 14, 15, 16];
  return roles.map((pos, i) => {
    let nm; do { nm = pick(r, N.f) + ' ' + pick(r, N.l); } while (used.has(nm)); used.add(nm);
    const base = team.rat - (i >= 11 ? 5 : 0) + Math.round((r() - .5) * 8) + (i === 9 || i === 8 ? 3 : 0);
    const add = STAT_BY_GROUP[roleGroup(pos)]; const st = {};
    for (const k of [...STAT_KEYS, 'gk']) st[k] = Math.max(25, Math.min(97, base + add[k] + Math.round((r() - .5) * 12)));
    const short = nm.split(' ').slice(1).join(' ');
    return { id: team.id + i, name: nm, short, pos, num: nums[i], st, skin: Math.floor(r() * 4), hair: Math.floor(r() * 4) };
  });
}

// Tahap kesukaran (AI)
export const DIFFS = [
  { id: 'beg', name: 'Pemula', ai: .62, react: .55, mult: .7 },
  { id: 'pro', name: 'Profesional', ai: .8, react: .35, mult: 1 },
  { id: 'star', name: 'Bintang', ai: .93, react: .22, mult: 1.4 },
  { id: 'leg', name: 'Legenda', ai: 1.05, react: .12, mult: 2 },
];
export const DURS = [{ m: 3, name: '3 min' }, { m: 5, name: '5 min' }, { m: 8, name: '8 min' }, { m: 12, name: '12 min' }];

// Kedai
export const KITS_SHOP = [
  { id: 'k0', c: ['#f5c400', '#111111', '#f5c400', 0], price: 0, name: 'Asal' },
  { id: 'k1', c: ['#0b0b0b', '#0b0b0b', '#e3b505', 3], price: 2500, name: 'Malam Emas' },
  { id: 'k2', c: ['#e31b23', '#ffffff', '#e31b23', 1], price: 3000, name: 'Jalur Merah' },
  { id: 'k3', c: ['#00a19a', '#0d2f3f', '#00a19a', 2], price: 3000, name: 'Lautan' },
  { id: 'k4', c: ['#6a1b9a', '#ffffff', '#6a1b9a', 3], price: 3500, name: 'Diraja Ungu' },
  { id: 'k5', c: ['#ff6f00', '#1a1a1a', '#ff6f00', 2], price: 3500, name: 'Harimau Jingga' },
  { id: 'k6', c: ['#e8f5e9', '#2e7d32', '#2e7d32', 1], price: 4000, name: 'Hutan Putih' },
  { id: 'k7', c: ['#ff4081', '#212121', '#ff4081', 0], price: 4500, name: 'Neon Merah Jambu' },
];
export const BALLS = [
  { id: 'b0', name: 'Klasik', a: '#ffffff', b: '#111111', price: 0 },
  { id: 'b1', name: 'Emas', a: '#ffd54a', b: '#7a5300', price: 3000 },
  { id: 'b2', name: 'Neon', a: '#b6ff00', b: '#0a2a00', price: 2500 },
  { id: 'b3', name: 'Api', a: '#ff5722', b: '#3a0a00', price: 3500 },
  { id: 'b4', name: 'Langit', a: '#4fc3f7', b: '#0d2a5c', price: 3000 },
];
export const BOOTS = [
  { id: 'bt0', name: 'Kasut Asas', price: 0, pace: 0, shoot: 0, color: '#222222' },
  { id: 'bt1', name: 'Kilat', price: 6000, pace: 3, shoot: 0, color: '#00e5ff' },
  { id: 'bt2', name: 'Meriam', price: 6000, pace: 0, shoot: 3, color: '#ff3d00' },
  { id: 'bt3', name: 'Juara', price: 15000, pace: 3, shoot: 3, color: '#ffd600' },
];
export const TRAIN_PACKS = [{ id: 't1', pts: 5, price: 1500 }, { id: 't2', pts: 12, price: 3200 }, { id: 't3', pts: 30, price: 7000 }];
export const SCOUT_PRICE = 9000; // pemain bintang rawak
export const UPG_MAX = 99;

// Misi harian (stat → sasaran → ganjaran)
export const QUEST_POOL = [
  { id: 'q_goals', stat: 'goals', need: 3, reward: 800, text: 'Jaringkan 3 gol' },
  { id: 'q_win', stat: 'wins', need: 1, reward: 1000, text: 'Menang 1 perlawanan' },
  { id: 'q_play', stat: 'matches', need: 2, reward: 700, text: 'Main 2 perlawanan' },
  { id: 'q_pass', stat: 'passes', need: 30, reward: 600, text: 'Buat 30 hantaran tepat' },
  { id: 'q_cs', stat: 'cleanSheets', need: 1, reward: 900, text: 'Tiada bolos dalam 1 perlawanan' },
  { id: 'q_shots', stat: 'shotsOn', need: 6, reward: 600, text: '6 rembatan tepat ke gawang' },
  { id: 'q_tackle', stat: 'tackles', need: 8, reward: 600, text: 'Buat 8 terjahan berjaya' },
  { id: 'q_head', stat: 'headers', need: 1, reward: 900, text: 'Jaring gol tandukan' },
  { id: 'q_train', stat: 'trainUps', need: 2, reward: 500, text: 'Naik taraf pemain 2 kali' },
];
export const START_COINS = 3000;
