import type { ControlMode, Direction, DriveCommand, RobotClient, RobotStatus } from './types'

const WATCHDOG_MS = 500

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** In-browser ESP32 simulator used for Demo Mode. Nothing here reaches real hardware. */
export class DemoRobot implements RobotClient {
  linkDropped = false

  private mode: ControlMode = 'app'
  private direction: Direction = 'stop'
  private speed = 0
  private steering = 0
  private gesture: string | undefined
  private battery = 87
  private estop = false
  private readonly bootedAt = Date.now()
  private lastDriveAt = 0
  private lastTickAt = Date.now()

  private async roundTrip() {
    await sleep(15 + Math.random() * 45)
    if (this.linkDropped) throw new Error('Demo: simulated Wi-Fi link loss')
  }

  private simulate() {
    const now = Date.now()
    const elapsed = (now - this.lastTickAt) / 1000
    this.lastTickAt = now

    if (this.direction !== 'stop' && now - this.lastDriveAt > WATCHDOG_MS) {
      this.direction = 'stop'
      this.speed = 0
    }

    const drain = this.direction === 'stop' ? 0.01 : 0.06
    this.battery = Math.max(5, this.battery - drain * elapsed)
    return this.mode === 'gesture' ? this.gesture : undefined
  }

  async getStatus(): Promise<RobotStatus> {
    await this.roundTrip()
    const gesture = this.simulate()
    return {
      mode: this.mode,
      direction: this.direction,
      speed: this.speed,
      steering: this.steering,
      batteryPercent: Math.round(this.battery),
      batteryVoltage: Number((6.4 + (this.battery / 100) * 2.0).toFixed(2)),
      estop: this.estop,
      gesture,
      uptimeMs: Date.now() - this.bootedAt,
      rssi: -48 - Math.round(Math.random() * 10),
    }
  }

  async drive({ direction, speed, steering, gesture, source }: DriveCommand) {
    await this.roundTrip()
    const effectiveSource = source ?? 'app'
    if (this.estop || effectiveSource !== this.mode) return
    this.direction = direction
    this.speed = direction === 'stop' ? 0 : speed
    this.steering = steering
    if (gesture !== undefined) this.gesture = gesture
    this.lastDriveAt = Date.now()
  }

  async emergencyStop() {
    this.estop = true
    this.direction = 'stop'
    this.speed = 0
    this.steering = 0
    await this.roundTrip()
  }

  async resetEmergencyStop() {
    await this.roundTrip()
    this.estop = false
  }

  async setMode(mode: ControlMode) {
    await this.roundTrip()
    this.mode = mode
    this.direction = 'stop'
    this.speed = 0
    this.steering = 0
    this.gesture = undefined
  }
}
