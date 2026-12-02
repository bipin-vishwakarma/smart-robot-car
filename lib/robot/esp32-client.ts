import type { ControlMode, Direction, RobotClient, RobotStatus } from './types'

const REQUEST_TIMEOUT_MS = 2500
const HOST_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/

export function normalizeHost(host: string) {
  return host
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
}

export function isValidHost(host: string) {
  return HOST_PATTERN.test(normalizeHost(host))
}

async function request(host: string, path: string, params?: Record<string, string | number>) {
  const url = new URL(path, `http://${normalizeHost(host)}`)
  if (params) {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value))
  }
  // Plain GET with query params keeps this a CORS "simple request" (no preflight on the ESP32).
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`ESP32 responded with HTTP ${response.status}`)
  return response
}

async function proxyRequest(
  path: string,
  method: 'GET' | 'POST',
  host: string,
  params?: Record<string, string | number>,
  body?: Record<string, unknown>,
) {
  const url = new URL(path, window.location.origin)
  url.searchParams.set('host', normalizeHost(host))
  if (params) {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value))
  }
  const response = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(err.error ?? `ESP32 responded with HTTP ${response.status}`)
  }
  return response
}

const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

export function normalizeRobotStatus(raw: unknown): RobotStatus {
  const data = (raw ?? {}) as Record<string, unknown>
  const mode = data.mode === 'app' || data.mode === 'gesture' ? (data.mode as ControlMode) : undefined
  const direction =
    data.direction === 'forward' || data.direction === 'reverse' || data.direction === 'stop'
      ? (data.direction as Direction)
      : undefined
  return {
    mode,
    direction,
    speed: asNumber(data.speed),
    steering: asNumber(data.steering),
    batteryPercent: asNumber(data.batteryPercent),
    batteryVoltage: asNumber(data.batteryVoltage),
    estop: typeof data.estop === 'boolean' ? data.estop : undefined,
    gesture: typeof data.gesture === 'string' ? data.gesture : undefined,
    uptimeMs: asNumber(data.uptimeMs),
    rssi: asNumber(data.rssi),
  }
}

export function createEsp32Client(host: string): RobotClient {
  const useProxy = typeof window !== 'undefined'
  return {
    async getStatus() {
      const response = useProxy
        ? await proxyRequest('/api/robot/status', 'GET', host)
        : await request(host, '/status')
      return normalizeRobotStatus(await response.json())
    },
    async drive({ direction, speed, steering, gesture, source }) {
      const params: Record<string, string | number> = {
        dir: direction,
        speed: Math.round(speed),
        steer: Math.round(steering),
      }
      if (gesture) params.gesture = gesture
      if (source) params.source = source
      if (useProxy) await proxyRequest('/api/robot/drive', 'GET', host, params)
      else await request(host, '/drive', params)
    },
    async emergencyStop() {
      if (useProxy) await proxyRequest('/api/robot/stop', 'POST', host)
      else await request(host, '/stop')
    },
    async resetEmergencyStop() {
      if (useProxy) await proxyRequest('/api/robot/reset', 'POST', host)
      else await request(host, '/reset')
    },
    async setMode(mode) {
      if (useProxy) await proxyRequest('/api/robot/mode', 'POST', host, undefined, { value: mode })
      else await request(host, '/mode', { value: mode })
    },
  }
}
