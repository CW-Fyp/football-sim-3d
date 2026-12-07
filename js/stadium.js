// Stadium prosedural: padang berjalur, garisan, gol + jaring, papan iklan LED, tempat duduk + penonton, lampu limpah, langit.
import * as THREE from 'three';
export const PL = 52.5, PW = 34, GOAL_W = 3.66, GOAL_H = 2.44; // separuh panjang/lebar padang (m), separuh lebar gol, tinggi gol

function canvasTex(w, h, draw, aniso = 8) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}

function pitchTexture(hi) {
  const S = hi ? 16 : 10; // piksel per meter
  const W = 121, H = 84; // padang + kawasan luar
  return canvasTex(W * S, H * S, (g, w, h) => {
    const ox = (W / 2) * S, oz = (H / 2) * S;
    // jalur rumput (dipotong mesin)
    for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? '#2f8a35' : '#2a7d30'; g.fillRect(i * w / 22, 0, w / 22 + 1, h); }
    // sedikit hingar
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = .14 * S; g.fillStyle = 'rgba(255,255,255,.92)';
    const X = (x) => ox + x * S, Z = (z) => oz + z * S;
    const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(z0), (x1 - x0) * S, (z1 - z0) * S);
    rect(-PL, -PW, PL, PW); g.beginPath(); g.moveTo(X(0), Z(-PW)); g.lineTo(X(0), Z(PW)); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), 9.15 * S, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), .25 * S, 0, Math.PI * 2); g.fill();
    for (const s of [-1, 1]) {
      const gx = s * PL;
      rect(Math.min(gx, gx - s * 16.5), -20.16, Math.max(gx, gx - s * 16.5), 20.16);
      rect(Math.min(gx, gx - s * 5.5), -9.16, Math.max(gx, gx - s * 5.5), 9.16);
      g.beginPath(); g.arc(X(gx - s * 11), Z(0), .22 * S, 0, Math.PI * 2); g.fill();
      // lengkung D
      const a = Math.acos(5.5 / 9.15); g.beginPath();
      if (s > 0) g.arc(X(gx - 11), Z(0), 9.15 * S, Math.PI - a, Math.PI + a); else g.arc(X(gx + 11), Z(0), 9.15 * S, -a, a);
      g.stroke();
      for (const t of [-1, 1]) { g.beginPath(); g.arc(X(gx), Z(t * PW), 1 * S, s > 0 ? (t > 0 ? Math.PI : Math.PI / 2) : (t > 0 ? -Math.PI / 2 : 0), s > 0 ? (t > 0 ? Math.PI * 1.5 : Math.PI) : (t > 0 ? 0 : Math.PI / 2)); g.stroke(); }
    }
  }, hi ? 16 : 4);
}

