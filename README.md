# SOIL·MQ5 — IoT Soil Condition Acquisition & Classification Dashboard

Web Dashboard IoT untuk akuisisi data, monitoring *real-time*, perbandingan antar lokasi sampel, dan klasifikasi kondisi tanah menggunakan **ESP32-C3 (`PCB E-NOSE 6 MQ V1.0`)** + **5 sensor gas seri MQ** (`MQ-2`, `MQ-3`, `MQ-4`, `MQ-8`, `MQ-135`) serta **Pompa Udara 5V via Relay**.

---

## Anggota Kelompok

| No | Nama Lengkap | NIM / NRP | 
| :-: | :--- | :--- | 
| 1 | Barra Ahza Fakhrullah | 5027251023 | 
| 2 | Anargya shafa setiyadi putra | 5027251081 | 
| 3 | muhamad nasrulhaq  | 5027251117 | 
| 4 | danish faeyza rusmawan | 5027251028 | 
| 5 | Muhamad Sabilil Haq | 5027251041 | 
| 6 | | | 
| 7 | | | 

---

## Fitur Utama

### 1. Live Monitoring & Akuisisi Data (`/`)
- **3 Mode Koneksi**:
  - **WiFi / Endpoint Mode (Utama)**: Menerima payload JSON dari ESP32-C3 setiap **2 detik** melalui endpoint lokal bawaan `POST /api/sensor` (+ opsi WebSocket & HTTP Polling).
  - **USB Web Serial Mode (Opsional)**: Koneksi langsung lewat kabel USB (`115200` / `9600` baud) di Google Chrome / Microsoft Edge.
  - **Simulator Mode (Built-in)**: Generator data realistis 5 sensor MQ tiap 2 detik sesuai fase pengujian untuk uji coba tanpa alat.
- **Kontrol Pompa / Relay (`GPIO 10`)**: Tombol manual **`Pompa: ON / OFF`** serta mode otomatis **`Auto: Sampling+Purging`** dan **`Auto: Purging Saja`**.
- **Guided 4-Phase Experiment Controller**:
  1. **Pre-heating** (5–10 menit, tersedia tombol *Skip* untuk testing).
  2. **Baseline** (30 detik · target **15 baris**) — otomatis mengunci nilai rata-rata **Baseline Awal** ke-5 sensor.
  3. **Sampling** (180 detik / 3 menit · target **90 baris**) — otomatis berhenti di 90 baris dan mencatat `Jam Mulai` & `Jam Selesai`.
  4. **Purging** (120–180 detik) — dilengkapi **Indikator Stabilitas Baseline ±10%** secara *live* (*Siap Lanjut Sesi Berikutnya* vs *Perpanjang Purging*).
- **20 Sesi Pengujian (`G0_U1` – `G3_U5`)**: 4 lokasi sampel (`G0`–`G3`, nama lokasi dapat diedit) × 5 pengulangan (`U1`–`U5`), target total **1.800 baris** sampling, tersimpan otomatis di **IndexedDB** & **`localStorage`**.
- **Lembar Catatan Pengukuran & Ekspor CSV**: Tabel rekap 20 sesi, **Export Dataset CSV**, **Export Lembar Catatan CSV**, dan shortcut **Send to Classification**.

### 2. Perbandingan & Data Classification (`/classification`)
- **Input CSV & Persiapan**: Drag & drop file `.csv`, filter khusus baris fase `sampling`, tombol **Load Sample Dataset (1.800 baris G0–G3)**, dan terima data langsung dari Page 1.
- **Chart Perbandingan Otomatis**:
  - **Baseline vs Sampling per Lokasi (`G0`–`G3`)** lengkap dengan selisih kenaikan (`Δ` & `%`).
  - **Perbandingan Antar Lokasi (`G0` vs `G1` vs `G2` vs `G3`)** dalam tampilan **Grouped Bar** / **Radar Chart** (nilai *Sampling* maupun *Δ vs Baseline*).
- **Classification Engine (Client-Side)**:
  - **Mode A — Rule-Based**: Threshold 5 sensor yang bisa diatur (nilai mentah atau delta terhadap baseline).
  - **Mode B — KNN (Euclidean Distance)**: Menggunakan dataset training bawaan atau upload CSV training sendiri + nilai `Confidence (%)`.
- **Visualisasi & Ekspor**: Summary cards, Distribution Chart (Bar/Donut), Sensor Profile Chart (Radar/Grouped Bar), Time-Series Annotated Chart, tabel hasil dengan filter kelas & kode sesi, serta **Export Classified CSV**.

---

## Tech Stack
- **Frontend**: React (Vite) + TypeScript
- **Styling**: Tailwind CSS (Dark Mode default + Light Mode) + Lucide React
- **Visualisasi**: Recharts
- **CSV & Penyimpanan**: PapaParse, IndexedDB, `localStorage`
- **Hardware**: ESP32-C3 (`E-NOSE 6 MQ V1.0`), ADS1115 (`0x48`), MQ-2, MQ-3, MQ-4, MQ-8, MQ-135, Relay 5V + Pompa Udara 5V

---

## Cara Menjalankan (Local Setup)

### Prasyarat
- **Node.js** versi 18 atau lebih baru (`node -v`)
- **npm** (`npm -v`)
- Browser **Google Chrome** atau **Microsoft Edge** (direkomendasikan untuk dukungan penuh Web Serial API)
- **Arduino IDE** dengan board package **esp32 by Espressif Systems** (untuk upload ke ESP32-C3)

