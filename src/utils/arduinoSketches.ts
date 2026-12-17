import { BaudRate } from '../types/sensor';

export function getEsp32WifiChargerSketch(endpointUrl: string): string {
  return `// ESP32-C3 — Mode WiFi CHARGER 5V >= 2A (5 Sensor MQ + Pompa Relay Aktif)
// Cocok saat dicolok ke kepala charger HP 5V 2A/3A (kuat mengangkat pompa + 5 MQ)
// Mapping Verified PCB E-NOSE 6 MQ V1.0:
// S1 -> MQ-135 (ADS1115 0x48 AIN0 via I2C SDA=6, SCL=7)
// S2 -> MQ-3   (GPIO 1) | S3 -> MQ-8 (GPIO 0)
// S5 -> MQ-4   (GPIO 3) | S6 -> MQ-2 (GPIO 4)
// Relay Pompa  -> GPIO 10 (Aktif dikontrol dari tombol Pompa / Auto Fase di web)

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>

const char* WIFI_SSID       = "wdyt";
const char* WIFI_PASSWORD   = "akuwifimu";
const char* SERVER_ENDPOINT = "${endpointUrl}";

const int  PIN_MQ3           = 1;
const int  PIN_MQ8           = 0;
const int  PIN_MQ4           = 3;
const int  PIN_MQ2           = 4;
const int  PIN_RELAY         = 10;
const bool RELAY_ACTIVE_HIGH = true;

const long GMT_OFFSET_SEC  = 7 * 3600;
const int  DAYLIGHT_OFFSET = 0;

int readAds1115(uint8_t ch) {
  uint8_t cfgHigh = 0xC3 | (ch << 4);
  Wire.beginTransmission(0x48);
  Wire.write(0x01);
  Wire.write(cfgHigh);
  Wire.write(0x83);
  Wire.endTransmission();
  delay(12);

  Wire.beginTransmission(0x48);
  Wire.write(0x00);
  Wire.endTransmission();
  Wire.requestFrom((uint8_t)0x48, (uint8_t)2);
  if (Wire.available() < 2) return 0;

  int16_t raw = (Wire.read() << 8) | Wire.read();
  if (raw < 0) raw = 0;
  long scaled = map(raw, 0, 26400, 0, 1023);
  if (scaled >= 1020) return 0;
  return (int)scaled;
}

// Rata-rata 16 sampel agar tetap halus saat pompa DC menyala
int readMqSafe(int pin) {
  long sum = 0;
  for (int i = 0; i < 16; i++) {
    sum += analogRead(pin);
    delay(4);
  }
  int avg = sum / 16;
  if (avg >= 1020) return 0;
  return avg;
}

String getLocalIsoTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo, 100)) return "";
  char buf[25];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S", &timeinfo);
  return String(buf);
}

void setup() {
  Serial.begin(115200);
  Wire.begin(6, 7);
  analogReadResolution(10);
  analogSetAttenuation(ADC_11db);

  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_ACTIVE_HIGH ? LOW : HIGH);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int retry = 0;
  while (WiFi.status() != WL_CONNECTED && retry < 20) {
    delay(500);
    retry++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("WiFi Terhubung! IP: " + WiFi.localIP().toString());
    configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET, "pool.ntp.org", "time.nist.gov");
  }
}

void loop() {
  unsigned long mulaiSiklus = millis();
  int mq2   = readMqSafe(PIN_MQ2);
  int mq3   = readMqSafe(PIN_MQ3);
  int mq4   = readMqSafe(PIN_MQ4);
  int mq8   = readMqSafe(PIN_MQ8);
  int mq135 = readAds1115(0);

  if (mq135 == 0) {
    mq2 = 0; mq3 = 0; mq4 = 0; mq8 = 0;
  }

  String ts = getLocalIsoTimestamp();
  String json = "{\\"timestamp\\":\\"" + ts + "\\"," +
                "\\"mq2\\":" + String(mq2) + "," +
                "\\"mq3\\":" + String(mq3) + "," +
                "\\"mq4\\":" + String(mq4) + "," +
                "\\"mq8\\":" + String(mq8) + "," +
                "\\"mq135\\":" + String(mq135) + "}";

  Serial.println(json);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_ENDPOINT);
    http.addHeader("Content-Type", "application/json");
    int code = http.POST(json);
    if (code == 200) {
      String resp = http.getString();
      bool wantPump = resp.indexOf("\\"pump\\":true") >= 0;
      digitalWrite(PIN_RELAY, (wantPump == RELAY_ACTIVE_HIGH) ? HIGH : LOW);
    }
    http.end();
  }

  // Kirim 1 paket tiap 1 detik: tunggu sisa waktu sejak awal siklus
  while (millis() - mulaiSiklus < 1000) delay(5);
}`;
}