function adTexture() {
  const msgs = ['JUARA BOLA 3D', 'MAIN SEKARANG', 'SUKAN ARENA', 'GOL! GOL! GOL!', 'SEMANGAT PADANG', 'PIALA JUARA', 'MINUM AIR SEJUK', 'KEMPAS SPORTS'];
  const cols = [['#0a1a3a', '#ffd400'], ['#c8102e', '#ffffff'], ['#00a651', '#ffffff'], ['#111111', '#00e5ff'], ['#ff6f00', '#111111']];
  return canvasTex(4096, 128, (g, w, h) => {
    const seg = w / msgs.length;
    msgs.forEach((m, i) => { const c = cols[i % cols.length]; g.fillStyle = c[0]; g.fillRect(i * seg, 0, seg, h); g.fillStyle = c[1]; g.font = 'bold 74px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m, i * seg + seg / 2, h / 2 + 4); });
  });
}

export function makeSky(night) {
  const g = new THREE.SphereGeometry(900, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(night ? 0x02040c : 0x3d7fd6) }, bot: { value: new THREE.Color(night ? 0x0c1428 : 0xbfdcf5) }, night: { value: night ? 1 : 0 } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform float night; varying vec3 vp;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
      void main(){ float y = clamp(vp.y,0.0,1.0); vec3 c = mix(bot, top, pow(y,0.6));
        if(night>0.5){ vec3 q = floor(vp*320.0); float s = step(0.997, h(q)); c += vec3(s)*y; }
        else { float cl = smoothstep(0.55,0.9, fract(sin(vp.x*6.0+vp.z*4.0)*0.5+0.5) * smoothstep(0.05,0.4,y)); c = mix(c, vec3(1.0), cl*0.25*(1.0-y)); }
        gl_FragColor = vec4(c,1.0); }`,
  });
  return new THREE.Mesh(g, m);
}

export function buildStadium(scene, opt) {
  const { hi, night } = opt; const G = new THREE.Group(); scene.add(G);
  // Padang
  const ptex = pitchTexture(hi);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(121, 84), new THREE.MeshStandardMaterial({ map: ptex, roughness: .95 }));
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; G.add(pitch);
  // Trek luar (warna gelap)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(150, 112), new THREE.MeshStandardMaterial({ color: 0x1d3a22, roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -.02; G.add(apron);

  // Gol
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4, metalness: .2 });
  const postG = new THREE.CylinderGeometry(.06, .06, GOAL_H, 10);
  const barG = new THREE.CylinderGeometry(.06, .06, GOAL_W * 2 + .12, 10);
  const netM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 });
  for (const s of [-1, 1]) {
    const gg = new THREE.Group(); gg.position.x = s * PL; G.add(gg);
    for (const z of [-GOAL_W, GOAL_W]) { const p = new THREE.Mesh(postG, white); p.position.set(0, GOAL_H / 2, z); p.castShadow = true; gg.add(p); }
    const bar = new THREE.Mesh(barG, white); bar.rotation.x = Math.PI / 2; bar.position.y = GOAL_H; bar.castShadow = true; gg.add(bar);
    // jaring (garisan grid) — kedalaman 2 m, condong
    const pts = []; const D = 2.0 * s, st = .25;
    const back = (y) => D * (0.55 + 0.45 * (y / GOAL_H)); // atas lebih dalam? (bentuk kotak sedikit condong)
    for (let z = -GOAL_W; z <= GOAL_W + .01; z += st) { pts.push(0, GOAL_H, z, back(GOAL_H), GOAL_H, z); pts.push(back(GOAL_H), GOAL_H, z, back(0), 0, z); }
    for (let y = 0; y <= GOAL_H + .01; y += st) { pts.push(back(y), y, -GOAL_W, back(y), y, GOAL_W); }
    for (let x = 0; Math.abs(x) <= Math.abs(D) + .01; x += st * s) { pts.push(x, GOAL_H, -GOAL_W, x, GOAL_H, GOAL_W); }
    for (const z of [-GOAL_W, GOAL_W]) {
      for (let y = 0; y <= GOAL_H + .01; y += st) pts.push(0, y, z, back(y), y, z);
      for (let x = 0; Math.abs(x) <= Math.abs(D) + .01; x += st * s) { const yTop = GOAL_H; pts.push(x, 0, z, x, yTop, z); }
    }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const net = new THREE.LineSegments(ng, netM); gg.add(net); gg.userData.net = net;
  }
  // Bendera sudut
  const flagM = new THREE.MeshStandardMaterial({ color: 0xffd400, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 6), white); pole.position.set(sx * PL, .75, sz * PW); G.add(pole);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(.4, .3), flagM); f.position.set(sx * PL + .2, 1.35, sz * PW); G.add(f);
  }
  // Papan iklan LED
  const adT = adTexture(); adT.wrapS = THREE.RepeatWrapping;
  const adM = new THREE.MeshBasicMaterial({ map: adT, toneMapped: false });
  const boards = [];
  const board = (len, x, z, ry) => { const geo = new THREE.BoxGeometry(len, .9, .15); const uvs = geo.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setX(i, uvs.getX(i) * len / 40); const m = new THREE.Mesh(geo, adM); m.position.set(x, .45, z); m.rotation.y = ry; G.add(m); boards.push(m); };
  board(118, 0, -PW - 4, 0); board(118, 0, PW + 4, 0); board(70, -PL - 4.5, 0, Math.PI / 2); board(70, PL + 4.5, 0, Math.PI / 2);

  // Tempat duduk berlapis (4 sisi) + penonton instanced
  const standM = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: .9 });
  const seatCols = [0x1e3a8a, 0xb91c1c, 0x111827, 0x374151];
  const crowdPos = []; const tiers = hi ? 14 : 9;
  const addStand = (cx, cz, len, ry, depth0, roofOn = true) => {
    const grp = new THREE.Group(); grp.position.set(cx, 0, cz); grp.rotation.y = ry; G.add(grp);
    for (let r = 0; r < tiers; r++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(len, .5 + r * .75, 1.1), r % 4 === 3 ? new THREE.MeshStandardMaterial({ color: seatCols[(r >> 2) % 4], roughness: .9 }) : standM);
      st.position.set(0, (.5 + r * .75) / 2, depth0 + r * 1.1); grp.add(st);
      const step = hi ? .9 : 1.35;
      for (let x = -len / 2 + .5; x < len / 2 - .4; x += step) if (Math.random() < .88) crowdPos.push({ grp, x: x + (Math.random() - .5) * .3, y: .5 + r * .75, z: depth0 + r * 1.1 });
    }
    if (!roofOn) return; // sisi kamera: tiada bumbung supaya tidak menghalang pandangan
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 4, .4, tiers * 1.1 + 4), new THREE.MeshStandardMaterial({ color: 0x8e99a8, metalness: .5, roughness: .5 }));
    roof.position.set(0, tiers * .75 + 7, depth0 + tiers * .55 + 1); roof.rotation.x = -.06; grp.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(len + 4, tiers * .75 + 7, .5), standM); back.position.set(0, (tiers * .75 + 7) / 2, depth0 + tiers * 1.1 + 1); grp.add(back);
  };
  addStand(0, -PW - 7, 124, Math.PI, 0); // sisi jauh (z-): tempat duduk naik menjauhi padang
  addStand(0, PW + 7, 124, 0, 0, false); // sisi kamera (z+)
  addStand(-PL - 8, 0, 80, -Math.PI / 2, 0); addStand(PL + 8, 0, 80, Math.PI / 2, 0);
  // Penonton: InstancedMesh (badan + kepala sebagai satu bentuk)
  const pGeo = new THREE.BoxGeometry(.45, .7, .35); pGeo.translate(0, .35, 0);
  const pMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const crowdMesh = new THREE.InstancedMesh(pGeo, pMat, crowdPos.length);
  const shirt = [0xffd400, 0xe11d48, 0x2563eb, 0xffffff, 0x16a34a, 0x111111, 0xf97316, 0x9333ea];
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), v = new THREE.Vector3();
  crowdPos.forEach((c, i) => { c.grp.updateMatrixWorld(true); v.set(c.x, c.y, c.z).applyMatrix4(c.grp.matrixWorld); c.wx = v.x; c.wy = v.y; c.wz = v.z; c.ph = Math.random() * 6.28; c.ry = c.grp.rotation.y; m4.makeRotationY(c.ry).setPosition(v); crowdMesh.setMatrixAt(i, m4); crowdMesh.setColorAt(i, col.setHex(shirt[(Math.random() * shirt.length) | 0]).multiplyScalar(.6 + Math.random() * .4)); });
  G.add(crowdMesh);

  // Lampu limpah (menara di sudut)
  const lampM = new THREE.MeshBasicMaterial({ color: night ? 0xffffff : 0xdddddd });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(.5, .8, 42, 8), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: .6, roughness: .4 }));
    tw.position.set(sx * (PL + 18), 21, sz * (PW + 18)); G.add(tw);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 4, .6), lampM); panel.position.set(sx * (PL + 17), 43, sz * (PW + 17)); panel.lookAt(0, 0, 0); G.add(panel);
  }
  // Pencahayaan
  const hemi = new THREE.HemisphereLight(night ? 0x9fb4ff : 0xcfe6ff, night ? 0x1a2a12 : 0x3b5a2a, night ? .9 : 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xfff4e0 : 0xfff1d6, night ? 1.9 : 2.3);
  sun.position.set(night ? 25 : -40, 70, night ? 30 : 35);
  if (hi) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera;
    sc.left = -65; sc.right = 65; sc.top = 45; sc.bottom = -45; sc.near = 10; sc.far = 200; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  }
  scene.add(sun); scene.add(sun.target);
  const sky = makeSky(night); scene.add(sky);
  scene.fog = new THREE.Fog(night ? 0x0a1226 : 0xbcd6ef, 220, 800);

  let adOff = 0, jumpT = 0;
  return {
    group: G, sun, hemi, sky,
    cheer(sec = 4) { jumpT = sec; },
    update(dt, t) {
      adOff += dt * .02; adT.offset.x = adOff;
      if (jumpT > 0) { // penonton melompat ketika gol
        jumpT -= dt;
        for (let i = 0; i < crowdPos.length; i += 1) { const c = crowdPos[i]; const j = Math.max(0, Math.sin(t * 9 + c.ph)) * .45 * Math.min(1, jumpT); v.set(c.wx, c.wy + j, c.wz); m4.makeRotationY(c.ry).setPosition(v); crowdMesh.setMatrixAt(i, m4); }
        crowdMesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
