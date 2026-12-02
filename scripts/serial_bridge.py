"""Persistent stdin/stdout JSON-lines bridge to an ESP32 COM port."""

import json
import sys
import time
import serial
import serial.tools.list_ports


class Bridge:
    def __init__(self):
        self.ser = None
        self.port_name = None

    def close(self):
        if self.ser is not None:
            try:
                if self.ser.is_open:
                    self.ser.close()
            except Exception:
                pass
            self.ser = None
            self.port_name = None

    def list_ports(self):
        ports = []
        for p in serial.tools.list_ports.comports():
            ports.append({
                "port": p.device,
                "description": p.description or p.device,
            })
        ports.sort(key=lambda item: item["port"])
        return {"ok": True, "ports": ports}

    def _read_json_line(self, timeout_s=1.5):
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            raw = self.ser.readline()
            if not raw:
                continue
            text = raw.decode("utf-8", errors="replace").strip()
            if not text.startswith("{"):
                continue
            try:
                return json.loads(text)
            except json.JSONDecodeError:
                continue
        raise TimeoutError("Timed out waiting for JSON response from ESP32")

    def _send_and_read(self, payload, timeout_s=1.5):
        if self.ser is None or not self.ser.is_open:
            raise RuntimeError("Serial port is not connected")
        self.ser.reset_input_buffer()
        line = json.dumps(payload, separators=(",", ":")) + "\n"
        self.ser.write(line.encode("utf-8"))
        self.ser.flush()
        return self._read_json_line(timeout_s=timeout_s)

    def connect(self, port, baud=115200):
        if not port:
            raise ValueError("Missing COM port")
        if self.ser is not None and self.ser.is_open and self.port_name == port:
            data = self._send_and_read({"cmd": "status"}, timeout_s=1.2)
            return {"ok": True, "port": port, "status": data}

        self.close()
        ser = serial.Serial()
        ser.port = port
        ser.baudrate = int(baud)
        ser.timeout = 0.25
        ser.write_timeout = 1.0
        ser.dtr = False
        ser.rts = False
        ser.open()
        # Keep control lines deasserted so ESP32 stays out of reset/bootloader mode.
        ser.dtr = False
        ser.rts = False
        self.ser = ser
        self.port_name = port

        # Some USB-UART chips (e.g. CH340) pulse DTR briefly on open; allow boot if needed.
        try:
            data = self._send_and_read({"cmd": "status"}, timeout_s=0.9)
        except TimeoutError:
            time.sleep(1.2)
            data = self._send_and_read({"cmd": "status"}, timeout_s=1.5)
        return {"ok": True, "port": port, "status": data}

    def disconnect(self):
        if self.ser is not None and self.ser.is_open:
            try:
                self.ser.write(b'{"cmd":"drive","dir":"stop","speed":0,"steer":0}\n')
                self.ser.flush()
            except Exception:
                pass
        self.close()
        return {"ok": True}

    def handle(self, req):
        op = req.get("op")
        if op == "ports":
            return self.list_ports()
        if op == "connect":
            return self.connect(req.get("port"), req.get("baud", 115200))
        if op == "disconnect":
            return self.disconnect()
        if op == "command":
            payload = req.get("payload")
            if not isinstance(payload, dict):
                raise ValueError("Missing command payload")
            data = self._send_and_read(payload)
            return {"ok": True, "data": data}
        raise ValueError(f"Unknown operation: {op}")


def main():
    bridge = Bridge()
    try:
        for raw_line in sys.stdin:
            line = raw_line.strip()
            if not line:
                continue
            req_id = None
            try:
                req = json.loads(line)
                req_id = req.get("id")
                res = bridge.handle(req)
                res["id"] = req_id
            except Exception as exc:
                res = {"id": req_id, "ok": False, "error": str(exc)}
            sys.stdout.write(json.dumps(res, separators=(",", ":")) + "\n")
            sys.stdout.flush()
    finally:
        bridge.close()


if __name__ == "__main__":
    main()
