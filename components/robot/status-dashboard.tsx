import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Hand,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import type { RobotController } from '@/hooks/use-robot-controller'
import { cn } from '@/lib/utils'
import { TONE_BG, TONE_DOT, type Tone } from './panel'

function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  alert,
}: {
  label: string
  value: string
  detail: string
  icon: LucideIcon
  tone: Tone
  alert?: boolean
}) {
  return (
    <div
      className={cn(
        'group flex flex-col gap-3 rounded-3xl p-4 transition-transform hover:-translate-y-0.5',
        alert ? 'bg-destructive text-destructive-foreground' : TONE_BG[tone],
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold opacity-80">{label}</span>
        <span
          className={cn(
            'flex size-8 items-center justify-center rounded-full transition-transform group-hover:rotate-12',
            alert ? 'bg-white/20' : 'bg-card/70',
          )}
        >
          <Icon className="size-4" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </div>
      <div>
        <p className="font-display text-2xl leading-none font-semibold">{value}</p>
        <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs font-semibold opacity-75">
          {!alert && <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[tone])} aria-hidden="true" />}
          {detail}
        </p>
      </div>
    </div>
  )
}

function formatUptime(ms?: number) {
  if (ms === undefined) return '—'
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`
}

export function StatusDashboard({ robot }: { robot: RobotController }) {
  const { link, status, latency, mode, estop, demoMode, transport, serialPort } = robot

  const battery = status?.batteryPercent
  const BatteryIcon =
    battery === undefined
      ? Battery
      : battery < 20
        ? BatteryWarning
        : battery < 40
          ? BatteryLow
          : battery < 75
            ? BatteryMedium
            : BatteryFull

  const connected = link === 'connected' || link === 'lost'

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Robot status">
      <StatTile
        label={demoMode ? 'ESP32 · demo' : transport === 'serial' ? 'ESP32 · USB' : 'ESP32'}
        icon={link === 'lost' || link === 'disconnected' ? WifiOff : Wifi}
        value={{ connected: 'Connected', connecting: 'Hold on…', lost: 'Lost', disconnected: 'Offline' }[link]}
        tone="sky"
        alert={link === 'lost'}
        detail={
          connected
            ? transport === 'serial'
              ? `${latency !== null ? `${latency} ms` : '—'} · ${serialPort || 'COM'}`
              : `${latency !== null ? `${latency} ms` : '—'} · ${status?.rssi !== undefined ? `${status.rssi} dBm` : 'RSSI n/a'}`
            : 'Not connected'
        }
      />
      <StatTile
        label="Battery"
        icon={BatteryIcon}
        value={battery !== undefined ? `${battery}%` : 'N/A'}
        tone={battery !== undefined && battery < 30 ? 'butter' : 'mint'}
        detail={
          status?.batteryVoltage !== undefined
            ? `${status.batteryVoltage.toFixed(2)} V`
            : link === 'connected'
              ? 'Not reported'
              : 'Waiting…'
        }
      />
      <StatTile
        label="Control mode"
        icon={mode === 'app' ? Smartphone : Hand}
        value={mode === 'app' ? 'Phone' : 'Gesture'}
        tone="lavender"
        detail={mode === 'app' ? 'Touch & keyboard' : 'Laptop camera'}
      />
      <StatTile
        label="Safety"
        icon={estop ? ShieldAlert : ShieldCheck}
        value={estop ? 'E-Stop' : link === 'lost' ? 'Halted' : 'All good'}
        tone="pink"
        alert={estop}
        detail={`Uptime ${formatUptime(status?.uptimeMs)}`}
      />
    </div>
  )
}

export function HeroCard({ robot }: { robot: RobotController }) {
  const { link, estop, displayDirection, mode } = robot
  const moving = link === 'connected' && displayDirection !== 'stop'

  const { title, message } = estop
    ? { title: 'Taking a breather', message: 'Emergency stop is on. Reset it when everything looks safe.' }
    : link === 'lost'
      ? { title: 'Oops, lost you!', message: 'The Wi-Fi signal dropped, so I stopped right away. Reconnecting…' }
      : link === 'connecting'
        ? { title: 'Waking up…', message: 'Saying hello to the ESP32 over Wi-Fi.' }
        : link === 'disconnected'
          ? { title: 'Zzz… napping', message: 'Connect to your ESP32 below and we can go for a spin.' }
          : moving
            ? {
                title: displayDirection === 'forward' ? 'Wheee, off we go!' : 'Backing up, beep beep',
                message: 'Let go of the controls and I stop straight away.',
              }
            : mode === 'gesture'
              ? { title: 'Watching your hands', message: 'Your laptop is in charge. Wave to steer me around.' }
              : { title: 'Ready to roll!', message: 'Press and hold an arrow to drive. Space bar stops everything.' }

  return (
    <div className="soft-shadow relative flex items-center gap-4 overflow-hidden rounded-[1.75rem] border bg-card p-5 sm:gap-6 sm:p-6">
      <div
        className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-butter/60"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-12 left-1/3 size-28 rounded-full bg-sky/50"
        aria-hidden="true"
      />
      <div className="relative min-w-0 flex-1">
        <p className="text-xs font-bold tracking-wide text-muted-foreground">Hi there, driver</p>
        <h2 className="mt-1 text-2xl leading-tight font-semibold text-balance sm:text-3xl" aria-live="polite">
          {title}
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-pretty text-muted-foreground">{message}</p>
      </div>
      <Image
        src="/images/car-mascot.png"
        alt="Illustrated pink robot car with a smiling face"
        width={1408}
        height={768}
        priority
        className={cn(
          'illustration-fade relative w-40 shrink-0 mix-blend-multiply transition-opacity duration-500 sm:w-64',
          moving && 'motion-safe:animate-bob',
          link === 'disconnected' && 'opacity-60',
          !moving && link === 'connected' && 'motion-safe:animate-float',
        )}
      />
    </div>
  )
}
