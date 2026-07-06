import { NextResponse } from 'next/server';
import { startRun } from '@/lib/run-executor';
import { listRuns } from '@/lib/run-store';
import type { HotelRef } from '@/types';

export const dynamic = 'force-dynamic';

/** POST { hotel, version: 'api' | 'manual' } → { runId } */
export async function POST(req: Request) {
  let body: {
    hotel?: Partial<HotelRef> & { name?: string };
    version?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }

  const name = body.hotel?.name?.trim();
  if (!name) return NextResponse.json({ error: 'hotel.name is required' }, { status: 400 });
  if (body.version !== 'api' && body.version !== 'manual') {
    return NextResponse.json({ error: "version must be 'api' or 'manual'" }, { status: 400 });
  }

  const hotel: HotelRef = {
    id: `hotel_${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    city: body.hotel?.city?.trim() || undefined,
    websiteUrl: body.hotel?.websiteUrl?.trim() || undefined,
    instagramHandle: body.hotel?.instagramHandle?.trim() || undefined,
    tripadvisorUrl: body.hotel?.tripadvisorUrl?.trim() || undefined,
    placeId: body.hotel?.placeId?.trim() || undefined,
  };

  const run = startRun(hotel, body.version);
  return NextResponse.json({ runId: run.runId, status: run.status });
}

/** GET → recent runs (id, hotel, version, status). */
export async function GET() {
  const runs = listRuns().slice(0, 25).map((r) => ({
    runId: r.runId,
    hotel: r.hotel.name,
    version: r.version,
    status: r.status,
    startedAt: r.startedAt,
    overall: r.report?.overall,
  }));
  return NextResponse.json({ runs });
}
