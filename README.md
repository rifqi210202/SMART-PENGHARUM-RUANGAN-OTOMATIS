# AeroFresh AF-300 — Smart Automatic Refillable Dispenser (3D Interactive & .GLB Studio)

Simulasi 3D interaktif berpresisi tinggi untuk **AeroFresh AF-300 Automatic Refillable Dispenser**—pengharum ruangan otomatis pintar yang dapat dioperasikan secara **mandiri (manual tanpa handphone)** maupun melalui **aplikasi handphone AeroFresh Smart**, lengkap dengan efek uap aerosol volumetrik, audio semprotan realistis, bedah mekanisme interior, serta ekspor model 3D langsung ke format biner **`.glb`**.

![Tampilan Utama AeroFresh AF-300 dengan Efek Uap & Aplikasi Smart](docs/screenshots/hero-spray-app.png)

---

## Galeri Screenshot Alat

| Bedah Interior & Mekanisme Internal | Panel Kontrol LED Bagian Atas |
| :---: | :---: |
| ![Bedah Interior AeroFresh AF-300](docs/screenshots/interior-mechanism.png) | ![Detail Panel Kontrol Atas AeroFresh AF-300](docs/screenshots/top-panel-detail.png) |
| *Pintu berengsel terbuka memperlihatkan motor DC mikro, roda gigi reduksi, cam flywheel, pegas pengembali, PCB pintar, 2× baterai AA, dan tabung isi ulang aerosol.* | *Panel kontrol miring berbingkai brushed silver dengan indikator LED `10 min`, `20 min`, `40 min`, `Boost`, `Power`, `Refill`, dan tombol fisik Power.* |

| Detail Sisi Belakang & Dudukan Dinding |
| :---: |
| ![Detail Sisi Belakang AeroFresh AF-300](docs/screenshots/back-detail.png) |
| *Lubang gantungan dinding (keyhole wall-mount), pintu kompartemen baterai rata dengan lekukan jari & 5 rusuk pegangan, serta pelat spesifikasi embos.* |

---

## Fungsi Utama Alat

**AeroFresh AF-300** dirancang untuk menyegarkan udara ruangan secara konsisten, hemat isi ulang, dan fleksibel untuk berbagai ruang (ruang tamu, kamar tidur, ruang kerja, kamar mandi, maupun lobi):

1. **Operasi Mandiri Tanpa Handphone (Manual & Otomatis):**
   - **Tombol Fisik Panel Atas:** Tekan tombol Power di atas unit untuk menyalakan alat sekaligus berpindah interval otomatis (`10 min`, `20 min`, `40 min`, atau `Boost`).
   - **Semprot Manual Instan:** Klik langsung lubang nosel depan (atau tombol **Semprot** / `Space`) untuk memicu semprotan seketika.
   - **Perawatan Tanpa Aplikasi:** Klik kunci samping kanan untuk membuka pintu depan guna mengganti tabung refill aerosol atau 2× baterai AA Alkaline. Timer otomatis tetap bekerja normal meski Bluetooth diputus.

2. **Kontrol Pintar via Aplikasi Handphone (`AeroFresh Smart`):**
   - **Kontrol Jarak Jauh & Boost 2× Uap:** Nyalakan/matikan perangkat, picu semprotan tunggal atau ganda, pilih ruangan, dan atur intensitas uap (`Ringan`, `Normal`, `Kuat`).
   - **Mode Sensor Pintar:** Mendukung mode `24 Jam Aktif`, `Sensor Cahaya` (aktif saat ruangan terang), `Sensor Gerak` (otomatis saat ada penghuni), dan `Mode Tidur` (hening & hemat malam).
   - **Jadwal Otomatis Mingguan:** Tambah, aktifkan/nonaktifkan, atau hapus jadwal semprotan berbasis hari dan jam.
   - **Pemantau Isi Ulang & Baterai:** Menampilkan sisa semprotan (dari 2.400 semprotan/tabung), peringatan LED `Refill` otomatis saat kapasitas ≤ 15%, 5 pilihan aroma refill (*White Tea & Bergamot*, *Japanese Hinoki*, *Coastal Linen*, *Midnight Lavender*, *Citrus Verbena*), serta status daya baterai AA.
   - **Tampilan Mobile Penuh:** Tersedia mode `Tampilan Mobile` dan tautan langsung `?view=phone` agar nyaman dibuka langsung di layar handphone.

