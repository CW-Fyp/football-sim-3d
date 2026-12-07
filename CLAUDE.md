# CLAUDE.md — Juara Bola 3D (football-sim-3d)

## Ringkasan sistem
Game **bola sepak 3D 11 lawan 11** dalam pelayar, dibina sebagai **PWA** (boleh "Add to Home Screen", main offline selepas dipasang, tanpa APK). Rasa permainan diilhamkan oleh game bola sepak konsol moden (kamera siaran TV, hantaran/terobos/lambung, tendangan berkuasa, set piece, ulang tayang gol), tetapi **semua kandungan asli**: tiada nama/logo eFootball/EA/FIFA, tiada kelab berlesen, tiada pemain sebenar.
- Pasukan = **pasukan negara generik** (16 negara, warna jersi umum, tiada lambang rasmi), pemain = **nama rekaan** dijana dari biji tetap (`makeSquad`).
- Teknologi: HTML + CSS + JavaScript ES module + **Three.js r160** dalam `vendor/` (disalin dari projek game-kereta-3d / Pulau Kristal). Tiada CDN, tiada build step, tiada npm. `three` dipetakan melalui `<script type="importmap">`.

## Struktur fail
```
index.html            Semua skrin: pilih pasukan, menu, perlawanan pantas, liga, piala, latihan, skuad, taktik, kedai, jersi & bola, misi, tetapan, HUD, kawalan sentuh, jeda, keputusan, panel bunyi/kawalan/kekunci
style.css             UI (tema hijau padang), responsif landskap/potret, safe-area iPhone, html.forceland (putar 90° semasa perlawanan di phone potret)
manifest.webmanifest  PWA (orientation any, fullscreen)
sw.js                 Service worker network-first, cache 'juara-bola-v1' — KEMAS KINI senarai FILES & nama cache bila tambah/ubah fail
js/data.js            TEAMS (16), NAMES (nama rekaan ikut rantau), FORMATIONS (4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 5-3-2), STYLES (Bertahan/Seimbang/Menyerang/Serang Balas), makeSquad, overall, DIFFS (Pemula/Profesional/Bintang/Legenda), DURS, KITS_SHOP, BALLS, BOOTS, TRAIN_PACKS, SCOUT_PRICE, QUEST_POOL
js/save.js            localStorage 'juaraBola.v1' (progres) & 'juaraBola.set' (tetapan + kekunci); chooseTeam, squadFor, scoutStar, misi harian, simScore (Poisson), Liga (8 pasukan round-robin 2 pusingan), Piala (8 pasukan kalah mati)
js/stadium.js         Padang (tekstur kanvas berjalur + garisan penuh), gol + tiang + jaring garisan, bendera sudut, papan iklan LED (teks rekaan, bergerak), 4 tempat duduk berlapis + penonton InstancedMesh (melompat bila gol), menara lampu, langit shader siang/malam, lampu
js/player.js          PlayerModel prosedural (badan, kepala, rambut, lengan 2 sendi, kaki 2 sendi, kasut, nombor di belakang baju) + animasi kod: lari, tendang, gelongsor, terjun GK, sedia GK, tangkap, raikan, baling, jatuh, tanduk, skil, tunjuk (pengadil); bayang gumpal; makeBall
js/match.js           Enjin perlawanan (lihat bawah)
js/audio.js           WebAudio disintesis: muzik menu (D-Bm-G-A, 122 BPM), bising penonton ikut keterujaan, sorakan gol, wisel (1/2/3 tiupan), tendangan, tiang, jaring
js/main.js            Pemapar, skrin UI, input (papan kekunci boleh tukar / sentuh joystick+7 butang / gamepad), aliran perlawanan, ganjaran, liga/piala, kedai, skuad, taktik, misi, tetapan, PWA install, demo AI-lawan-AI di latar menu, auto-grafik
vendor/               three.module.min.js r160 (MIT)
icons/                Ikon PWA 192/512/maskable (bola + padang, dilukis dengan PIL)
```

