// Smart Robot Car – ESP32-WROOM-32 firmware using TB6612FNG driver
// No servo; steering is achieved by differential motor speed.
// Uses built-in ESP32 WebServer.h (compatible with ESP32 Arduino core 2.x / 3.x / 4.x).

#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>

// ==== Wi-Fi AP configuration ====
const char* ssid = "SmartRobotAP";      // change as needed
const char* password = "password123";   // change as needed

// ==== TB6612FNG pinout ====
// Left motor (A)
const int AIN1 = 12;   // direction pin
const int AIN2 = 13;   // direction pin
const int PWMA = 14;   // PWM (speed) pin
// Right motor (B)
const int BIN1 = 33;   // direction pin
const int BIN2 = 32;   // direction pin
const int PWMB = 27;   // PWM (speed) pin

// STBY pin: If connected to an ESP32 GPIO, specify here (e.g. 26).
// If STBY is hardwired directly to 3.3V, leave as -1.
const int STBY_PIN = -1;

// Optional battery ADC (voltage divider on GPIO 34)
// Uncomment #define HAVE_BATTERY ONLY if a voltage divider is wired to GPIO 34.
// #define HAVE_BATTERY
#ifdef HAVE_BATTERY
const int BATTERY_PIN = 34; // Voltage divider to ADC1_CH6
#endif

// ==== Runtime state ====
enum ControlMode { MODE_APP, MODE_GESTURE };
enum Direction { FORWARD, REVERSE, STOP };
ControlMode currentMode = MODE_APP;
Direction currentDir = STOP;
int currentSpeed = 0;        // 0-100 %
int currentSteering = 0;     // -30 (full left) ... +30 (full right)
String currentGesture = "";
bool estop = false;
unsigned long lastDriveMs = 0; // timestamp of last command
String serialLineBuffer = "";

WebServer server(80);

// ==== Helper functions ====
float readBatteryVoltage() {
#ifdef HAVE_BATTERY
  int raw = analogRead(BATTERY_PIN);
  // Assumes a voltage divider converting 0-12V down to 0-3.3V
  float voltage = (raw / 4095.0f) * 3.3f * (12.0f / 3.3f);
  return voltage;
#else
  return -1.0f;
#endif
}

int readBatteryPercent(float voltage) {
#ifdef HAVE_BATTERY
  if (voltage < 0) return 0;
  // Estimate for 2S Li-ion/LiPo (6.4V empty, 8.4V full)
  int pct = (int)(((voltage - 6.4f) / (8.4f - 6.4f)) * 100.0f);
  return constrain(pct, 0, 100);
#else
  return 0;
#endif
}

void setMotorSpeed(int leftPct, int rightPct, Direction dir) {
  leftPct = constrain(leftPct, 0, 100);
  rightPct = constrain(rightPct, 0, 100);
  int leftPwm = map(leftPct, 0, 100, 0, 255);
  int rightPwm = map(rightPct, 0, 100, 0, 255);

  bool forward = (dir == FORWARD);
  bool reverse = (dir == REVERSE);

  // Left motor direction
  digitalWrite(AIN1, forward);
  digitalWrite(AIN2, reverse);
  // Right motor direction
  digitalWrite(BIN1, forward);
  digitalWrite(BIN2, reverse);

  analogWrite(PWMA, leftPwm);
  analogWrite(PWMB, rightPwm);
}

void stopMotors() {
  digitalWrite(AIN1, LOW);
  digitalWrite(AIN2, LOW);
  digitalWrite(BIN1, LOW);
  digitalWrite(BIN2, LOW);
  analogWrite(PWMA, 0);
  analogWrite(PWMB, 0);
}

// Convert a steering angle (-30..+30) into left/right speed offsets
void applySteeringAndSpeed(int speedPct, int steeringDeg) {
  int left = speedPct;
  int right = speedPct;
  if (steeringDeg < 0) {
    // turn left - reduce left motor speed proportionally
    left = map(steeringDeg, -30, 0, 0, speedPct);
  } else if (steeringDeg > 0) {
    // turn right - reduce right motor speed proportionally
    right = map(steeringDeg, 0, 30, speedPct, 0);
  }
  setMotorSpeed(left, right, currentDir);
}

void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "*");
  server.sendHeader("Access-Control-Allow-Private-Network", "true");
}

void handleOptions() {
  sendCorsHeaders();
  server.send(200);
}

