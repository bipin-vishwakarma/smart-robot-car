# ESP32 Smart Robot Car — Complete iOS App & Connection Guide

This guide covers everything you need to flash the ESP32 firmware, connect your iPhone to the car over Wi-Fi, and drive the car using either the **Native SwiftUI iOS App** or the **iOS Web PWA App**.

---

## Table of Contents
1. [System Architecture](#1-system-architecture)
2. [Flashing the ESP32 Firmware](#2-flashing-the-esp32-firmware)
3. [Wi-Fi Network Modes (AP vs Home Wi-Fi)](#3-wi-fi-network-modes)
4. [Connecting iPhone to ESP32 (Crucial iOS Settings)](#4-connecting-iphone-to-esp32)
5. [Running the iOS App](#5-running-the-ios-app)
   - [Option A: Native SwiftUI iOS App (via Xcode)](#option-a-native-swiftui-ios-app)
   - [Option B: Instant iOS PWA (Add to Home Screen)](#option-b-instant-ios-pwa-zero-install)
6. [Hardware Wiring Checklists](#6-hardware-wiring-checklists)
7. [Testing and Safety Checklist](#7-testing-and-safety-checklist)
8. [Troubleshooting Guide](#8-troubleshooting-guide)

---

## 1. System Architecture

The robot car uses an asynchronous HTTP REST API running on the ESP32. Communication happens over standard local Wi-Fi:

```
┌─────────────────────────────────┐                    ┌─────────────────────────┐
│           iPhone App            │                    │      ESP32-WROOM-32     │
│   (SwiftUI Native or PWA)       │                    │                         │
│                                 │                    │                         │
│  • Continuous Drive Loop (150ms)│ ──GET /drive?dir=..─>│  • Motor PWM Driver   │
│  • Telemetry Polling (1000ms)   │ ──GET /status───────>│  • Voltage ADC Sensor │
│  • Emergency Stop Action        │ ──GET /stop─────────>│  • 600ms Watchdog Hault│
└─────────────────────────────────┘                    └─────────────────────────┘
```

* **Drive watchdog:** The ESP32 firmware includes a 600ms watchdog. If your phone drops connection or you release a drive button, the car stops immediately.
* **CORS enabled:** The ESP32 sends `Access-Control-Allow-Origin: *` to prevent browser and network security blocks.

---

## 2. Flashing the ESP32 Firmware

### A. Arduino IDE Setup
1. Open **Arduino IDE** (v2.x recommended).
2. Go to **File → Preferences**, and add the Espressif board manager URL to **Additional boards manager URLs**:
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
3. Open **Tools → Board → Boards Manager**, search for **`esp32`** by Espressif Systems, and click **Install**.
4. In **Tools → Board → esp32**, select **`ESP32 Dev Module`**.
5. Select the correct **COM Port** under **Tools → Port**.

### B. Required Arduino Libraries
Open **Sketch → Include Library → Manage Libraries...** and install:
1. **`ArduinoJson`** (by Benoit Blanchon) — *Version 6.x*.
2. **`ESPAsyncWebServer`** (by me-no-dev / lacamera).
3. **`AsyncTCP`** (by me-no-dev / dvarrel).
4. *(If using Servo/L298N variant)*: **`ESP32Servo`** (by Kevin Harrington).

### C. Choosing Your Firmware File
The project contains two optimized firmware files in `firmware/esp32/`:

| Setup | File | Steering Type |
|---|---|---|
| **TB6612FNG Driver** | `firmware/esp32/SmartRobotCar_TB6612.ino` | Differential skid-steer (no servo) |
| **L298N Driver** | `firmware/esp32/SmartRobotCar.ino` | Front servo steering + rear drive |

1. Open the `.ino` file in Arduino IDE.
2. Verify Wi-Fi AP settings at top of sketch:
   ```cpp
   const char* ssid = "SmartRobotAP";
   const char* password = "password123";
   ```
3. Click the **Upload (→)** button.
4. If the upload hangs on `Connecting........_____.....`, press and hold the **BOOT** button on the ESP32 until the flashing progress percentage begins.

---

## 3. Wi-Fi Network Modes

### Mode 1: Access Point Mode (Default, Recommended for Outdoors)
The ESP32 broadcasts its own Wi-Fi network:
* **SSID:** `SmartRobotAP`
* **Password:** `password123`
* **Default IP Address:** `192.168.4.1`

No router needed! Perfect for driving anywhere.

### Mode 2: Station Mode (Connected to your Home Wi-Fi Router)
If you prefer both your iPhone and ESP32 to connect through your home Wi-Fi:
Replace `WiFi.softAP(ssid, password);` in `setup()` with:
```cpp
WiFi.mode(WIFI_STA);
WiFi.begin("YourHomeWiFiSSID", "YourHomeWiFiPassword");
while (WiFi.status() != WL_CONNECTED) {
  delay(500);
  Serial.print(".");
}
Serial.print("Car connected! IP: ");
Serial.println(WiFi.localIP());
```
Look at the Arduino Serial Monitor (115200 baud) to find the assigned IP (e.g., `192.168.1.42`), and enter that into the app.

---

## 4. Connecting iPhone to ESP32

When using **Mode 1 (Access Point mode)**, iPhones require one specific configuration:

### The Critical "No Internet" iOS Setting
When your iPhone connects to `SmartRobotAP`, iOS detects there is no active internet connection and may automatically divert HTTP requests to 4G/5G Cellular Data! This will prevent the app from reaching `http://192.168.4.1`.

**To prevent this:**
1. On iPhone, go to **Settings → Wi-Fi**.
2. Select **SmartRobotAP** and enter password **`password123`**.
3. Once connected, tap the blue **ⓘ** (info) button next to `SmartRobotAP`.
4. Turn **OFF** "Private Wi-Fi Address" (optional, improves connection stability).
5. When iOS shows a banner saying *"This network has no internet access"*, tap it and select **"Keep Trying Wi-Fi"** or **"Use Without Internet"**.
6. *(Tip)* Temporarily turn off **Cellular Data** in Control Center while driving on the direct AP network.

---

## 5. Running the iOS App

You have two ways to run the controller on your iPhone:

### Option A: Native SwiftUI iOS App (via Xcode)
A full native iOS app is provided in `ios/SmartRobotCar/`:
* Written in modern Swift & SwiftUI.
* Native haptic feedback engine (tactile vibration on button hold/release and emergency stop).
* Auto-reconnecting background state machine.

#### How to build with Xcode:
1. Copy the `ios/` folder to your Mac (or open the repo on macOS).
2. Open **Xcode** and select **File → Open...** → select `ios/Package.swift` (or create a new iOS App project and drag the files in).
3. Connect your iPhone via USB.
4. In Xcode, set your **Signing Team** under Target Settings (your free personal Apple ID works).
5. Click **Run (▶)**.
6. The app will install onto your iPhone!

---

### Option B: Instant iOS PWA (Zero-Install, Works Immediately!)
If you don't have a Mac or Xcode, the Next.js web application is already configured as an **iOS Progressive Web App**:

1. Run the web server on your computer (on the same Wi-Fi as your phone):
   ```bash
   pnpm dev
   ```
2. Find your computer's local network IP (e.g. `192.168.0.199`).
3. On your iPhone, open **Safari** and go to:
   ```
   http://192.168.0.199:3001
   ```
4. Tap the **Share** button (box with upward arrow) at the bottom of Safari.
5. Scroll down and tap **"Add to Home Screen"**.
6. Tap **Add**.
7. An app icon called **"Robot Car"** appears on your iPhone home screen!
8. Tap it to launch: it opens in full-screen standalone mode with no URL bars or navigation buttons, looking and feeling like a native iOS app.

---

## 6. Hardware Wiring Checklists

### A. TB6612FNG Wiring (Differential Steering)

| TB6612 Pin | Connects to | Purpose |
|---|---|---|
| **VM** | Battery (+) 7.4V–12V | Motor power supply |
| **VCC** | ESP32 3.3V | Logic power supply |
| **GND** | ESP32 GND & Battery (-) | **Common ground (Essential!)** |
| **STBY** | ESP32 3.3V | **Pull HIGH to enable driver** |
| **PWMA** | ESP32 GPIO 14 | Left motor speed (PWM) |
| **AIN1** | ESP32 GPIO 12 | Left motor direction A |
| **AIN2** | ESP32 GPIO 13 | Left motor direction B |
| **PWMB** | ESP32 GPIO 27 | Right motor speed (PWM) |
| **BIN1** | ESP32 GPIO 33 | Right motor direction A |
| **BIN2** | ESP32 GPIO 32 | Right motor direction B |
| **AO1 / AO2** | Left DC Motor | Motor terminals |
| **BO1 / BO2** | Right DC Motor | Motor terminals |

---

### B. L298N Wiring (Front Servo + Rear Motor)

| L298N / Servo | Connects to | Purpose |
|---|---|---|
| **12V IN** | Battery (+) 7.4V–12V | Motor power |
| **5V OUT** | Servo V+ (Red wire) | 5V regulator output for servo |
| **GND** | Common GND (ESP32 + Battery + Servo) | Ground |
| **ENA** | ESP32 GPIO 14 | Left motor speed |
| **IN1 / IN2** | ESP32 GPIO 12 / 13 | Left motor direction |
| **IN3 / IN4** | ESP32 GPIO 33 / 32 | Right motor direction |
| **ENB** | ESP32 GPIO 27 | Right motor speed |
| **Servo Signal** | ESP32 GPIO 25 | Servo PWM control |

---

## 7. Testing and Safety Checklist

1. **Bench Test First:** Prop the car up on a stand so all 4 wheels are off the ground before powering on.
2. **Turn on ESP32:** Check serial monitor for `AP IP address: 192.168.4.1`.
3. **Connect iPhone:** Connect to `SmartRobotAP`.
4. **Open the App:** Tap **Connect to ESP32**. The status tile should switch to **Online** with green beacon and latency reading.
5. **Test Forward/Reverse:** Press and hold **Forward**. Motors should spin forward. When released, motors must stop within 150ms.
6. **Test Emergency Stop:** While driving, tap the large red **Emergency Stop** button. Motors must cut out immediately and the car must latch into stopped state until **Reset** is pressed.

---

## 8. Troubleshooting Guide

### Q1: The app says "Connection failed" or "Offline"
* Verify your iPhone is connected to `SmartRobotAP`.
* Turn off **Cellular Data** on your iPhone temporarily.
* In Safari, test opening `http://192.168.4.1/status`. If this loads JSON telemetry, the ESP32 is working and the issue is an iOS routing/data setting.

### Q2: ESP32 restarts whenever motors start turning (Brownout)
* **Cause:** DC motors draw high inrush current, causing the battery voltage to dip below 3.0V, triggering the ESP32 brownout detector.
* **Fix:** Power the ESP32 from a separate USB battery bank or use a step-down buck converter with a large smoothing capacitor (e.g. 470µF – 1000µF) across the ESP32 5V and GND pins.

### Q3: Motors do not turn even though app says "Online" and shows speed
* If using **TB6612FNG**: Check the **`STBY`** pin! If STBY is floating or LOW, the chip is in standby and motors will not move. Connect STBY directly to **3.3V**.
* Verify motor supply voltage: Check that `VM` has at least 7.4V from your battery pack.

### Q4: Car turns opposite to steering direction
* Swap the motor output wires (`AO1` ↔ `AO2` or `BO1` ↔ `BO2`) on the motor driver terminal block.
