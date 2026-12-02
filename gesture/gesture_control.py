import argparse
import json
import math
import time
from collections import deque
from pathlib import Path

import cv2
import mediapipe as mp
import requests
import serial


# ==============================================
# CONFIGURATION
# ==============================================

DEFAULT_HOST = "192.168.4.1"

DRIVE_ENDPOINT = "http://{host}/drive"
STOP_ENDPOINT = "http://{host}/stop"
MODE_ENDPOINT = "http://{host}/mode"

MODEL_PATH = Path(__file__).with_name("hand_landmarker.task")

SPEED = 50
STEER_ANGLE = 30  # steering angle sent with left/right commands

HAND_TIMEOUT = 1.0
DRIVE_INTERVAL = 0.15  # resend every 150 ms to satisfy ESP32 600 ms watchdog
STABLE_FRAMES = 3

GESTURE_LABELS = {
    "forward": "Open palm — Forward",
    "reverse": "Two fingers — Reverse",
    "left": "Tilt left — Steer left",
    "right": "Tilt right — Steer right",
    "stop": "Fist — Stop",
}


# ==============================================
# ESP32 COMMUNICATION
# ==============================================

class SerialLink:
    def __init__(self, port, baud=115200):
        self.ser = serial.Serial()
        self.ser.port = port
        self.ser.baudrate = baud
        self.ser.timeout = 0.25
        self.ser.dtr = False
        self.ser.rts = False
        self.ser.open()
        self.ser.dtr = False
        self.ser.rts = False
        time.sleep(0.2)

    def send(self, payload):
        line = json.dumps(payload, separators=(",", ":")) + "\n"
        self.ser.write(line.encode("utf-8"))
        self.ser.flush()

    def close(self):
        try:
            self.ser.close()
        except Exception:
            pass


def send_drive(link, host, direction, gesture_label=None):
    if direction == "left":
        drive_dir = "forward"
        steer = -STEER_ANGLE
        speed = SPEED
    elif direction == "right":
        drive_dir = "forward"
        steer = STEER_ANGLE
        speed = SPEED
    elif direction == "stop":
        drive_dir = "stop"
        steer = 0
        speed = 0
    else:
        drive_dir = direction
        steer = 0
        speed = SPEED

    params = {
        "dir": drive_dir,
        "speed": speed,
        "steer": steer,
        "source": "gesture",
    }
    if gesture_label:
        params["gesture"] = gesture_label

    if isinstance(link, SerialLink):
        try:
            link.send({"cmd": "drive", **params})
            return True
        except Exception as e:
            print(f"[ERROR] Serial drive failed: {e}")
            return False

    try:
        response = link.get(
            DRIVE_ENDPOINT.format(host=host),
            params=params,
            timeout=1,
        )
        response.raise_for_status()
        return True
    except requests.RequestException as e:
        print(f"[ERROR] Drive request failed: {e}")
        return False


def send_stop(link, host, label="Fist — Stop"):
    """Normal motion stop via /drive (does NOT latch emergency stop)."""
    return send_drive(link, host, "stop", gesture_label=label)


def send_emergency_stop(link, host):
    """Latches emergency stop via /stop until /reset is triggered."""
    if isinstance(link, SerialLink):
        try:
            link.send({"cmd": "stop"})
            print("[INFO] EMERGENCY STOP command sent (Serial)")
        except Exception as e:
            print(f"[ERROR] Serial emergency stop failed: {e}")
        return

    try:
        response = link.get(
            STOP_ENDPOINT.format(host=host),
            timeout=1,
        )
        response.raise_for_status()
        print("[INFO] EMERGENCY STOP command sent")
    except requests.RequestException as e:
        print(f"[ERROR] Emergency stop request failed: {e}")


def set_mode(link, host, mode):
    if isinstance(link, SerialLink):
        try:
            link.send({"cmd": "mode", "value": mode})
            print(f"[INFO] Mode (Serial): {mode}")
        except Exception as e:
            print(f"[ERROR] Serial mode request failed: {e}")
        return

    try:
        response = link.get(
            MODE_ENDPOINT.format(host=host),
            params={"value": mode},
            timeout=1,
        )
        response.raise_for_status()
        print(f"[INFO] Mode: {mode}")
    except requests.RequestException as e:
        print(f"[ERROR] Mode request failed: {e}")


# ==============================================
# HAND LANDMARK CONNECTIONS
# ==============================================

HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20),
    (0, 17),
]


def draw_hand(frame, landmarks):
    height, width = frame.shape[:2]
    points = [
        (int(landmark.x * width), int(landmark.y * height))
        for landmark in landmarks
    ]

    for start, end in HAND_CONNECTIONS:
        cv2.line(frame, points[start], points[end], (0, 255, 0), 2)

    for point in points:
        cv2.circle(frame, point, 5, (0, 0, 255), -1)


# ==============================================
# GESTURE RECOGNITION
# ==============================================