void applyDriveCommand(const String& dirStr, int speed, int steer, const String& gestureStr = "", const String& sourceStr = "") {
  if (estop) return; // ignore while emergency stopped
  if (sourceStr == "app" && currentMode != MODE_APP) return;
  if (sourceStr == "gesture" && currentMode != MODE_GESTURE) return;

  Direction nextDir = STOP;
  if (dirStr == "forward") nextDir = FORWARD;
  else if (dirStr == "reverse") nextDir = REVERSE;

  // Brief dead-time when reversing polarity directly
  if ((currentDir == FORWARD && nextDir == REVERSE) || (currentDir == REVERSE && nextDir == FORWARD)) {
    stopMotors();
    delay(20);
  }

  currentDir = nextDir;
  currentSpeed = constrain(speed, 0, 100);
  currentSteering = constrain(steer, -30, 30);
  if (gestureStr.length() > 0) {
    currentGesture = gestureStr;
  }
  if (currentDir == STOP) {
    stopMotors();
  } else {
    applySteeringAndSpeed(currentSpeed, currentSteering);
  }
  lastDriveMs = millis();
}

String buildStatusJson() {
  JsonDocument doc;
  doc["mode"] = (currentMode == MODE_APP) ? "app" : "gesture";
  doc["direction"] = (currentDir == FORWARD) ? "forward" : (currentDir == REVERSE) ? "reverse" : "stop";
  doc["speed"] = currentSpeed;
  doc["steering"] = currentSteering;
  doc["estop"] = estop;
  if (currentMode == MODE_GESTURE && currentGesture.length() > 0) {
    doc["gesture"] = currentGesture;
  }
#ifdef HAVE_BATTERY
  float v = readBatteryVoltage();
  doc["batteryVoltage"] = v;
  doc["batteryPercent"] = readBatteryPercent(v);
#endif
  doc["rssi"] = WiFi.RSSI();
  doc["uptimeMs"] = millis();
  String resp;
  serializeJson(doc, resp);
  return resp;
}

void applyModeChange(const String& val) {
  stopMotors();
  currentDir = STOP;
  currentSpeed = 0;
  currentSteering = 0;
  currentGesture = "";
  currentMode = (val == "gesture") ? MODE_GESTURE : MODE_APP;
}

void triggerEmergencyStop() {
  estop = true;
  stopMotors();
  currentDir = STOP;
  currentSpeed = 0;
  currentSteering = 0;
  currentGesture = "";
}

// ==== HTTP Handlers ====
void handleStatus() {
  sendCorsHeaders();
  server.send(200, "application/json", buildStatusJson());
}

void handleDriveRequest() {
  sendCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(200);
    return;
  }

  if (server.hasArg("dir")) {
    String dir = server.arg("dir");
    int speed = server.hasArg("speed") ? server.arg("speed").toInt() : 0;
    int steer = server.hasArg("steer") ? server.arg("steer").toInt() : 0;
    String gesture = server.hasArg("gesture") ? server.arg("gesture") : "";
    String source = server.hasArg("source") ? server.arg("source") : "";
    applyDriveCommand(dir, speed, steer, gesture, source);
    server.send(200, "application/json", "{\"ok\":true}");
    return;
  }

  if (server.hasArg("plain")) {
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, server.arg("plain"));
    if (err) {
      server.send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
      return;
    }
    String dir = doc["direction"].as<String>();
    int speed = doc["speed"].as<int>();
    int steer = doc["steering"].as<int>();
    String gesture = doc["gesture"].is<const char*>() ? doc["gesture"].as<String>() : "";
    String source = doc["source"].is<const char*>() ? doc["source"].as<String>() : "";
    applyDriveCommand(dir, speed, steer, gesture, source);
    server.send(200, "application/json", "{\"ok\":true}");
    return;
  }

  server.send(400, "application/json", "{\"error\":\"Missing drive params (dir, speed, steer)\"}");
}

void handleModeRequest() {
  sendCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(200);
    return;
  }

  String val = server.hasArg("value") ? server.arg("value") : "";
  if (val.length() == 0 && server.hasArg("plain")) {
    JsonDocument doc;
    if (!deserializeJson(doc, server.arg("plain")) && doc["value"].is<const char*>()) {
      val = doc["value"].as<String>();
    }
  }
  if (val.length() == 0) {
    server.send(400, "application/json", "{\"error\":\"Missing value\"}");
    return;
  }

  applyModeChange(val);
  server.send(200, "application/json", "{\"mode\":\"" + val + "\"}");
}

void handleStopRequest() {
  sendCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(200);
    return;
  }
  triggerEmergencyStop();
  server.send(200, "application/json", "{\"estop\":true}");
}

void handleResetRequest() {
  sendCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(200);
    return;
  }
  estop = false;
  server.send(200, "application/json", "{\"estop\":false}");
}

void handleNotFound() {
  sendCorsHeaders();
  if (server.method() == HTTP_OPTIONS) {
    server.send(200);
  } else {
    server.send(404, "application/json", "{\"error\":\"Not found\"}");
  }
}

