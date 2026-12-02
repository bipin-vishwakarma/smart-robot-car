import type { NextRequest } from 'next/server';
import { createEsp32Client, isValidHost, normalizeHost } from '@/lib/robot/esp32-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const hostParam = url.searchParams.get('host');
  const host = hostParam ? normalizeHost(hostParam) : '192.168.4.1';
  if (!isValidHost(host)) {
    return new Response(JSON.stringify({ error: 'Invalid host' }), { status: 400 });
  }
  const client = createEsp32Client(host);
  try {
    const status = await client.getStatus();
    return new Response(JSON.stringify(status), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return new Response(JSON.stringify({ error: msg }), { status: 502 });
  }
}
