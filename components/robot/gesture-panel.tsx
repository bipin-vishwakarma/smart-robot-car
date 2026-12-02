'use client'

import type { HandLandmarker } from '@mediapipe/tasks-vision'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CameraOff,
  Hand,
  RefreshCw,
  Square,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { RobotController } from '@/hooks/use-robot-controller'
import {
  drawHandLandmarks,
  recogniseHandGesture,
  type GestureAction,
} from '@/lib/robot/gesture-recognition'
import { cn } from '@/lib/utils'
import { Panel, TONE_BG, type Tone } from './panel'

const GESTURES: { actionId: GestureAction; gesture: string; action: string; icon: LucideIcon; tone: Tone }[] = [
  { actionId: 'forward', gesture: 'Open palm', action: 'Forward', icon: ArrowUp, tone: 'mint' },
  { actionId: 'reverse', gesture: 'Two fingers', action: 'Reverse', icon: ArrowDown, tone: 'pink' },
  { actionId: 'left', gesture: 'Tilt left', action: 'Steer left', icon: ArrowLeft, tone: 'sky' },
  { actionId: 'right', gesture: 'Tilt right', action: 'Steer right', icon: ArrowRight, tone: 'sky' },
  { actionId: 'stop', gesture: 'Fist', action: 'Stop', icon: Square, tone: 'butter' },
]

const STABLE_FRAMES = 3
const HAND_TIMEOUT_MS = 1000
const DETECT_INTERVAL_MS = 55

