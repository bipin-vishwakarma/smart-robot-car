import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { MAX_STEER_ANGLE, type Direction } from './types'

export type GestureAction = 'forward' | 'reverse' | 'left' | 'right' | 'stop'

export interface GesturePrediction {
  action: GestureAction
  label: string
  direction: Direction
  steering: number
  angleDeg: number
}

const TILT_THRESHOLD_DEG = 22
const FINGER_EXTEND_MARGIN = 0.02

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
]

/**
 * Classifies 21 MediaPipe hand landmarks into robot drive commands.
 *
 * `mirroredSource` should be false when passing raw (unflipped) HTMLVideoElement
 * frames whose preview is visually mirrored via CSS (`-scale-x-100`).
 */
export function recogniseHandGesture(
  landmarks: NormalizedLandmark[],
  mirroredSource = false,
): GesturePrediction {
  const indexExtended = landmarks[8].y < landmarks[6].y - FINGER_EXTEND_MARGIN
  const middleExtended = landmarks[12].y < landmarks[10].y - FINGER_EXTEND_MARGIN
  const ringExtended = landmarks[16].y < landmarks[14].y - FINGER_EXTEND_MARGIN
  const pinkyExtended = landmarks[20].y < landmarks[18].y - FINGER_EXTEND_MARGIN

  const anyExtended = indexExtended || middleExtended || ringExtended || pinkyExtended
  const allExtended = indexExtended && middleExtended && ringExtended && pinkyExtended

  const wrist = landmarks[0]
  const middleMcp = landmarks[9]
  const rawDx = middleMcp.x - wrist.x
  const dx = mirroredSource ? rawDx : -rawDx
  const dy = middleMcp.y - wrist.y
  const angleDeg = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI)

  // 1. Closed fist -> Stop (checked before tilt so a tilted fist never moves)
  if (!anyExtended) {
    return {
      action: 'stop',
      label: 'Fist — Stop',
      direction: 'stop',
      steering: 0,
      angleDeg,
    }
  }

  // 2. Palm tilt -> Steer left / right while driving forward
  if (angleDeg < -TILT_THRESHOLD_DEG) {
    return {
      action: 'left',
      label: 'Tilt left — Steer left',
      direction: 'forward',
      steering: -MAX_STEER_ANGLE,
      angleDeg,
    }
  }

  if (angleDeg > TILT_THRESHOLD_DEG) {
    return {
      action: 'right',
      label: 'Tilt right — Steer right',
      direction: 'forward',
      steering: MAX_STEER_ANGLE,
      angleDeg,
    }
  }

  // 3. Open palm -> Forward
  if (allExtended) {
    return {
      action: 'forward',
      label: 'Open palm — Forward',
      direction: 'forward',
      steering: 0,
      angleDeg,
    }
  }

  // 4. Two fingers (index + middle) -> Reverse
  if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
    return {
      action: 'reverse',
      label: 'Two fingers — Reverse',
      direction: 'reverse',
      steering: 0,
      angleDeg,
    }
  }

  return {
    action: 'stop',
    label: 'Hand steady — Stop',
    direction: 'stop',
    steering: 0,
    angleDeg,
  }
}

export function drawHandLandmarks(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  width: number,
  height: number,
) {
  ctx.lineWidth = 3
  ctx.strokeStyle = '#34d399'
  for (const [start, end] of HAND_CONNECTIONS) {
    const a = landmarks[start]
    const b = landmarks[end]
    if (!a || !b) continue
    ctx.beginPath()
    ctx.moveTo(a.x * width, a.y * height)
    ctx.lineTo(b.x * width, b.y * height)
    ctx.stroke()
  }

  ctx.fillStyle = '#fb7185'
  for (const point of landmarks) {
    ctx.beginPath()
    ctx.arc(point.x * width, point.y * height, 4.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
