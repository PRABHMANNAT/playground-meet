import { NextResponse } from 'next/server';
import { googleConfig, startGoogle } from '@/lib/google-auth';
import { limit } from '@/lib/rate-limit';

export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const challenge = searchParams.get('challenge');
  const config = googleConfig();
  if (process.env.VERCEL_ENV !== 'production' || origin !== 'https://meet.tryplayground.net' ||
      !config || !challenge || !/^[a-f0-9]{64}$/.test(challenge)) {
    return new Response(null, { status: 400 });
  }
  await limit('google-auth-global', 200);
  const url = await startGoogle(config, {
    origin, mode: 'login', returnPage: '/', workspaceChallenge: challenge,
  });
  return NextResponse.redirect(url, {
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
