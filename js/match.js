// Enjin perlawanan 11 lawan 11: fizik bola, AI pasukan, kawalan pengguna, peraturan (gol, keluar, sudut,
// sepakan gol, balingan, kekasaran, penalti, ofsaid, kad), penjaga gol, separuh masa, sepakan penalti, ulang tayang, kamera.
import * as THREE from 'three';
import { PL, PW, GOAL_W, GOAL_H } from './stadium.js';
import { PlayerModel, makeBall } from './player.js';
import { FORMATIONS, STYLES, roleGroup } from './data.js';
import { sfx, crowdLevel } from './audio.js';

const R = .11, G = 9.81, KROLL = .62;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

export class Match {
  constructor(scene, camera, o) {
    this.scene = scene; this.cam = camera; this.o = o; this.hi = o.hi; this.on = o.onEvent || (() => { });
    this.mode = o.mode || 'match'; // match | cup | train | demo | league
    this.diff = o.diff; this.time = 0; this.clock = 0; this.half = 1;
    this.halfLen = (o.durMin || 5) * 30; this.minPerSec = 45 / this.halfLen;
    this.camMode = o.cam || 0; this.camPos = new THREE.Vector3(0, 40, 60); this.camLook = new THREE.Vector3();
    this.shake = 0; this.flags = { names: true }; this.replayBuf = []; this.recT = 0; this.paused = false;
    this.input = { mv: [0, 0], held: {}, pressed: {}, released: {} };
    // pasukan
    this.teams = o.teams.map((td, i) => {
      const T = { i, ...td, dir: i === 0 ? 1 : -1, score: 0, subs: 0, styleO: STYLES.find((s) => s.id === td.style) || STYLES[1], players: [],
        stats: { shots: 0, on: 0, passes: 0, passAtt: 0, tackles: 0, fouls: 0, yellow: 0, red: 0, poss: 0, corners: 0, offside: 0 }, scorers: [] };
      td.players.forEach((pd, k) => T.players.push(this.makePlayer(T, pd, k)));
      return T;
    });
    // bola
    this.ballObj = makeBall(scene, o.ball?.a, o.ball?.b, this.hi);
    this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, kick: null, spin: 0, beaten: false, path: [] };
    // penanda pemain dikawal
    const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .72, 32), new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: .9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 2; scene.add(ring); this.ring = ring;
    const arrowG = new THREE.ConeGeometry(.22, .4, 3); arrowG.rotateX(Math.PI);
    this.arrow = new THREE.Mesh(arrowG, new THREE.MeshBasicMaterial({ color: 0xffe600 })); scene.add(this.arrow);
    const aim = new THREE.Mesh(new THREE.PlaneGeometry(.5, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false }));
    aim.geometry.translate(0, 4, 0); aim.rotation.x = -Math.PI / 2; aim.visible = false; scene.add(aim); this.aimMesh = aim;
    // pengadil
    this.ref = { x: 0, z: -8, face: 0, speed: 0, model: new PlayerModel(scene, ['#111111', '#111111', '#111111', 0], undefined, { hi: this.hi, boots: '#000000', skin: 1 }) };
    this.ctl = null; this.userTeam = this.teams.findIndex((t) => t.user);
    this.state = 'intro'; this.stT = 0; this.restart = null; this.shootout = null;
    if (this.mode === 'train') this.setupTraining();
    this.kickoff(0, true);
  }

  makePlayer(T, pd, k) {
    const f = FORMATIONS[T.formation][k] || ['CM', .5, 0];
    const isGK = k === 0; const kit = isGK ? T.gkKit : T.kit;
    const boots = T.user && this.o.boots ? this.o.boots : null;
    const ai = T.user ? 1 : this.diff.ai;
    const S = {}; for (const key of ['pace', 'shoot', 'pass', 'drib', 'def', 'phys', 'gk']) S[key] = pd.st[key] * (key === 'gk' ? (T.user ? 1 : .85 + this.diff.ai * .15) : ai);
    if (boots) { S.pace += boots.pace; S.shoot += boots.shoot; }
    const P = { T, k, data: pd, S, role: f[0], fx: f[1], fz: f[2], isGK, x: 0, z: 0, vx: 0, vz: 0, face: 0, speed: 0, anim: null, animT: 0, side: 1, stamina: 1,
      sentOff: false, yellow: 0, stun: 0, kickCd: 0, tgt: { x: 0, z: 0 }, run: .8, decT: Math.random() * .3, slideT: 0, diveT: 0, diveSide: 0, holdT: 0, skillT: 0, buffer: null, goals: 0 };
    P.vmax = 5.3 + S.pace * .033;
    P.model = new PlayerModel(this.scene, kit, pd.num, { skin: pd.skin, hair: pd.hair, hi: this.hi, boots: boots ? boots.color : '#1b1b1b' });
    return P;
  }
  allPlayers() { return this.teams[0].players.concat(this.teams[1].players); }
  active(T) { return T.players.filter((p) => !p.sentOff); }
  opp(T) { return this.teams[1 - T.i]; }

  // ---------- PERSEDIAAN KEDUDUKAN ----------
  shapeTarget(p, kickoff = false) {
    const T = p.T, d = T.dir, b = this.ball, st = T.styleO;
    if (p.isGK) return { x: -PL * d + d * 1.2, z: clamp(b.z * .08, -2, 2) };
    const bx = b.x * d, bz = b.z * d; const t = (bx + PL) / (2 * PL);
    const own = this.possTeam() === T.i;
    let back = -38 + t * 46 + st.push * .7 + (own ? 5 : 0); back = clamp(back, -41, 16);
    const span = own ? 40 : 28;
    let x = back + (p.fx - .2) / .7 * span;
    let z = p.fz * 29 * st.width * (own ? 1 : .74) + bz * (own ? .15 : .32);
    if (kickoff) { x = -2 - (1 - p.fx) * 36; if (p.fx > .8) x = -1.5; z = p.fz * 26; }
    if (own && !kickoff) { const off = this.offsideLine(T); x = Math.min(x, Math.max(off - .6, bx - 1)); }
    x = clamp(x, -PL + 3, PL - 2); z = clamp(z, -PW + 1.5, PW - 1.5);
    return { x: x * d, z: z * d };
  }
  // garisan ofsaid (dalam bingkai pasukan T): pemain kedua terakhir lawan
  offsideLine(T) {
    const O = this.opp(T), d = T.dir; const xs = this.active(O).map((q) => q.x * d).sort((a, b) => b - a);
    return Math.max(0, xs[1] !== undefined ? xs[1] : 0);
  }
  possTeam() { const b = this.ball; if (b.owner) return b.owner.T.i; if (b.kick && this.time - b.kick.t < 2.5 && b.kick.kind !== 'shot') return b.kick.p.T.i; return -1; }

  placeAll(fn) {
    for (const T of this.teams) for (const p of T.players) {
      if (p.sentOff) continue; const t = fn(p); p.x = t.x; p.z = t.z; p.vx = p.vz = 0; p.speed = 0; p.anim = null; p.slideT = p.diveT = 0; p.stun = 0;
      p.face = T.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }
  kickoff(teamI, first = false) {
    const b = this.ball; Object.assign(b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, owner: null, kick: null, last: null, beaten: false, spin: 0 });
    this.placeAll((p) => this.shapeTarget(p, true));
    if (this.mode === 'train') { this.trainReset(); return; }
    const T = this.teams[teamI]; const act = this.active(T);
    const fw = act.filter((p) => !p.isGK).sort((a, b) => b.fx - a.fx);
    const taker = fw[0], mate = fw[1];
    taker.x = -T.dir * .4; taker.z = .3 * T.dir; mate.x = -T.dir * 1.5; mate.z = -4 * T.dir;
    taker.face = T.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (const p of this.active(this.opp(T))) { const d = hyp(p.x, p.z); if (d < 9.4) { p.x = -this.opp(T).dir * 9.6; } }
    b.x = taker.x + T.dir * .3; b.z = taker.z;
    this.setpiece({ type: 'kickoff', team: teamI, taker, x: b.x, z: b.z }, first ? 2.2 : 1.2);
  }
  setpiece(r, wait = 1.0) {
    this.restart = r; this.state = 'setpiece'; this.stT = 0; this.spWait = wait; const b = this.ball;
    b.owner = r.taker; b.x = r.x; b.y = R; b.z = r.z; b.vx = b.vy = b.vz = 0; b.kick = null; b.beaten = false; b.spin = 0;
    const T = this.teams[r.team];
    if (r.type === 'throw') { r.taker.x = r.x; r.taker.z = r.z + Math.sign(r.z) * .6; }
    else if (r.type !== 'kickoff') {
      // berdiri di belakang bola menghadap gol lawan / tengah padang
      const tx = r.type === 'goalkick' ? 0 : PL * T.dir, tz = 0; const a = Math.atan2(tx - r.x, tz - r.z);
      r.taker.x = r.x - Math.sin(a) * .7; r.taker.z = r.z - Math.cos(a) * .7; r.taker.face = a;
    }
    r.taker.vx = r.taker.vz = 0;
    if (T.user) this.ctl = r.taker;
    if (r.type === 'throw') r.taker.face = Math.atan2(0, -Math.sign(r.z));
    r.aim = r.taker.face; this.on('setpiece', r);
  }

  // ---------- KITARAN UTAMA ----------
  setInput(inp) { this.input = inp; }
  update(dt) {
    if (this.paused) return;
    dt = Math.min(dt, .05); this.time += dt; this.stT += dt;
    if (this.state === 'replay') { this.updateReplay(dt); this.updateCamera(dt); return; }
    const st = this.state;
    if (st === 'play') {
      if (this.mode !== 'train' && this.mode !== 'shootout') {
        this.clock += dt * this.minPerSec;
        const lim = this.half === 1 ? 45 : 90;
        if (this.clock >= lim && st === 'play' && (!this.inDanger() || this.clock > lim + 2.5)) this.endHalf();
      }
    }
    if (st === 'setpiece') this.updateSetpiece(dt);
    if (st === 'goal' && this.stT > 3.2) this.startReplay();
    if (st === 'out' && this.stT > .95) this.doRestart();
    if (st === 'halftime' && this.stT > 3) { this.half = 2; for (const T of this.teams) T.dir *= -1; this.kickoff(1); }
    if (st === 'penwait') this.updatePenWait(dt);
    if (st === 'shootprep' && this.stT > this.spDelay) this.nextPen();
    // logik
    if (st === 'play' || st === 'penwait') { this.updateUser(dt); this.updateAI(dt); }
    else if (st === 'setpiece') this.updateUser(dt);
    if (st !== 'end') this.movePlayers(dt, st);
    this.updateBall(dt);
    if (st === 'play') { this.checkPossession(dt); this.checkRules(); }
    else if (st === 'penwait' && !this.goalLock) this.checkGoalOnly();
    if (st === 'play' || st === 'penwait') this.updateGK(dt);
    this.updateRef(dt);
    this.record(dt);
    this.render(dt);
    this.updateCamera(dt);
    // keterujaan penonton
    const gx = Math.abs(this.ball.x) / PL; crowdLevel(clamp(gx * gx * 1.2 - .2, 0, 1) * (st === 'play' ? 1 : .5));
    const pt = this.possTeam(); if (pt >= 0 && st === 'play') this.teams[pt].stats.poss += dt;
  }
  inDanger() { const b = this.ball; return Math.abs(b.x) > PL - 20 && b.owner && Math.abs(b.z) < 22 && (b.owner.T.dir * b.x > 0); }

  // ---------- INPUT PENGGUNA ----------
  updateUser(dt) {
    if (this.userTeam < 0) return; const T = this.teams[this.userTeam], b = this.ball, I = this.input;
    if (this.state === 'setpiece') { if (this.restart.taker.T === T) { if (this.stT > Math.min(.5, this.spWait * .5)) this.userSetpiece(dt); } else this.userKeeper(); return; }
    if (this.state === 'penwait') { this.userKeeper(); return; }
    let c = this.ctl; if (!c || c.sentOff || c.T !== T) c = this.ctl = this.nearest(T, b.x, b.z, true);
    if (I.pressed.swap) { this.swapPlayer(); c = this.ctl; }
    c.ctlMv = I.mv; c.ctlSprint = !!I.held.sprint;
    const mvLen = hyp(I.mv[0], I.mv[1]); const dir = mvLen > .2 ? [I.mv[0] / mvLen, I.mv[1] / mvLen] : [Math.sin(c.face), Math.cos(c.face)];
    if (b.owner === c) {
      this.power = this.power || 0;
      if (I.held.shoot || I.held.pass || I.held.lob || I.held.through) this.power = Math.min(1, this.power + dt / .9);
      if (I.released.shoot) { this.shoot(c, Math.max(.25, this.power), dir); this.power = 0; }
      else if (I.released.pass) { this.pass(c, dir, 'ground', this.power); this.power = 0; }
      else if (I.released.through) { this.pass(c, dir, 'through', this.power); this.power = 0; }
      else if (I.released.lob) { this.pass(c, dir, 'lob', this.power); this.power = 0; }
      if (I.pressed.skill && c.skillT <= 0) { c.skillT = .55; c.anim = 'skill'; c.animT = 0; const s = Math.random() < .5 ? 1 : -1; c.vx += -dir[1] * s * 3; c.vz += dir[0] * s * 3; }
    } else {
      this.power = 0;
      // tendangan/hantaran sentuhan pertama (bola dekat, belum dimiliki)
      const db = hyp(b.x - c.x, b.z - c.z);
      for (const k of ['shoot', 'pass', 'lob', 'through']) if (I.pressed[k]) c.buffer = { k, t: this.time };
      const defending = b.owner && b.owner.T !== T;
      if (defending) {
        if (I.pressed.pass && hyp(b.owner.x - c.x, b.owner.z - c.z) < 2.0) this.tackle(c, b.owner);
        if (I.pressed.shoot && c.slideT <= 0) this.slide(c, dir);
        c.pressing = !!I.held.pass; T.mateRush = !!I.held.through;
      } else { c.pressing = false; T.mateRush = false; }
      if (!b.owner && c.buffer && this.time - c.buffer.t < .7 && db < 1.4 && b.y < 2.2 && c.kickCd <= 0) {
        const k = c.buffer.k; c.buffer = null; b.owner = null;
        if (k === 'shoot') this.shoot(c, .65, dir, true); else this.pass(c, dir, k === 'pass' ? 'ground' : k, .4, true);
      }
    }
  }
  swapPlayer() {
    const T = this.teams[this.userTeam], b = this.ball;
    const list = this.active(T).filter((p) => !p.isGK && p !== this.ctl).sort((a, c) => hyp(a.x - b.x, a.z - b.z) - hyp(c.x - b.x, c.z - b.z));
    if (list[0]) { this.ctl = list[0]; sfx.click(); }
  }
  nearest(T, x, z, noGK = false, excl = null) {
    let best = null, bd = 1e9; for (const p of T.players) { if (p.sentOff || (noGK && p.isGK) || p === excl) continue; const d = hyp(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } } return best;
  }
  userSetpiece(dt) {
    const r = this.restart, I = this.input, c = r.taker; const mvLen = hyp(I.mv[0], I.mv[1]);
    if (r.type === 'penalty') {
      const T = c.T; this.power = this.power || 0;
      r.aimZ = clamp((mvLen > .2 ? I.mv[1] / mvLen : 0) * T.dir * 1, -1, 1);
      if (I.held.shoot || I.held.pass) this.power = Math.min(1, this.power + dt / .9);
      if (I.released.shoot || I.released.pass) { this.penKick(c, r.aimZ, Math.max(.35, this.power)); this.power = 0; }
      return;
    }
    if (mvLen > .2) r.aim = Math.atan2(I.mv[0], I.mv[1]);
    c.face = angLerp(c.face, r.aim, .3);
    const dir = [Math.sin(r.aim), Math.cos(r.aim)];
    this.power = this.power || 0;
    if (I.held.shoot || I.held.pass || I.held.lob || I.held.through) this.power = Math.min(1, this.power + dt / .9);
    let done = false;
    if (I.released.pass) { this.pass(c, dir, 'ground', this.power); done = true; }
    else if (I.released.lob) { this.pass(c, dir, 'lob', this.power); done = true; }
    else if (I.released.through) { this.pass(c, dir, 'through', this.power); done = true; }
    else if (I.released.shoot) { if (r.type === 'throw') this.pass(c, dir, 'lob', this.power); else if (r.type === 'free' || r.type === 'corner') this.shoot(c, Math.max(.3, this.power), dir, false, r.type === 'free'); else this.pass(c, dir, 'lob', this.power + .3); done = true; }
    if (done) { this.power = 0; this.endSetpiece(); }
  }
  // pengguna jaga gol semasa penalti
  userKeeper() {
    const r = this.restart; if (!r || r.type !== 'penalty') return; const T = this.teams[this.userTeam]; if (r.taker.T === T) return;
    const I = this.input; const L = hyp(I.mv[0], I.mv[1]); const gk = this.active(T).find((p) => p.isGK);
    if (gk && !gk.penLocked) gk.penChoice = L > .3 ? Math.sign(I.mv[1]) * (Math.abs(I.mv[1]) > .35 ? 1 : 0) : 0;
  }

  // ---------- TINDAKAN ----------
  kickBall(p, vx, vy, vz, kind, spin = 0) {
    const b = this.ball; b.owner = null; b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin; b.y = Math.max(b.y, R);
    b.kick = { p, kind, t: this.time, x: b.x, z: b.z }; b.last = p; b.beaten = false;
    p.kickCd = .4; p.anim = 'kick'; p.animT = 0; p.side = Math.random() < .8 ? 1 : -1;
    sfx.kick(clamp(hyp(vx, vy, vz) / 30, .2, 1));
  }
  passTarget(p, dir, type) {
    const T = p.T, O = this.opp(T); let best = null, bs = -1e9;
    for (const q of T.players) {
      if (q === p || q.sentOff) continue; const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz);
      if (d < 3 || d > (type === 'lob' ? 60 : 42)) continue;
      const al = dir ? (dx * dir[0] + dz * dir[1]) / d : 0; if (dir && al < .45) continue;
      let open = 8; for (const o of O.players) { if (o.sentOff) continue; const t = clamp(((o.x - p.x) * dx + (o.z - p.z) * dz) / (d * d), 0, 1); const ld = hyp(p.x + dx * t - o.x, p.z + dz * t - o.z); open = Math.min(open, type === 'lob' ? hyp(o.x - q.x, o.z - q.z) : ld + (t > .9 ? 1 : 0)); }
      const fwd = (dx * T.dir) * (dir ? .05 : .11);
      const qx = q.x * T.dir; const offs = qx > 0 && qx > this.offsideLine(T) + .2 && qx > p.x * T.dir ? (dir ? 1.5 : 6) : 0;
      const nearGoal = dir ? 0 : Math.max(0, 30 - hyp(PL * T.dir - q.x, q.z)) * .05;
      const s = (dir ? al * 4 : 0) + Math.min(open, 6) * .45 - (!dir && open < 1.4 ? 3 : 0) + fwd + nearGoal - offs - Math.abs(d - (type === 'lob' ? 25 : 15)) * .03 - (q.isGK ? 3 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }
  pass(p, dir, type, power = .3, firstTime = false) {
    const b = this.ball, T = p.T; let q = this.passTarget(p, dir, type);
    let tx, tz;
    if (q) {
      if (type === 'through') { const lead = 6 + power * 6; tx = q.x + T.dir * lead; tz = q.z + (q.vz || 0) * .3; }
      else { const lt = hyp(q.x - p.x, q.z - p.z) / 18; tx = q.x + q.vx * lt * .6; tz = q.z + q.vz * lt * .6; }
    } else {
      const d = type === 'lob' ? 22 + power * 25 : 10 + power * 20; tx = p.x + dir[0] * d; tz = p.z + dir[1] * d;
      // lintang automatik ke kotak penalti
      if (type === 'lob' && T.dir * p.x > PL - 35 && Math.abs(p.z) > 12) { tx = T.dir * (PL - 9); tz = rnd(6); }
    }
    tx = clamp(tx, -PL - 1, PL + 1); tz = clamp(tz, -PW - 1, PW + 1);
    const acc = (1 - p.S.pass / 100) * (firstTime ? 1.6 : 1) * (type === 'lob' ? 1.3 : 1);
    const dx = tx - b.x, dz = tz - b.z, d = hyp(dx, dz) || 1; const ang = Math.atan2(dx, dz) + gauss() * acc * .16;
    const ux = Math.sin(ang), uz = Math.cos(ang); const dd = d * (1 + gauss() * acc * .12);
    if (type === 'lob') {
      const Tt = .75 + dd * .027; const v = dd / Tt * 1.02;
      this.kickBall(p, ux * v, G * Tt / 2, uz * v, 'lob');
    } else {
      const vf = type === 'through' ? 6.5 : 5; const v = clamp(vf + KROLL * dd, 8, 30);
      this.kickBall(p, ux * v, .4, uz * v, type);
    }
    if (q) { q.recv = this.time; if (T.user && this.o.assist !== false) this.ctl = q; }
    this.ball.kick.target = q; T.stats.passAtt++;
    // ofsaid?
    if (q && this.mode !== 'train' && !(this.state === 'setpiece' && ['throw', 'goalkick', 'corner'].includes(this.restart?.type))) {
      const qx = q.x * T.dir, bx = b.x * T.dir; this.ball.kick.offside = qx > 0 && qx > this.offsideLine(T) + .5 && qx > bx + .3 ? q : null;
    }
    this.ball.kick.fromSetpiece = this.state === 'setpiece';
  }
  shoot(p, power, dir, firstTime = false, freeKick = false) {
    const b = this.ball, T = p.T; const gx = PL * T.dir;
    let aimZ; const across = dir[1] * T.dir; // komponen arah kiri/kanan relatif gol
    if (Math.abs(dir[1]) > .25) aimZ = clamp(dir[1] / Math.max(.3, Math.abs(dir[1])) * (2.2 + Math.abs(dir[1]) * 1.2), -3.35, 3.35);
    else aimZ = -Math.sign(b.z || rnd()) * (1.2 + Math.random() * 1.6);
    const dist = hyp(gx - b.x, aimZ - b.z);
    const pres = this.pressureOn(p);
    let err = (1 - p.S.shoot / 100) * (.55 + dist / 22) * (firstTime ? 1.4 : 1) * (1 + pres * .5) * (power > .85 ? 1.5 : 1) * (freeKick ? .8 : 1);
    if (dist > 32) err *= 1.6;
    const tz = aimZ + gauss() * err * 2.2; let ty = .35 + power * 1.55 + gauss() * err * 1.2;
    if (power > .9) ty += (power - .9) * 26;
    if (freeKick) ty = Math.max(ty, 2.05);
    const speed = (16 + power * 13 + p.S.shoot * .06) * (freeKick ? .85 : 1);
    const dx = gx - b.x, dz = tz - b.z, D = hyp(dx, dz); const Tt = D / speed * 1.03;
    const vy = (ty - b.y) / Tt + .5 * G * Tt;
    const spin = freeKick ? -Math.sign(tz - b.z) * 3.5 : (Math.abs(across) > .3 && power < .7 ? -Math.sign(dz) * 1.5 : 0);
    this.kickBall(p, dx / D * speed, vy, dz / D * speed + (freeKick ? spin * .45 : 0), 'shot', spin);
    T.stats.shots++; this.on('shot', { p });
  }
  pressureOn(p) { let m = 9; for (const o of this.opp(p.T).players) if (!o.sentOff) m = Math.min(m, hyp(o.x - p.x, o.z - p.z)); return clamp((4 - m) / 4, 0, 1); }
  tackle(d, c) {
    if (d.stun > 0 || d.kickCd > 0) return; d.kickCd = .55; d.anim = 'kick'; d.animT = 0; d.side = 1;
    const dist = hyp(c.x - d.x, c.z - d.z); if (dist > 2.0) { d.stun = .35; return; }
    const behind = ((d.x - c.x) * Math.sin(c.face) + (d.z - c.z) * Math.cos(c.face)) / Math.max(.1, dist) < -.55;
    const immune = c.skillT > 0 ? .35 : 0;
    const chance = clamp(.42 + (d.S.def - c.S.drib) * .012 - immune - (dist > 1.4 ? .15 : 0), .08, .9);
    if (behind && Math.random() < .45) { this.foul(d, c, false); return; }
    if (Math.random() < chance) {
      const b = this.ball; b.owner = null; const a = d.face + rnd(.6); b.vx = Math.sin(a) * 5 + c.vx * .3; b.vz = Math.cos(a) * 5 + c.vz * .3; b.vy = .5;
      b.last = d; c.stun = .6; c.kickCd = .6; d.T.stats.tackles++; this.on('tackle', { p: d }); sfx.kick(.3);
      if (d.T.user && this.o.assist !== false) this.ctl = d;
    } else { d.stun = .55; }
  }
  slide(d, dir) {
    d.slideT = .9; d.slideDir = Math.atan2(dir[0], dir[1]); d.face = d.slideDir; d.anim = 'slide'; d.animT = 0; d.vx = dir[0] * 9; d.vz = dir[1] * 9; d.slideHit = false;
  }
  foul(by, on, slide) {
    if (this.mode === 'train') return;
    const T = by.T; T.stats.fouls++; on.anim = 'fall'; on.animT = 0; on.stun = 1.4; sfx.whistle();
    let card = null;
    if (Math.random() < (slide ? .42 : .14)) { by.yellow++; T.stats.yellow++; card = by.yellow >= 2 ? 'red' : 'yellow'; if (card === 'red') { T.stats.red++; } sfx.card(); }
    const fx = on.x, fz = on.z; const A = on.T;
    const inBox = A.dir * fx > PL - 16.5 && Math.abs(fz) < 20.16;
    this.on('foul', { by, on, card });
    if (card === 'red') this.sendOff(by);
    this.state = 'out'; this.stT = 0;
    this.pending = inBox ? { type: 'penalty', team: A.i, x: A.dir * (PL - 11), z: 0 } : { type: 'free', team: A.i, x: clamp(fx, -PL + 1, PL - 1), z: clamp(fz, -PW + 1, PW - 1) };
    this.on('banner', { text: inBox ? 'PENALTI!' : 'SEPAKAN PERCUMA', sub: card ? (card === 'red' ? '🟥 KAD MERAH · ' : '🟨 KAD KUNING · ') + by.data.short : '' });
  }
  sendOff(p) { p.sentOff = true; p.model.setVisible(false); if (this.ctl === p) this.ctl = null; if (this.ball.owner === p) this.ball.owner = null; }
  penKick(p, aimZ, power) {
    const T = p.T; const gx = PL * T.dir; const b = this.ball;
    const err = (1 - p.S.shoot / 100) * (.5 + (power > .85 ? 1 : 0)) * 1.1;
    const tz = aimZ * 2.6 * -T.dir * -1 + gauss() * err * 1.5; const ty = .3 + power * 1.6 + gauss() * err + (power > .92 ? (power - .92) * 22 : 0);
    const speed = 18 + power * 10 + p.S.shoot * .05; const dx = gx - b.x, dz = tz - b.z, D = hyp(dx, dz); const Tt = D / speed;
    // penjaga gol memilih arah
    const O = this.opp(T); const gk = this.active(O).find((q) => q.isGK);
    if (gk) {
      if (O.user && this.mode !== 'demo') { gk.penDive = gk.penChoice || 0; }
      else { const guess = Math.random() < .3 + gk.S.gk * .002; gk.penDive = guess ? Math.sign(tz) * (Math.abs(tz) > 1 ? 1 : 0) : [-1, 0, 1][(Math.random() * 3) | 0]; }
      gk.penLocked = true; gk.penT = .1;
    }
    this.kickBall(p, dx / D * speed, (ty - b.y) / Tt + .5 * G * Tt, dz / D * speed, 'shot'); T.stats.shots++;
    this.state = this.mode === 'shootout' || this.shootout ? 'penwait' : 'play'; this.stT = 0; this.restart.kicked = true;
  }
  endSetpiece() { if (this.restart) this.restart.done = true; this.state = 'play'; this.stT = 0; this.aimMesh.visible = false; }

  // ---------- SET PIECE ----------
  updateSetpiece(dt) {
    const r = this.restart; const c = r.taker; const b = this.ball; this.aimMesh.visible = false;
    b.owner = c; b.vx = b.vy = b.vz = 0; b.x = r.x; b.z = r.z; b.y = r.type === 'throw' ? 2.1 : R;
    if (r.type === 'throw') { c.anim = 'throw'; c.animT = 0; }
    if (this.stT < this.spWait) return;
    const T = c.T;
    if (T.user && this.userTeam === T.i) {
      if (r.type !== 'penalty') { this.aimMesh.visible = true; this.aimMesh.position.set(b.x, .04, b.z); this.aimMesh.rotation.z = r.aim + Math.PI; }
      return;
    }
    // AI ambil set piece
    if (this.stT < this.spWait + .45 + (r.type === 'penalty' ? .8 : 0)) return;
    if (r.type === 'penalty') { this.penKick(c, [-1, -.6, .6, 1][(Math.random() * 4) | 0], .55 + Math.random() * .3); return; }
    const toGoal = [Math.sign(PL * T.dir - b.x) || 1, 0];
    if (r.type === 'corner') { const q = this.active(T).filter((p) => p !== c && !p.isGK).sort((a, z) => hyp(a.x - T.dir * (PL - 8), a.z) - hyp(z.x - T.dir * (PL - 8), z.z))[0]; const d = q ? [q.x - b.x, q.z - b.z] : [T.dir, -Math.sign(b.z)]; const L = hyp(d[0], d[1]); this.pass(c, [d[0] / L, d[1] / L], 'lob', .6); }
    else if (r.type === 'free') {
      const dist = hyp(PL * T.dir - b.x, b.z);
      if (dist < 30 && c.S.shoot > 62 && Math.random() < .7) this.shoot(c, .55 + Math.random() * .2, [toGoal[0], b.z > 0 ? -.4 : .4], false, true);
      else this.pass(c, null, Math.random() < .4 ? 'lob' : 'ground', .4);
    } else if (r.type === 'goalkick') { const d = [T.dir, rnd(.6)]; const L = hyp(d[0], d[1]); this.pass(c, [d[0] / L, d[1] / L], Math.random() < .55 ? 'lob' : 'ground', .7); }
    else if (r.type === 'throw') { const d = [T.dir * .7, -Math.sign(b.z) * .7]; this.pass(c, d, 'lob', .1); }
    else this.pass(c, [-T.dir, 0], 'ground', .1);
    this.endSetpiece();
  }
  doRestart() {
    const r = this.pending; this.pending = null; if (!r) return;
    if (r.train) { this.trainReset(); return; }
    const T = this.teams[r.team], O = this.opp(T);
    // pilih pengambil
    let taker;
    if (r.type === 'goalkick') taker = this.active(T).find((p) => p.isGK);
    else if (r.type === 'penalty') taker = this.active(T).filter((p) => !p.isGK).sort((a, b) => b.S.shoot - a.S.shoot)[0];
    else taker = this.nearest(T, r.x, r.z, true);
    // susun pemain
    const bx = r.x, bz = r.z;
    this.ball.x = bx; this.ball.z = bz;
    this.placeAll((p) => {
      const t = this.shapeTarget(p);
      if (r.type === 'corner' && !p.isGK) { // ramai dalam kotak
        const att = p.T === T; const gx = T.dir * (PL - 7);
        if (att && p.fx > .35) return { x: gx - T.dir * Math.random() * 9, z: rnd(12) };
        if (!att && p.fx < .7) return { x: gx + T.dir * (1 + Math.random() * 6), z: rnd(10) };
      }
      if (r.type === 'penalty' && !p.isGK) { const ex = T.dir * (PL - 19) - T.dir * Math.random() * 6; return { x: ex, z: rnd(18) }; }
      if (r.type === 'penalty' && p.isGK && p.T === O) return { x: O.dir * -PL + O.dir * .2, z: 0 };
      // jarak 9.15 m dari bola untuk lawan
      if (p.T === O && hyp(t.x - bx, t.z - bz) < 9.2) { const a = Math.atan2(t.x - bx, t.z - bz); return { x: bx + Math.sin(a) * 9.5, z: bz + Math.cos(a) * 9.5 }; }
      return t;
    });
    // tembok sepakan percuma
    if (r.type === 'free' && hyp(PL * T.dir - bx, bz) < 32) {
      const gk = { x: PL * T.dir, z: 0 }; const a = Math.atan2(gk.x - bx, gk.z - bz);
      const wall = this.active(O).filter((p) => !p.isGK).sort((p, q) => hyp(p.x - bx, p.z - bz) - hyp(q.x - bx, q.z - bz)).slice(0, 4);
      wall.forEach((p, i) => { const off = (i - 1.5) * .65; p.x = bx + Math.sin(a) * 9.15 + Math.cos(a) * off; p.z = bz + Math.cos(a) * 9.15 - Math.sin(a) * off; p.face = a + Math.PI; p.wallT = 2.5; });
    }
    r.taker = taker; this.setpiece(r, T.user ? .9 : .6);
    if (r.type === 'corner') T.stats.corners++;
  }

  // ---------- PERATURAN ----------
  checkGoalOnly() {
    const b = this.ball;
    if (Math.abs(b.x) > PL + R && Math.abs(b.z) < GOAL_W - R && b.y < GOAL_H - R) { const side = Math.sign(b.x); this.goal(this.teams.find((T) => T.dir === side)); }
  }
  checkRules() {
    const b = this.ball; if (b.owner && !b.owner.isGK) { /* bola dimiliki: masih boleh keluar */ }
    // GOL
    if (Math.abs(b.x) > PL + R && Math.abs(b.z) < GOAL_W - R && b.y < GOAL_H - R && !this.goalLock) {
      const side = Math.sign(b.x); const scorerTeam = this.teams.find((T) => T.dir === side);
      this.goal(scorerTeam); return;
    }
    if (this.mode === 'train' && (Math.abs(b.x) > PL + .3 || Math.abs(b.z) > PW + .3)) { this.state = 'out'; this.stT = 0; this.pending = { train: true }; return; }
    // keluar padang
    if (Math.abs(b.z) > PW + R) {
      const lt = b.last ? b.last.T : this.teams[0]; const T = this.opp(lt);
      this.out({ type: 'throw', team: T.i, x: clamp(b.x, -PL + 1, PL - 1), z: Math.sign(b.z) * (PW + .2) }, 'BALINGAN');
    } else if (Math.abs(b.x) > PL + R) {
      const side = Math.sign(b.x); const lt = b.last ? b.last.T : this.teams[0];
      const defending = this.teams.find((T) => T.dir === -side); // pasukan yang mempertahankan gol ini
      if (lt === defending) { const att = this.opp(defending); this.out({ type: 'corner', team: att.i, x: side * (PL - .3), z: Math.sign(b.z || 1) * (PW - .3) }, 'SEPAKAN SUDUT'); }
      else this.out({ type: 'goalkick', team: defending.i, x: side * (PL - 5.5), z: Math.sign(b.z || 1) * 5 }, 'SEPAKAN GOL');
    }
  }
  out(r, text) {
    if (this.mode === 'train') { this.state = 'out'; this.stT = 0; this.pending = { train: true }; return; }
    this.state = 'out'; this.stT = 0; this.pending = r; this.ball.owner = null; sfx.whistle(); this.on('banner', { text });
  }
  goal(T) {
    this.goalLock = true;
    if (this.shootout) { this.state = 'penwait'; sfx.goal(); sfx.net(); this.stadium?.cheer(2); return; } const b = this.ball; const k = b.kick; const sc = k && k.p ? k.p : b.last;
    const own = sc && sc.T !== T;
    if (this.mode !== 'train') T.score++;
    const minute = Math.min(this.half === 1 ? 45 : 90, Math.ceil(this.clock));
    if (sc && this.mode !== 'train') { T.scorers.push({ name: sc.data.short + (own ? ' (BS)' : ''), min: minute }); if (!own) sc.goals++; }
    if (sc && !own) { sc.anim = 'celebrate'; sc.animT = 0; sc.celebT = 3; }
    if (k && k.kind === 'shot') T.stats.on++;
    this.goalEnd = this.time; this.state = 'goal'; this.stT = 0;
    sfx.goal(); sfx.net(); this.shake = .6; this.stadium?.cheer(4);
    this.on('goal', { team: T, scorer: sc, own, minute, header: k && k.kind === 'header' });
    b.vx *= .2; b.vz *= .2;
  }
  endHalf() {
    sfx.whistleEnd();
    if (this.half === 1) { this.state = 'halftime'; this.stT = 0; this.on('half', {}); }
    else {
      const [a, c] = this.teams;
      if (this.mode === 'cup' && a.score === c.score) { this.startShootout(); return; }
      this.state = 'end'; this.on('end', this.summary());
    }
  }
  summary() {
    const tot = this.teams[0].stats.poss + this.teams[1].stats.poss || 1;
    return { teams: this.teams.map((T) => ({ id: T.id, name: T.name, score: T.score, scorers: T.scorers, stats: { ...T.stats, possPct: Math.round(T.stats.poss / tot * 100) }, user: T.user })), shootout: this.shootout ? { score: this.shootout.score.slice(), kicks: this.shootout.kicks.map((k) => k.slice()) } : null };
  }

  // ---------- SEPAKAN PENALTI (TIE-BREAK) ----------
  startShootout() {
    this.shootout = { score: [0, 0], kicks: [[], []], turn: 0, n: 0, takers: [0, 0] };
    this.state = 'shootprep'; this.stT = 0; this.spDelay = 2.2; this.on('banner', { text: 'SEPAKAN PENALTI', sub: 'Penentuan pemenang' });
  }
  nextPen() {
    const so = this.shootout; const T = this.teams[so.turn]; const O = this.opp(T);
    // tetapkan gol yang sama (gol kanan), arah sementara
    const gside = 1; T.dir = gside; O.dir = -gside;
    const shooters = this.active(T).filter((p) => !p.isGK).sort((a, b) => b.S.shoot - a.S.shoot);
    const taker = shooters[so.takers[so.turn] % shooters.length]; so.takers[so.turn]++;
    this.placeAll((p) => (p.isGK && p.T === O) ? { x: PL - .3, z: 0 } : { x: rnd(8), z: (p.T.i ? 1 : -1) * (2 + p.k * .5) + rnd(.5) });
    this.pending = null; this.restart = null;
    this.setpiece({ type: 'penalty', team: T.i, taker, x: PL - 11, z: 0 }, 1.2);
    this.on('shootout', so);
  }
  updatePenWait(dt) {
    if (!this.shootout) { if (this.stT > 2) this.state = 'play'; return; }
    const so = this.shootout, b = this.ball;
    const scored = this.goalLock;
    const dead = this.stT > 2.6 || (b.owner && b.owner.isGK) || Math.abs(b.z) > PW || (hyp(b.vx, b.vz) < .5 && this.stT > 1.2) || b.x < PL - 14;
    if (!scored && !dead) return;
    if (this.stT < (scored ? 2 : 1.2)) return;
    const T = this.teams[so.turn]; so.kicks[so.turn].push(scored ? 1 : 0); if (scored) so.score[so.turn]++;
    this.goalLock = false;
    this.on('shootout', so);
    // semak keputusan
    const [a, c] = so.kicks; const sa = so.score[0], sc = so.score[1];
    let done = false;
    if (a.length <= 5 && c.length <= 5) { const ra = 5 - a.length, rc = 5 - c.length; if (sa > sc + rc || sc > sa + ra) done = true; if (a.length === 5 && c.length === 5 && sa !== sc) done = true; }
    else if (a.length === c.length && sa !== sc) done = true;
    if (done) { this.state = 'end'; sfx.whistleEnd(); this.on('end', this.summary()); return; }
    so.turn = 1 - so.turn; this.state = 'shootprep'; this.stT = 0; this.spDelay = .9;
  }

  // ---------- LATIHAN ----------
  setupTraining() { const O = this.teams[1]; O.players.forEach((p, i) => { if (!p.isGK) this.sendOff(p); }); }
  trainReset() {
    const T = this.teams[0]; const b = this.ball; this.goalLock = false; this.state = 'play'; this.stT = 0; this.restart = null;
    const p = this.ctl && !this.ctl.isGK ? this.ctl : this.active(T).find((q) => q.role === 'ST' || q.role === 'CAM') || this.active(T)[5];
    Object.assign(b, { x: T.dir * 18, y: R, z: rnd(8), vx: 0, vy: 0, vz: 0, owner: null, kick: null, beaten: false });
    this.placeAll((q) => q.T === T ? (q === p ? { x: b.x - T.dir * 1.5, z: b.z } : this.shapeTarget(q)) : { x: PL * T.dir - T.dir * 1.2, z: 0 });
    this.ctl = p; this.trainKind = 'free';
  }
  trainSet(kind) {
    const T = this.teams[0]; this.goalLock = false;
    const r = kind === 'pen' ? { type: 'penalty', team: 0, x: T.dir * (PL - 11), z: 0 } : kind === 'corner' ? { type: 'corner', team: 0, x: T.dir * (PL - .3), z: PW - .3 } : { type: 'free', team: 0, x: T.dir * (PL - 24), z: rnd(10) };
    this.pending = r; this.doRestart();
  }

  // ---------- AI ----------
  updateAI(dt) {
    const b = this.ball;
    for (const T of this.teams) {
      const O = this.opp(T); const act = this.active(T); const own0 = b.owner; const hasBall = own0 && own0.T === T; const oppBall = own0 && own0.T === O;
      // siapa kejar bola
      let chaser = null, chaser2 = null;
      if (!b.owner) {
        let best = 1e9; for (const p of act) { if (p.isGK) continue; const t = this.interceptTime(p); if (t < best) { best = t; chaser = p; } }
        const k = b.kick;
        if (k && k.target && k.target.T === T && !k.target.sentOff && this.time - k.t < 3.5 && !(k.target === this.ctl && T.i === this.userTeam)) chaser = k.target;
      } else if (oppBall) {
        const c = own0; const list = act.filter((p) => !p.isGK).sort((p, q) => hyp(p.x - c.x, p.z - c.z) - hyp(q.x - c.x, q.z - c.z));
        chaser = list[0]; chaser2 = list[1];
      }
      for (const p of act) {
        p.decT -= dt; const isCtl = p === this.ctl && T.i === this.userTeam && this.mode !== 'demo';
        if (p.isGK) continue;
        if (p.wallT > 0) { p.wallT -= dt; p.tgt.x = p.x; p.tgt.z = p.z; p.run = 0; continue; }
        if (b.owner === p) { if (!isCtl) this.aiCarrier(p, dt); continue; }
        if (oppBall && !b.owner) continue;
        if (isCtl) continue;
        let tx, tz, run = .72;
        if (p === chaser && !b.owner) { const ip = this.interceptPoint(p); tx = ip.x; tz = ip.z; run = 1; }
        else if (p === chaser && oppBall && !(T.i === this.userTeam && this.ctl && hyp(this.ctl.x - b.x, this.ctl.z - b.z) < hyp(p.x - b.x, p.z - b.z) + 3 && !T.mateRush)) {
          const c = own0; const press = T.styleO.press;
          tx = c.x + c.vx * .35 - T.dir * .6; tz = c.z + c.vz * .35; run = .85 + .15 * press;
          if (p.decT <= 0) { p.decT = .25 + this.diff.react * (T.user ? .5 : 1); const d = hyp(c.x - p.x, c.z - p.z); if (d < 1.6 && Math.random() < (T.user ? .35 : .3 * this.diff.ai + .1)) this.tackle(p, c); }
        } else if (p === chaser2 && oppBall) { // lindung ruang antara bola & gol
          const c = own0; const gx = -PL * T.dir; tx = lerp(c.x, gx, .25); tz = lerp(c.z, 0, .25); run = .8;
        } else {
          const t = this.shapeTarget(p); tx = t.x; tz = t.z;
          // larian penyerang ke belakang pertahanan
          if (hasBall && (roleGroup(p.role) === 'FWD' || p.role === 'CAM') && p.decT <= 0) { p.decT = 1 + Math.random(); p.runMode = Math.random() < .35 ? this.time + 1.6 : 0; }
          if (hasBall && p.runMode > this.time) { const off = this.offsideLine(T); tx = T.dir * Math.min(PL - 6, off - .5, Math.max(p.x * T.dir + 5, own0.x * T.dir)); run = 1; }
          const dd = hyp(tx - p.x, tz - p.z); run = dd > 8 ? .95 : dd > 3 ? .7 : .45;
        }
        p.tgt.x = tx; p.tgt.z = tz; p.run = run;
      }
    }
  }
  aiCarrier(p, dt) {
    const T = p.T, b = this.ball; const gx = PL * T.dir; const dG = hyp(gx - p.x, p.z); const pres = this.pressureOn(p);
    // arah gelecek: ke gol, elak lawan
    let dx = gx - p.x, dz = (-p.z * .4); const L = hyp(dx, dz); dx /= L; dz /= L;
    for (const o of this.opp(T).players) { if (o.sentOff) continue; const ox = o.x - p.x, oz = o.z - p.z, od = hyp(ox, oz); if (od < 6 && (ox * dx + oz * dz) > -1) { const w = (6 - od) / 6 * 1.4; dx -= ox / od * w; dz -= oz / od * w; } }
    if (Math.abs(p.z) > PW - 4) dz -= Math.sign(p.z) * .8;
    const L2 = hyp(dx, dz) || 1; p.tgt.x = p.x + dx / L2 * 5; p.tgt.z = p.z + dz / L2 * 5; p.run = pres > .4 || dG > 30 ? 1 : .85;
    p.holdT = (p.holdT || 0) + dt;
    if (p.decT > 0) return; p.decT = .2 + this.diff.react * (T.user ? .4 : 1) + Math.random() * .2;
    if (p.isGK) return;
    // tendang?
    const angOk = Math.abs(p.z) < 18 || dG < 14;
    if (angOk && (dG < 13 || (dG < 19 && Math.random() < .6) || (dG < 26 && Math.random() < .28 + (1 - pres) * .15) || (dG < 32 && p.S.shoot > 78 && Math.random() < .1))) {
      const aimZ = -Math.sign(p.z || rnd()) * (.4 + Math.random() * .5); this.shoot(p, .5 + Math.random() * .35, [T.dir * .9, aimZ]); return;
    }
    // hantar?
    const counter = T.styleO.counter && p.holdT < 3;
    const space = this.pressureOn(p) < .2 && T.dir * p.x < PL - 22;
    if (pres > .5 || p.holdT > (space ? 3 : 1.8) + Math.random() * 1.5 || Math.random() < (space ? .04 : .1)) {
      const nearBox = T.dir * p.x > PL - 30 && Math.abs(p.z) > 15;
      const type = nearBox && Math.random() < .6 ? 'lob' : counter || Math.random() < .18 ? 'through' : Math.random() < .1 ? 'lob' : 'ground';
      const q = this.passTarget(p, null, type);
      if (q && (q.x - p.x) * T.dir > -12) { const d = [q.x - p.x, q.z - p.z]; const l = hyp(d[0], d[1]); this.pass(p, [d[0] / l, d[1] / l], type, .4); p.holdT = 0; }
    }
  }
  interceptTime(p) {
    const path = this.ball.path; const sp = p.vmax * .95;
    for (let i = 0; i < path.length; i++) { const q = path[i]; if (q.y > 2.2) continue; const d = hyp(q.x - p.x, q.z - p.z) - .6; if (d / sp <= i * .05 + .05) return i * .05; }
    return 9 + hyp(this.ball.x - p.x, this.ball.z - p.z) / sp;
  }
  interceptPoint(p) {
    const path = this.ball.path; const sp = p.vmax * .95;
    for (let i = 0; i < path.length; i++) { const q = path[i]; if (q.y > 2.2) continue; const d = hyp(q.x - p.x, q.z - p.z) - .6; if (d / sp <= i * .05 + .05) return q; }
    return path[path.length - 1] || this.ball;
  }

  // ---------- PENJAGA GOL ----------
  updateGK(dt) {
    const b = this.ball;
    for (const T of this.teams) {
      const gk = T.players.find((p) => p.isGK && !p.sentOff); if (!gk) continue;
      const gx = -PL * T.dir;
      if (b.owner === gk) { // pegang bola → agih
        gk.holdT += dt; gk.anim = 'catch'; gk.tgt.x = gx + T.dir * 6; gk.tgt.z = 0; gk.run = .4;
        if (gk.holdT > 1.4 && this.state === 'play') {
          gk.holdT = 0; const q = this.passTarget(gk, [T.dir, 0], Math.random() < .5 ? 'lob' : 'ground');
          if (q) { const d = [q.x - gk.x, q.z - gk.z]; const l = hyp(d[0], d[1]); this.pass(gk, [d[0] / l, d[1] / l], hyp(d[0], d[1]) > 30 ? 'lob' : 'ground', .6); }
          else this.pass(gk, [T.dir, 0], 'lob', .8);
        }
        continue;
      }
      gk.holdT = 0;
      const k = b.kick; const incoming = !b.owner && k && (k.kind === 'shot' || k.kind === 'header') && k.p.T !== T && !b.beaten && (b.vx * -T.dir) > 2;
      if (gk.diveT > 0) { gk.diveT += dt; gk.anim = 'dive'; gk.animT = gk.diveT; gk.side = -gk.diveSide * T.dir; if (gk.diveT > 1.2) { gk.diveT = 0; gk.anim = null; } }
      if (incoming) {
        const t = (gk.x - b.x) / (b.vx || 1e-3);
        let pz = b.z + b.vz * Math.max(0, t), py = b.y + b.vy * t - .5 * G * t * t;
        if (gk.penLocked) { gk.penT -= dt; if (gk.penT <= 0 && gk.diveT === 0 && gk.penDive) { gk.diveT = .001; gk.diveSide = gk.penDive; } pz = gk.penDive * 2.3; }
        else if (t > 0 && t < 1.6) {
          gk.tgt.x = gx + T.dir * .6; gk.tgt.z = clamp(pz, -3.4, 3.4); gk.run = 1;
          // sisi terjun (koordinat dunia: z)
          if (gk.diveT === 0 && Math.abs(pz - gk.z) > .8 && t < .5) { gk.diveT = .001; gk.diveSide = Math.sign(pz - gk.z); }
        }
        // sentuhan
        const reachX = gk.diveT > 0 ? .9 : .7;
        const off = gk.diveT > 0 ? gk.diveSide * Math.min(1, gk.diveT / .3) * 1.5 : 0;
        const bodyZ = gk.z + off;
        // semakan sapuan: bola melintas satah penjaga gol antara dua bingkai (elak "tembus")
        const crossed = b.px !== undefined && (b.px - gk.x) * (b.x - gk.x) <= 0 && b.px !== b.x;
        const f = crossed ? clamp((gk.x - b.px) / (b.x - b.px), 0, 1) : 1;
        const cz = crossed ? b.pz + (b.z - b.pz) * f : b.z, cy = crossed ? b.py + (b.y - b.py) * f : b.y;
        const hd = crossed ? 0 : Math.abs(b.x - gk.x), lz = Math.abs(cz - bodyZ);
        if (hd < .5 && lz < reachX + .35 && cy < (gk.diveT > 0 ? 1.9 : 2.5)) {
          b.x = gk.x - Math.sign(b.vx) * .15; b.z = cz; b.y = Math.max(R, cy);
          const sp = hyp(b.vx, b.vy, b.vz); const post = Math.abs(b.z) > 2.7 ? .22 : 0;
          let ch = clamp(.32 + gk.S.gk * .0068 - (sp - 18) * .02 - post - (lz > 1.2 ? .15 : 0), .06, .95);
          if (gk.penLocked && !gk.penDive) ch *= .5;
          if (Math.random() < ch) {
            if (sp < 21 && Math.random() < .5 + gk.S.gk / 300) { b.owner = gk; b.last = gk; b.kick = null; this.on('save', { gk, catch: true }); }
            else { b.vx = -b.vx * .35 + T.dir * 2; b.vz = (b.vz * .3 + rnd(6)); b.vy = Math.abs(b.vy) * .5 + 2 + Math.random() * 3; b.last = gk; b.kick = { p: gk, kind: 'parry', t: this.time }; this.on('save', { gk }); sfx.ooh(); }
            this.opp(T).stats.on++;
          } else b.beaten = true;
          gk.penLocked = false;
        }
      } else if (gk.diveT === 0) {
        gk.penLocked = false;
        const dB = hyp(b.x - gx, b.z); const t = this.shapeTarget(gk); const a = Math.atan2(b.z, b.x - gx);
        const adv = Math.min(5.5, 1 + dB * .06); gk.tgt.x = gx + Math.cos(a) * adv * T.dir * T.dir; gk.tgt.z = clamp(Math.sin(a) * adv, -3.2, 3.2);
        if (T.dir * (gk.tgt.x - gx) < .3) gk.tgt.x = gx + T.dir * .5;
        gk.run = .7; gk.anim = dB < 35 ? 'gkset' : null;
        // keluar tangkap bola longgar dalam kotak
        if (!b.owner && T.dir * (b.x - gx) < 15 && Math.abs(b.z) < 18 && b.y < 2.6) {
          const myT = this.interceptTime(gk); let oppT = 99; for (const o of this.active(this.opp(T))) oppT = Math.min(oppT, this.interceptTime(o));
          if (myT < oppT) { const ip = this.interceptPoint(gk); gk.tgt.x = ip.x; gk.tgt.z = ip.z; gk.run = 1; gk.anim = null; }
        }
      }
    }
  }

  // ---------- PERGERAKAN ----------
  movePlayers(dt, st) {
    const b = this.ball; const frozen = st === 'setpiece' || st === 'out' || st === 'shootprep';
    const celebrating = st === 'goal';
    for (const T of this.teams) for (const p of T.players) {
      if (p.sentOff) continue;
      p.stun = Math.max(0, p.stun - dt); p.kickCd = Math.max(0, p.kickCd - dt); p.skillT = Math.max(0, p.skillT - dt);
      if (p.anim) p.animT += dt;
      if (p.anim === 'kick' && p.animT > .4) p.anim = null;
      if (p.anim === 'skill' && p.animT > .5) p.anim = null;
      if (p.anim === 'throw' && st !== 'setpiece') { if (p.animT > .6) p.anim = null; }
      if (p.anim === 'fall' && p.animT > 1.6) p.anim = null;
      if (p.anim === 'header' && p.animT > .45) p.anim = null;
      let dvx = 0, dvz = 0, maxV = p.vmax * (.82 + .18 * p.stamina);
      if (p.slideT > 0) {
        p.slideT -= dt; p.anim = 'slide'; p.vx *= Math.pow(.25, dt); p.vz *= Math.pow(.25, dt);
        // sentuh bola / pemain semasa gelongsor
        if (!p.slideHit) {
          const db = hyp(b.x - p.x, b.z - p.z);
          if (db < 1.1 && b.y < .6 && b.owner !== p) { p.slideHit = true; const c = b.owner; b.owner = null; b.vx = Math.sin(p.face) * 7; b.vz = Math.cos(p.face) * 7; b.vy = .6; b.last = p; if (c) { c.stun = .8; c.anim = 'fall'; c.animT = 0; } T.stats.tackles++; sfx.kick(.4); }
          else for (const o of this.opp(T).players) { if (o.sentOff || o.isGK) continue; if (hyp(o.x - p.x, o.z - p.z) < .8 && o.stun <= 0) { p.slideHit = true; this.foul(p, o, true); break; } }
        }
        if (p.slideT <= 0) { p.anim = null; p.stun = .45; }
        p.x += p.vx * dt; p.z += p.vz * dt; p.speed = hyp(p.vx, p.vz); continue;
      }
      if (frozen && !(st === 'setpiece' && this.stT < .01)) { p.vx = p.vz = 0; p.speed = 0; if (p.isGK && this.restart?.type === 'penalty') p.anim = 'gkset'; else if (p.anim !== 'throw') p.anim = p.anim === 'fall' ? 'fall' : null; this.faceBall(p, dt); continue; }
      if (celebrating) {
        if (p.celebT > 0) { p.celebT -= dt; p.anim = 'celebrate'; const tx = Math.sign(p.x || 1) * (PL - 2), tz = Math.sign(p.z || 1) * (PW - 2); dvx = tx - p.x; dvz = tz - p.z; maxV *= .7; }
        else { dvx = 0; dvz = 0; if (p.anim === 'celebrate') p.anim = null; }
      } else if (p.stun > 0) { dvx = dvz = 0; }
      else if (p === this.ctl && T.i === this.userTeam && st === 'play' && this.mode !== 'demo') {
        let mx = p.ctlMv ? p.ctlMv[0] : 0, mz = p.ctlMv ? p.ctlMv[1] : 0;
        if (p.pressing && b.owner && b.owner.T !== T) { const c = b.owner; const ax = c.x - p.x, az = c.z - p.z, al = hyp(ax, az) || 1; mx = mx * .4 + ax / al * .8; mz = mz * .4 + az / al * .8; }
        const ml = hyp(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
        const sprint = p.ctlSprint || p.pressing;
        maxV *= sprint ? 1 : .78; dvx = mx * maxV; dvz = mz * maxV;
        if (sprint && ml > .3) p.stamina = Math.max(0, p.stamina - dt * .05 * (1.3 - p.S.phys / 160));
        p.useV = true;
      } else {
        dvx = p.tgt.x - p.x; dvz = p.tgt.z - p.z; const d = hyp(dvx, dvz);
        const want = d < .3 ? 0 : Math.min(maxV * p.run, d * 2.2); if (d > 0) { dvx = dvx / d * want; dvz = dvz / d * want; }
        p.useV = true; if (p.run > .9 && want > maxV * .8) p.stamina = Math.max(0, p.stamina - dt * .03 * (1.3 - p.S.phys / 160));
      }
      p.stamina = Math.min(1, p.stamina + dt * .012);
      // bola: sedikit perlahan
      if (b.owner === p) { dvx *= .9 + p.S.drib * .0011; dvz *= .9 + p.S.drib * .0011; if (p.skillT > 0) { dvx *= 1.15; dvz *= 1.15; } }
      const acc = (b.owner === p ? 11 : 16) * dt; const ddx = dvx - p.vx, ddz = dvz - p.vz, dl = hyp(ddx, ddz);
      if (dl > acc) { p.vx += ddx / dl * acc; p.vz += ddz / dl * acc; } else { p.vx = dvx; p.vz = dvz; }
      p.x += p.vx * dt; p.z += p.vz * dt; p.speed = hyp(p.vx, p.vz);
      p.x = clamp(p.x, -PL - 4, PL + 4); p.z = clamp(p.z, -PW - 3, PW + 3);
      if (p.isGK && p !== b.owner) this.faceBall(p, dt);
      else if (p.speed > .6) p.face = angLerp(p.face, Math.atan2(p.vx, p.vz), Math.min(1, dt * (b.owner === p ? 9 : 12)));
      else this.faceBall(p, dt);
    }
    // elak bertindih
    const all = this.allPlayers();
    for (let i = 0; i < all.length; i++) { const a = all[i]; if (a.sentOff) continue; for (let j = i + 1; j < all.length; j++) { const c = all[j]; if (c.sentOff) continue; const dx = c.x - a.x, dz = c.z - a.z, d = dx * dx + dz * dz; if (d < .45 && d > 1e-6) { const l = Math.sqrt(d), push = (.67 - l) * .5; a.x -= dx / l * push; a.z -= dz / l * push; c.x += dx / l * push; c.z += dz / l * push; } } }
  }
  faceBall(p, dt) { const b = this.ball; p.face = angLerp(p.face, Math.atan2(b.x - p.x, b.z - p.z), Math.min(1, dt * 6)); }

  // ---------- BOLA ----------
  integrate(o, dt, posts) {
    if (o.y > R + .002 || o.vy > .01) {
      o.vy -= G * dt; const sp = hyp(o.vx, o.vy, o.vz); const dr = 1 - .006 * sp * dt; o.vx *= dr; o.vy *= dr; o.vz *= dr;
      if (o.spin) { const l = hyp(o.vx, o.vz) || 1; o.vx += -o.vz / l * o.spin * dt; o.vz += o.vx / l * o.spin * dt; o.spin *= Math.pow(.6, dt); }
    } else { const f = Math.exp(-KROLL * dt); o.vx *= f; o.vz *= f; o.vy = 0; if (hyp(o.vx, o.vz) < .15) { o.vx = o.vz = 0; } o.spin = 0; }
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    if (o.y < R) { o.y = R; if (o.vy < -1.5) { o.vy = -o.vy * .5; o.vx *= .9; o.vz *= .9; if (posts) sfx.kick(.08); } else o.vy = 0; }
    if (!posts) return;
    // tiang & palang gol
    for (const sx of [-1, 1]) {
      const px = sx * PL;
      if (Math.abs(o.x - px) < 1 && Math.abs(o.z) < GOAL_W + .5) {
        for (const pz of [-GOAL_W, GOAL_W]) { const dx = o.x - px, dz = o.z - pz, d = hyp(dx, dz); if (d < R + .06 && o.y < GOAL_H + .06) { const nx = dx / d, nz = dz / d, vn = o.vx * nx + o.vz * nz; if (vn < 0) { o.vx -= 1.6 * vn * nx; o.vz -= 1.6 * vn * nz; o.x = px + nx * (R + .07); o.z = pz + nz * (R + .07); this.on('post'); sfx.post(); this.ball.beaten = true; } } }
        if (Math.abs(o.z) < GOAL_W) { const dx = o.x - px, dy = o.y - GOAL_H, d = hyp(dx, dy); if (d < R + .06) { const nx = dx / d, ny = dy / d, vn = o.vx * nx + o.vy * ny; if (vn < 0) { o.vx -= 1.6 * vn * nx; o.vy -= 1.6 * vn * ny; this.on('post'); sfx.post(); } } }
      }
      // jaring: bola dalam gol berhenti
      if (sx * o.x > PL && sx * o.x < PL + 2.3 && Math.abs(o.z) < GOAL_W && o.y < GOAL_H) {
        if (sx * o.x > PL + 1.6) { o.x = sx * (PL + 1.6); o.vx *= -.15; o.vz *= .4; o.vy *= .4; }
        if (Math.abs(o.z) > GOAL_W - .15) { o.vz *= -.2; o.z = Math.sign(o.z) * (GOAL_W - .15); }
        if (o.y > GOAL_H - .15) { o.vy = -Math.abs(o.vy) * .2; }
      }
      // jaring dari luar / belakang
      if (sx * o.x > PL + .05 && sx * o.x < PL + 2 && Math.abs(Math.abs(o.z) - GOAL_W) < .15 && o.y < GOAL_H) { o.vz *= -.3; }
    }
  }
  updateBall(dt) {
    const b = this.ball, p = b.owner;
    if (p && this.state !== 'setpiece') {
      b.px = b.x; b.py = b.y; b.pz = b.z;
      const lead = .55 + p.speed * .05; const tx = p.x + Math.sin(p.face) * lead, tz = p.z + Math.cos(p.face) * lead;
      const k = Math.min(1, dt * 14); b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.y = p.isGK ? 1.1 : R; b.vx = p.vx; b.vz = p.vz; b.vy = 0;
      if (p.isGK) { b.x = p.x + Math.sin(p.face) * .35; b.z = p.z + Math.cos(p.face) * .35; }
    }
    b.px = b.x; b.py = b.y; b.pz = b.z;
    if (!p) {
      const steps = 2; for (let i = 0; i < steps; i++) this.integrate(b, dt / steps, true);
    }
    // ramalan laluan (3 s)
    const o = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, spin: b.spin }; b.path.length = 0;
    if (b.owner) for (let i = 0; i < 2; i++) b.path.push({ x: b.x, y: b.y, z: b.z });
    else for (let i = 0; i < 60; i++) { this.integrate(o, .05, false); b.path.push({ x: o.x, y: o.y, z: o.z }); }
  }
  checkPossession(dt) {
    const b = this.ball; if (b.owner) return;
    const sp = hyp(b.vx, b.vy, b.vz);
    let best = null, bd = 9;
    for (const T of this.teams) for (const p of T.players) {
      if (p.sentOff || p.stun > 0 || p.kickCd > 0 || p.slideT > 0 || p.isGK && b.kick && b.kick.kind === 'shot' && !b.beaten && b.kick.p.T !== T) continue;
      const d = hyp(b.x - p.x, b.z - p.z);
      // tandukan
      if (b.y > 1.25 && b.y < 2.7 && d < .75 && !p.isGK && p.kickCd <= 0) { this.header(p); return; }
      const reach = p.isGK ? 1 : .8; const hmax = p.isGK ? 2.4 : 1.0;
      if (d < reach && b.y < hmax && d < bd) {
        if (sp > 17 && !p.isGK) { // terlalu laju: pesongan
          b.vx *= -.25; b.vz *= -.25; b.vx += rnd(2); b.vz += rnd(2); b.last = p; p.kickCd = .3; continue;
        }
        bd = d; best = p;
      }
    }
    if (best) this.gain(best);
  }
  gain(p) {
    const b = this.ball, k = b.kick, T = p.T;
    // ofsaid
    if (k && k.offside && k.offside === p && this.mode !== 'train') {
      this.opp(p.T); T.stats.offside++; b.owner = null; sfx.whistle();
      const D = this.opp(T); this.state = 'out'; this.stT = 0; this.pending = { type: 'free', team: D.i, x: clamp(p.x, -PL + 2, PL - 2), z: clamp(p.z, -PW + 1, PW - 1) };
      this.on('banner', { text: 'OFSAID', sub: p.data.short }); return;
    }
    if (k && k.p && k.p.T === T && k.p !== p && (k.kind === 'ground' || k.kind === 'lob' || k.kind === 'through')) { T.stats.passes++; this.on('pass', { T }); }
    if (k && k.kind === 'shot' && k.p.T !== T && p.isGK) { }
    b.owner = p; b.last = p; b.kick = null; p.holdT = 0; p.recv = 0;
    if (T.i === this.userTeam && !p.isGK) this.ctl = p;
    else if (this.userTeam >= 0 && T.i !== this.userTeam && this.o.assist !== false) { const U = this.teams[this.userTeam]; const n = this.nearest(U, p.x, p.z, true); if (n && (!this.ctl || hyp(this.ctl.x - p.x, this.ctl.z - p.z) > hyp(n.x - p.x, n.z - p.z) + 4)) this.ctl = n; }
    // laksana tindakan yang ditekan lebih awal (sentuhan pertama)
    if (p.buffer && this.time - p.buffer.t < .7 && T.i === this.userTeam) {
      const I = this.input; const L = hyp(I.mv[0], I.mv[1]); const dir = L > .2 ? [I.mv[0] / L, I.mv[1] / L] : [Math.sin(p.face), Math.cos(p.face)];
      const kk = p.buffer.k; p.buffer = null;
      if (kk === 'shoot') this.shoot(p, .6, dir, true); else this.pass(p, dir, kk === 'pass' ? 'ground' : kk, .35, true);
    }
  }
  header(p) {
    const b = this.ball, T = p.T; const gx = PL * T.dir; const dG = hyp(gx - b.x, b.z);
    p.anim = 'header'; p.animT = 0;
    const attack = T.dir * b.x > PL - 20 && Math.abs(b.z) < 14;
    const user = T.i === this.userTeam && p === this.ctl;
    if (attack && (!user || this.input.held.shoot || this.input.held.pass || true)) {
      const tz = rnd(2.8); const ty = .4 + Math.random() * 1.6; const sp = 13 + p.S.phys * .05 + p.S.shoot * .03;
      const dx = gx - b.x, dz = tz - b.z, D = hyp(dx, dz); const err = (1 - p.S.shoot / 100) * 1.4;
      const Tt = D / sp; this.kickBall(p, dx / D * sp + gauss() * err, (ty - b.y) / Tt + .5 * G * Tt + gauss() * err, dz / D * sp + gauss() * err * 2, 'header'); T.stats.shots++;
      this.ball.kick.kind = 'header';
    } else {
      const q = this.passTarget(p, [T.dir, 0], 'lob'); let dx, dz; if (q) { dx = q.x - b.x; dz = q.z - b.z; } else { dx = T.dir * 18; dz = rnd(10); }
      const D = hyp(dx, dz) || 1; const sp = Math.min(16, 6 + D * .5); this.kickBall(p, dx / D * sp, 3.5, dz / D * sp, 'lob');
    }
    p.anim = 'header'; p.animT = 0; p.kickCd = .5;
    if (attack) this.ball.kick.kind = 'header';
  }

  // ---------- PENGADIL ----------
  updateRef(dt) {
    const r = this.ref, b = this.ball; const tx = clamp(b.x - 8, -PL + 5, PL - 5), tz = clamp(b.z + (b.z > 0 ? -12 : 12), -PW + 3, PW - 3);
    const dx = tx - r.x, dz = tz - r.z, d = hyp(dx, dz); const v = Math.min(6, d * 1.2);
    if (d > .3) { r.x += dx / d * v * dt; r.z += dz / d * v * dt; r.face = Math.atan2(dx, dz); } else r.face = angLerp(r.face, Math.atan2(b.x - r.x, b.z - r.z), dt * 4);
    r.speed = d > .3 ? v : 0;
    r.model.update(dt, { x: r.x, z: r.z, face: r.face, speed: r.speed, anim: this.state === 'out' && this.stT < 1 ? 'point' : null });
  }

  // ---------- ULANG TAYANG ----------
  record(dt) {
    if (this.state === 'replay') return; this.recT += dt; if (this.recT < 1 / 30) return; this.recT = 0;
    const all = this.allPlayers(); const f = new Float32Array(all.length * 6 + 3); let i = 0;
    for (const p of all) { f[i++] = p.x; f[i++] = p.z; f[i++] = p.face; f[i++] = p.speed; f[i++] = ANIMS.indexOf(p.anim); f[i++] = p.animT; }
    f[i++] = this.ball.x; f[i++] = this.ball.y; f[i++] = this.ball.z;
    this.replayBuf.push(f); if (this.replayBuf.length > 210) this.replayBuf.shift();
  }
  startReplay() {
    if (this.replayBuf.length < 30 || this.mode === 'demo') { this.afterGoal(); return; }
    const n = this.replayBuf.length; const end = Math.max(0, n - Math.round((this.time - this.goalEnd) * 30) + 12);
    this.rp = { frames: this.replayBuf.slice(Math.max(0, end - 150), end), t: 0 }; this.state = 'replay'; this.on('replay', true);
  }
  skipReplay() { if (this.state === 'replay') this.afterGoal(); }
  afterGoal() {
    this.on('replay', false); this.goalLock = false; this.replayBuf.length = 0;
    const scored = this.teams.find((T) => T.dir === Math.sign(this.ball.x)) || this.teams[0];
    if (this.mode === 'train') { this.trainReset(); return; }
    for (const p of this.allPlayers()) { p.celebT = 0; if (p.anim === 'celebrate') p.anim = null; }
    this.kickoff(this.opp(scored).i);
  }
  updateReplay(dt) {
    const R2 = this.rp; R2.t += dt * .55 * 30; const i = Math.floor(R2.t);
    if (i >= R2.frames.length - 1) { this.afterGoal(); return; }
    const a = R2.frames[i], c = R2.frames[i + 1], u = R2.t - i; const all = this.allPlayers();
    let k = 0;
    for (const p of all) {
      const x = lerp(a[k], c[k], u), z = lerp(a[k + 1], c[k + 1], u), face = angLerp(a[k + 2], c[k + 2], u), speed = a[k + 3], an = ANIMS[a[k + 4]] || null, at = a[k + 5];
      if (!p.sentOff) p.model.update(dt * .55, { x, z, face, speed, anim: an, animT: at, side: 1, y: 0 }); k += 6;
    }
    const bx = lerp(a[k], c[k], u), by = lerp(a[k + 1], c[k + 1], u), bz = lerp(a[k + 2], c[k + 2], u);
    this.ballObj.mesh.position.set(bx, by, bz); this.ballObj.shadow.position.set(bx, .02, bz); this.ballObj.mesh.rotation.x += dt * 8;
    this.rpBall = { x: bx, y: by, z: bz };
    this.ring.visible = false; this.arrow.visible = false;
  }

  // ---------- LUKIS ----------
  render(dt) {
    for (const p of this.allPlayers()) { if (p.sentOff) continue; p.model.update(dt, p); }
    const b = this.ball; const m = this.ballObj.mesh; m.position.set(b.x, b.y, b.z); this.ballObj.shadow.position.set(b.x, .02, b.z);
    const sp = hyp(b.vx, b.vz); if (sp > .1) { m.rotation.x += (b.vz / R) * dt * .5; m.rotation.z -= (b.vx / R) * dt * .5; }
    const c = this.ctl; const show = c && !c.sentOff && this.userTeam >= 0 && this.mode !== 'demo' && this.state !== 'end';
    this.ring.visible = this.arrow.visible = !!show;
    if (show) { this.ring.position.set(c.x, .03, c.z); this.arrow.position.set(c.x, 2.35 + Math.sin(this.time * 6) * .06, c.z); this.arrow.rotation.y += dt * 3; }
  }
  updateCamera(dt) {
    const cam = this.cam; const b = this.state === 'replay' && this.rpBall ? this.rpBall : this.ball;
    const aspect = cam.aspect; const portrait = aspect < 1;
    let pos = new THREE.Vector3(), look = new THREE.Vector3(); let fov = 30;
    if (this.state === 'replay') {
      const side = Math.sign(b.x || 1); pos.set(side * (PL + 12), 5, b.z * .5 + side * 14); look.set(b.x, 1, b.z); fov = 32;
    } else if (this.state === 'goal' && this.stT > .6) {
      const sc = this.allPlayers().find((p) => p.celebT > 0) || this.ball; pos.set(sc.x + 6, 3.5, sc.z + 9); look.set(sc.x, 1.2, sc.z); fov = 38;
    } else if (this.state === 'shootprep' || (this.restart?.type === 'penalty' && (this.state === 'setpiece' || this.state === 'penwait'))) {
      const gs = this.restart ? Math.sign(this.restart.x || 1) : 1; pos.set(gs * (PL - 24), 4.5, 0); look.set(gs * PL, 1.4, 0); fov = 40;
    } else if (this.camMode === 2 && this.userTeam >= 0) {
      const d = this.teams[this.userTeam].dir; pos.set(b.x - d * 20, 11, b.z * .85); look.set(b.x + d * 12, 0, b.z * .9); fov = portrait ? 62 : 50;
    } else {
      const close = this.camMode === 1; const cx = clamp(b.x, close ? -44 : -38, close ? 44 : 38);
      const dist = (close ? 32 : 50) * (portrait ? 1.25 : 1), h = close ? 17 : 27;
      pos.set(cx, h * (portrait ? 1.25 : 1), b.z * .35 + dist); look.set(cx, 0, b.z * .62 + (portrait ? 0 : 2)); fov = portrait ? 44 : (close ? 30 : 30);
      if (this.mode === 'demo') { const t = this.time * .05; pos.set(Math.sin(t) * 46, 34, 30 + Math.cos(t) * 14); look.set(b.x * .5 + 8, 0, b.z * .3); fov = portrait ? 55 : 42; }
    }
    const k = this.state === 'replay' || this.camSnap ? 1 : Math.min(1, dt * 3.2);
    this.camSnap = false;
    this.camPos.lerp(pos, k); this.camLook.lerp(look, Math.min(1, dt * 5));
    cam.position.copy(this.camPos);
    if (this.shake > 0) { this.shake -= dt; cam.position.x += rnd(this.shake * .5); cam.position.y += rnd(this.shake * .3); }
    cam.lookAt(this.camLook); if (Math.abs(cam.fov - fov) > .1) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }

  // ---------- PENGURUSAN ----------
  substitute(T, outP, inData) {
    const i = T.players.indexOf(outP); if (i < 0 || outP.sentOff || T.subs >= 5) return false;
    const np = this.makePlayer(T, inData, i); np.x = outP.x; np.z = outP.z; np.face = outP.face; np.stamina = 1;
    outP.model.dispose(this.scene); T.players[i] = np; T.subs++; if (this.ctl === outP) this.ctl = np; if (this.ball.owner === outP) this.ball.owner = np;
    return true;
  }
  setTactics(T, formation, style) {
    if (formation && FORMATIONS[formation]) { T.formation = formation; T.players.forEach((p, k) => { const f = FORMATIONS[formation][k]; p.role = f[0]; p.fx = f[1]; p.fz = f[2]; }); }
    if (style) T.styleO = STYLES.find((s) => s.id === style) || T.styleO;
  }
  dispose() {
    for (const p of this.allPlayers()) p.model.dispose(this.scene); this.ref.model.dispose(this.scene);
    for (const o of [this.ballObj.mesh, this.ballObj.shadow, this.ring, this.arrow, this.aimMesh]) this.scene.remove(o);
  }
}
const ANIMS = [null, 'kick', 'slide', 'dive', 'gkset', 'catch', 'celebrate', 'throw', 'fall', 'header', 'skill', 'point'];
