import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Tone = 'butter' | 'pink' | 'lavender' | 'mint' | 'sky'

export const TONE_BG: Record<Tone, string> = {
  butter: 'bg-butter',
  pink: 'bg-pink',
  lavender: 'bg-lavender',
  mint: 'bg-mint',
  sky: 'bg-sky',
}

export const TONE_DOT: Record<Tone, string> = {
  butter: 'bg-butter-deep',
  pink: 'bg-pink-deep',
  lavender: 'bg-lavender-deep',
  mint: 'bg-mint-deep',
  sky: 'bg-sky-deep',
}

interface PanelProps {
  title: string
  subtitle?: string
  icon?: LucideIcon
  tone?: Tone
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
  id?: string
}

export function Panel({ title, subtitle, icon: Icon, tone = 'lavender', action, className, children, id }: PanelProps) {
  const headingId = id ? `${id}-heading` : undefined
  return (
    <section
      aria-labelledby={headingId}
      className={cn('soft-shadow flex flex-col rounded-[1.75rem] border bg-card p-5', className)}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {Icon && (
            <span
              className={cn(
                'flex size-10 shrink-0 -rotate-6 items-center justify-center rounded-2xl transition-transform hover:rotate-6',
                TONE_BG[tone],
              )}
            >
              <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
            </span>
          )}
          <div className="leading-tight">
            <h2 id={headingId} className="text-lg font-semibold">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {action}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  )
}
