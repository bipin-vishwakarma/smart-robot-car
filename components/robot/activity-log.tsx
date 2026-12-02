import { NotebookPen } from 'lucide-react'
import type { LogEntry, LogLevel } from '@/lib/robot/types'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

const LEVEL_DOT: Record<LogLevel, string> = {
  info: 'bg-sky-deep',
  success: 'bg-mint-deep',
  warn: 'bg-butter-deep',
  error: 'bg-destructive',
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function ActivityLog({ logs }: { logs: LogEntry[] }) {
  return (
    <Panel title="Trip diary" subtitle="What just happened" icon={NotebookPen} tone="butter" id="log">
      <ol className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1 text-sm" aria-live="polite">
        {logs.length === 0 && <li className="text-muted-foreground">Nothing yet. Connect to begin!</li>}
        {logs.map((entry) => (
          <li key={entry.id} className="flex items-start gap-3">
            <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', LEVEL_DOT[entry.level])} aria-hidden="true" />
            <span className={cn('flex-1 leading-snug', entry.level === 'error' && 'font-semibold text-destructive')}>
              {entry.message}
            </span>
            <time
              className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums"
              dateTime={new Date(entry.time).toISOString()}
            >
              {timeFormat.format(entry.time)}
            </time>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
