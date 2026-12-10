# Product Requirements Document (PRD): IoT MQ Gas Sensor Web Dashboard

## 1. Overview & Objective
Membangun aplikasi web dashboard untuk memantau data sensor gas seri MQ (contoh: MQ-2, MQ-3, MQ-4, MQ-135, dll.) secara *real-time* dari mikrokontroler (Arduino/ESP32 yang diprogram melalui Arduino IDE), sekaligus menyediakan fitur klasifikasi data berbasis file CSV.

Aplikasi terdiri dari **2 halaman utama** dengan navigasi sidebar:
1. **Real-Time Sensor Monitor**: Visualisasi grafik fluktuasi sensor secara *live* dan perekaman data (*data logging*).
2. **Data Classification**: Unggah file CSV, jalankan klasifikasi data sensor, visualisasi distribusi kelas, dan ekspor hasil.

---

## 2. Recommended Tech Stack
- **Frontend Framework**: React (Vite) atau Next.js (App Router) + TypeScript
- **Styling**: Tailwind CSS + Lucide React (icons)
- **Charting Library**: Recharts (atau Chart.js / `react-chartjs-2`) untuk performa update grafik *real-time*
- **CSV Parsing & Export**: PapaParse
- **Hardware Communication**:
  - **Primary**: Web Serial API (koneksi langsung via kabel USB dari Arduino/ESP32 ke browser Chrome/Edge tanpa perlu backend tambahan)
  - **Secondary / Optional**: REST API / WebSocket receiver (untuk mode Wi-Fi ESP32)
  - **Built-in Simulator Mode**: Generator data dummy *real-time* agar UI dan grafik dapat langsung diuji tanpa hardware terhubung.

---

## 3. Hardware-to-Web Data Contract (Arduino IDE)
Aplikasi harus mendukung parsing data serial dari Arduino IDE (default Baud Rate: `115200` atau `9600`, dapat dipilih di UI) dalam format **JSON line-delimited** (prioritas) atau **CSV line**:

**Format JSON (Recommended):**
```json
{"timestamp": 1700000001, "mq2": 312, "mq3": 245, "mq4": 180, "mq135": 420}
```

**Format CSV Alternatif (dengan header dinamis di konfigurasi):**
```text
312,245,180,420
```

*Catatan*: Dashboard harus mendeteksi key sensor secara dinamis (tidak di-hardcode hanya 1 jenis sensor MQ), sehingga jika Arduino mengirim 2 hingga 6 sensor MQ sekaligus, kartu metrik dan garis grafik otomatis menyesuaikan.

---

## 4. Functional Requirements

### Global Navigation & Layout
- **Sidebar Navigation** (collapsible di mobile):
  - Menu 1: `Live Monitoring` (`/`)
  - Menu 2: `Data Classification` (`/classification`)
- **Top Status Bar**:
  - Indikator status koneksi hardware (`Connected` / `Disconnected` / `Simulation Mode`)
  - Toggle tema (Dark Mode default agar nyaman untuk monitoring IoT, dengan opsi Light Mode).

---

### Page 1: Real-Time Sensor Monitoring (`/`)
Halaman untuk menerima, memantau, dan merekam aliran data sensor MQ secara langsung.

1. **Connection & Control Panel**:
   - Dropdown pemilihan **Baud Rate** (`9600`, `115200`).
   - Tombol **Connect Device** (memicu `navigator.serial.requestPort()`).
   - Toggle **Simulator Mode** (menghasilkan data sinusoidal + noise realistis untuk MQ-2, MQ-4, MQ-135 setiap 500ms–1000ms untuk keperluan testing).
   - Kontrol perekaman: tombol **Start/Pause Recording**, **Clear Data**, dan **Export to CSV** (mengunduh seluruh data sesi yang terekam).
   - Tombol shortcut **Send to Classification** (mengirim data sesi rekaman langsung ke Page 2 tanpa harus download-upload manual).

2. **Live Metric Cards (KPI Row)**:
   - Menampilkan 1 kartu per sensor MQ yang terdeteksi.
   - Isi kartu: Nama sensor, nilai *real-time* saat ini (ADC/ppm), delta perubahan (naik/turun), statistik sesi (`Min`, `Avg`, `Max`), dan badge status (`Normal`, `Warning`, `High`).

3. **Real-Time Multi-Line Chart**:
   - Grafik garis naik-turun (*sliding window*, default menampilkan 50–100 titik data terakhir agar tetap mulus).
   - Sumbu X: Waktu (`HH:mm:ss`). Sumbu Y: Nilai pembacaan sensor.
   - Fitur interaktif:
     - Checkbox/legend klik untuk *show/hide* garis sensor tertentu.
     - Tombol *Pause/Resume Chart* (menghentikan pergerakan visual untuk inspeksi tanpa memutus koneksi serial).
     - Tooltip presisi saat hover.