### Langkah Instalasi & Menjalankan Web
```bash
# 1. Clone repository
git clone https://github.com/bahzaff/FP_IoT_DASHBOARD.git
cd FP_IoT_DASHBOARD

# 2. Install seluruh dependencies
npm install

# 3. (Opsional — Cloud Sync Neon PostgreSQL antar laptop)
# Salin .env.example menjadi .env lalu isi DATABASE_URL Neon kelompok
cp .env.example .env

# 4. Jalankan development server (otomatis expose ke jaringan Wi-Fi lokal & auto-buat tabel Neon)
npm run dev
```
Setelah berjalan, buka alamat **`http://localhost:5173/`** di browser.

> Untuk build versi produksi:
> ```bash
> npm run build
> npm run preview
> ```

---

## Cara Penggunaan (Hardware ESP32-C3 + Web Dashboard)

### 1. Mapping Pin Hardware (`PCB E-NOSE 6 MQ V1.0`)
| Slot / Komponen | Sensor / Aktuator | Jalur ESP32-C3 |
| :--- | :--- | :--- |
| **S1** | MQ-135 (CO2 / NH3) | `ADS1115 (0x48)` `AIN0` via I2C (`SDA = GPIO 6`, `SCL = GPIO 7`) |
| **S2** | MQ-3 (Alkohol / VOC) | `GPIO 1` (ADC1) |
| **S3** | MQ-8 (Hidrogen H2) | `GPIO 0` (ADC1) |
| **S5** | MQ-4 (Metana CH4) | `GPIO 3` (ADC1) |
| **S6** | MQ-2 (LPG / Asap) | `GPIO 4` (ADC1) |
| **Relay Biru** | Pompa Udara 5V | `GPIO 10` (Active HIGH) |

### 2. Upload Sketch ke ESP32-C3 (Arduino IDE)
1. Buka web **`http://localhost:5173/`** lalu klik tombol **`ESP32`** di pojok kanan atas untuk menyalin kode `.ino` sesuai kebutuhan:
   - **`WiFi Charger (Pompa ON)`**: Untuk pemakaian dengan kepala charger HP `5V ≥ 2A` (pompa aktif dikontrol dari web).
   - **`WiFi 1 Powerbank`**: Untuk pemakaian lapangan dengan 1 Powerbank (pompa dikunci OFF & Wi-Fi `11 dBm` agar Powerbank tidak *trip*).
   - **`USB Serial`**: Alternatif via kabel USB tanpa Wi-Fi.
2. Sambungkan laptop & ESP32-C3 ke **Wi-Fi / Hotspot HP (`2.4 GHz`) yang sama**, cek IPv4 laptop lewat `ipconfig` (Windows) atau `ifconfig` (macOS/Linux), lalu masukkan ke `SERVER_ENDPOINT`:
   ```cpp
   const char* SERVER_ENDPOINT = "http://<IP_LAPTOP>:5173/api/sensor";
   ```
3. Di Arduino IDE, atur menu **Tools**:
   - **Board**: `ESP32C3 Dev Module`
   - **USB CDC On Boot**: `Enabled`
   - **Port**: pilih port `COMx` ESP32-C3.
4. Klik **Upload** (jangan colok charger/Powerbank ke PCB selama kabel USB masih tercolok ke laptop).
5. Setelah *Done uploading*, **cabut kabel USB dari laptop**, lalu nyalakan alat melalui **USB-C Breakout (`+5V`)** menggunakan kepala charger HP `5V 2A` atau Powerbank.

### 3. Alur Akuisisi Data di Web Dashboard
1. Buka **`http://localhost:5173/`** → klik tombol oranye **`Connect WiFi / Endpoint`** hingga status berubah menjadi **`Connected via WiFi`** dan ke-5 kartu sensor bergerak tiap 2 detik.
2. *(Opsional)* Klik tombol **`G0–G3`** di header untuk mengubah nama 4 lokasi pengambilan sampel.
3. Pilih sesi aktif di dropdown kanan atas (mulai dari **`G0_U1`** sampai **`G3_U5`**) dan isi kolom **`Tempat`** serta **`Catatan / Anomali`**.
4. Jalankan 4 fase secara berurutan:
   - **Fase 1 (`Pre-heating`)**: Panaskan sensor 5–10 menit di udara bersih (atau klik **`Skip`** jika sudah panas).
   - **Fase 2 (`Baseline`)**: Pastikan chamber kosong → klik **`Mulai Baseline (30 dtk)`** hingga `15/15` baris terkunci.
   - **Fase 3 (`Sampling`)**: Masukkan sampel tanah ke chamber → klik **`Mulai Sampling (3 mnt)`** hingga `90/90` baris otomatis selesai.
   - **Fase 4 (`Purging`)**: Keluarkan sampel tanah & bersihkan chamber → klik **`Purging`** sampai muncul badge hijau **`Siap Lanjut Sesi Berikutnya`** (±10% baseline) → klik **`Lanjut Sesi Berikutnya`**.
5. Setelah pengambilan data selesai:
   - Klik **`Export Dataset CSV`** & **`Export Lembar Catatan CSV`** untuk menyimpan data ke komputer.
   - Klik **`Send to Classification`** untuk langsung membandingkan **`Baseline` vs `Sampling`**, membandingkan **antar lokasi (`G0`–`G3`)**, serta menjalankan klasifikasi (**Rule-Based** / **KNN**) dan mengunduh **`Export Classified CSV`**.
