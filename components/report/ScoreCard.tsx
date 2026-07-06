import type { ScoreBreakdown } from '@/types';

export function ScoreCard({ breakdown, hotelName }: { breakdown: ScoreBreakdown; hotelName: string }) {
  return (
    <div className="panel">
      <p className="muted" style={{ margin: 0 }}>
        Credibility score — {hotelName}
      </p>
      <p style={{ fontSize: '3rem', fontWeight: 700, margin: '4px 0' }}>
        {breakdown.overall}
        <span className="muted" style={{ fontSize: '1.2rem' }}> / 100</span>
      </p>
      <p className="muted" style={{ margin: 0 }}>
        Coverage: {breakdown.coverage.assessed} of {breakdown.coverage.total} pillars assessed
      </p>
    </div>
  );
}
