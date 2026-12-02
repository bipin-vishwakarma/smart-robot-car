'use client'

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import useSWR from 'swr'
import { DemoRobot } from '@/lib/robot/demo-client'
import { createEsp32Client, isValidHost, normalizeHost } from '@/lib/robot/esp32-client'
import { createSerialClient, listSerialPorts, type SerialRobotClient } from '@/lib/robot/serial-client'
import {
  DRIVE_INTERVAL_MS,
  FAILURES_BEFORE_LINK_LOSS,
  MAX_STEER_ANGLE,
  STATUS_INTERVAL_MS,
  type ConnectionTransport,
  type ControlMode,
  type Direction,
  type DriveInput,
  type LinkStatus,
  type LogEntry,
  type LogLevel,
  type RobotClient,
  type RobotStatus,
  type SerialPortOption,
  type SteerInput,
} from '@/lib/robot/types'

const HOST_STORAGE_KEY = 'smart-robot-car:host'
const PORT_STORAGE_KEY = 'smart-robot-car:serial-port'
const DEFAULT_HOST = '192.168.4.1'
const STEER_STEP_DEG = 3
const STEER_STEP_MS = 30
const MAX_LOGS = 40

const LABELS: Record<DriveInput, string> = {
  forward: 'Forward',
  reverse: 'Reverse',
  left: 'Left',
  right: 'Right',
}

const OPPOSITE: Record<DriveInput, DriveInput> = {
  forward: 'reverse',
  reverse: 'forward',
  left: 'right',
  right: 'left',
}

function approach(value: number, target: number, step: number) {
  if (Math.abs(target - value) <= step) return target
  return value + Math.sign(target - value) * step
}