export function getEsp32WifiPowerbankSketch(endpointUrl: string): string {
  return `// ESP32-C3 — Mode WiFi 1 POWERBANK (Hemat Daya & Anti-Trip)
// Khusus pemakaian di luar ruangan hanya dengan 1 Powerbank:
// - Pompa Relay (GPIO 10) dikunci OFF agar PB tidak mati/trip terkena inrush current motor
// - Daya pancar WiFi diturunkan ke 11 dBm agar puncak arus lebih ringan & stabil
// - Tetap membaca 5 sensor MQ (MQ-2, MQ-3, MQ-4, MQ-8, MQ-135) penuh tiap 1 detik

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>

const char* WIFI_SSID       = "wdyt";
const char* WIFI_PASSWORD   = "akuwifimu";
const char* SERVER_ENDPOINT = "${endpointUrl}";

const int  PIN_MQ3           = 1;
const int  PIN_MQ8           = 0;
const int  PIN_MQ4           = 3;
const int  PIN_MQ2           = 4;
const int  PIN_RELAY         = 10;
const bool RELAY_ACTIVE_HIGH = true;

const long GMT_OFFSET_SEC  = 7 * 3600;
const int  DAYLIGHT_OFFSET = 0;

int readAds1115(uint8_t ch) {
  uint8_t cfgHigh = 0xC3 | (ch << 4);
  Wire.beginTransmission(0x48);
  Wire.write(0x01);
  Wire.write(cfgHigh);
  Wire.write(0x83);
  Wire.endTransmission();
  delay(12);

  Wire.beginTransmission(0x48);
  Wire.write(0x00);
  Wire.endTransmission();
  Wire.requestFrom((uint8_t)0x48, (uint8_t)2);
  if (Wire.available() < 2) return 0;

  int16_t raw = (Wire.read() << 8) | Wire.read();
  if (raw < 0) raw = 0;
  long scaled = map(raw, 0, 26400, 0, 1023);
  if (scaled >= 1020) return 0;
  return (int)scaled;
}

int readMqSafe(int pin) {
  long sum = 0;
  for (int i = 0; i < 16; i++) {
    sum += analogRead(pin);
    delay(4);
  }
  int avg = sum / 16;
  if (avg >= 1020) return 0;
  return avg;
}

String getLocalIsoTimestamp() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo, 100)) return "";
  char buf[25];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S", &timeinfo);
  return String(buf);
}

void setup() {
  Serial.begin(115200);
  Wire.begin(6, 7);
  analogReadResolution(10);
  analogSetAttenuation(ADC_11db);

  // Kunci relay pompa OFF terus agar 1 Powerbank tidak pernah trip/mati
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, RELAY_ACTIVE_HIGH ? LOW : HIGH);

  WiFi.mode(WIFI_STA);
  WiFi.setTxPower(WIFI_POWER_11dBm); // Hemat puncak arus WiFi di 1 Powerbank
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int retry = 0;
  while (WiFi.status() != WL_CONNECTED && retry < 20) {
    delay(500);
    retry++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("WiFi (1 PB Mode) Terhubung! IP: " + WiFi.localIP().toString());
    configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET, "pool.ntp.org", "time.nist.gov");
  }
}

void loop() {
  unsigned long mulaiSiklus = millis();
  int mq2   = readMqSafe(PIN_MQ2);
  int mq3   = readMqSafe(PIN_MQ3);
  int mq4   = readMqSafe(PIN_MQ4);
  int mq8   = readMqSafe(PIN_MQ8);
  int mq135 = readAds1115(0);

  if (mq135 == 0) {
    mq2 = 0; mq3 = 0; mq4 = 0; mq8 = 0;
  }

  String ts = getLocalIsoTimestamp();
  String json = "{\\"timestamp\\":\\"" + ts + "\\"," +
                "\\"mq2\\":" + String(mq2) + "," +
                "\\"mq3\\":" + String(mq3) + "," +
                "\\"mq4\\":" + String(mq4) + "," +
                "\\"mq8\\":" + String(mq8) + "," +
                "\\"mq135\\":" + String(mq135) + "}";

  Serial.println(json);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_ENDPOINT);
    http.addHeader("Content-Type", "application/json");
    http.POST(json); // Pompa sengaja tidak dinyalakan pada mode 1 Powerbank
    http.end();
  }

  // Kirim 1 paket tiap 1 detik: tunggu sisa waktu sejak awal siklus
  while (millis() - mulaiSiklus < 1000) delay(5);
}`;
}

