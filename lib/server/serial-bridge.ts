import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'

export interface SerialPortInfo {
  port: string
  description: string
}

interface PendingRequest {
  resolve: (value: Record<string, unknown>) => void
  reject: (reason: Error) => void
  timer: ReturnType<typeof setTimeout>
}

class SerialBridgeManager {
  private proc: ChildProcessWithoutNullStreams | null = null
  private stdoutBuffer = ''
  private nextId = 1
  private queue: Promise<void> = Promise.resolve()
  private pending = new Map<number, PendingRequest>()

  private ensureProcess() {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
      return this.proc
    }

    const scriptPath = path.join(process.cwd(), 'scripts', 'serial_bridge.py')
    const proc = spawn('python', ['-u', scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })

    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', (chunk: string) => {
      this.stdoutBuffer += chunk
      let newlineIdx = this.stdoutBuffer.indexOf('\n')
      while (newlineIdx !== -1) {
        const line = this.stdoutBuffer.slice(0, newlineIdx).trim()
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1)
        if (line) this.handleLine(line)
        newlineIdx = this.stdoutBuffer.indexOf('\n')
      }
    })

    proc.on('exit', () => {
      this.proc = null
      for (const [id, entry] of this.pending.entries()) {
        clearTimeout(entry.timer)
        entry.reject(new Error('Serial bridge process exited unexpectedly'))
        this.pending.delete(id)
      }
    })

    this.proc = proc
    return proc
  }

  private handleLine(line: string) {
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(line) as Record<string, unknown>
    } catch {
      return
    }
    const id = typeof parsed.id === 'number' ? parsed.id : null
    if (id === null) return
    const entry = this.pending.get(id)
    if (!entry) return
    clearTimeout(entry.timer)
    this.pending.delete(id)
    if (parsed.ok) {
      entry.resolve(parsed)
    } else {
      entry.reject(new Error(typeof parsed.error === 'string' ? parsed.error : 'Serial command failed'))
    }
  }

  /** Serializes all bridge calls so concurrent polls and drive ticks never interleave on UART. */
  request(payload: Record<string, unknown>, timeoutMs = 4000): Promise<Record<string, unknown>> {
    const task = this.queue.then(
      () =>
        new Promise<Record<string, unknown>>((resolve, reject) => {
          const proc = this.ensureProcess()
          const id = this.nextId++
          const timer = setTimeout(() => {
            this.pending.delete(id)
            reject(new Error('Serial bridge request timed out'))
          }, timeoutMs)

          this.pending.set(id, { resolve, reject, timer })
          proc.stdin.write(`${JSON.stringify({ ...payload, id })}\n`, 'utf8', (err) => {
            if (err) {
              clearTimeout(timer)
              this.pending.delete(id)
              reject(err)
            }
          })
        }),
    )

    this.queue = task.then(
      () => undefined,
      () => undefined,
    )
    return task
  }
}

const globalForSerial = globalThis as typeof globalThis & {
  __robotSerialBridge?: SerialBridgeManager
}

export function getSerialBridge(): SerialBridgeManager {
  if (!globalForSerial.__robotSerialBridge) {
    globalForSerial.__robotSerialBridge = new SerialBridgeManager()
  }
  return globalForSerial.__robotSerialBridge
}
