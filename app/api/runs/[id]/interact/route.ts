import { NextResponse } from 'next/server';
import { answerInteraction } from '@/lib/acquisition/interaction';
import { getRun } from '@/lib/run-store';

export const dynamic = 'force-dynamic';

/** POST { requestId, payload? } — the human's answer to a pending interaction. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const run = getRun(params.id);
  if (!run) return NextResponse.json({ error: 'run not found' }, { status: 404 });

  let body: { requestId?: string; payload?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  if (!body.requestId) {
    return NextResponse.json({ error: 'requestId is required' }, { status: 400 });
  }

  const accepted = answerInteraction(body.requestId, body.payload);
  if (!accepted) {
    return NextResponse.json(
      { error: 'no pending interaction with that id (it may have timed out)' },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
