// ESP32-C3 SuperMini — E-NOSE 5 MQ + Pompa (WiFi, charger 5V >= 2A)
// v3 (2026-12-10): SEMUA sensor dibaca lewat 2x ADS1115 sesuai PCB (bukan GPIO lagi).
//   Rentang baca ±6,144 V, skala baru: 0–5 V = 0–1023 (lama: 0–3,3 V = 0–1023).
//   Nilai jenuh dikirim 1023 (bukan 0). Format JSON TIDAK berubah.
// v2: I2C tidak bisa macet bila kabel ADS goyang, WiFi sambung ulang sendiri.
// Tools: Board "ESP32C3 Dev Module", USB CDC On Boot "Enabled"
// I2C: SDA 6, SCL 7 | ADS1 0x48, ADS2 0x49 | Relay GPIO10
// Peta soket (S6 & S1 terbukti, S2/S3/S5 dugaan dari urutan PCB):
//   S1 MQ-135 -> 0x48 A0 | S2 MQ-3 -> 0x48 A1 | S3 MQ-8 -> 0x48 A2 | S4 kosong -> 0x48 A3
//   S5 MQ-4  -> 0x49 A0 | S6 MQ-2 -> 0x49 A1 | 0x49 A2/A3 ke header J4 (tidak dipakai)
// Kalau ada sensor tertukar, cukup ubah angka di tabel SENSOR di bawah.

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>

const char* WIFI_SSID       = "wdyt";
const char* WIFI_PASSWORD   = "akuwifimu";
const char* SERVER_ENDPOINT = "http://10.55.114.7:5173/api/sensor";

const int  PIN_RELAY = 10;
const bool RELAY_ACTIVE_HIGH = true;
const uint8_t ADS1 = 0x48, ADS2 = 0x49;

// Urutan: 0 mq2, 1 mq3, 2 mq4, 3 mq8, 4 mq135
struct SensorMap { const char* nama; uint8_t addr; uint8_t ch; };
const SensorMap SENSOR[5] = {
  {"MQ-2",   ADS2, 1},   // S6
  {"MQ-3",   ADS1, 1},   // S2
  {"MQ-4",   ADS2, 0},   // S5
  {"MQ-8",   ADS1, 2},   // S3
  {"MQ-135", ADS1, 3},   // S4
};

// v3.1: ZOOM KHUSUS MQ-3. Titik diam MQ-3 sangat tinggi (~4,4 V), reaksinya hanya ~+0,1 V.
//   Rentang ZOOM_MIN..ZOOM_MAX (mV) dipetakan ke 0–1023 supaya perubahannya terlihat.
//   Angka MQ-3 TIDAK lagi setara 0–5 V seperti sensor lain. Kalau MQ-3 menempel di 0
//   atau 1023 (misalnya setelah burn-in), cukup ubah dua angka ini.
const long MQ3_ZOOM_MIN_MV = 4200;
const long MQ3_ZOOM_MAX_MV = 4700;

const long          GMT_OFFSET_SEC        = 7 * 3600;
const unsigned long KIRIM_TIAP_MS         = 1000;
const unsigned long WIFI_COBA_TIAP_MS     = 10000;
const int           GAGAL_MAKS_POMPA_MATI = 10;  // 10 x 1 dtk = 10 dtk tanpa server -> pompa OFF
const uint16_t      I2C_TIMEOUT_MS        = 20;  // batas tunggu ADS1115, supaya alat tidak hang


int  gagalBeruntun = 0;
bool pompaNyala = false;
bool waktuSinkron = false;
bool wifiTadiTersambung = false;
unsigned long terakhirCobaWifi = 0;
unsigned long terakhirKirim = 0;
unsigned long hitung = 0;

// ---------- Pompa ----------
void setPompa(bool on, const char* alasan) {
  if (on == pompaNyala) return;
  pompaNyala = on;
  digitalWrite(PIN_RELAY, (on == RELAY_ACTIVE_HIGH) ? HIGH : LOW);
  Serial.printf("[POMPA] %s (%s)\n", on ? "NYALA" : "MATI", alasan);
}

// ---------- WiFi ----------
const char* alasanWifi(wl_status_t s) {
  switch (s) {
    case WL_NO_SSID_AVAIL:   return "hotspot tidak ditemukan (mati / 5 GHz / nama salah)";
    case WL_CONNECT_FAILED:  return "gagal tersambung (password salah?)";
    case WL_CONNECTION_LOST: return "sambungan putus";
    case WL_DISCONNECTED:    return "terputus";
    case WL_IDLE_STATUS:     return "sedang mencoba";
    default:                 return "status lain";
  }
}

