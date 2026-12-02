import type { NextRequest } from 'next/server'
import { getSerialBridge } from '@/lib/server/serial-bridge'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PORT_PATTERN = /^(COM\d+|\/dev\/(tty|cu)\.[A-Za-z0-9._-]+)$/i

export async function GET() {
  try {
    const result = await getSerialBridge().request({ op: 'ports' })
    return Response.json({ ports: result.ports ?? [] })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to list COM ports'
    return Response.json({ error: msg }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const action = typeof body.action === 'string' ? body.action : ''
  const bridge = getSerialBridge()

  try {
    if (action === 'connect') {
      const port = typeof body.port === 'string' ? body.port.trim() : ''
      if (!PORT_PATTERN.test(port)) {
        return Response.json({ error: 'Invalid serial port name (e.g. COM5)' }, { status: 400 })
      }
      const res = await bridge.request({ op: 'connect', port, baud: 115200 }, 5000)
      return Response.json({ ok: true, port: res.port, status: res.status })
    }

    if (action === 'disconnect') {
      await bridge.request({ op: 'disconnect' })
      return Response.json({ ok: true })
    }

    if (action === 'status') {
      const res = await bridge.request({ op: 'command', payload: { cmd: 'status' } })
      return Response.json(res.data ?? {})
    }

    if (action === 'drive') {
      const payload: Record<string, unknown> = {
        cmd: 'drive',
        dir: typeof body.direction === 'string' ? body.direction : 'stop',
        speed: typeof body.speed === 'number' ? Math.round(body.speed) : 0,
        steer: typeof body.steering === 'number' ? Math.round(body.steering) : 0,
      }
      if (typeof body.gesture === 'string' && body.gesture) payload.gesture = body.gesture
      if (typeof body.source === 'string' && body.source) payload.source = body.source
      const res = await bridge.request({ op: 'command', payload })
      return Response.json(res.data ?? { ok: true })
    }

    if (action === 'stop') {
      const res = await bridge.request({ op: 'command', payload: { cmd: 'stop' } })
      return Response.json(res.data ?? { estop: true })
    }

    if (action === 'reset') {
      const res = await bridge.request({ op: 'command', payload: { cmd: 'reset' } })
      return Response.json(res.data ?? { estop: false })
    }

    if (action === 'mode') {
      const value = body.value === 'gesture' ? 'gesture' : 'app'
      const res = await bridge.request({ op: 'command', payload: { cmd: 'mode', value } })
      return Response.json(res.data ?? { mode: value })
    }

    return Response.json({ error: 'Unsupported action' }, { status: 400 })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Serial communication error'
    return Response.json({ error: msg }, { status: 502 })
  }
}
