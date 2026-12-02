import { Hand, RotateCcw } from 'lucide-react'
import type { RobotController } from '@/hooks/use-robot-controller'
import { cn } from '@/lib/utils'

const STOP_SHADOW = { '--press-shadow': '#a52a43' } as React.CSSProperties

export function EmergencyStop({ robot, variant }: { robot: RobotController; variant: 'panel' | 'bar' }) {
  const { estop, emergencyStop, resetEmergencyStop } = robot

  if (variant === 'bar') {
    return (
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-6xl gap-2">
          <button
            type="button"
            onClick={emergencyStop}
            style={STOP_SHADOW}
            className={cn(
              'pressable inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-destructive font-display text-lg font-semibold text-destructive-foreground',
              estop && 'motion-safe:animate-pulse',
            )}
          >
            <Hand className="size-6" strokeWidth={2.5} aria-hidden="true" />
            {estop ? 'Stopped' : 'Emergency stop'}
          </button>
          {estop && (
            <button
              type="button"
              onClick={resetEmergencyStop}
              className="pressable inline-flex h-14 items-center gap-2 rounded-full bg-mint px-5 text-sm font-bold"
            >
              <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="soft-shadow hidden flex-col items-center justify-center gap-3 rounded-[1.75rem] border bg-card p-5 lg:flex">
      <button
        type="button"
        onClick={emergencyStop}
        aria-describedby="estop-hint"
        style={STOP_SHADOW}
        className={cn(
          'pressable flex size-32 flex-col items-center justify-center gap-1 rounded-full border-[6px] border-pink bg-destructive text-destructive-foreground hover:scale-[1.03]',
          estop && 'motion-safe:animate-pulse',
        )}
      >
        <Hand className="size-9" strokeWidth={2.5} aria-hidden="true" />
        <span className="font-display text-lg leading-none font-semibold">{estop ? 'Stopped' : 'Stop!'}</span>
      </button>
      {estop ? (
        <button
          type="button"
          onClick={resetEmergencyStop}
          className="pressable inline-flex h-9 items-center gap-2 rounded-full bg-mint px-4 text-sm font-bold"
        >
          <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden="true" />
          Reset
        </button>
      ) : (
        <p id="estop-hint" className="text-xs font-semibold text-muted-foreground">
          Shortcut:{' '}
          <kbd className="rounded-md border bg-secondary px-1.5 py-0.5 font-sans text-[11px] font-bold">Space</kbd>
        </p>
      )}
    </div>
  )
}