void processSerialLine(String line) {
  line.trim();
  if (line.length() == 0) return;

  if (line.startsWith("{")) {
    JsonDocument doc;
    if (deserializeJson(doc, line)) {
      Serial.println("{\"error\":\"Invalid JSON\"}");
      return;
    }
    String cmd = doc["cmd"] | "";
    if (cmd == "status") {
      Serial.println(buildStatusJson());
    } else if (cmd == "drive") {
      String dir = doc["dir"] | (doc["direction"] | "stop");
      int speed = doc["speed"] | 0;
      int steer = doc["steer"] | (doc["steering"] | 0);
      String gesture = doc["gesture"].is<const char*>() ? doc["gesture"].as<String>() : "";
      String source = doc["source"].is<const char*>() ? doc["source"].as<String>() : "";
      applyDriveCommand(dir, speed, steer, gesture, source);
      Serial.println("{\"ok\":true}");
    } else if (cmd == "stop") {
      triggerEmergencyStop();
      Serial.println("{\"estop\":true}");
    } else if (cmd == "reset") {
      estop = false;
      Serial.println("{\"estop\":false}");
    } else if (cmd == "mode") {
      String val = doc["value"] | "app";
      applyModeChange(val);
      Serial.println("{\"mode\":\"" + val + "\"}");
    } else {
      Serial.println("{\"error\":\"Unknown cmd\"}");
    }
    return;
  }

  String upper = line;
  upper.toUpperCase();
  if (upper == "STATUS") {
    Serial.println(buildStatusJson());
  } else if (upper == "STOP") {
    triggerEmergencyStop();
    Serial.println("{\"estop\":true}");
  } else if (upper == "RESET") {
    estop = false;
    Serial.println("{\"estop\":false}");
  } else if (upper.startsWith("MODE ")) {
    String val = line.substring(5);
    val.trim();
    applyModeChange(val);
    Serial.println("{\"mode\":\"" + val + "\"}");
  } else if (upper.startsWith("DRIVE ")) {
    int sp1 = line.indexOf(' ', 6);
    int sp2 = (sp1 > 0) ? line.indexOf(' ', sp1 + 1) : -1;
    String dir = (sp1 > 0) ? line.substring(6, sp1) : line.substring(6);
    int speed = (sp1 > 0) ? line.substring(sp1 + 1, sp2 > 0 ? sp2 : line.length()).toInt() : 0;
    int steer = (sp2 > 0) ? line.substring(sp2 + 1).toInt() : 0;
    applyDriveCommand(dir, speed, steer);
    Serial.println("{\"ok\":true}");
  } else {
    Serial.println("{\"error\":\"Unknown serial command\"}");
  }
}

void handleSerialCommands() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (serialLineBuffer.length() > 0) {
        processSerialLine(serialLineBuffer);
        serialLineBuffer = "";
      }
    } else if (serialLineBuffer.length() < 256) {
      serialLineBuffer += c;
    }
  }
}

void setup() {
  Serial.begin(115200);

  if (STBY_PIN >= 0) {
    pinMode(STBY_PIN, OUTPUT);
    digitalWrite(STBY_PIN, HIGH);
  }

  pinMode(AIN1, OUTPUT); pinMode(AIN2, OUTPUT); pinMode(PWMA, OUTPUT);
  pinMode(BIN1, OUTPUT); pinMode(BIN2, OUTPUT); pinMode(PWMB, OUTPUT);
  stopMotors();

  WiFi.mode(WIFI_AP);
  WiFi.softAP(ssid, password);
  Serial.print("AP IP address: ");
  Serial.println(WiFi.softAPIP());

  server.on("/status", HTTP_GET, handleStatus);
  server.on("/status", HTTP_OPTIONS, handleOptions);
  server.on("/drive", HTTP_ANY, handleDriveRequest);
  server.on("/drive/json", HTTP_ANY, handleDriveRequest);
  server.on("/command", HTTP_ANY, handleDriveRequest);
  server.on("/mode", HTTP_ANY, handleModeRequest);
  server.on("/stop", HTTP_ANY, handleStopRequest);
  server.on("/reset", HTTP_ANY, handleResetRequest);
  server.onNotFound(handleNotFound);

  server.begin();
  Serial.println("HTTP server started");
  Serial.println("USB serial control ready");
}

void loop() {
  server.handleClient();
  handleSerialCommands();

  // Watchdog: stop motors if no drive command for >600 ms while not in estop
  if (!estop && currentDir != STOP && (millis() - lastDriveMs) > 600) {
    stopMotors();
    currentDir = STOP;
    currentSpeed = 0;
  }
}
