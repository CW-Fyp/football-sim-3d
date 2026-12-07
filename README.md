# Juara Bola 3D ⚽

Game bola sepak 3D 11 lawan 11 dalam pelayar — boleh dipasang ke skrin utama phone (PWA, tanpa APK) dan dimain offline.

**Mod:** Perlawanan Pantas · Liga (8 pasukan) · Piala (kalah mati + sepakan penalti) · Latihan
**Fungsi:** duit dari perlawanan, kedai (mata latihan, pemain bintang, kasut, bola, jersi), naik taraf pemain, formasi & gaya taktik, jersi & warna pasukan, misi harian, ulang tayang gol, kad kuning/merah, ofsaid, tukar pemain.

Pasukan negara generik dengan pemain rekaan — tiada logo, kelab atau pemain sebenar.

## Main
Buka `index.html` melalui http/https (bukan `file://`), contohnya GitHub Pages atau cPanel.

| Tindakan | Papan kekunci | Sentuh |
|---|---|---|
| Gerak | WASD / anak panah | Joystick |
| Hantar / Tekan | J / Space | HANTAR |
| Tendang / Gelongsor | K (tahan = kuasa) | TENDANG |
| Terobos / Bantu tekan | L | TEROBOS |
| Lambung / Lintang | U | LAMBUNG |
| Pecut | Shift | PECUT |
| Tukar pemain | Q | TUKAR |
| Skil | E | SKIL |
| Kamera / Jeda | C / Esc | 🎥 / ⏸ |

Kekunci boleh ditukar di Tetapan. Gamepad disokong.

## Teknikal
HTML + CSS + JavaScript ES module + Three.js r160 dalam `vendor/` — tiada CDN, tiada build step. Lihat `CLAUDE.md` untuk butiran.
