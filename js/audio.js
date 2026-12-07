// Bunyi disintesis WebAudio: sorakan penonton, wisel, tendangan, jaring, muzik menu. Tiada fail audio.
let ctx = null, master = null, musicBus = null, on = true, sfxVol = .85, musVol = .6, musOn = true, crowdOn = true;
let crowd = null;
export function setVolumes(o) {
  if (o.sfxVol !== undefined) sfxVol = o.sfxVol; if (o.musicVol !== undefined) musVol = o.musicVol;
  if (o.music !== undefined) musOn = o.music; if (o.sound !== undefined) on = o.sound; if (o.crowd !== undefined) crowdOn = o.crowd; applyVol();
}
function applyVol() { if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(on ? sfxVol : 0, t, .05); musicBus.gain.setTargetAtTime(on && musOn ? musVol * .5 : 0, t, .3); }
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ctx.createGain(); musicBus = ctx.createGain(); master.gain.value = 0; musicBus.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); musicBus.connect(comp); comp.connect(ctx.destination);
  applyVol(); if (wantMusic) musicStart();
}
const noiseCache = {};
function noiseBuf(sec = 2) {
  if (noiseCache[sec]) return noiseCache[sec];
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * .6 + w * .4; d[i] = last * 1.6; }
  return (noiseCache[sec] = b);
}

// ---------- MUZIK MENU (gaya stadium: drum + bas + kord, 4 bar) ----------
let wantMusic = false, mTimer = 0, mStep = 0, mNext = 0;
const BPM = 122, STEP = 60 / BPM / 4;
const CHORDS = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]]; // D Bm G A
const BASS = [38, 35, 43, 45];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function note(freq, t, dur, type, vol, cut = 2000, dest = musicBus) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(f).connect(g).connect(dest); o.start(t); o.stop(t + dur + .05);
}
function kick(t) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.0001, t + .25); o.connect(g).connect(musicBus); o.start(t); o.stop(t + .3); }
function nz(t, dur, freq, vol, type = 'bandpass', dest = musicBus) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(.5); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + dur + .05); }
function schedule() {
  while (mNext < ctx.currentTime + .15) {
    const st = mStep % 64, bar = Math.floor(st / 16), b = st % 16, t = mNext, ch = CHORDS[bar];
    if (b % 4 === 0) kick(t); if (b === 4 || b === 12) { nz(t, .2, 1800, .3); nz(t, .25, 900, .15); }
    if (b % 2 === 1) nz(t, .05, 8000, .06, 'highpass');
    if (b % 2 === 0) note(mtof(BASS[bar] + (b % 8 === 6 ? 12 : 0)), t, STEP * 1.7, 'sawtooth', .2, 500);
    if (b === 0 || b === 6 || b === 10) for (const n of ch) note(mtof(n), t, STEP * 3.5, 'square', .035, 1800);
    if (b % 4 === 2) note(mtof(ch[(st >> 2) % 3] + 12), t, STEP * 1.5, 'triangle', .06, 3000);
    mNext += STEP; mStep++;
  }
}
export function musicStart() { wantMusic = true; if (!ctx || mTimer) return; mNext = ctx.currentTime + .1; mStep = 0; applyVol(); mTimer = setInterval(schedule, 40); }
export function musicStop() { wantMusic = false; if (mTimer) { clearInterval(mTimer); mTimer = 0; } }

// ---------- PENONTON (bising berterusan + sorakan) ----------
export function crowdStart() {
  if (!ctx || crowd) return;
  const mk = (freq, q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(3); s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return { s, f, g }; };
  crowd = { a: mk(500, .6), b: mk(1200, 1.2), lv: .3 };
}
export function crowdStop() { if (!crowd) return; const c = crowd; crowd = null; const t = ctx.currentTime; c.a.g.gain.setTargetAtTime(0, t, .2); c.b.g.gain.setTargetAtTime(0, t, .2); setTimeout(() => { try { c.a.s.stop(); c.b.s.stop(); } catch (e) { } }, 800); }
// excite 0..1 (bola dekat gol = lebih kuat)
export function crowdLevel(ex) {
  if (!crowd) return; const t = ctx.currentTime; const k = crowdOn ? 1 : 0;
  crowd.a.g.gain.setTargetAtTime(k * (.06 + ex * .1), t, .4); crowd.b.g.gain.setTargetAtTime(k * (.02 + ex * .07), t, .4);
  crowd.b.f.frequency.setTargetAtTime(1000 + ex * 600, t, .4);
}
function tone(freq, dur, type = 'sine', vol = .2, slide = 0, delay = 0) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
}
function whistle(dur, delay = 0) {
  if (!ctx || !on) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = 2900; lfo.frequency.value = 38; lg.gain.value = 120; lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .02); g.gain.setValueAtTime(.16, t + dur - .05); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + dur + .05); lfo.stop(t + dur + .05);
}
function cheer(dur = 3, vol = .35) {
  if (!ctx || !on || !crowdOn) return; const t = ctx.currentTime;
  for (const [f, q] of [[700, .5], [1500, 1], [2600, 1.5]]) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(3); s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .3); g.gain.setTargetAtTime(.0001, t + dur * .5, dur * .3);
    s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + dur + 1);
  }
}
export const sfx = {
  kick: (p = .6) => { if (!ctx || !on) return; tone(120 + p * 40, .09, 'triangle', .25 + p * .25, -60); nz(ctx.currentTime, .06, 1400, .2 * p + .05, 'bandpass', master); },
  whistle: () => whistle(.35), whistle2: () => { whistle(.25); whistle(.25, .35); }, whistleEnd: () => { whistle(.3); whistle(.3, .4); whistle(.8, .8); },
  goal: () => { cheer(5, .45); [523, 659, 784].forEach((f, i) => tone(f, .3, 'triangle', .08, 0, i * .12)); },
  ooh: () => cheer(1.6, .2), post: () => { tone(1800, .4, 'sine', .15); tone(2700, .3, 'sine', .08); },
  net: () => { if (ctx && on) nz(ctx.currentTime, .3, 3000, .15, 'highpass', master); },
  click: () => tone(1100, .05, 'square', .05), coin: () => { tone(1320, .08, 'square', .08); tone(1760, .12, 'square', .08, 0, .07); },
  card: () => tone(400, .2, 'square', .08), error: () => tone(160, .2, 'square', .1),
  fanfare: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .35, 'triangle', .15, 0, i * .14)),
};
