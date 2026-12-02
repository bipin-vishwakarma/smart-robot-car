// Smart Robot Car – ESP32 Firmware (WROOM-32, L298N + Servo)
// Uses built-in ESP32 WebServer.h (compatible with ESP32 Arduino core 2.x / 3.x / 4.x).

#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>

#if defined(ESP32CAM)
  #error "This sketch is for the motor/steering board, not the camera module."
#endif

// ==== Configuration ==== //
const char* ssid = "SmartRobotAP";          // Change as needed
const char* password = "password123";       // Change as needed

// Motor driver pins (L298N)
const int ENA = 14;   // PWM speed for left motor
const int ENB = 27;   // PWM speed for right motor
const int IN1 = 12;   // Direction pin left motor
const int IN2 = 13;   // Direction pin left motor
const int IN3 = 33;   // Direction pin right motor
const int IN4 = 32;   // Direction pin right motor

// Steering servo pin
const int SERVO_PIN = 25;

// Optional battery ADC (if connected)
// Uncomment #define HAVE_BATTERY ONLY if a voltage divider is wired to GPIO 34.
// #define HAVE_BATTERY
#ifdef HAVE_BATTERY
const int BATTERY_PIN = 34; // Voltage divider to ADC1_CH6
#endif

// ==== Runtime State ==== //
enum ControlMode { MODE_APP, MODE_GESTURE };
enum Direction { FORWARD, REVERSE, STOP };

ControlMode currentMode = MODE_APP;
Direction currentDir = STOP;
int currentSpeed = 0;      // 0-100 (%)
int currentSteering = 0;   // -30 .. +30 degrees
String currentGesture = "";
bool estop = false;
unsigned long lastDriveMs = 0; // timestamp of last /drive command
String serialLineBuffer = "";

Servo steeringServo;
WebServer server(80);

// ==== Helpers ==== //
void setMotor(Direction dir, int speedPercent) {
  int pwm = map(constrain(speedPercent, 0, 100), 0, 100, 0, 255);
  digitalWrite(IN1, dir == FORWARD);
  digitalWrite(IN2, dir == REVERSE);
  digitalWrite(IN3, dir == FORWARD);
  digitalWrite(IN4, dir == REVERSE);
  analogWrite(ENA, pwm);
  analogWrite(ENB, pwm);
}

void stopMotors() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
  analogWrite(ENA, 0);
  analogWrite(ENB, 0);
}

void applySteering(int angleDeg) {
  // Servo expects 0-180; map -30..+30 to 60..120 (centered at 90)
  int servoPos = map(constrain(angleDeg, -30, 30), -30, 30, 60, 120);
  steeringServo.write(servoPos);
}

float readBatteryVoltage() {
#ifdef HAVE_BATTERY
  int raw = analogRead(BATTERY_PIN);
  float voltage = (raw / 4095.0f) * 3.3f * (12.0f / 3.3f);
  return voltage;
#else
  return -1.0f;
#endif
}

int readBatteryPercent(float voltage) {
#ifdef HAVE_BATTERY
  if (voltage < 0) return 0;
  int pct = (int)(((voltage - 6.4f) / (8.4f - 6.4f)) * 100.0f);
  return constrain(pct, 0, 100);
#else
  return 0;
#endif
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
  if (estop) return; // ignore while stopped
  if (sourceStr == "app" && currentMode != MODE_APP) return;
  if (sourceStr == "gesture" && currentMode != MODE_GESTURE) return;

  Direction dir = STOP;
  if (dirStr == "forward") dir = FORWARD;
  else if (dirStr == "reverse") dir = REVERSE;

  if ((currentDir == FORWARD && dir == REVERSE) || (currentDir == REVERSE && dir == FORWARD)) {
    stopMotors();
    delay(20);
  }

  currentDir = dir;
  currentSpeed = constrain(speed, 0, 100);
  currentSteering = constrain(steer, -30, 30);
  if (gestureStr.length() > 0) {
    currentGesture = gestureStr;
  }
  if (currentDir == STOP) {
    stopMotors();
  } else {
    setMotor(dir, currentSpeed);
  }
  applySteering(currentSteering);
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
  String response;
  serializeJson(doc, response);
  return response;
}

void applyModeChange(const String& val) {
  stopMotors();
  currentDir = STOP;
  currentSpeed = 0;
  currentSteering = 0;
  currentGesture = "";
  applySteering(0);
  currentMode = (val == "gesture") ? MODE_GESTURE : MODE_APP;
}

void triggerEmergencyStop() {
  estop = true;
  stopMotors();
  currentDir = STOP;
  currentSpeed = 0;
  currentSteering = 0;
  currentGesture = "";
  applySteering(0);
}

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
  pinMode(ENA, OUTPUT);
  pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  stopMotors();

  steeringServo.attach(SERVO_PIN);
  applySteering(0);

  WiFi.mode(WIFI_AP);
  WiFi.softAP(ssid, password);
  Serial.print("AP IP address: ");
  Serial.println(WiFi.softAPIP());

  server.on("/status", HTTP_GET, handleStatus);
  server.on("/status", HTTP_OPTIONS, handleOptions);
  server.on("/drive", HTTP_ANY, handleDriveRequest);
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

  // Watchdog: if no drive command for >600 ms while moving, stop.
  if (!estop && currentDir != STOP && (millis() - lastDriveMs) > 600) {
    stopMotors();
    currentDir = STOP;
    currentSpeed = 0;
  }
}