## Enjin perlawanan (js/match.js)
- Koordinat: padang x ∈ [-52.5, 52.5] (panjang), z ∈ [-34, 34]. Gol di x = ±52.5, lebar ±3.66, tinggi 2.44. Kamera siaran di z+ (skrin kanan = +x).
- Pasukan 0 = pengguna (dir +1 separuh pertama), tukar arah separuh masa. Bingkai pasukan: x' = x·dir, z' = z·dir.
- `shapeTarget`: kedudukan formasi bergerak ikut bola (garisan pertahanan -38…+8 + tolak gaya), lebar ikut milikan, penyerang dihadkan pada garisan ofsaid.
- AI: pengejar bola longgar = masa pintasan terpendek (`ball.path` ramalan 3 s, langkah 0.05 s); bertahan = 1 penekan + 1 pelindung + bentuk; pembawa bola AI gelecek elak lawan, rembat (jarak/sudut), hantar (`passTarget` skor: arah, ruang laluan, ke depan, dekat gol, elak pemain ofsaid).
- Pengguna: joystick dunia ikut kamera; HANTAR/TEROBOS/LAMBUNG/TENDANG (tahan = kuasa), PECUT (stamina), TUKAR, SKIL (elak terjahan). Bertahan: tahan HANTAR = tekan auto, ketik dekat = terjah, TENDANG = gelongsor, TEROBOS = rakan bantu tekan. Sentuhan pertama: butang ditekan sebelum bola sampai disimpan 0.7 s (`buffer`).
- Peraturan: gol, balingan, sepakan sudut, sepakan gol, kekasaran (terjah dari belakang 45%, gelongsor kena pemain), penalti (kotak), kad kuning (gelongsor 42%, biasa 14%), 2 kuning = merah (pemain keluar), ofsaid (semasa hantaran, toleransi 0.5 m, bukan dari balingan/sudut/sepakan gol), tembok 4 pemain sepakan percuma < 32 m, lawan 9.15 m dari bola.
- Penjaga gol: kedudukan sudut, ramalan satah gol, terjun, **semakan sapuan** (elak bola "tembus" bila laju), peluang selamat = 0.32 + gk·0.0068 − laju − sudut tiang; tangkap/tepis; keluar tangkap bola longgar dalam kotak; agih bola 1.4 s.
- Penalti: pengguna halakan joystick + TENDANG; bila lawan ambil, pengguna pilih arah terjun dengan joystick. Sepakan penalti Piala (seri): 5 setiap pasukan + mati mengejut, pemasa dalam `update` (tiada setTimeout).
- Ulang tayang: rakaman 30 Hz (7 s), main semula ~5 s sebelum gol pada 0.55× dengan kamera belakang gol; LANGKAU.
- Masa: `halfLen = durMin·30` saat sebenar per separuh; jam hanya berjalan dalam keadaan `play`. Separuh masa ditangguh sehingga 2.5 min jika serangan bahaya.
- Keadaan: intro → setpiece → play ↔ out → setpiece; goal → replay → kickoff; halftime; shootprep → setpiece(penalti) → penwait; end.

## Keputusan penting
- Pengguna pilih (soalan awal): **11 lawan 11**, mod **Perlawanan Pantas + Liga + Piala + Latihan**, fungsi **duit + kedai, jersi & warna, formasi & taktik, misi harian**, nama **pasukan negara generik** dengan pemain rekaan.
- Ganjaran: menang 1500 / seri 600 / kalah 300 + 150/gol + 300 tiada bolos, × kesukaran (0.7/1/1.4/2). ⭐ +2 menang, +1 lain. Juara liga +10,000 +15⭐, juara piala +8,000 +10⭐. Keluar perlawanan liga/piala = kalah 0-3.
- Naik taraf: 1 ⭐ (lebih untuk pemain > 70) = +1 stat, had 99. Kasut = bonus laju/tendang semua pemain. Pemain bintang rawak 82-90 (had skuad 26).
- Grafik TINGGI = bayang matahari 2048, pixel ratio ≤2 (1.6 phone), penonton rapat, rambut; RENDAH = tiada bayang, pixel ratio ≤1 (0.85 phone). AUTO turun ke RENDAH bila FPS < 28 selama 4 s (`window.__noAuto` untuk ujian).
- Tempat duduk sisi kamera (z+) tiada bumbung supaya tidak menghalang kamera siaran.
- Landskap automatik (sama seperti game-kereta-3d): phone potret semasa perlawanan → `lockLandscape()` (Android) atau `html.forceland` putar body 90°; `ptrVec()` tukar koordinat sentuhan.
- Service worker tidak didaftar dalam pratonton Claude (iframe / hostname "claude").
- `window.__game` untuk ujian Playwright: S, ST, M, startMatch, go, sim(saat), quitToMenu, togglePause, setQuality.

## Sejarah
- **v1 (2026-12-07):** keseluruhan game dibina. Ujian Chrome headless (SwiftShader): PC 1280×720, phone landskap 844×390 & potret 390×844 (landskap auto) — tiada ralat konsol. Diuji: pilih pasukan, menu demo AI, perlawanan pantas (sepak mula dengan papan kekunci & butang sentuh), gelecek + rembatan pengguna, terjahan, tukar pemain, liga (perlawanan penuh → jadual dikemas kini), piala + sepakan penalti (penuh sampai keputusan), latihan penalti → gol, kedai (beli mata latihan), naik taraf pemain, tukar pemain dalam jeda.
  Pembetulan semasa ujian: ralat AI bila bola dirampas dalam gelung yang sama (rujukan `own0`); acara set piece dipanggil sebelum `M` wujud; jam berjalan semasa menunggu set piece pengguna; terlalu banyak ofsaid (larian penyerang melepasi garisan + AI hantar ke pemain ofsaid); AI jarang merembat; penjaga gol "ditembusi" bola laju (semakan sapuan); tempat duduk sisi menghala ke dalam padang & bumbung menghalang kamera; sepakan penalti tersangkut (setTimeout → pemasa dalaman); ringkasan sepakan penalti salah format; keputusan penalti dalam carta piala ikut susunan salah; ikon jersi tidak kelihatan dalam teks (inline-block); minit gol dalam latihan.

## Isu tertunggak / idea
- Prestasi hanya diuji pada SwiftShader (perisian) — perlu cuba di phone sebenar; ~300 draw call (23 model × ~13 jejaring). Jika berat: gabung geometri pemain / InstancedMesh.
- Tiada pengulas (komentar suara), tiada cuaca hujan, tiada masa tambahan (piala terus penalti), tiada pertukaran pemain oleh AI, tiada mod berbilang pemain.
- Gyro/getaran tidak digunakan. Gamepad hanya pemetaan standard.
- GitHub Pages perlu dihidupkan oleh pengguna (Settings → Pages → main / root). URL dijangka https://cw-fyp.github.io/football-sim-3d/ (repo mesti Public atau akaun Pro).