def recognise_gesture(landmarks):
    index_tip = landmarks[8]
    middle_tip = landmarks[12]
    ring_tip = landmarks[16]
    pinky_tip = landmarks[20]

    index_pip = landmarks[6]
    middle_pip = landmarks[10]
    ring_pip = landmarks[14]
    pinky_pip = landmarks[18]

    fingers = [
        index_tip.y < index_pip.y - 0.02,
        middle_tip.y < middle_pip.y - 0.02,
        ring_tip.y < ring_pip.y - 0.02,
        pinky_tip.y < pinky_pip.y - 0.02,
    ]
    index, middle, ring, pinky = fingers

    # 1. Closed fist = STOP (checked before tilt so tilted fists stay stopped)
    if not any(fingers):
        return "stop"

    # 2. Palm tilt detection (checked before open palm so tilted open palms steer)
    wrist = landmarks[0]
    middle_mcp = landmarks[9]
    dx = middle_mcp.x - wrist.x
    dy = middle_mcp.y - wrist.y
    angle = math.degrees(math.atan2(dx, -dy))

    if angle > 22:
        return "right"
    if angle < -22:
        return "left"

    # 3. Open palm = FORWARD
    if all(fingers):
        return "forward"

    # 4. Two fingers = REVERSE
    if index and middle and not ring and not pinky:
        return "reverse"

    return "stop"


# ==============================================
# MEDIAPIPE TASK INITIALIZATION
# ==============================================

def create_hand_landmarker():
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Hand model not found: {MODEL_PATH}\n"
            "Place hand_landmarker.task next to this script."
        )

    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(
            model_asset_path=str(MODEL_PATH)
        ),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_hands=1,
        min_hand_detection_confidence=0.65,
        min_hand_presence_confidence=0.6,
        min_tracking_confidence=0.6,
    )

    return mp.tasks.vision.HandLandmarker.create_from_options(options)


# ==============================================
# MAIN PROGRAM
# ==============================================

def main(host, mode, port=None):
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        raise RuntimeError("Cannot open laptop webcam")

    session = SerialLink(port) if port else requests.Session()
    last_gesture = "stop"
    last_label = GESTURE_LABELS["stop"]
    last_seen = time.monotonic()
    last_sent_at = 0.0
    gesture_history = deque(maxlen=STABLE_FRAMES)
    last_timestamp_ms = 0

    try:
        set_mode(session, host, mode)

        with create_hand_landmarker() as landmarker:
            print("[INFO] Gesture control started")
            print("[INFO] Press SPACE for Emergency Stop, ESC to exit")

            while True:
                ret, frame = cap.read()
                if not ret:
                    print("[ERROR] Webcam frame unavailable")
                    send_stop(session, host, "Camera error — Stop")
                    break

                frame = cv2.flip(frame, 1)
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

                timestamp_ms = max(
                    last_timestamp_ms + 1,
                    time.monotonic_ns() // 1_000_000,
                )
                last_timestamp_ms = timestamp_ms

                result = landmarker.detect_for_video(mp_image, timestamp_ms)
                now = time.monotonic()

                if result.hand_landmarks:
                    landmarks = result.hand_landmarks[0]
                    gesture = recognise_gesture(landmarks)
                    last_seen = now
                    gesture_history.append(gesture)

                    if (
                        len(gesture_history) == STABLE_FRAMES
                        and len(set(gesture_history)) == 1
                    ):
                        stable_gesture = gesture_history[0]
                        label = GESTURE_LABELS[stable_gesture]
                        if stable_gesture != last_gesture:
                            print(f"[GESTURE] {label}")
                            last_gesture = stable_gesture
                            last_label = label
                            send_drive(session, host, stable_gesture, gesture_label=label)
                            last_sent_at = now

                    draw_hand(frame, landmarks)
                else:
                    gesture_history.clear()
                    if now - last_seen > HAND_TIMEOUT and last_gesture != "stop":
                        print("[INFO] Hand lost - STOP")
                        last_gesture = "stop"
                        last_label = "Hand lost — Stop"
                        send_stop(session, host, label=last_label)
                        last_sent_at = now

                # Keepalive heartbeat every 150 ms while moving so ESP32 watchdog stays fed
                if last_gesture != "stop" and (now - last_sent_at) >= DRIVE_INTERVAL:
                    send_drive(session, host, last_gesture, gesture_label=last_label)
                    last_sent_at = now

                cv2.putText(
                    frame,
                    f"Gesture: {last_label}",
                    (20, 40),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.8,
                    (0, 255, 0),
                    2,
                )

                cv2.imshow("Smart Robot Car - Gesture Control", frame)
                key = cv2.waitKey(1) & 0xFF
                if key == 27:  # ESC to quit
                    break
                if key == 32:  # SPACE for Emergency Stop
                    last_gesture = "stop"
                    last_label = "Emergency Stop"
                    send_emergency_stop(session, host)

    except KeyboardInterrupt:
        print("\n[INFO] Interrupted")
    finally:
        send_stop(session, host, "Program exited — Stop")
        set_mode(session, host, "app")
        cap.release()
        cv2.destroyAllWindows()
        session.close()
        print("[INFO] Program terminated")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Smart Robot Car Gesture Control")
    parser.add_argument("--host", default=DEFAULT_HOST, help="ESP32 IP address")
    parser.add_argument("--port", default=None, help="ESP32 USB COM port (e.g. COM5)")
    parser.add_argument("--mode", choices=["app", "gesture"], default="gesture")
    args = parser.parse_args()
    main(args.host, args.mode, args.port)
