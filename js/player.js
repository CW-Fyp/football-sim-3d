// Model pemain prosedural (low-poly) + animasi kod: lari, tendang, gelongsor, terjun (penjaga gol), raikan, jatuh, baling.
import * as THREE from 'three';

const SKIN = [0xf1c9a5, 0xd9a47a, 0xa8754f, 0x6b4428];
const HAIR = [0x1a1410, 0x3b2616, 0x6b4a2a, 0xd8b56a];
const geoCache = {};
const box = (w, h, d, ty = 0) => { const k = `${w},${h},${d},${ty}`; if (!geoCache[k]) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, ty, 0); geoCache[k] = g; } return geoCache[k]; };
const matCache = {};
const lam = (hex) => matCache[hex] || (matCache[hex] = new THREE.MeshLambertMaterial({ color: hex }));

// Tekstur baju: warna + corak (+ nombor di belakang)
function shirtTex(kit, num) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = kit[0]; g.fillRect(0, 0, 128, 128);
  const alt = kit[2] === kit[0] ? kit[1] : kit[2];
  if (kit[3] === 1) { g.fillStyle = kit[3] === 1 && kit[0] === '#7cc3ee' ? '#ffffff' : alt; for (let x = 10; x < 128; x += 36) g.fillRect(x, 0, 16, 128); }
  if (kit[3] === 2) { g.fillStyle = alt; for (let y = 14; y < 128; y += 34) g.fillRect(0, y, 128, 13); }
  if (kit[3] === 3) { g.strokeStyle = alt; g.lineWidth = 26; g.beginPath(); g.moveTo(-10, 0); g.lineTo(138, 128); g.stroke(); }
  if (num !== undefined) {
    const lum = parseInt(kit[0].slice(1, 3), 16) * .3 + parseInt(kit[0].slice(3, 5), 16) * .59 + parseInt(kit[0].slice(5, 7), 16) * .11;
    g.font = 'bold 78px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = lum > 140 ? '#ffffff' : '#000000'; g.fillStyle = lum > 140 ? '#111111' : '#ffffff';
    g.strokeText(String(num), 64, 70); g.fillText(String(num), 64, 70);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const frontCache = {};
function kitMats(kit, num) {
  const key = kit.join('|');
  if (!frontCache[key]) frontCache[key] = new THREE.MeshLambertMaterial({ map: shirtTex(kit) });
  const front = frontCache[key]; const back = new THREE.MeshLambertMaterial({ map: shirtTex(kit, num) });
  return [front, front, front, front, front, back]; // +x -x +y -y +z(depan) -z(belakang)
}

let shadowTex = null;
function blobShadow() {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = .02; m.renderOrder = 1; return m;
}

export class PlayerModel {
  // kit = [baju, seluar, stoking, corak]
  constructor(scene, kit, num, opt = {}) {
    const { skin = 0, hair = 0, boots = '#222222', hi = true, ref = false } = opt;
    this.root = new THREE.Group(); scene.add(this.root);
    this.body = new THREE.Group(); this.root.add(this.body);
    const skinM = lam(SKIN[skin]), shortsM = lam(new THREE.Color(kit[1]).getHex()), sockM = lam(new THREE.Color(kit[2]).getHex()), bootM = lam(new THREE.Color(boots).getHex());
    const shirtM = kitMats(kit, num); const sleeveM = shirtM[0];
    const torso = new THREE.Mesh(box(.44, .56, .25), shirtM); torso.position.y = 1.27; this.body.add(torso); this.torso = torso;
    const shorts = new THREE.Mesh(box(.42, .24, .26), shortsM); shorts.position.y = .94; this.body.add(shorts);
    this.headG = new THREE.Group(); this.headG.position.y = 1.58; this.body.add(this.headG);
    const neck = new THREE.Mesh(box(.12, .08, .12), skinM); neck.position.y = .0; this.headG.add(neck);
    const head = new THREE.Mesh(box(.22, .25, .23), skinM); head.position.y = .15; this.headG.add(head);
    if (hi) { const hr = new THREE.Mesh(box(.235, .09, .245), lam(HAIR[hair])); hr.position.set(0, .26, -.01); this.headG.add(hr); }
    // lengan
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(s * .28, 1.5, 0); this.body.add(p);
      const up = new THREE.Mesh(box(.12, .3, .13, -.15), sleeveM); p.add(up);
      const fo = new THREE.Group(); fo.position.y = -.3; p.add(fo);
      const lo = new THREE.Mesh(box(.1, .3, .11, -.15), skinM); fo.add(lo);
      p.rotation.z = s * .12; return { p, fo };
    });
    // kaki
    this.legs = [-1, 1].map((s) => {
      const hip = new THREE.Group(); hip.position.set(s * .11, .9, 0); this.body.add(hip);
      const th = new THREE.Mesh(box(.17, .44, .18, -.22), skinM); hip.add(th);
      const knee = new THREE.Group(); knee.position.y = -.44; hip.add(knee);
      const sh = new THREE.Mesh(box(.14, .4, .15, -.2), sockM); knee.add(sh);
      const bt = new THREE.Mesh(box(.14, .08, .27, -.04), bootM); bt.position.set(0, -.4, .05); knee.add(bt);
      return { hip, knee };
    });
    for (const o of this.body.children) o.traverse((m) => { if (m.isMesh) { m.castShadow = hi; } });
    this.shadow = blobShadow(); scene.add(this.shadow);
    this.phase = Math.random() * 6; this.t = 0; this.kickT = 0; this.kickSide = 1;
  }
  setVisible(v) { this.root.visible = v; this.shadow.visible = v; }
  // st: { x, z, face, speed, anim, animT, side, y }
  update(dt, st) {
    const R = this.root, B = this.body, L = this.legs, A = this.arms;
    R.position.set(st.x, st.y || 0, st.z); R.rotation.y = st.face;
    this.shadow.position.set(st.x, .02, st.z);
    B.rotation.set(0, 0, 0); B.position.set(0, 0, 0);
    const v = st.speed || 0; this.phase += dt * (2.2 + v * 1.25);
    let hipA = [0, 0], kneeA = [0, 0], armA = [0, 0], armZ = [0, 0], foA = [-.3, -.3];
    const run = Math.min(1, v / 7), sw = Math.sin(this.phase);
    hipA = [sw * .9 * run, -sw * .9 * run];
    kneeA = [Math.max(0, -Math.cos(this.phase)) * 1.3 * run + .05, Math.max(0, Math.cos(this.phase)) * 1.3 * run + .05];
    armA = [-sw * .8 * run, sw * .8 * run]; foA = [-.4 - run * .9, -.4 - run * .9];
    B.rotation.x = run * .18; B.position.y = Math.abs(Math.cos(this.phase)) * .06 * run;
    const a = st.anim, t = st.animT || 0;
    if (a === 'kick') { // kaki tendang: tarik ke belakang → hayun ke depan
      const k = st.side > 0 ? 1 : 0, o = 1 - k; const u = Math.min(1, t / .32);
      const swing = u < .4 ? -1.1 * (u / .4) : -1.1 + 2.9 * ((u - .4) / .6);
      hipA[k] = swing; kneeA[k] = u < .4 ? 1.4 * (u / .4) : 1.4 * (1 - (u - .4) / .6); hipA[o] = .15; kneeA[o] = .25;
      armA = [.5, -.5]; armZ = [-.5, .5]; B.rotation.x = -.1;
    } else if (a === 'slide') {
      B.rotation.x = -1.1; B.position.y = -.55; hipA = [-1.5, -1.0]; kneeA = [.1, .9]; armA = [-1.5, -1.5]; armZ = [-.6, .6];
    } else if (a === 'dive') { // terjun penjaga gol
      const s = st.side; const u = Math.min(1, t / .35);
      B.rotation.z = -s * 1.35 * u; B.position.y = .25 * Math.sin(u * Math.PI) + .2 * u; B.position.x = s * .5 * u;
      armA = [-2.9, -2.9]; armZ = [0, 0]; hipA = [.2, -.2]; kneeA = [.3, .5];
    } else if (a === 'gkset') { armA = [-.7, -.7]; armZ = [-.4, .4]; kneeA = [.5, .5]; hipA = [-.35, -.35]; B.position.y = -.08; B.rotation.x = .25; }
    else if (a === 'catch') { armA = [-1.4, -1.4]; armZ = [-.15, .15]; foA = [-.6, -.6]; }
    else if (a === 'celebrate') { armA = [-2.8, -2.8]; armZ = [-.4, .4]; B.position.y = Math.abs(Math.sin(t * 7)) * .35; }
    else if (a === 'throw') { const u = Math.min(1, t / .5); armA = [-3 + u * 1.6, -3 + u * 1.6]; foA = [-1 + u, -1 + u]; B.rotation.x = -.25 + u * .4; }
    else if (a === 'fall') { B.rotation.x = -1.45; B.position.y = -.75; B.position.z = -.4; armA = [-2.5, -2.4]; hipA = [.1, -.1]; kneeA = [0, .3]; }
    else if (a === 'header') { const u = Math.min(1, t / .3); B.position.y = Math.sin(u * Math.PI) * .45; B.rotation.x = -.4 + u * .9; armA = [-.8, -.8]; armZ = [-.6, .6]; }
    else if (a === 'skill') { B.rotation.z = Math.sin(t * 18) * .25; hipA[0] += Math.sin(t * 18) * .5; }
    else if (a === 'point') { armA = [0, -2.2]; armZ = [0, .3]; }
    if (v < .4 && !a) { B.position.y = Math.sin(this.phase * .6) * .01; }
    for (let i = 0; i < 2; i++) {
      L[i].hip.rotation.x = -hipA[i]; L[i].knee.rotation.x = kneeA[i];
      A[i].p.rotation.x = armA[i]; A[i].p.rotation.z = (i ? 1 : -1) * .12 + armZ[i]; A[i].fo.rotation.x = foA[i];
    }
  }
  dispose(scene) { scene.remove(this.root); scene.remove(this.shadow); }
}

// Bola: sfera dengan corak panel (tekstur kanvas)
export function makeBall(scene, a = '#ffffff', b = '#111111', hi = true) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, 256, 128); g.fillStyle = b;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const x = i * 44 + (j % 2) * 22 + 10, y = j * 44 + 18; g.beginPath(); for (let k = 0; k < 5; k++) { const an = k / 5 * Math.PI * 2; g.lineTo(x + Math.cos(an) * 11, y + Math.sin(an) * 11); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(.11, hi ? 20 : 12, hi ? 14 : 8), new THREE.MeshStandardMaterial({ map: t, roughness: .45 }));
  m.castShadow = hi; scene.add(m);
  const sh = blobShadow(); sh.scale.setScalar(.35); scene.add(sh);
  return { mesh: m, shadow: sh };
}
