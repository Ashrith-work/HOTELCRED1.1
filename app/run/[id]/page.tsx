'use client';

// Live run view: polls status, surfaces the CAPTCHA / screenshot-upload /
// price-check hand-off while a manual run is paused, renders the full report
// when complete.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { FullReport } from '@/components/report/FullReport';
import type { CredibilityRun } from '@/types/run';

export default function RunPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id;
  const [run, setRun] = useState<CredibilityRun | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}`, { cache: 'no-store' });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const json = await res.json();
      setRun(json.run);
    } catch {
      // transient poll failure — keep last state
    }
  }, [runId]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 2000);
    return () => clearInterval(t);
  }, [refresh]);

  async function answer(payload?: string) {
    if (!run?.pendingInteraction) return;
    await fetch(`/api/runs/${runId}/interact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: run.pendingInteraction.id, payload }),
    });
    setAnswerText('');
    void refresh();
  }

  async function uploadScreenshot() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    await answer(btoa(binary));
  }

  if (notFound) {
    return (
      <main>
        <h1>Run not found</h1>
        <p className="muted">This run id doesn&apos;t exist (or the server restarted before it was saved).</p>
      </main>
    );
  }
  if (!run) {
    return (
      <main>
        <p className="muted">Loading run…</p>
      </main>
    );
  }

  const pi = run.pendingInteraction;

  return (
    <main>
      <h1 className="no-print">
        {run.hotel.name}{' '}
        <span className={`version-badge version-${run.version}`}>
          {run.version === 'api' ? 'FAST / API' : 'DEEP / MANUAL'}
        </span>
      </h1>

      {run.status !== 'complete' && run.status !== 'failed' && (
        <div className="panel">
          <strong>Status: {run.status}</strong>
          {run.status === 'awaiting-human' && pi && (
            <div className="interaction-box">
              <p style={{ fontWeight: 600 }}>
                {pi.kind === 'captcha' && '🧩 Human needed: solve the CAPTCHA'}
                {pi.kind === 'screenshot-upload' && '📸 Human needed: upload a screenshot'}
                {pi.kind === 'confirm-page' && '✅ Human needed: quick check'}
              </p>
              <p>{pi.instructions}</p>
              {pi.artifactBase64 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`data:image/png;base64,${pi.artifactBase64}`}
                  alt="current browser page"
                  style={{ maxWidth: '100%', border: '1px solid var(--border)', borderRadius: 8 }}
                />
              )}
              {pi.kind === 'captcha' && (
                <button className="print-btn" onClick={() => void answer('solved')}>
                  Done — CAPTCHA solved
                </button>
              )}
              {pi.kind === 'screenshot-upload' && (
                <div>
                  <input type="file" accept="image/png" ref={fileRef} />
                  <button className="print-btn" onClick={() => void uploadScreenshot()}>Upload</button>
                  <button className="print-btn secondary" onClick={() => void answer(undefined)}>Skip</button>
                </div>
              )}
              {pi.kind === 'confirm-page' && (
                <div>
                  <textarea
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    rows={3}
                    style={{ width: '100%' }}
                    placeholder='{"direct": 5200, "ota": 4900, "currency": "INR", "otaPlatform": "booking"}'
                  />
                  <button className="print-btn" onClick={() => void answer(answerText || undefined)}>Submit</button>
                  <button className="print-btn secondary" onClick={() => void answer(undefined)}>Skip</button>
                </div>
              )}
            </div>
          )}
          <details style={{ marginTop: 12 }}>
            <summary className="muted">Collection log ({run.log.length})</summary>
            <pre className="run-log">{run.log.slice(-40).join('\n')}</pre>
          </details>
        </div>
      )}

      {run.status === 'failed' && (
        <div className="panel" style={{ borderColor: 'var(--bad)' }}>
          <strong style={{ color: 'var(--bad)' }}>Run failed</strong>
          <p className="muted">{run.error}</p>
        </div>
      )}

      {run.status === 'complete' && run.report && (
        <FullReport report={run.report} hotelName={run.hotel.name} />
      )}
    </main>
  );
}