4. **Raw Serial Monitor (Collapsible Drawer/Panel)**:
   - Menampilkan log mentah yang masuk dari Arduino (maksimal 100 baris terakhir) untuk memudahkan *debugging* format data.

---

### Page 2: Data Classification (`/classification`)
Halaman untuk mengunggah dataset CSV hasil pembacaan sensor MQ dan mengelompokkannya ke dalam kelas/kategori.

1. **CSV Input & Validation**:
   - Area **Drag & Drop** / File Picker untuk file `.csv`.
   - Opsi memuat **Sample CSV Dataset** bawaan untuk testing cepat.
   - Validasi otomatis: cek kolom numerik sensor, jumlah baris, dan penanganan nilai kosong (*missing values*).
   - **Data Preview Table**: Menampilkan 10 baris pertama dari CSV yang diunggah beserta pemilihan kolom fitur (sensor mana saja yang dipakai untuk klasifikasi).

2. **Classification Engine (Modular & Client-Side Ready)**:
   - Menyediakan mekanisme klasifikasi yang langsung berjalan di browser (tanpa wajib server Python), dengan arsitektur yang mudah disambungkan ke API ML eksternal nantinya:
     - **Mode A — Rule-Based / Threshold Classifier**: User dapat mengatur rentang nilai tiap sensor MQ untuk menentukan label kelas (contoh: `Normal`, `Warning`, `Bahaya` atau label kustom seperti `Segar`, `Fermentasi`, `Busuk`).
     - **Mode B — Client-Side KNN (K-Nearest Neighbors)**: User dapat mengunggah CSV *training* (yang sudah punya kolom `label`) atau memakai preset *training data*, lalu mengklasifikasikan CSV *testing* berdasarkan jarak Euclidean antar nilai sensor MQ.
   - Tombol **Run Classification**.

3. **Classification Results & Visualization**:
   - **Summary Cards**: Total data diproses, jumlah masing-masing kelas, dan persentasenya.
   - **Distribution Chart**: Bar Chart / Donut Chart yang menampilkan proporsi setiap hasil kelas.
   - **Annotated Sensor Chart**: Grafik garis/scatter dari data CSV di mana titik/area diwarnai sesuai label hasil klasifikasinya.
   - **Classified Data Table**: Tabel penuh dengan kolom tambahan `Predicted_Class` (dan `Confidence` jika pakai KNN), dilengkapi filter berdasarkan kelas dan pencarian.
   - Tombol **Export Classified CSV** untuk mengunduh file CSV baru yang sudah memiliki kolom label hasil klasifikasi.

---

## 5. Non-Functional Requirements
- **Performance**: Pembaruan grafik *real-time* harus tetap lancar (60 FPS, tanpa memory leak) dengan membatasi buffer rendering grafik (sliding window) sambil tetap menyimpan array rekaman secara terpisah.
- **Browser Compatibility**: Berikan pesan peringatan informatif jika pengguna membuka fitur Web Serial API di browser yang belum mendukung (misal Firefox/Safari), dan sarankan menggunakan Chrome/Edge atau mengaktifkan Simulator Mode.
- **Error Handling**: Tangani pemutusan kabel USB secara tiba-tiba (*device disconnected*), format JSON/CSV korup dari serial (skip baris rusak tanpa membuat app crash), dan format file non-CSV di Page 2.
- **Code Structure**: Pisahkan logika secara bersih ke dalam folder `components/`, `hooks/` (misal `useWebSerial.ts`, `useSensorSimulator.ts`), dan `utils/` (misal `csvParser.ts`, `classifier.ts`).

---

## 6. Acceptance Criteria
- [ ] User dapat mengaktifkan **Simulator Mode** di Page 1 dan melihat grafik sensor MQ bergerak naik-turun secara *real-time* beserta kartu statistiknya.
- [ ] User dapat menghubungkan board Arduino/ESP32 melalui tombol **Connect Device** (Web Serial API) dan melihat data masuk di grafik dan raw console.
- [ ] User dapat merekam data di Page 1 dan mengekspornya menjadi file `.csv` yang valid.
- [ ] User dapat mengunggah file `.csv` di Page 2, melihat preview tabel, menjalankan klasifikasi (Rule-Based atau KNN), dan melihat grafik distribusi serta tabel hasil klasifikasi.
- [ ] User dapat mengunduh hasil klasifikasi sebagai file `.csv` baru.