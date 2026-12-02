import { normalizeRobotStatus } from './esp32-client'
import type { ControlMode, DriveCommand, RobotClient, RobotStatus, SerialPortOption } from './types'

const REQUEST_TIMEOUT_MS = 2500

async function postSerial(body: Record<string, unknown>, timeoutMs = REQUEST_TIMEOUT_MS) {
  const response = await fetch('/api/robot/serial', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    const err = typeof data.error === 'string' ? data.error : `Serial bridge responded with HTTP ${response.status}`
    throw new Error(err)
  }
  return data
}

export async function listSerialPorts(): Promise<SerialPortOption[]> {
  const response = await fetch('/api/robot/serial', {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  const data = (await response.json().catch(() => ({}))) as { ports?: SerialPortOption[]; error?: string }
  if (!response.ok) {
    throw new Error(data.error ?? `Failed to list COM ports (HTTP ${response.status})`)
  }
  return Array.isArray(data.ports) ? data.ports : []
}

export interface SerialRobotClient extends RobotClient {
  connect(): Promise<RobotStatus>
  disconnect(): Promise<void>
}

export function createSerialClient(port: string): SerialRobotClient {
  return {
    async connect() {
      const res = await postSerial({ action: 'connect', port }, 5500)
      return normalizeRobotStatus(res.status)
    },
    async disconnect() {
      await postSerial({ action: 'disconnect' }).catch(() => {})
    },
    async getStatus() {
      const res = await postSerial({ action: 'status' })
      return normalizeRobotStatus(res)
    },
    async drive({ direction, speed, steering, gesture, source }: DriveCommand) {
      await postSerial({
        action: 'drive',
        direction,
        speed,
        steering,
        gesture,
        source,
      })
    },
    async emergencyStop() {
      await postSerial({ action: 'stop' })
    },
    async resetEmergencyStop() {
      await postSerial({ action: 'reset' })
    },
    async setMode(mode: ControlMode) {
      await postSerial({ action: 'mode', value: mode })
    },
  }
}