---

## Fitur Model 3D & Simulasi

- **Detail Lengkap Setiap Sisi (360° CAD):**
  - **Depan:** Bodi oval pearl-white bertekstur ABS halus, bezel U-shape *brushed silver*, ruang nosel semprot cekung, jendela pantau asap (*smoked viewing window*) memperlihatkan kubah aluminium tabung refill, serta logo embos `AEROFRESH / AUTOMATIC REFILLABLE DISPENSER`.
  - **Atas:** Dek miring dengan 6 LED indikator menyala dinamis (`10 min`, `20 min`, `40 min`, `Boost`, `Power`, `Refill`) dan tombol tekan fisik.
  - **Kiri & Kanan:** Garis sambungan bodi presisi, engsel pintu terintegrasi di sisi kiri, dan kait kunci rilis persegi di sisi kanan.
  - **Belakang:** Lubang gantungan dinding (*keyhole slot*), pintu baterai rata dengan lekukan ibu jari & rusuk cengkeraman, serta pelat spesifikasi regulasi (`CE`, simbol WEEE).
  - **Bawah:** 4 kaki karet anti-selip, 4 sekrup Phillips cekung, alur penutup geser, dan ikon regulasi embos.
  - **Interior & Exploded View:** Pintu dapat dibuka dan komponen dapat dibedah bertahap (`0%–100%`) untuk melihat motor DC + kabel merah/hitam, roda gigi reduksi nilon, *cam flywheel* logam, lengan pengungkit, pegas spiral, PCB pintar, 2× baterai AA berlawanan kutub (`+`/`−`), dan tabung refill `SCENT REFILL`.
- **Efek Uap Aerosol Volumetrik:** Sistem partikel uap halus yang menyembur ke depan-atas saat aktuator menekan nosel, dengan warna uap lembut mengikuti aroma refill yang aktif.
- **Audio Semprotan Prosedural (Web Audio API):** Menghasilkan suara motor DC mikro, desisan semprotan aerosol bertekanan, bunyi pegas kembali, serta klik mekanik tombol dan kunci pintu (dengan pengatur volume & mute).
- **Ekspor Langsung ke Format `.GLB` (glTF 2.0 Biner):** Unduh model 3D utuh siap pakai (untuk Blender, Unity, Unreal Engine, Three.js, atau AR viewer) dalam 3 pilihan pose:
  - `Tertutup` (`aerofresh-smart-dispenser-closed.glb`)
  - `Pintu Terbuka` (`aerofresh-smart-dispenser-open.glb`)
  - `Exploded View` (`aerofresh-smart-dispenser-exploded.glb`)

---

## Kontrol Interaktif & Pintasan Keyboard

| Aksi | Cara Penggunaan |
| :--- | :--- |
| **Putar / Zoom Model 3D** | Seret kiri untuk memutar 360°, gulir (*scroll*) untuk zoom |
| **Ganti Sudut Kamera** | Pilih preset di bilah bawah: `3/4`, `Depan`, `Atas`, `Kiri`, `Kanan`, `Belakang`, `Bawah`, `Interior` |
| **Semprot Manual** | Klik nosel depan 3D, klik tombol `Semprot`, atau tekan `Space` |
| **Ganti Mode Interval Fisik** | Klik langsung tombol Power di panel atas model 3D |
| **Buka / Tutup Pintu Casing** | Klik kunci samping kanan pada model 3D, klik `Buka Pintu`, atau tekan `O` |
| **Mode Fokus 3D (Sembunyikan HUD)** | Klik `Mode Fokus 3D` atau tekan `H` |

---

## Teknologi yang Digunakan

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **3D & Ekspor GLB:** Three.js (`OrbitControls`, `RoomEnvironment`, `GLTFExporter`, Custom Volumetric Shader)
- **Audio:** Web Audio API procedural synthesizer
- **Pengujian:** Node built-in test runner (`node:test`)

---

## Menjalankan Proyek Secara Lokal

```bash
# 1. Instal dependensi
npm install

# 2. Jalankan server pengembangan (port 3000)
npm run dev

# 3. Jalankan unit test logika dispenser
npx tsx --test src/logic/dispenserState.test.ts

# 4. Build versi produksi
npm run build
```
