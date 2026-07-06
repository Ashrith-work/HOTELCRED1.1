'use client';

// New-run form: hotel details + the VERSION selector (api vs manual).

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewRunPage() {
  const router = useRouter();
  const [version, setVersion] = useState<'api' | 'manual'>('api');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [tripadvisorUrl, setTripadvisorUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version,
          hotel: { name, city, websiteUrl, instagramHandle, tripadvisorUrl },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      router.push(`/run/${json.runId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <main>
      <h1>New credibility run</h1>

      <form onSubmit={submit}>
        <div className="panel">
          <strong>How should data be acquired?</strong>
          <div className="version-options">
            <label className={`version-option ${version === 'api' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="version"
                checked={version === 'api'}
                onChange={() => setVersion('api')}
              />
              <div>
                <strong>Fast / API</strong>
                <p className="muted">
                  Official APIs (Google Places, PageSpeed, Reddit…). Automated, no human needed.
                  Pillars without a configured API key are marked “not assessed”.
                </p>
              </div>
            </label>
            <label className={`version-option ${version === 'manual' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="version"
                checked={version === 'manual'}
                onChange={() => setVersion('manual')}
              />
              <div>
                <strong>Deep / Manual</strong>
                <p className="muted">
                  Free but slower: browser scraping + screenshot vision. YOU must stay present —
                  the run will pause and ask you to solve CAPTCHAs or upload screenshots.
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="panel">
          <label className="field">
            Hotel name *
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="The Hallery" />
          </label>
          <label className="field">
            City
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Coorg" />
          </label>
          <label className="field">
            Website URL
            <input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://…" type="url" />
          </label>
          <label className="field">
            Instagram handle
            <input value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} placeholder="thehallerycoorg" />
          </label>
          <label className="field">
            TripAdvisor URL (optional)
            <input value={tripadvisorUrl} onChange={(e) => setTripadvisorUrl(e.target.value)} placeholder="https://www.tripadvisor.com/Hotel_Review-…" type="url" />
          </label>
        </div>

        {error && <p style={{ color: 'var(--bad)' }}>{error}</p>}
        <button className="print-btn" type="submit" disabled={submitting}>
          {submitting ? 'Starting…' : `Start ${version === 'api' ? 'Fast / API' : 'Deep / Manual'} run`}
        </button>
      </form>
    </main>
  );
}
