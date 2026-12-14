import { NextResponse } from 'next/server';
import { getSessionCookieOptions } from '@/lib/server/session';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(getSessionCookieOptions().name, '', {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });
  return response;
}
