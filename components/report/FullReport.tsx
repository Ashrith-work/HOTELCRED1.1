'use client';

// The extended credibility report: overall + potential, version badge,
// PROMINENT coverage, per-pillar sub-scores with evidence, strengths /
// weaknesses, ranked fixes, threads bonus. Print-to-PDF via the button
// (clean @media print styles in globals.css).

import type { CredibilityReport } from '@/types/report';
import type { PillarKey } from '@/types/pillars';

const PILLAR_LABELS: Record<PillarKey, string> = {
  reviews: 'Reviews (Google · TripAdvisor · OTA)',
  websiteDesign: 'Website design & UX',
  businessProfile: 'Business profile & price integrity',
  social: 'Social / Instagram',
  threads: 'Independent mentions (bonus)',
};

function scoreColor(score: number): string {
  if (score >= 75) return 'var(--accent)';
  if (score >= 50) return 'var(--warn)';
  return 'var(--bad)';
}

export function FullReport({ report, hotelName }: { report: CredibilityReport; hotelName: string }) {
  const partial = report.coverage.assessed < report.coverage.total;

  return (
    <div className="full-report">
      {/* ---- Header: score, potential, version, coverage ---- */}
      <div className="panel report-header">
        <div>
          <p className="muted" style={{ margin: 0 }}>Online credibility — {hotelName}</p>
          {report.coverage.assessed === 0 ? (
            <>
              <p style={{ fontSize: '2rem', fontWeight: 700, margin: '2px 0', color: 'var(--muted)' }}>
                No score
              </p>
              <p className="muted" style={{ margin: 0 }}>
                No pillar could be measured on this run — a score is never invented from absent data.
              </p>
            </>
          ) : (
            <>
              <p style={{ fontSize: '3.4rem', fontWeight: 700, margin: '2px 0', color: scoreColor(report.overall) }}>
                {report.overall}
                <span className="muted" style={{ fontSize: '1.2rem' }}> / 100</span>
              </p>
              <p style={{ margin: 0 }}>
                Potential if gaps fixed: <strong>{report.potential} / 100</strong>
              </p>
            </>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`version-badge version-${report.version}`}>
            {report.version === 'api' ? 'FAST / API RUN' : 'DEEP / MANUAL RUN'}
          </span>
          <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 0 }}>
            Generated {new Date(report.generatedAt).toLocaleString()}
          </p>
          <button className="print-btn no-print" onClick={() => window.print()}>
            Export PDF
          </button>
        </div>
      </div>

      {/* ---- COVERAGE — prominent, a partial score must read as partial ---- */}
      <div className="panel" style={{ borderColor: partial ? 'var(--warn)' : 'var(--accent)' }}>
        <strong>
          Coverage: {report.coverage.assessed} of {report.coverage.total} core pillars measured
        </strong>
        {partial && (
          <p className="muted" style={{ margin: '4px 0 8px' }}>
            This is a PARTIAL read — the overall score reflects only the pillars below marked
            assessed. Unmeasured pillars are not guessed.
          </p>
        )}
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {report.coverage.details.map((d) => (
            <li key={d.pillar} className={d.assessed ? '' : 'muted'}>
              {d.assessed ? '✅' : '⬜'} {PILLAR_LABELS[d.pillar]}
              {!d.assessed && d.reason ? ` — ${d.reason}` : ''}
              {d.pillar === 'threads' && d.assessed && d.reason ? ` — ${d.reason}` : ''}
            </li>
          ))}
        </ul>
      </div>

      {/* ---- Pillar breakdown with sub-scores ---- */}
      {report.pillars.map((p) => (
        <div className="panel" key={p.pillar}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
            <strong>{PILLAR_LABELS[p.pillar]}</strong>
            {p.assessed && typeof p.score === 'number' ? (
              <span style={{ fontSize: '1.4rem', fontWeight: 700, color: scoreColor(p.score) }}>
                {p.score} <span className="muted" style={{ fontSize: '0.85rem' }}>(weight {p.weight})</span>
              </span>
            ) : (
              <span className="flag">not assessed</span>
            )}
          </div>
          {!p.assessed && p.notAssessedReason && (
            <p className="muted" style={{ marginBottom: 0 }}>{p.notAssessedReason}</p>
          )}
          {p.flags.length > 0 && (
            <div style={{ marginTop: 8 }}>
              {p.flags.map((f) => (
                <span className="flag" key={f}>{f}</span>
              ))}
            </div>
          )}
          {p.subScores && p.subScores.length > 0 && (
            <table className="subscore-table">
              <tbody>
                {p.subScores.map((s) => (
                  <tr key={s.name}>
                    <td>{s.name}</td>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                      {s.points} / {s.maxPoints}
                    </td>
                    <td className="muted evidence-cell">{s.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}

      {/* ---- Threads bonus ---- */}
      {report.bonus && (
        <div className="panel">
          <strong>Independent mentions</strong>
          <p style={{ marginBottom: 0 }}>
            {report.bonus.note}{' '}
            {report.bonus.points > 0 && <strong>(+{report.bonus.points} bonus applied)</strong>}
          </p>
        </div>
      )}

      {/* ---- Working / not working ---- */}
      <div className="two-col">
        <div className="panel">
          <strong style={{ color: 'var(--accent)' }}>What&apos;s working</strong>
          {report.strengths.length === 0 ? (
            <p className="muted" style={{ marginBottom: 0 }}>No standout strengths identified in the measured pillars.</p>
          ) : (
            <ul style={{ marginBottom: 0, paddingLeft: 20 }}>
              {report.strengths.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          )}
        </div>
        <div className="panel">
          <strong style={{ color: 'var(--bad)' }}>What&apos;s hurting credibility</strong>
          {report.weaknesses.length === 0 ? (
            <p className="muted" style={{ marginBottom: 0 }}>No major weaknesses found in the measured pillars.</p>
          ) : (
            <ul style={{ marginBottom: 0, paddingLeft: 20 }}>
              {report.weaknesses.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
        </div>
      </div>

      {/* ---- Ranked fixes ---- */}
      <div className="panel">
        <strong>Fix list — ranked by credibility impact</strong>
        {report.fixes.length === 0 ? (
          <p className="muted" style={{ marginBottom: 0 }}>No fixable gaps identified from the measured pillars.</p>
        ) : (
          <table className="fixes-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Problem</th>
                <th>Why it matters</th>
                <th>Est. gain</th>
              </tr>
            </thead>
            <tbody>
              {report.fixes.map((f) => (
                <tr key={f.rank}>
                  <td>{f.rank}</td>
                  <td>
                    {f.problem}
                    <div className="muted" style={{ fontSize: '0.75rem' }}>{PILLAR_LABELS[f.pillar]}</div>
                  </td>
                  <td className="muted">{f.impact}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>+{f.estimatedPointGain} pts</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="muted" style={{ fontSize: '0.75rem' }}>
        Scores are produced by a deterministic rubric over collected evidence and require
        calibration against human-labeled examples before being treated as accurate.
      </p>
    </div>
  );
}
