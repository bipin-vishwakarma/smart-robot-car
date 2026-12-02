'use client'

import { FlaskConical, Plug, RefreshCw, Unplug, Usb, Wifi, WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import type { RobotController } from '@/hooks/use-robot-controller'
import type { ConnectionTransport } from '@/lib/robot/types'
import { cn } from '@/lib/utils'
import { Panel } from './panel'

const subscribeNoop = () => () => {}

const TRANSPORTS: { id: ConnectionTransport; label: string; icon: typeof Usb }[] = [
  { id: 'serial', label: 'USB COM', icon: Usb },
  { id: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { id: 'demo', label: 'Demo', icon: FlaskConical },
]

export function ConnectionPanel({ robot }: { robot: RobotController }) {
  const {
    host,
    setHost,
    serialPort,
    setSerialPort,
    availablePorts,
    portsLoading,
    refreshPorts,
    transport,
    changeTransport,
    demoMode,
    link,
    connect,
    disconnect,
    simulatedDrop,
    toggleSimulatedDrop,
  } = robot
  const isHttps = useSyncExternalStore(
    subscribeNoop,
    () => window.location.protocol === 'https:',
    () => false,
  )
  const busy = link === 'connecting'
  const active = link === 'connected' || link === 'lost'

  const connectLabel = busy
    ? 'Connecting…'
    : active
      ? 'Disconnect'
      : transport === 'demo'
        ? 'Start demo'
        : transport === 'serial'
          ? serialPort
            ? `Connect via ${serialPort}`
            : 'Connect via COM port'
          : 'Connect to ESP32'

  return (
    <Panel
      title="Robot link"
      subtitle={
        transport === 'serial'
          ? 'Direct USB serial (115200 baud)'
          : transport === 'wifi'
            ? 'Talk to your ESP32 over HTTP'
            : 'Simulated ESP32 in browser'
      }
      icon={transport === 'serial' ? Usb : transport === 'demo' ? FlaskConical : Wifi}
      tone="sky"
      id="connection"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (active) disconnect()
          else connect()
        }}
      >
        <div role="radiogroup" aria-label="Connection transport" className="grid grid-cols-3 gap-1.5 rounded-2xl bg-secondary p-1.5">
          {TRANSPORTS.map(({ id, label, icon: Icon }) => {
            const selected = transport === id
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={busy}
                onClick={() => changeTransport(id)}
                className={cn(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-60',
                  selected ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>

        {transport === 'serial' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="esp32-com-port" className="text-sm font-bold">
                COM Port
              </label>
              <button
                type="button"
                onClick={() => refreshPorts()}
                disabled={active || busy || portsLoading}
                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-50"
              >
                <RefreshCw className={cn('size-3', portsLoading && 'animate-spin')} strokeWidth={2.5} aria-hidden="true" />
                Refresh
              </button>
            </div>
            {availablePorts.length > 0 ? (
              <select
                id="esp32-com-port"
                value={serialPort}
                onChange={(event) => setSerialPort(event.target.value)}
                disabled={active || busy}
                className="w-full rounded-2xl border-2 bg-background px-3 py-3 text-sm font-semibold outline-none transition-colors focus:border-lavender-deep disabled:opacity-60"
              >
                {availablePorts.map((item) => (
                  <option key={item.port} value={item.port}>
                    {item.port} — {item.description}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="esp32-com-port"
                value={serialPort}
                onChange={(event) => setSerialPort(event.target.value)}
                disabled={active || busy}
                placeholder="COM5"
                className="w-full rounded-2xl border-2 bg-background px-3 py-3 text-sm font-semibold outline-none transition-colors focus:border-lavender-deep disabled:opacity-60"
              />
            )}
            <p className="text-xs text-muted-foreground">
              {availablePorts.length > 0
                ? 'Drives directly over USB cable (no Wi-Fi setup needed).'
                : 'No COM port detected yet. Plug in your ESP32 USB cable and click Refresh.'}
            </p>
          </div>
        )}

        {transport === 'wifi' && (
          <div className="flex flex-col gap-2">
            <label htmlFor="esp32-host" className="text-sm font-bold">
              ESP32 IP address
            </label>
            <div className="flex items-stretch overflow-hidden rounded-2xl border-2 bg-background transition-colors focus-within:border-lavender-deep">
              <span className="flex items-center bg-secondary px-3 text-xs font-bold text-muted-foreground">http://</span>
              <input
                id="esp32-host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                disabled={active || busy}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="192.168.4.1"
                className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base font-semibold tabular-nums outline-none disabled:opacity-60"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Connect to <code className="font-bold">SmartRobotAP</code> (default <code className="font-bold">192.168.4.1</code>).
            </p>
          </div>
        )}

        {transport === 'demo' && (
          <div className="flex items-center gap-3 rounded-2xl bg-butter/70 px-4 py-3">
            <FlaskConical className="size-5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <div className="leading-tight">
              <p className="text-sm font-bold">Demo Mode</p>
              <p className="text-xs text-warning-foreground/80">Pretend ESP32 in browser, no real hardware</p>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || (transport === 'serial' && !active && !serialPort.trim())}
          style={active ? undefined : ({ '--press-shadow': '#2a1b31' } as React.CSSProperties)}
          className={cn(
            'pressable inline-flex h-13 items-center justify-center gap-2 rounded-full text-base font-bold disabled:opacity-60',
            active ? 'bg-secondary text-foreground' : 'bg-primary text-primary-foreground',
          )}
        >
          {active ? (
            <Unplug className="size-5" strokeWidth={2.25} aria-hidden="true" />
          ) : (
            <Plug className="size-5" strokeWidth={2.25} aria-hidden="true" />
          )}
          {connectLabel}
        </button>

        {demoMode && active && (
          <button
            type="button"
            onClick={toggleSimulatedDrop}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border-2 border-dashed border-butter-deep/50 text-xs font-bold transition-colors hover:bg-butter/40"
          >
            <WifiOff className="size-4" strokeWidth={2.25} aria-hidden="true" />
            {simulatedDrop ? 'Restore demo Wi-Fi' : 'Demo: pretend the Wi-Fi drops'}
          </button>
        )}

        {transport === 'wifi' && isHttps && (
          <p className="rounded-2xl bg-sky/60 p-3 text-xs leading-relaxed">
            <span className="font-bold">Heads up:</span> this page uses HTTPS, so browsers may block plain-HTTP requests
            to the ESP32. For live control, run the app on your local network (e.g.{' '}
            <code className="font-bold">npm run dev</code>) or serve it over HTTP.
          </p>
        )}
      </form>
    </Panel>
  )
}