export function GesturePanel({ robot }: { robot: RobotController }) {
  const { mode, activeGesture, link, demoMode, estop, setGestureCommand } = robot
  const active = mode === 'gesture'
  const feedLive = active && link === 'connected'

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [modelError, setModelError] = useState<string | null>(null)
  const [detectedAction, setDetectedAction] = useState<GestureAction | null>(null)
  const [detectedLabel, setDetectedLabel] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const landmarkerPromiseRef = useRef<Promise<HandLandmarker> | null>(null)
  const historyRef = useRef<GestureAction[]>([])
  const lastSeenRef = useRef<number>(0)
  const lastDetectAtRef = useRef<number>(0)
  const lastVideoTsRef = useRef<number>(0)
  const lastEmittedActionRef = useRef<GestureAction | null>(null)

  const clearOverlay = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx?.clearRect(0, 0, canvas.width, canvas.height)
  }, [])

  const ensureLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current
    if (landmarkerPromiseRef.current) return landmarkerPromiseRef.current

    setModelState('loading')
    setModelError(null)

    const promise = (async () => {
      const vision = await import('@mediapipe/tasks-vision')
      const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm')

      const baseOptions = {
        modelAssetPath: '/models/hand_landmarker.task',
      }

      const commonOptions = {
        runningMode: 'VIDEO' as const,
        numHands: 1,
        minHandDetectionConfidence: 0.65,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      }

      let instance: HandLandmarker
      try {
        instance = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { ...baseOptions, delegate: 'GPU' },
          ...commonOptions,
        })
      } catch {
        instance = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { ...baseOptions, delegate: 'CPU' },
          ...commonOptions,
        })
      }

      landmarkerRef.current = instance
      setModelState('ready')
      return instance
    })().catch((err: unknown) => {
      landmarkerPromiseRef.current = null
      setModelState('error')
      const message = err instanceof Error ? err.message : 'Unable to load MediaPipe hand model.'
      setModelError(message)
      throw err
    })

    landmarkerPromiseRef.current = promise
    return promise
  }, [])

  const syncVideoStream = useCallback((stream: MediaStream | null) => {
    if (videoRef.current) {
      if (stream) {
        videoRef.current.srcObject = stream
        videoRef.current.play().catch((e) => console.log('Autoplay deferred:', e))
      } else {
        videoRef.current.srcObject = null
      }
    }
  }, [])

  const startCamera = useCallback(async () => {
    setCameraLoading(true)
    setCameraError(null)

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API is not supported in this browser or requires localhost.')
      setCameraLoading(false)
      return
    }

    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        }),
        ensureLandmarker().catch(() => null),
      ])

      streamRef.current = stream
      syncVideoStream(stream)
      historyRef.current = []
      lastSeenRef.current = performance.now()
      lastEmittedActionRef.current = null
      setCameraActive(true)
      setCameraLoading(false)
    } catch (err: unknown) {
      setCameraLoading(false)
      setCameraActive(false)
      const error = err as { name?: string; message?: string }
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setCameraError('Camera access blocked. Click the lock/camera icon in your address bar to allow.')
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setCameraError('No webcam detected on your laptop.')
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        setCameraError('Camera is in use by another app (Zoom, Teams, or Windows Camera). Close it and try again.')
      } else {
        setCameraError(error.message || 'Unable to open laptop camera.')
      }
    }
  }, [ensureLandmarker, syncVideoStream])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    syncVideoStream(null)
    clearOverlay()
    historyRef.current = []
    lastEmittedActionRef.current = null
    setDetectedAction(null)
    setDetectedLabel(null)
    setCameraActive(false)
    setCameraLoading(false)
    setGestureCommand({ direction: 'stop', steering: 0, gesture: undefined })
  }, [clearOverlay, setGestureCommand, syncVideoStream])

  // Attach stream whenever videoRef becomes available or cameraActive changes
  useEffect(() => {
    if (cameraActive && streamRef.current) {
      syncVideoStream(streamRef.current)
    }
  }, [cameraActive, syncVideoStream])

  // Auto-start camera when switching into Gesture Mode
  useEffect(() => {
    if (active && !cameraActive && !cameraError) {
      startCamera()
    } else if (!active && cameraActive) {
      stopCamera()
    }
  }, [active, cameraActive, cameraError, startCamera, stopCamera])

  const processFrame = useEffectEvent((now: number) => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const landmarker = landmarkerRef.current
    if (!video || !canvas || !landmarker) return
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return
    if (now - lastDetectAtRef.current < DETECT_INTERVAL_MS) return
    lastDetectAtRef.current = now

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
    }

    const timestampMs = Math.max(lastVideoTsRef.current + 1, Math.round(now))
    lastVideoTsRef.current = timestampMs

    const result = landmarker.detectForVideo(video, timestampMs)
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }

    const landmarks = result.landmarks?.[0]
    if (landmarks) {
      lastSeenRef.current = now
      if (ctx) {
        drawHandLandmarks(ctx, landmarks, canvas.width, canvas.height)
      }

      const prediction = recogniseHandGesture(landmarks, false)
      historyRef.current.push(prediction.action)
      if (historyRef.current.length > STABLE_FRAMES) {
        historyRef.current.shift()
      }

      const isStable =
        historyRef.current.length === STABLE_FRAMES &&
        historyRef.current.every((item) => item === prediction.action)

      if (isStable) {
        setDetectedAction(prediction.action)
        setDetectedLabel(prediction.label)
        if (active && !estop) {
          setGestureCommand({
            direction: prediction.direction,
            steering: prediction.steering,
            gesture: prediction.label,
          })
          lastEmittedActionRef.current = prediction.action
        }
      }
    } else {
      historyRef.current = []
      if (now - lastSeenRef.current > HAND_TIMEOUT_MS && lastEmittedActionRef.current !== 'stop') {
        lastEmittedActionRef.current = 'stop'
        setDetectedAction('stop')
        setDetectedLabel('Hand lost — Stop')
        if (active) {
          setGestureCommand({
            direction: 'stop',
            steering: 0,
            gesture: 'Hand lost — Stop',
          })
        }
      }
    }
  })

  // Real-time MediaPipe inference loop while camera is active
  useEffect(() => {
    if (!cameraActive || modelState !== 'ready') return
    let rafId = 0
    const tick = (now: number) => {
      processFrame(now)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [cameraActive, modelState])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
      landmarkerRef.current?.close()
      landmarkerRef.current = null
    }
  }, [])

  const shownGesture =
    detectedLabel ?? activeGesture ?? (modelState === 'loading' ? 'Loading MediaPipe…' : 'Tracking hand…')

  return (
    <Panel
      title="Gesture buddy"
      subtitle="Laptop camera + MediaPipe"
      icon={Hand}
      tone="pink"
      id="gesture"
      action={
        <div className="flex items-center gap-2">
          {cameraActive && (
            <span className="flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-mint-deep">
              <span className="size-2 rounded-full bg-mint-deep motion-safe:animate-pulse" />
              {modelState === 'loading' ? 'Loading AI' : 'Cam On'}
            </span>
          )}
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-bold',
              feedLive ? 'bg-mint' : 'bg-secondary text-muted-foreground',
            )}
          >
            {feedLive ? (demoMode ? 'Demo feed' : 'Live') : 'Standby'}
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Camera container — <video> is always mounted in the DOM to avoid ref detachment bugs */}
        <div className="relative overflow-hidden rounded-3xl border bg-secondary">
          <div className={cn('relative aspect-video w-full overflow-hidden bg-black', !cameraActive && 'hidden')}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
              className="h-full w-full object-cover -scale-x-100"
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover -scale-x-100"
              aria-hidden="true"
            />
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              <span className="size-2 rounded-full bg-destructive motion-safe:animate-ping" />
              <span>{modelState === 'ready' ? 'MediaPipe Active' : 'Laptop Camera Active'}</span>
            </div>
            <div className="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              Last: {shownGesture}
            </div>
          </div>

          {!cameraActive && (
            <div
              className={cn(
                'flex items-center gap-3 p-3 transition-colors',
                feedLive ? 'bg-lavender/60' : 'bg-secondary',
              )}
            >
              <Image
                src="/images/gesture-laptop.png"
                alt=""
                width={1408}
                height={768}
                className={cn('illustration-fade w-32 shrink-0 mix-blend-multiply', feedLive && 'motion-safe:animate-float')}
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-muted-foreground">Last gesture{demoMode && feedLive && ' · demo'}</p>
                <p className="font-display text-xl leading-tight font-semibold" aria-live="polite">
                  {feedLive ? (activeGesture ?? 'Waiting for gesture…') : active ? 'Camera is off' : 'Gesture mode is off'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Camera Toggle Button & Error Message */}
        {(cameraError || modelError) && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs leading-relaxed text-destructive">
            <p className="font-bold">{cameraError ? 'Camera access notice:' : 'MediaPipe notice:'}</p>
            <p className="mt-0.5">{cameraError ?? modelError}</p>
          </div>
        )}

        <div className="flex items-center gap-2">
          {cameraActive ? (
            <button
              type="button"
              onClick={stopCamera}
              className="pressable inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border bg-card text-xs font-bold transition-colors hover:bg-secondary"
            >
              <CameraOff className="size-4" strokeWidth={2.25} />
              Turn Off Laptop Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={startCamera}
              disabled={cameraLoading}
              className="pressable inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-xs font-bold text-primary-foreground disabled:opacity-60"
            >
              {cameraLoading ? (
                <>
                  <RefreshCw className="size-4 motion-safe:animate-spin" />
                  Starting Camera…
                </>
              ) : (
                <>
                  <Camera className="size-4" strokeWidth={2.25} />
                  Turn On Laptop Camera
                </>
              )}
            </button>
          )}
        </div>

        {/* Recognized Gestures List */}
        <ul className="flex flex-col gap-1.5">
          {GESTURES.map(({ actionId, gesture, action, icon: Icon, tone }) => {
            const isHighlighted = active && detectedAction === actionId
            return (
              <li
                key={gesture}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-secondary',
                  isHighlighted && 'bg-secondary ring-1 ring-foreground/15',
                )}
              >
                <span className="flex items-center gap-3 text-sm font-semibold">
                  <span className={cn('flex size-7 items-center justify-center rounded-full', TONE_BG[tone])}>
                    <Icon className="size-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {gesture}
                </span>
                <span className="text-xs font-bold text-muted-foreground">{action}</span>
              </li>
            )
          })}
        </ul>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Show your hand to your laptop webcam. The app recognizes gestures with MediaPipe and sends drive commands to
          the ESP32.
        </p>
      </div>
    </Panel>
  )
}
