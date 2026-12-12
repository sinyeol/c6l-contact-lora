// 자체 PCB rev A 첫 전원 시험 펌웨어 (ESP32-C6-MINI-1 + E22-900M22S + 1.54" SSD1309).
// 화면·시리얼에 전압·버튼·접점·무선 상태를 보여 준다. SW2 = 시험 송신 1회, SW4 2초 = 끄기(뗀 뒤 KILL).
// 핀은 pcb/gen/circuit.py 와 같다. 빌드: arduino-cli compile --fqbn esp32:esp32:esp32c6:CDCOnBoot=cdc .
#include <Arduino.h>
#include <SPI.h>
#include <RadioLib.h>
#include <U8g2lib.h>

enum : uint8_t {
  PIN_VBUS_ADC = 0, PIN_PWR_RD = 1, PIN_BAT_ADC = 2, PIN_LORA_NRST = 3, PIN_IN1 = 4, PIN_IN2 = 5, PIN_OLED_CS = 6,
  PIN_LORA_DIO1 = 7, PIN_BTN3 = 8, PIN_BTN1 = 9, PIN_KILL = 14, PIN_OLED_RES = 15, PIN_LORA_RXEN = 16, PIN_BTN2 = 17,
  PIN_OLED_DC = 18, PIN_LORA_BUSY = 19, PIN_SCK = 20, PIN_MOSI = 21, PIN_MISO = 22, PIN_LORA_NSS = 23,
};
constexpr uint32_t FREQ_HZ = 922100000;   // 본 펌웨어와 같은 채널
constexpr int8_t TX_DBM = 10;             // 국내 EIRP 상한 안(안테나 1 dBi). 안테나를 꽂고 송신한다

SX1262 radio = new Module(PIN_LORA_NSS, PIN_LORA_DIO1, PIN_LORA_NRST, PIN_LORA_BUSY);
U8G2_SSD1309_128X64_NONAME0_F_4W_HW_SPI oled(U8G2_R0, PIN_OLED_CS, PIN_OLED_DC, PIN_OLED_RES);
int radioErr = -999, txErr = 0;
uint32_t txCount = 0, pwrDownAt = 0;
bool killArmed = false, lastBtn2 = false;

static bool pressed(uint8_t pin) { return digitalRead(pin) == LOW; }

void setup() {
  pinMode(PIN_KILL, OUTPUT);
  digitalWrite(PIN_KILL, LOW);            // 래치는 하드웨어가 잡고 있다. HIGH 로 올리면 꺼진다
  for (uint8_t p : { PIN_PWR_RD, PIN_BTN1, PIN_BTN2, PIN_BTN3, PIN_IN1, PIN_IN2 }) pinMode(p, INPUT_PULLUP);
  Serial.begin(115200);                   // USB CDC. IO16(TXD0)은 RXEN 이라 UART0 을 쓰지 않는다
  SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI);
  oled.begin();

  ConfigLoRa_t cfg;
  cfg.frequency = FREQ_HZ;
  cfg.bandwidth = 125000;
  cfg.spreadingFactor = 7;
  cfg.codingRate = 5;
  cfg.power = TX_DBM;
  radio.tcxoVoltage = Voltage1V8;         // E22-900M22S: TCXO 는 DIO3 1.8 V
  radio.setRfSwitchPins(PIN_LORA_RXEN, RADIOLIB_NC);   // TXEN 은 모듈의 DIO2 가 직접 민다
  radioErr = radio.begin(cfg);
  if (radioErr == RADIOLIB_ERR_NONE) radioErr = radio.setDio2AsRfSwitch(true);
  if (radioErr == RADIOLIB_ERR_NONE) radio.startReceive();
}

void loop() {
  int vbat = analogReadMilliVolts(PIN_BAT_ADC) * 2;    // VSW 의 1/2 (USB 를 꽂으면 약 4.7 V 가 보인다)
  int vbus = analogReadMilliVolts(PIN_VBUS_ADC) * 2;   // VBUS 의 1/2
  bool b1 = pressed(PIN_BTN1), b2 = pressed(PIN_BTN2), b3 = pressed(PIN_BTN3), b4 = pressed(PIN_PWR_RD);
  bool in1 = pressed(PIN_IN1), in2 = pressed(PIN_IN2);

  if (b2 && !lastBtn2 && radioErr == RADIOLIB_ERR_NONE) {   // SW2: 시험 패킷 1개
    uint8_t pkt[] = { 'C', '6', 'L', 'T', uint8_t(txCount) };
    txErr = radio.transmit(pkt, sizeof pkt);
    txCount++;
    radio.startReceive();
  }
  lastBtn2 = b2;

  // SW4 를 2초 누르면 끄기 예약, 버튼을 뗀 뒤에 KILL (누른 채 끄면 버튼이 다시 켠다)
  if (b4 && !pwrDownAt) pwrDownAt = millis();
  if (!b4 && !killArmed) pwrDownAt = 0;
  if (b4 && pwrDownAt && millis() - pwrDownAt > 2000) killArmed = true;
  if (killArmed && !b4) {
    oled.clearBuffer();
    oled.sendBuffer();
    digitalWrite(PIN_KILL, HIGH);
    delay(3000);                          // 여기까지 오면 끄기 실패
    digitalWrite(PIN_KILL, LOW);
    killArmed = false;
    pwrDownAt = 0;
  }

  char l[4][28];
  snprintf(l[0], sizeof l[0], "VSW %d.%02dV USB %d.%dV", vbat / 1000, vbat % 1000 / 10, vbus / 1000, vbus % 1000 / 100);
  snprintf(l[1], sizeof l[1], "SW %c%c%c%c  IN %c%c", b1 ? '1' : '-', b2 ? '2' : '-', b3 ? '3' : '-', b4 ? '4' : '-', in1 ? '1' : '-', in2 ? '2' : '-');
  snprintf(l[2], sizeof l[2], "LoRa %d tx%lu e%d", radioErr, (unsigned long)txCount, txErr);
  snprintf(l[3], sizeof l[3], killArmed ? "release SW4 = OFF" : "SW2=TX  SW4 2s=OFF");
  oled.clearBuffer();
  oled.setFont(u8g2_font_6x12_tr);
  oled.drawFrame(0, 0, 128, 64);          // 화면 방향·테두리 잘림 확인
  for (int i = 0; i < 4; i++) oled.drawStr(4, 13 + 14 * i, l[i]);
  oled.sendBuffer();
  static uint32_t lastLog;
  if (millis() - lastLog > 1000) {
    lastLog = millis();
    Serial.printf("%s | %s | %s\n", l[0], l[1], l[2]);
  }
  delay(50);
}
