'use client'

import { FlaskConical } from 'lucide-react'
import { useRobotController } from '@/hooks/use-robot-controller'
import { ActivityLog } from './activity-log'
import { ApiReference } from './api-reference'
import { AppHeader } from './app-header'
import { ConnectionPanel } from './connection-panel'
import { EmergencyStop } from './emergency-stop'
import { GesturePanel } from './gesture-panel'
import { ModeSelector } from './mode-selector'
import { RemoteControl } from './remote-control'
import { HeroCard, StatusDashboard } from './status-dashboard'

export function RobotApp() {
  const robot = useRobotController()

  return (
    <div className="min-h-dvh pb-28 lg:pb-12">
      <AppHeader link={robot.link} demoMode={robot.demoMode} transport={robot.transport} />

      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-5 sm:py-8">
        {robot.demoMode && (
          <p className="flex items-start gap-2 rounded-2xl border-2 border-dashed border-butter-deep/50 bg-butter/50 px-4 py-2.5 text-xs leading-relaxed sm:text-sm">
            <FlaskConical className="mt-0.5 size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <span>
              <strong className="font-bold">Demo Mode:</strong> the ESP32, battery, telemetry and gesture feed are
              simulated in your browser. Nothing reaches real hardware. Switch it off in the Wi-Fi link card to connect.
            </span>
          </p>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
          <HeroCard robot={robot} />
          <EmergencyStop robot={robot} variant="panel" />
        </div>

        <StatusDashboard robot={robot} />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-5">
            <RemoteControl robot={robot} />
            <div className="grid items-start gap-5 md:grid-cols-2">
              <ActivityLog logs={robot.logs} />
              <ApiReference />
            </div>
          </div>
          <div className="flex flex-col gap-5 max-lg:-order-1">
            <ConnectionPanel robot={robot} />
            <ModeSelector robot={robot} />
            <GesturePanel robot={robot} />
          </div>
        </div>

        <p className="pt-2 text-center text-xs font-semibold text-muted-foreground">
          Made for tinkerers · drive gently
        </p>
      </main>

      <EmergencyStop robot={robot} variant="bar" />
    </div>
  )
}