export function getEsp32SerialSketch(baudRate: BaudRate): string {
  return `// ESP32-C3 — Mode USB Web Serial (Opsional tanpa WiFi, interval 1 detik)
// Pastikan di Arduino IDE: Tools -> USB CDC On Boot -> Enabled

#include <Wire.h>

const int PIN_MQ3 = 1;
const int PIN_MQ8 = 0;
const int PIN_MQ4 = 3;
const int PIN_MQ2 = 4;

int readAds1115(uint8_t ch) {
  uint8_t cfgHigh = 0xC3 | (ch << 4);
  Wire.beginTransmission(0x48);
  Wire.write(0x01);
  Wire.write(cfgHigh);
  Wire.write(0x83);
  Wire.endTransmission();
  delay(12);
  Wire.beginTransmission(0x48);
  Wire.write(0x00);
  Wire.endTransmission();
  Wire.requestFrom((uint8_t)0x48, (uint8_t)2);
  if (Wire.available() < 2) return 0;
  int16_t raw = (Wire.read() << 8) | Wire.read();
  if (raw < 0) raw = 0;
  long scaled = map(raw, 0, 26400, 0, 1023);
  return scaled >= 1020 ? 0 : (int)scaled;
}

int readMqSafe(int pin) {
  long sum = 0;
  for (int i = 0; i < 16; i++) {
    sum += analogRead(pin);
    delay(4);
  }
  int avg = sum / 16;
  return avg >= 1020 ? 0 : avg;
}

void setup() {
  Serial.begin(${baudRate});
  Wire.begin(6, 7);
  analogReadResolution(10);
  analogSetAttenuation(ADC_11db);
  delay(1000);
}

void loop() {
  unsigned long mulaiSiklus = millis();
  int mq2   = readMqSafe(PIN_MQ2);
  int mq3   = readMqSafe(PIN_MQ3);
  int mq4   = readMqSafe(PIN_MQ4);
  int mq8   = readMqSafe(PIN_MQ8);
  int mq135 = readAds1115(0);

  if (mq135 == 0) {
    mq2 = 0; mq3 = 0; mq4 = 0; mq8 = 0;
  }

  Serial.print("{\\"timestamp\\":\\"\\"");
  Serial.print(",\\"mq2\\":");   Serial.print(mq2);
  Serial.print(",\\"mq3\\":");   Serial.print(mq3);
  Serial.print(",\\"mq4\\":");   Serial.print(mq4);
  Serial.print(",\\"mq8\\":");   Serial.print(mq8);
  Serial.print(",\\"mq135\\":"); Serial.print(mq135);
  Serial.println("}");

  // Kirim 1 paket tiap 1 detik: tunggu sisa waktu sejak awal siklus
  while (millis() - mulaiSiklus < 1000) delay(5);
}`;
}
