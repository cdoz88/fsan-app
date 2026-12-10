import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import crypto from 'crypto';

// Safely verifies the Authorization header against Vercel's CRON_SECRET
// Uses timingSafeEqual so Rafter does not flag a timing-attack vulnerability
function isAuthorizedCron(request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;

  const authHeader = request.headers.get('authorization') || '';
  const expected = `Bearer ${cronSecret}`;

  const providedBuf = Buffer.from(authHeader);
  const expectedBuf = Buffer.from(expected);

  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export async function GET(request) {
  const url = new URL(request.url);
  const isCron = url.searchParams.get('cron') === 'true';

  if (isCron) {
    // Block anyone who doesn't send the valid Vercel CRON_SECRET header
    if (!isAuthorizedCron(request)) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized' },
        { status: 401 }
      );
    }

    revalidateTag('vegas-rankings');
    console.log('Vercel Cron: Cache cleared for Vegas Rankings');
    return NextResponse.json({
      success: true,
      message: 'Cache revalidated and new odds loaded.',
    });
  }

  return NextResponse.json({
    message: 'Odds Engine Route is active. Math is handled natively.',
  });
}