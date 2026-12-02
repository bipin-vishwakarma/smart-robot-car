import { ackermannWheelAngles } from '@/lib/robot/ackermann'
import { MAX_STEER_ANGLE, type Direction } from '@/lib/robot/types'
import { cn } from '@/lib/utils'

interface SteeringIndicatorProps {
  angle: number
  direction: Direction
  speed: number
}

const INK = 'var(--foreground)'

function Wheel({ x, y, angle }: { x: number; y: number; angle: number }) {
  return (
    <g transform={`rotate(${angle} ${x} ${y})`} style={{ transition: 'transform 80ms linear' }}>
      <rect x={x - 9} y={y - 18} width={18} height={36} rx={8} fill="var(--mint)" stroke={INK} strokeWidth={3} />
      <rect x={x - 3} y={y - 8} width={6} height={16} rx={3} fill="var(--butter)" />
    </g>
  )
}

export function SteeringIndicator({ angle, direction, speed }: SteeringIndicatorProps) {
  const { left, right } = ackermannWheelAngles(angle)
  const markerPct = ((angle + MAX_STEER_ANGLE) / (MAX_STEER_ANGLE * 2)) * 100
  const bend = (angle / MAX_STEER_ANGLE) * 70
  const moving = direction !== 'stop'

  const pathForward = `M 100 48 Q 100 10 ${100 + bend} -8`
  const pathReverse = `M 100 212 Q 100 250 ${100 - bend} 268`

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-56 rounded-[2rem] bg-sky/50 px-4 py-2">
        <svg
          viewBox="0 -14 200 290"
          className="w-full overflow-visible"
          role="img"
          aria-label={`Steering ${angle.toFixed(0)} degrees`}
        >
          <path
            d={direction === 'reverse' ? pathReverse : pathForward}
            fill="none"
            strokeWidth={5}
            strokeDasharray="2 12"
            strokeLinecap="round"
            stroke={moving ? 'var(--lavender-deep)' : 'rgb(59 42 63 / 0.18)'}
          />

          <line x1={48} y1={84} x2={152} y2={84} stroke={INK} strokeWidth={3} strokeLinecap="round" />
          <line x1={48} y1={180} x2={152} y2={180} stroke={INK} strokeWidth={3} strokeLinecap="round" />

          <Wheel x={48} y={84} angle={left} />
          <Wheel x={152} y={84} angle={right} />
          <Wheel x={48} y={180} angle={0} />
          <Wheel x={152} y={180} angle={0} />

          <rect x={64} y={44} width={72} height={172} rx={30} fill="var(--pink)" stroke={INK} strokeWidth={3} />
          <rect x={74} y={104} width={52} height={68} rx={18} fill="var(--lavender)" stroke={INK} strokeWidth={3} />
          <path d="M 80 112 Q 100 104 120 112" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity={0.7} />

          <g className="motion-safe:animate-blink" style={{ transformOrigin: '100px 70px', transformBox: 'view-box' }}>
            <circle cx={86} cy={70} r={5} fill={INK} />
            <circle cx={114} cy={70} r={5} fill={INK} />
            <circle cx={87.5} cy={68.5} r={1.6} fill="#fff" />
            <circle cx={115.5} cy={68.5} r={1.6} fill="#fff" />
          </g>
          <ellipse cx={78} cy={82} rx={5} ry={3} fill="var(--pink-deep)" opacity={0.5} />
          <ellipse cx={122} cy={82} rx={5} ry={3} fill="var(--pink-deep)" opacity={0.5} />
          <path
            d={moving ? 'M 93 80 Q 100 88 107 80' : 'M 94 81 Q 100 85 106 81'}
            fill="none"
            stroke={INK}
            strokeWidth={2.5}
            strokeLinecap="round"
          />

          <line x1={100} y1={104} x2={100} y2={92} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={100} cy={90} r={4} fill="var(--butter)" stroke={INK} strokeWidth={2} />
        </svg>
      </div>

      <div className="w-full">
        <div className="mb-2 flex justify-between text-xs font-bold text-muted-foreground">
          <span>L {MAX_STEER_ANGLE}°</span>
          <span className="text-foreground">
            {angle === 0 ? 'Straight ahead' : `${angle < 0 ? 'Left' : 'Right'} ${Math.abs(angle).toFixed(0)}°`}
          </span>
          <span>R {MAX_STEER_ANGLE}°</span>
        </div>
        <div className="relative h-3 rounded-full bg-secondary" aria-hidden="true">
          <div className="absolute top-1/2 left-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-border" />
          <div
            className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-sky-deep shadow-sm transition-[left] duration-75"
            style={{ left: `${markerPct}%` }}
          />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-2xl bg-secondary px-2 py-2">
            <dt className="font-semibold text-muted-foreground">Front left</dt>
            <dd className="font-display text-base font-semibold tabular-nums">{left.toFixed(1)}°</dd>
          </div>
          <div className={cn('rounded-2xl px-2 py-2 transition-colors', moving ? 'bg-mint' : 'bg-secondary')}>
            <dt className="font-semibold text-muted-foreground">Drive</dt>
            <dd className="font-display text-base font-semibold tabular-nums">
              {moving ? `${direction === 'forward' ? 'Fwd' : 'Rev'} ${speed}%` : 'Parked'}
            </dd>
          </div>
          <div className="rounded-2xl bg-secondary px-2 py-2">
            <dt className="font-semibold text-muted-foreground">Front right</dt>
            <dd className="font-display text-base font-semibold tabular-nums">{right.toFixed(1)}°</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
