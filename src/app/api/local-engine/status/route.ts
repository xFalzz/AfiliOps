import { NextResponse } from 'next/server';
import { checkLocalEngineStatus } from '@/services/local-engine.service';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const status = await checkLocalEngineStatus(process.env);
  return NextResponse.json(status, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