void saatWifiTersambung() {
  Serial.printf("[WIFI] Terhubung. IP alat: %s, sinyal %d dBm\n",
                WiFi.localIP().toString().c_str(), WiFi.RSSI());
  configTime(GMT_OFFSET_SEC, 0, "pool.ntp.org", "time.nist.gov");
}

void cekWifi() {
  bool tersambung = (WiFi.status() == WL_CONNECTED);
  if (tersambung && !wifiTadiTersambung) saatWifiTersambung();
  if (!tersambung && wifiTadiTersambung) Serial.println("[WIFI] Sambungan hilang");
  wifiTadiTersambung = tersambung;

  if (!tersambung && millis() - terakhirCobaWifi > WIFI_COBA_TIAP_MS) {
    terakhirCobaWifi = millis();
    Serial.printf("[WIFI] Belum tersambung (%s), mencoba lagi...\n", alasanWifi(WiFi.status()));
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}

// ---------- Sensor ----------
bool adsAda(uint8_t addr) {
  Wire.beginTransmission(addr);
  return Wire.endTransmission() == 0;
}

// Baca 1 kanal ADS1115 (AINx vs GND, rentang ±6,144 V), rata-rata 4 bacaan.
// Baca rata-rata 4 bacaan dalam mV. Kembali -1 bila ADS tidak menjawab.
long readAdsMv(uint8_t addr, uint8_t ch) {
  long total = 0;
  for (int k = 0; k < 4; k++) {
    Wire.beginTransmission(addr);
    Wire.write(0x01);                    // register config
    Wire.write(0x81 | ((4 + ch) << 4));  // mulai, AINx vs GND, ±6,144 V, sekali baca
    Wire.write(0x83);                    // 128 sampel/detik
    if (Wire.endTransmission() != 0) return -1;
    delay(12);

    Wire.beginTransmission(addr);
    Wire.write(0x00);                    // register hasil
    if (Wire.endTransmission() != 0) return -1;
    if (Wire.requestFrom(addr, (uint8_t)2) < 2) return -1;

    int16_t raw = (Wire.read() << 8) | Wire.read();
    if (raw < 0) raw = 0;
    total += raw;
  }
  // ±6,144 V: 1 angka = 0,1875 mV
  return (total / 4) * 1875L / 10000L;
}

// Skala biasa: 0–5 V -> 0–1023
int skalaNormal(long mv) {
  long s = mv * 1023L / 5000L;
  return (int)constrain(s, 0L, 1023L);
}

// Skala zoom MQ-3: ZOOM_MIN..ZOOM_MAX mV -> 0–1023
int skalaZoomMq3(long mv) {
  long s = (mv - MQ3_ZOOM_MIN_MV) * 1023L / (MQ3_ZOOM_MAX_MV - MQ3_ZOOM_MIN_MV);
  return (int)constrain(s, 0L, 1023L);
}

// ---------- Waktu ----------
String getLocalIsoTimestamp() {
  struct tm t;
  if (!getLocalTime(&t, 100)) {
    if (hitung % 10 == 1) Serial.println("[WAKTU] Jam belum sinkron, timestamp dikirim kosong");
    return "";
  }
  if (!waktuSinkron) { waktuSinkron = true; Serial.println("[WAKTU] Jam tersinkron"); }
  char buf[25];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S", &t);
  return String(buf);
}

// ---------- Kirim ke dashboard ----------
void kirim(const String& json) {
  if (WiFi.status() != WL_CONNECTED) {
    gagalBeruntun++;
    Serial.println("[HTTP] Lewati kirim: WiFi belum tersambung");
  } else {
    HTTPClient http;
    http.setConnectTimeout(3000);
    http.setTimeout(3000);
    if (!http.begin(SERVER_ENDPOINT)) {
      gagalBeruntun++;
      Serial.println("[HTTP] SERVER_ENDPOINT tidak valid, cek alamatnya");
    } else {
      http.addHeader("Content-Type", "application/json");
      int code = http.POST(json);
      if (code == 200) {
        String resp = http.getString();
        if (gagalBeruntun > 0) Serial.println("[HTTP] Server terjangkau lagi");
        gagalBeruntun = 0;
        setPompa(resp.indexOf("\"pump\":true") >= 0, "perintah dashboard");
      } else if (code > 0) {
        gagalBeruntun++;
        Serial.printf("[HTTP] Server menjawab %d: %s\n", code, http.getString().c_str());
      } else {
        gagalBeruntun++;
        Serial.printf("[HTTP] Gagal (%d: %s) -> dashboard mati, IP laptop berubah, atau beda WiFi\n",
                      code, http.errorToString(code).c_str());
      }
      http.end();
    }
  }
  if (gagalBeruntun >= GAGAL_MAKS_POMPA_MATI && pompaNyala) {
    setPompa(false, "server tidak terjangkau 10 detik, pengaman");
  }
}

// ---------- Setup & Loop ----------
void setup() {
  Serial.begin(115200);
  unsigned long t0 = millis();
  while (!Serial && millis() - t0 < 2000) delay(10);
  Serial.println("\n=== E-NOSE mulai ===");

  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_ACTIVE_HIGH ? LOW : HIGH);   // pompa mati saat awal

  Wire.begin(6, 7);
  Wire.setClock(100000);           // 100 kHz: lebih tahan kabel panjang/longgar
  Wire.setTimeOut(I2C_TIMEOUT_MS); // kabel goyang -> gagal cepat, bukan hang
  const uint8_t semuaAds[2] = {ADS1, ADS2};
  for (int a = 0; a < 2; a++) {
    if (adsAda(semuaAds[a])) Serial.printf("[ADS] ADS1115 0x%02X ditemukan\n", semuaAds[a]);
    else Serial.printf("[ADS] PERINGATAN: ADS1115 0x%02X tidak ditemukan. Cek daya 5V/GND dan kabel SDA(6)/SCL(7)\n", semuaAds[a]);
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  Serial.printf("[WIFI] Menyambung ke %s ...\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long mulai = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - mulai < 15000) delay(250);
  if (WiFi.status() == WL_CONNECTED) { saatWifiTersambung(); wifiTadiTersambung = true; }
  else Serial.printf("[WIFI] GAGAL: %s. Akan dicoba lagi otomatis\n", alasanWifi(WiFi.status()));
  terakhirCobaWifi = millis();

  Serial.printf("[INFO] Kirim ke %s tiap %lu ms\n", SERVER_ENDPOINT, KIRIM_TIAP_MS);
}

void loop() {
  cekWifi();
  if (millis() - terakhirKirim < KIRIM_TIAP_MS) return;
  terakhirKirim = millis();
  hitung++;

  int nilai[5];
  static bool sensorGagal[5] = {false, false, false, false, false};
  for (int i = 0; i < 5; i++) {
    long mv = readAdsMv(SENSOR[i].addr, SENSOR[i].ch);
    bool gagal = (mv < 0);
    int v = gagal ? -1 : (i == 1 ? skalaZoomMq3(mv) : skalaNormal(mv));   // i 1 = MQ-3
    if (gagal && !sensorGagal[i])
      Serial.printf("[ADS] %s: ADS 0x%02X tidak menjawab, cek daya 5V/GND & kabel SDA/SCL. Dikirim 0\n",
                    SENSOR[i].nama, SENSOR[i].addr);
    if (!gagal && sensorGagal[i])
      Serial.printf("[ADS] %s: ADS 0x%02X menjawab lagi\n", SENSOR[i].nama, SENSOR[i].addr);
    sensorGagal[i] = gagal;
    nilai[i] = gagal ? 0 : v;

    if (!gagal && hitung % 15 == 1) {   // peringatan tiap ~30 detik, tidak membanjiri Serial
      if (i == 1) {
        Serial.printf("[SENSOR] MQ-3 asli %ld mV (zoom %ld-%ld mV)\n", mv, MQ3_ZOOM_MIN_MV, MQ3_ZOOM_MAX_MV);
        if (v <= 0 || v >= 1023) Serial.println("[SENSOR] MQ-3 di luar rentang zoom: ubah MQ3_ZOOM_MIN/MAX_MV");
      } else {
        if (v >= 1023) Serial.printf("[SENSOR] %s jenuh (>= 5 V)\n", SENSOR[i].nama);
        if (v <= 3)    Serial.printf("[SENSOR] %s nyaris 0 V: cek kaki sensor masuk penuh ke soket\n", SENSOR[i].nama);
      }
    }
  }
  int mq2 = nilai[0], mq3 = nilai[1], mq4 = nilai[2], mq8 = nilai[3], mq135 = nilai[4];

  String ts = getLocalIsoTimestamp();
  String json = "{\"timestamp\":\"" + ts + "\"," +
                "\"mq2\":" + String(mq2) + "," +
                "\"mq3\":" + String(mq3) + "," +
                "\"mq4\":" + String(mq4) + "," +
                "\"mq8\":" + String(mq8) + "," +
                "\"mq135\":" + String(mq135) + "}";
  Serial.printf("#%lu %s RSSI %d dBm\n", hitung, json.c_str(), WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0);

  kirim(json);
}
