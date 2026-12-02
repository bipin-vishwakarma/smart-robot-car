'use client'

import {
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  Bike,
  CircleAlert,
  Gamepad2,
  Lock,
  Rabbit,
  Rocket,
  Sparkles,
  Turtle,
  type LucideIcon,
} from 'lucide-react'
import type { RobotController } from '@/hooks/use-robot-controller'
import type { DriveInput } from '@/lib/robot/types'
import { cn } from '@/lib/utils'
import { Panel, TONE_BG, type Tone } from './panel'
import { SteeringIndicator } from './steering-indicator'

const SPEED_PRESETS: { value: number; label: string; icon: LucideIcon }[] = [
  { value: 25, label: 'Tiny', icon: Turtle },
  { value: 50, label: 'Cruise', icon: Bike },
  { value: 75, label: 'Zippy', icon: Rabbit },
  { value: 100, label: 'Turbo', icon: Rocket },
]

const PRESS_SHADOW: Record<Tone, string> = {
  butter: '#e3c46a',
  pink: '#e7a3b4',
  lavender: '#b3a2e0',
  mint: '#93cfaa',
  sky: '#94c3e6',
}

function DriveButton({
  input,
  label,
  icon: Icon,
  tone,
  active,
  locked,
  onPress,
  onRelease,
  className,
}: {
  input: DriveInput
  label: string
  icon: LucideIcon
  tone: Tone
  active: boolean
  locked: boolean
  onPress: (input: DriveInput) => void
  onRelease: (input: DriveInput) => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      aria-disabled={locked}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        onPress(input)
      }}
      onPointerUp={() => onRelease(input)}
      onPointerCancel={() => onRelease(input)}
      onLostPointerCapture={() => onRelease(input)}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
          event.preventDefault()
          event.stopPropagation()
          onPress(input)
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.stopPropagation()
          onRelease(input)
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
      style={{ '--press-shadow': PRESS_SHADOW[tone] } as React.CSSProperties}
      className={cn(
        'pressable flex aspect-square touch-none flex-col items-center justify-center gap-1 rounded-[1.75rem] select-none',
        'focus-visible:ring-4 focus-visible:ring-ring/40 focus-visible:outline-none',
        TONE_BG[tone],
        locked && 'cursor-not-allowed opacity-45 saturate-50',
        !locked && !active && 'hover:-translate-y-0.5 hover:brightness-[1.02]',
        className,
      )}
    >
      <Icon
        className={cn('size-9 transition-transform sm:size-10', active && 'scale-110')}
        strokeWidth={2.25}
        fill={active ? 'currentColor' : 'none'}
        aria-hidden="true"
      />
      <span className="text-xs font-bold">{label}</span>
    </button>
  )
}

export function RemoteControl({ robot }: { robot: RobotController }) {
  const {
    throttle,
    steerInput,
    steeringAngle,
    displayDirection,
    displaySpeed,
    speed,
    setSpeed,
    press,
    release,
    controlsLocked,
    blockedReason,
    link,
    estop,
    mode,
  } = robot

  const lockMessage =
    link === 'lost'
      ? 'Signal lost, so the car stopped'
      : link !== 'connected'
        ? 'Connect to the ESP32 to start driving'
        : estop
          ? 'Emergency stop is on'
          : mode === 'gesture'
            ? 'Gesture mode: your laptop is driving'
            : null

  const shownSpeed = Math.round(displaySpeed)
  const fillPct = ((speed - 10) / 90) * 100

  return (
    <Panel
      title="Remote control"
      subtitle="Press and hold to drive"
      icon={Gamepad2}
      tone="sky"
      id="remote"
      action={
        <span className="hidden items-center gap-1 text-xs font-semibold text-muted-foreground sm:flex">
          {['W', 'A', 'S', 'D'].map((key) => (
            <kbd key={key} className="rounded-md border bg-secondary px-1.5 py-0.5 font-sans text-[11px] font-bold">
              {key}
            </kbd>
          ))}
          <span className="ml-1">or arrows</span>
        </span>
      }
    >
      <div className="grid gap-8 md:grid-cols-2 md:items-center">
        <SteeringIndicator angle={steeringAngle} direction={displayDirection} speed={shownSpeed} />

        <div className="flex flex-col gap-6">
          <div
            aria-live="polite"
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold',
              blockedReason ? 'bg-butter' : lockMessage ? 'bg-secondary text-muted-foreground' : 'bg-mint',
            )}
          >
            {blockedReason ? (
              <CircleAlert className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            ) : lockMessage ? (
              <Lock className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Sparkles className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            )}
            <span>{blockedReason ?? lockMessage ?? 'Ready! Hold an arrow to go'}</span>
          </div>

          <div className="mx-auto grid w-full max-w-80 grid-cols-3 gap-3">
            <DriveButton
              input="forward"
              label="Forward"
              icon={ArrowBigUp}
              tone="mint"
              active={throttle === 'forward'}
              locked={controlsLocked}
              onPress={press}
              onRelease={release}
              className="col-start-2"
            />
            <DriveButton
              input="left"
              label="Left"
              icon={ArrowBigLeft}
              tone="sky"
              active={steerInput === 'left'}
              locked={controlsLocked}
              onPress={press}
              onRelease={release}
              className="col-start-1 row-start-2"
            />
            <div
              className="col-start-2 row-start-2 flex aspect-square flex-col items-center justify-center rounded-full border-4 border-dashed border-butter bg-card text-center"
              aria-hidden="true"
            >
              <span className="font-display text-3xl leading-none font-semibold tabular-nums">{shownSpeed}</span>
              <span className="text-[11px] font-bold text-muted-foreground">% speed</span>
            </div>
            <DriveButton
              input="right"
              label="Right"
              icon={ArrowBigRight}
              tone="sky"
              active={steerInput === 'right'}
              locked={controlsLocked}
              onPress={press}
              onRelease={release}
              className="col-start-3 row-start-2"
            />
            <DriveButton
              input="reverse"
              label="Reverse"
              icon={ArrowBigDown}
              tone="pink"
              active={throttle === 'reverse'}
              locked={controlsLocked}
              onPress={press}
              onRelease={release}
              className="col-start-2 row-start-3"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-3xl bg-lavender/45 p-4">
            <div className="flex items-center justify-between">
              <label htmlFor="speed" className="text-sm font-bold">
                Speed limit
              </label>
              <span className="rounded-full bg-card px-2.5 py-0.5 font-display text-sm font-semibold tabular-nums">
                {speed}%
              </span>
            </div>
            <input
              id="speed"
              type="range"
              min={10}
              max={100}
              step={5}
              value={speed}
              disabled={mode === 'gesture'}
              onChange={(event) => setSpeed(Number(event.target.value))}
              className="range-slider"
              style={{
                background: `linear-gradient(to right, var(--lavender-deep) ${fillPct}%, var(--card) ${fillPct}%)`,
              }}
            />
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Speed presets">
              {SPEED_PRESETS.map(({ value, label, icon: Icon }) => {
                const selected = speed === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={mode === 'gesture'}
                    onClick={() => setSpeed(value)}
                    aria-pressed={selected}
                    aria-label={`${label}, ${value}%`}
                    className={cn(
                      'group flex flex-col items-center gap-0.5 rounded-2xl py-2 text-xs font-bold transition-all disabled:opacity-40',
                      selected ? 'bg-card shadow-sm' : 'hover:bg-card/60',
                    )}
                  >
                    <Icon
                      className={cn('size-5 transition-transform group-hover:-translate-y-0.5', selected && 'text-lavender-deep')}
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  )
}
