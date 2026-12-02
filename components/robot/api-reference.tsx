import { Cpu } from 'lucide-react'
import { Panel } from './panel'

const ENDPOINTS = [
  { path: '/status', desc: 'JSON telemetry: mode, direction, speed, steering, batteryPercent, batteryVoltage, estop, gesture, uptimeMs, rssi (all optional).' },
  { path: '/drive?dir=forward&speed=60&steer=-15', desc: 'dir = forward | reverse | stop · speed 0–100 · steer −30 (left) to 30 (right). Resent every 150 ms while moving.' },
  { path: '/stop', desc: 'Emergency stop: cut motors, center steering, latch until /reset.' },
  { path: '/reset', desc: 'Release the emergency-stop latch.' },
  { path: '/mode?value=app', desc: 'value = app | gesture. Ignore /drive from the non-active source.' },
]

export function ApiReference() {
  return (
    <Panel title="ESP32 recipe" subtitle="HTTP endpoints to flash" icon={Cpu} tone="mint" id="api">
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col gap-3">
          {ENDPOINTS.map((endpoint) => (
            <li key={endpoint.path} className="flex flex-col gap-1">
              <code className="w-fit rounded-xl bg-lavender/60 px-2.5 py-1 font-mono text-xs font-semibold break-all">
                GET {endpoint.path}
              </code>
              <p className="text-xs leading-relaxed text-muted-foreground">{endpoint.desc}</p>
            </li>
          ))}
        </ul>
        <div className="rounded-2xl bg-mint/60 p-3 text-xs leading-relaxed">
          <p className="font-bold">Firmware safety checklist</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Watchdog: stop motors if no /drive arrives for 500 ms.</li>
            <li>
              Send <code className="font-semibold">Access-Control-Allow-Origin: *</code> on every response.
            </li>
            <li>Treat a direction change (forward ↔ reverse) as stop first.</li>
          </ul>
        </div>
      </div>
    </Panel>
  )
}
