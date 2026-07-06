import { NextResponse } from 'next/server';
import { computeScore } from '@/lib/scoring/compute';
import { DEMO_HOTEL, DEMO_INPUT, DEMO_NOW } from '@/lib/demo-data';
import type { ScoreInput } from '@/types';

export const dynamic = 'force-dynamic';

/** GET → demo report (no keys needed). */
export async function GET() {
  return NextResponse.json({
    hotel: DEMO_HOTEL,
    breakdown: computeScore(DEMO_INPUT, DEMO_NOW),
  });
}

/** POST { input: ScoreInput } → score arbitrary normalized data. */
export async function POST(req: Request) {
  let body: { input?: ScoreInput };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  if (!body.input) {
    return NextResponse.json({ error: 'missing input' }, { status: 400 });
  }
  return NextResponse.json({ breakdown: computeScore(body.input) });
}
