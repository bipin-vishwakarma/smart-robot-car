import type { NextRequest } from 'next/server';
import { createEsp32Client, isValidHost, normalizeHost } from '@/lib/robot/esp32-client';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const hostParam = url.searchParams.get('host');
  const host = hostParam ? normalizeHost(hostParam) : '192.168.4.1';
  if (!isValidHost(host)) {
    return new Response(JSON.stringify({ error: 'Invalid host' }), { status: 400 });
  }
  const client = createEsp32Client(host);
  try {
    const dir = request.nextUrl.searchParams.get('dir');
    const speed = request.nextUrl.searchParams.get('speed');
    const steer = request.nextUrl.searchParams.get('steer');
    // The client expects drive({direction, speed, steering})
    await client.drive({ direction: (dir ?? 'stop') as any, speed: Number(speed ?? 0), steering: Number(steer ?? 0) });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return new Response(JSON.stringify({ error: msg }), { status: 502 });
  }
}
