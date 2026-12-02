import type { NextRequest } from 'next/server';

// Server-side camera endpoint.
// In this web app, the laptop camera is accessed directly in the browser via
// standard HTML5 navigator.mediaDevices.getUserMedia() in the Gesture Panel,
// which requires zero server dependencies, works on all platforms (Windows/Mac/Linux),
// and provides instant 60fps video with zero lag.

export async function GET(request: NextRequest) {
  return new Response(
    JSON.stringify({
      message: 'Camera streaming is handled client-side via navigator.mediaDevices.getUserMedia() directly in the browser.',
      status: 'ready'
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    }
  );
}
