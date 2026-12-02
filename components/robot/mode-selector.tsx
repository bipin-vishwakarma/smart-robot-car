'use client'

import { Check, Hand, Smartphone, ToggleLeft, type LucideIcon } from 'lucide-react'
import type { RobotController } from '@/hooks/use-robot-controller'
import type { ControlMode } from '@/lib/robot/types'
import { cn } from '@/lib/utils'
import { Panel, TONE_BG, type Tone } from './panel'

const MODES: { value: ControlMode; title: string; description: string; icon: LucideIcon; tone: Tone }[] = [
  {
    value: 'app',
    title: 'Phone app',
    description: 'Drive with the big buttons or your keyboard.',
    icon: Smartphone,
    tone: 'sky',
  },
  {
    value: 'gesture',
    title: 'Hand gestures',
    description: 'Your laptop camera reads your hand with MediaPipe.',
    icon: Hand,
    tone: 'lavender',
  },
]

export function ModeSelector({ robot }: { robot: RobotController }) {
  const { mode, changeMode, modeChanging } = robot

  return (
    <Panel title="Control mode" subtitle="Who gets the wheel?" icon={ToggleLeft} tone="lavender" id="mode">
      <div role="radiogroup" aria-label="Control mode" className="grid grid-cols-2 gap-3">
        {MODES.map(({ value, title, description, icon: Icon, tone }) => {
          const selected = mode === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={modeChanging}
              onClick={() => changeMode(value)}
              className={cn(
                'relative flex flex-col items-start gap-3 rounded-3xl border-2 p-4 text-left transition-all disabled:opacity-60',
                selected
                  ? cn(TONE_BG[tone], 'border-foreground/80 shadow-[0_4px_0] shadow-foreground/80')
                  : 'border-border bg-background hover:-translate-y-0.5 hover:border-foreground/20',
              )}
            >
              {selected && (
                <span className="absolute -top-2 -right-2 flex size-7 rotate-12 items-center justify-center rounded-full bg-foreground text-background motion-safe:animate-wiggle">
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                </span>
              )}
              <span
                className={cn(
                  'flex size-11 items-center justify-center rounded-2xl',
                  selected ? 'bg-card' : TONE_BG[tone],
                )}
              >
                <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-display text-base leading-tight font-semibold">{title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{description}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Switching always stops the car first, and only one mode can drive at a time.
      </p>
    </Panel>
  )
}
