import type { NextRequest } from 'next/server';
import { createEsp32Client, isValidHost, normalizeHost } from '@/lib/robot/esp32-client';

export const runtime = 'edge';

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const hostParam = url.searchParams.get('host');
  const host = hostParam ? normalizeHost(hostParam) : '192.168.4.1';
  if (!isValidHost(host)) {
    return new Response(JSON.stringify({ error: 'Invalid host' }), { status: 400 });
  }
  const client = createEsp32Client(host);
  try {
    const body = await request.json();
    const { direction, speed, steering } = body;
    if (!direction || typeof speed !== 'number' || typeof steering !== 'number') {
      return new Response(JSON.stringify({ error: 'Missing or malformed command parameters' }), { status: 400 });
    }
    await client.drive({ direction, speed, steering });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return new Response(JSON.stringify({ error: msg }), { status: 502 });
  }
}
