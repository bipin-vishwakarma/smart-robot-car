import { Car, FlaskConical, Usb } from 'lucide-react'
import type { ConnectionTransport, LinkStatus } from '@/lib/robot/types'
import { cn } from '@/lib/utils'

const LINK_LABEL: Record<LinkStatus, string> = {
  disconnected: 'Offline',
  connecting: 'Connecting',
  connected: 'Online',
  lost: 'Signal lost',
}

export function AppHeader({
  link,
  demoMode,
  transport,
}: {
  link: LinkStatus
  demoMode: boolean
  transport?: ConnectionTransport
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex size-11 -rotate-6 items-center justify-center rounded-2xl bg-pink transition-transform hover:rotate-6">
            <Car className="size-6" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <h1 className="text-lg font-semibold tracking-tight whitespace-nowrap sm:text-xl">Smart Robot Car</h1>
            <p className="text-xs text-muted-foreground">
              ESP32 · 4WD<span className="hidden sm:inline"> · Ackermann steering</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {demoMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-butter px-3 py-1 text-xs font-bold whitespace-nowrap">
              <FlaskConical className="size-3.5" aria-hidden="true" />
              Demo Mode
            </span>
          )}
          {transport === 'serial' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky px-3 py-1 text-xs font-bold whitespace-nowrap">
              <Usb className="size-3.5" aria-hidden="true" />
              USB COM
            </span>
          )}
          <span
            className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-bold"
            role="status"
          >
            <span className="relative flex size-2.5" aria-hidden="true">
              {(link === 'connected' || link === 'connecting' || link === 'lost') && (
                <span
                  className={cn(
                    'absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping',
                    link === 'connected' && 'bg-mint-deep',
                    link === 'connecting' && 'bg-butter-deep',
                    link === 'lost' && 'bg-destructive',
                  )}
                />
              )}
              <span
                className={cn(
                  'relative size-2.5 rounded-full',
                  link === 'connected' && 'bg-mint-deep',
                  link === 'connecting' && 'bg-butter-deep',
                  link === 'lost' && 'bg-destructive',
                  link === 'disconnected' && 'bg-muted-foreground/40',
                )}
              />
            </span>
            <span className="hidden sm:inline">{LINK_LABEL[link]}</span>
            <span className="sr-only sm:hidden">{LINK_LABEL[link]}</span>
          </span>
        </div>
      </div>
    </header>
  )
}
