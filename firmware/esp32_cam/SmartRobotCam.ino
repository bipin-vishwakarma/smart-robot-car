// AI-Thinker ESP32-CAM firmware – provides live MJPEG stream and /status endpoint.
// Independent of motor control; joins the car's SmartRobotAP Wi-Fi network (or falls back to its own AP).

#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include "esp_camera.h"

// ==== Wi-Fi configuration ====
// By default, connects as a client (STA) to the main ESP32 car's AP so both share one network.
const char* WIFI_SSID = "SmartRobotAP";
const char* WIFI_PASSWORD = "password123";

// ==== AI-Thinker ESP32-CAM Pinout ====
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27

#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

WebServer server(80);
bool cameraReady = false;
String cameraError = "";

bool initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  if (psramFound()) {
    config.frame_size = FRAMESIZE_VGA;
    config.jpeg_quality = 12;
    config.fb_count = 2;
  } else {
    config.frame_size = FRAMESIZE_QVGA;
    config.jpeg_quality = 14;
    config.fb_count = 1;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    cameraError = "Camera init failed: 0x" + String(err, HEX);
    Serial.println(cameraError);
    return false;
  }
  Serial.println("Camera initialized");
  return true;
}

void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "*");
}

void handleStatus() {
  sendCorsHeaders();
  DynamicJsonDocument doc(256);
  doc["mode"] = "camera";
  doc["cameraReady"] = cameraReady;
  if (!cameraReady && cameraError.length() > 0) {
    doc["error"] = cameraError;
  }
  doc["rssi"] = WiFi.RSSI();
  doc["ip"] = WiFi.localIP().toString();
  doc["uptimeMs"] = millis();
  String out;
  serializeJson(doc, out);
  server.send(200, "application/json", out);
}

void handleCameraStream() {
  sendCorsHeaders();
  if (!cameraReady) {
    server.send(503, "application/json", "{\"error\":\"Camera not initialized\"}");
    return;
  }

  WiFiClient client = server.client();
  String header =
    "HTTP/1.1 200 OK\r\n"
    "Content-Type: multipart/x-mixed-replace; boundary=frame\r\n"
    "Access-Control-Allow-Origin: *\r\n"
    "Cache-Control: no-cache\r\n\r\n";
  client.print(header);

  while (client.connected()) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
      Serial.println("Camera capture failed");
      delay(30);
      continue;
    }

    client.printf("--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", fb->len);
    client.write(fb->buf, fb->len);
    client.print("\r\n");
    esp_camera_fb_return(fb);
    delay(30);
  }
}

void setup() {
  Serial.begin(115200);
  cameraReady = initCamera();

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to SmartRobotAP");
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("ESP32-CAM IP address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("STA connect timed out; starting fallback AP SmartRobotCamAP (192.168.4.1)");
    WiFi.mode(WIFI_AP);
    WiFi.softAP("SmartRobotCamAP", WIFI_PASSWORD);
    Serial.print("Fallback AP IP: ");
    Serial.println(WiFi.softAPIP());
  }

  server.on("/camera", HTTP_GET, handleCameraStream);
  server.on("/status", HTTP_GET, handleStatus);
  server.onNotFound([]() {
    sendCorsHeaders();
    if (server.method() == HTTP_OPTIONS) {
      server.send(200);
    } else {
      server.send(404, "application/json", "{\"error\":\"Not found\"}");
    }
  });
  server.begin();
  Serial.println("ESP32-CAM HTTP server started");
}

void loop() {
  server.handleClient();
}
