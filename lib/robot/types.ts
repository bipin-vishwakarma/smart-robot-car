export type Direction = 'forward' | 'reverse' | 'stop'
export type SteerInput = 'left' | 'right' | 'center'
export type DriveInput = 'forward' | 'reverse' | 'left' | 'right'
export type ControlMode = 'app' | 'gesture'
export type LinkStatus = 'disconnected' | 'connecting' | 'connected' | 'lost'
export type ConnectionTransport = 'demo' | 'serial' | 'wifi'

export interface SerialPortOption {
  port: string
  description: string
}

export interface RobotStatus {
  mode?: ControlMode
  direction?: Direction
  speed?: number
  steering?: number
  batteryPercent?: number
  batteryVoltage?: number
  estop?: boolean
  gesture?: string
  uptimeMs?: number
  rssi?: number
}

export interface DriveCommand {
  direction: Direction
  speed: number
  steering: number
  gesture?: string
  source?: ControlMode
}

export interface RobotClient {
  getStatus(): Promise<RobotStatus>
  drive(command: DriveCommand): Promise<void>
  emergencyStop(): Promise<void>
  resetEmergencyStop(): Promise<void>
  setMode(mode: ControlMode): Promise<void>
}

export type LogLevel = 'info' | 'success' | 'warn' | 'error'

export interface LogEntry {
  id: number
  time: number
  level: LogLevel
  message: string
}

/** Maximum virtual (bicycle-model) steering angle in degrees. */
export const MAX_STEER_ANGLE = 30
/** Command resend interval while moving — the ESP32 watchdog should stop motors if nothing arrives for ~500 ms. */
export const DRIVE_INTERVAL_MS = 150
export const STATUS_INTERVAL_MS = 1000
export const FAILURES_BEFORE_LINK_LOSS = 2
