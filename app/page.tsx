import { computeScore } from '@/lib/scoring/compute';
import { DEMO_HOTEL, DEMO_INPUT, DEMO_NOW } from '@/lib/demo-data';
import { ScoreCard } from '@/components/report/ScoreCard';
import { PillarBreakdown } from '@/components/report/PillarBreakdown';

export default function HomePage() {
  const breakdown = computeScore(DEMO_INPUT, DEMO_NOW);

  return (
    <main>
      <h1>HotelCred</h1>
      <p className="muted">
        A hotel&apos;s online credibility, scored 0–100 — and the gaps to fix to win more direct
        bookings. Demo report below uses fixture data.
      </p>
      <p>
        <a href="/run" style={{ color: 'var(--accent)', fontWeight: 600 }}>
          → Start a real credibility run (Fast/API or Deep/Manual)
        </a>
      </p>
      <ScoreCard breakdown={breakdown} hotelName={DEMO_HOTEL.name} />
      <PillarBreakdown pillars={breakdown.pillars} />
    </main>
  );
}