export function useRobotController() {
  const [host, setHostState] = useState(DEFAULT_HOST)
  const [serialPort, setSerialPortState] = useState('')
  const [availablePorts, setAvailablePorts] = useState<SerialPortOption[]>([])
  const [portsLoading, setPortsLoading] = useState(false)
  const [transport, setTransport] = useState<ConnectionTransport>('serial')
  const demoMode = transport === 'demo'
  const [link, setLink] = useState<LinkStatus>('disconnected')
  const [session, setSession] = useState(0)
  const [mode, setModeState] = useState<ControlMode>('app')
  const [modeChanging, setModeChanging] = useState(false)
  const [estop, setEstop] = useState(false)
  const [speed, setSpeed] = useState(50)
  const [throttle, setThrottle] = useState<Direction>('stop')
  const [steerInput, setSteerInput] = useState<SteerInput>('center')
  const [steeringAngle, setSteeringAngle] = useState(0)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [blockedReason, setBlockedReason] = useState<string | null>(null)
  const [simulatedDrop, setSimulatedDrop] = useState(false)
  const [gestureDrive, setGestureDrive] = useState<{
    direction: Direction
    speed: number
    steering: number
    gesture?: string
  }>({ direction: 'stop', speed: 0, steering: 0 })

  const clientRef = useRef<RobotClient | null>(null)
  const demoRobotRef = useRef<DemoRobot | null>(null)
  const failuresRef = useRef(0)
  const logIdRef = useRef(0)
  const lastSentMovingRef = useRef(false)
  const inFlightRef = useRef(false)
  const blockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const gestureDriveRef = useRef(gestureDrive)
  const speedRef = useRef(speed)
  speedRef.current = speed

  const setHost = useCallback((value: string) => {
    setHostState(value)
    window.localStorage.setItem(HOST_STORAGE_KEY, value)
  }, [])

  const setSerialPort = useCallback((value: string) => {
    setSerialPortState(value)
    window.localStorage.setItem(PORT_STORAGE_KEY, value)
  }, [])

  const refreshPorts = useCallback(async () => {
    setPortsLoading(true)
    try {
      const ports = await listSerialPorts()
      setAvailablePorts(ports)
      setSerialPortState((current) => {
        if (current && ports.some((p) => p.port === current)) return current
        const first = ports[0]?.port ?? ''
        if (first) window.localStorage.setItem(PORT_STORAGE_KEY, first)
        return first
      })
    } catch {
      setAvailablePorts([])
    } finally {
      setPortsLoading(false)
    }
  }, [])

  useEffect(() => {
    const savedHost = window.localStorage.getItem(HOST_STORAGE_KEY)
    if (savedHost) setHostState(savedHost)
    const savedPort = window.localStorage.getItem(PORT_STORAGE_KEY)
    if (savedPort) setSerialPortState(savedPort)
    refreshPorts()
  }, [refreshPorts])

  const log = useCallback((level: LogLevel, message: string) => {
    logIdRef.current += 1
    const entry: LogEntry = { id: logIdRef.current, time: Date.now(), level, message }
    setLogs((prev) => [entry, ...prev].slice(0, MAX_LOGS))
  }, [])

  const blockedRef = useRef<string | null>(null)
  const block = useCallback(
    (reason: string) => {
      if (blockedRef.current !== reason) log('warn', reason)
      blockedRef.current = reason
      setBlockedReason(reason)
      if (blockTimerRef.current) clearTimeout(blockTimerRef.current)
      blockTimerRef.current = setTimeout(() => {
        blockedRef.current = null
        setBlockedReason(null)
      }, 2500)
    },
    [log],
  )

  const neutralize = useCallback(() => {
    setThrottle('stop')
    setSteerInput('center')
  }, [])

  const resetGestureDrive = useCallback(() => {
    const idle = { direction: 'stop' as Direction, speed: 0, steering: 0, gesture: undefined }
    gestureDriveRef.current = idle
    setGestureDrive(idle)
  }, [])

  const sendStop = useCallback(() => {
    const client = clientRef.current
    if (!client) return
    lastSentMovingRef.current = false
    client.drive({ direction: 'stop', speed: 0, steering: 0, source: mode }).catch(() => {})
  }, [mode])

  /* ---------- Connection ---------- */

  const serialClientRef = useRef<SerialRobotClient | null>(null)

  const connect = useCallback(async () => {
    if (transport === 'wifi' && !isValidHost(host)) {
      log('error', `Invalid ESP32 address "${host}". Use an IP like 192.168.4.1 or host:port.`)
      return
    }
    if (transport === 'serial' && !serialPort.trim()) {
      log('error', 'No COM port selected. Plug in the ESP32 via USB and click Refresh.')
      return
    }

    let client: RobotClient
    let serialClient: SerialRobotClient | null = null
    if (transport === 'demo') {
      demoRobotRef.current ??= new DemoRobot()
      demoRobotRef.current.linkDropped = false
      setSimulatedDrop(false)
      client = demoRobotRef.current
    } else if (transport === 'serial') {
      serialClient = createSerialClient(serialPort.trim())
      client = serialClient
    } else {
      client = createEsp32Client(host)
    }

    setLink('connecting')
    log(
      'info',
      transport === 'demo'
        ? 'Starting Demo Mode simulator…'
        : transport === 'serial'
          ? `Connecting to ESP32 on ${serialPort.trim()} (115200 baud)…`
          : `Connecting to http://${normalizeHost(host)} …`,
    )
    try {
      const status = serialClient ? await serialClient.connect() : await client.getStatus()
      await client.setMode(mode)
      clientRef.current = client
      serialClientRef.current = serialClient
      failuresRef.current = 0
      neutralize()
      if (status.estop) setEstop(true)
      setSession((s) => s + 1)
      setLink('connected')
      log(
        'success',
        transport === 'demo'
          ? 'Connected to simulated ESP32 (Demo Mode).'
          : transport === 'serial'
            ? `Connected to ESP32 via ${serialPort.trim()}.`
            : 'Connected to ESP32 over Wi-Fi.',
      )
    } catch (error) {
      if (serialClient) await serialClient.disconnect()
      clientRef.current = null
      serialClientRef.current = null
      setLink('disconnected')
      const message = error instanceof Error ? error.message : 'Unknown error'
      log('error', `Connection failed: ${message}`)
    }
  }, [host, log, mode, neutralize, serialPort, transport])

  const disconnect = useCallback(() => {
    sendStop()
    neutralize()
    resetGestureDrive()
    if (serialClientRef.current) {
      void serialClientRef.current.disconnect()
      serialClientRef.current = null
    }
    clientRef.current = null
    setLink('disconnected')
    log('info', 'Disconnected. Stop command sent.')
  }, [log, neutralize, resetGestureDrive, sendStop])

  const changeTransport = useCallback(
    (next: ConnectionTransport) => {
      if (next === transport) return
      if (link !== 'disconnected') disconnect()
      setTransport(next)
      if (next === 'serial') void refreshPorts()
      log(
        'info',
        next === 'demo'
          ? 'Demo Mode selected — responses are simulated.'
          : next === 'serial'
            ? 'USB COM port mode selected — drive directly over USB serial.'
            : 'Wi-Fi mode selected — live ESP32 HTTP.',
      )
    },
    [disconnect, link, log, refreshPorts, transport],
  )

  const changeDemoMode = useCallback(
    (enabled: boolean) => {
      changeTransport(enabled ? 'demo' : 'wifi')
    },
    [changeTransport],
  )

  const toggleSimulatedDrop = useCallback(() => {
    const robot = demoRobotRef.current
    if (!robot) return
    robot.linkDropped = !robot.linkDropped
    setSimulatedDrop(robot.linkDropped)
    log('info', robot.linkDropped ? 'Demo: simulating Wi-Fi drop…' : 'Demo: simulated Wi-Fi restored.')
  }, [log])

  const handleLinkLoss = () => {
    setLink('lost')
    neutralize()
    resetGestureDrive()
    lastSentMovingRef.current = false
    clientRef.current?.drive({ direction: 'stop', speed: 0, steering: 0, source: mode }).catch(() => {})
    log('error', 'Connection lost — motion halted. Controls stay locked until the link returns.')
  }

  const polling = link === 'connected' || link === 'lost'
  const { data: telemetry } = useSWR(
    polling ? ['esp32-status', session] : null,
    async () => {
      const client = clientRef.current
      if (!client) throw new Error('No client')
      const started = performance.now()
      const status = await client.getStatus()
      return { status, latency: Math.round(performance.now() - started), at: Date.now() }
    },
    {
      refreshInterval: STATUS_INTERVAL_MS,
      dedupingInterval: 0,
      revalidateOnFocus: false,
      keepPreviousData: true,
      onErrorRetry: (_error, _key, _config, revalidate, { retryCount }) => {
        setTimeout(() => revalidate({ retryCount }), STATUS_INTERVAL_MS)
      },
      onSuccess: ({ status }) => {
        failuresRef.current = 0
        if (link === 'lost') {
          setLink('connected')
          log('success', 'Link restored. Car remains stopped until you issue a new command.')
        }
        if (status.estop && !estop) {
          setEstop(true)
          neutralize()
          log('error', 'ESP32 reports emergency stop latched.')
        }
      },
      onError: () => {
        failuresRef.current += 1
        if (link === 'connected' && failuresRef.current >= FAILURES_BEFORE_LINK_LOSS) handleLinkLoss()
      },
    },
  )

  /* ---------- Drive inputs with conflict prevention ---------- */

  const press = useCallback(
    (input: DriveInput) => {
      if (link !== 'connected') return block(link === 'lost' ? 'Link lost — command rejected' : 'Not connected to ESP32')
      if (estop) return block('Emergency stop engaged — reset before driving')
      if (mode !== 'app') return block('Gesture mode active — app drive controls are locked')
      if (modeChanging) return block('Mode switch in progress')

      const opposite = OPPOSITE[input]
      if (input === 'forward' || input === 'reverse') {
        if (throttle === opposite) return block(`Conflicting command blocked: release ${LABELS[opposite]} first`)
        setThrottle(input)
      } else {
        if (steerInput === opposite) return block(`Conflicting command blocked: release ${LABELS[opposite]} first`)
        setSteerInput(input)
      }
    },
    [block, estop, link, mode, modeChanging, steerInput, throttle],
  )

  const release = useCallback((input: DriveInput) => {
    if (input === 'forward' || input === 'reverse') {
      setThrottle((current) => (current === input ? 'stop' : current))
    } else {
      setSteerInput((current) => (current === input ? 'center' : current))
    }
  }, [])

  const releaseAll = useCallback(() => neutralize(), [neutralize])

  // Animate the steering servo position toward its target, like a physical servo would.
  const steerTarget = steerInput === 'left' ? -MAX_STEER_ANGLE : steerInput === 'right' ? MAX_STEER_ANGLE : 0
  useEffect(() => {
    if (steeringAngle === steerTarget) return
    const id = setTimeout(() => setSteeringAngle((a) => approach(a, steerTarget, STEER_STEP_DEG)), STEER_STEP_MS)
    return () => clearTimeout(id)
  }, [steeringAngle, steerTarget])

  // Stop immediately on throttle release instead of waiting for the next tick.
  useEffect(() => {
    if (throttle === 'stop' && link === 'connected' && lastSentMovingRef.current && steeringAngle === 0) sendStop()
  }, [link, sendStop, steeringAngle, throttle])

  const setGestureCommand = useCallback(
    (cmd: { direction: Direction; steering: number; gesture?: string; speed?: number }) => {
      const nextSpeed = cmd.direction === 'stop' ? 0 : (cmd.speed ?? speedRef.current)
      const next = {
        direction: cmd.direction,
        speed: nextSpeed,
        steering: cmd.steering,
        gesture: cmd.gesture,
      }
      const prev = gestureDriveRef.current
      const changed =
        prev.direction !== next.direction ||
        prev.steering !== next.steering ||
        prev.speed !== next.speed ||
        prev.gesture !== next.gesture
      gestureDriveRef.current = next
      if (changed) setGestureDrive(next)

      const client = clientRef.current
      if (!client || link !== 'connected' || mode !== 'gesture' || estop || modeChanging) return

      const moving = next.direction !== 'stop' || next.steering !== 0
      if (!moving && lastSentMovingRef.current) {
        lastSentMovingRef.current = false
        client
          .drive({
            direction: 'stop',
            speed: 0,
            steering: 0,
            gesture: next.gesture,
            source: 'gesture',
          })
          .catch(() => {})
      } else if (changed && moving && !inFlightRef.current) {
        inFlightRef.current = true
        lastSentMovingRef.current = true
        client
          .drive({
            direction: next.direction,
            speed: next.speed,
            steering: next.steering,
            gesture: next.gesture,
            source: 'gesture',
          })
          .catch(() => {})
          .finally(() => {
            inFlightRef.current = false
          })
      }
    },
    [estop, link, mode, modeChanging],
  )

  const driveTick = useEffectEvent(() => {
    const client = clientRef.current
    if (!client) return
    const cmd =
      mode === 'gesture'
        ? {
            direction: gestureDriveRef.current.direction,
            speed: gestureDriveRef.current.speed,
            steering: gestureDriveRef.current.steering,
            gesture: gestureDriveRef.current.gesture,
            source: 'gesture' as const,
          }
        : {
            direction: throttle,
            speed: throttle === 'stop' ? 0 : speed,
            steering: steeringAngle,
            source: 'app' as const,
          }
    const moving = cmd.direction !== 'stop' || cmd.steering !== 0
    if (!moving && !lastSentMovingRef.current) return
    if (moving && inFlightRef.current) return
    inFlightRef.current = true
    lastSentMovingRef.current = moving
    client
      .drive(cmd)
      .catch(() => {})
      .finally(() => {
        inFlightRef.current = false
      })
  })

  const driveLoopActive = link === 'connected' && !estop && !modeChanging
  useEffect(() => {
    if (!driveLoopActive) return
    const id = setInterval(driveTick, DRIVE_INTERVAL_MS)
    return () => clearInterval(id)
  }, [driveLoopActive])

  /* ---------- Safety ---------- */

  const emergencyStop = useCallback(() => {
    setEstop(true)
    neutralize()
    resetGestureDrive()
    setSteeringAngle(0)
    lastSentMovingRef.current = false
    const client = clientRef.current
    if (client) {
      // Fire redundant stops: a single lost packet must not leave the car moving.
      for (let i = 0; i < 3; i++) client.emergencyStop().catch(() => {})
    }
    log('error', 'EMERGENCY STOP engaged. All motion commands blocked.')
  }, [log, neutralize, resetGestureDrive])

  const resetEmergencyStop = useCallback(async () => {
    const client = clientRef.current
    if (client && link === 'connected') {
      try {
        await client.resetEmergencyStop()
      } catch {
        log('error', 'Could not reset E-stop on ESP32. It remains latched.')
        return
      }
    }
    setEstop(false)
    log('success', 'Emergency stop released. Ready to drive.')
  }, [link, log])

  const changeMode = useCallback(
    async (next: ControlMode) => {
      if (next === mode || modeChanging) return
      neutralize()
      resetGestureDrive()
      setSteeringAngle(0)
      const client = clientRef.current
      if (client && link === 'connected') {
        setModeChanging(true)
        try {
          await client.drive({ direction: 'stop', speed: 0, steering: 0, source: mode })
          await client.setMode(next)
        } catch {
          log('error', 'Mode change failed — ESP32 did not acknowledge. Mode unchanged.')
          setModeChanging(false)
          return
        }
        setModeChanging(false)
      }
      lastSentMovingRef.current = false
      setModeState(next)
      log(
        'info',
        next === 'gesture'
          ? 'Hand Gesture mode active. Car stopped; laptop gesture controller now has authority.'
          : 'Mobile App mode active. Car stopped; app controls unlocked.',
      )
    },
    [link, log, mode, modeChanging, neutralize, resetGestureDrive],
  )

  /* ---------- Keyboard + focus-loss safety ---------- */

  const keyMap: Record<string, DriveInput> = {
    ArrowUp: 'forward',
    KeyW: 'forward',
    ArrowDown: 'reverse',
    KeyS: 'reverse',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
    if (event.code === 'Space') {
      event.preventDefault()
      if (!estop) emergencyStop()
      return
    }
    const input = keyMap[event.code]
    if (!input) return
    event.preventDefault()
    if (!event.repeat) press(input)
  })

  const onKeyUp = useEffectEvent((event: KeyboardEvent) => {
    const input = keyMap[event.code]
    if (input) release(input)
  })

  const onFocusLost = useEffectEvent(() => releaseAll())

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e)
    const up = (e: KeyboardEvent) => onKeyUp(e)
    const blur = () => onFocusLost()
    const visibility = () => {
      if (document.visibilityState === 'hidden') onFocusLost()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  const status: RobotStatus | undefined = polling ? telemetry?.status : undefined
  const controlsLocked = link !== 'connected' || estop || mode !== 'app' || modeChanging
  const browserGestureLive = mode === 'gesture' && gestureDrive.gesture !== undefined

  return {
    host,
    setHost,
    serialPort,
    setSerialPort,
    availablePorts,
    portsLoading,
    refreshPorts,
    transport,
    changeTransport,
    demoMode,
    changeDemoMode,
    simulatedDrop,
    toggleSimulatedDrop,
    link,
    connect,
    disconnect,
    status,
    latency: polling ? (telemetry?.latency ?? null) : null,
    lastUpdate: polling ? (telemetry?.at ?? null) : null,
    mode,
    modeChanging,
    changeMode,
    estop,
    emergencyStop,
    resetEmergencyStop,
    speed,
    setSpeed,
    throttle,
    steerInput,
    steeringAngle: mode === 'gesture' ? (browserGestureLive ? gestureDrive.steering : (status?.steering ?? 0)) : steeringAngle,
    displayDirection: mode === 'gesture' ? (browserGestureLive ? gestureDrive.direction : (status?.direction ?? 'stop')) : throttle,
    displaySpeed: mode === 'gesture' ? (browserGestureLive ? gestureDrive.speed : (status?.speed ?? 0)) : speed,
    activeGesture: mode === 'gesture' ? (gestureDrive.gesture ?? status?.gesture) : undefined,
    setGestureCommand,
    press,
    release,
    controlsLocked,
    blockedReason,
    logs,
  }
}

export type RobotController = ReturnType<typeof useRobotController>
