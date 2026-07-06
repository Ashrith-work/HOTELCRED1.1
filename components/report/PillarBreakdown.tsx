import type { PillarScore } from '@/types';

const LABELS: Record<PillarScore['pillar'], string> = {
  reputation: 'Reputation (Google reviews)',
  website: 'Website (Lighthouse: SEO / Best Practices / Accessibility)',
  social: 'Social (Instagram)',
};

export function PillarBreakdown({ pillars }: { pillars: PillarScore[] }) {
  return (
    <div>
      {pillars.map((p) => (
        <div className="panel" key={p.pillar}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong>{LABELS[p.pillar]}</strong>
            <span style={{ fontSize: '1.4rem', fontWeight: 700 }}>{p.score}</span>
          </div>
          {p.flags.length > 0 && (
            <div style={{ marginTop: 8 }}>
              {p.flags.map((f) => (
                <span className="flag" key={f}>
                  {f}
                </span>
              ))}
            </div>
          )}
          <dl className="muted" style={{ fontSize: '0.85rem', marginBottom: 0 }}>
            {Object.entries(p.details).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', gap: 8 }}>
                <dt style={{ minWidth: 160 }}>{k}</dt>
                <dd style={{ margin: 0 }}>{String(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
