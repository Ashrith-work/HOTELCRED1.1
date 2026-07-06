// Aspect-sentiment observation over full review texts (used when a scrape or
// GBP connection yields real review bodies). The model TAGS mentions per
// aspect — counts only, no scores. Deterministic code turns the counts into
// points (lib/scoring/pillars/reviews.ts).

import type { AspectSentiment, ReviewAspect } from '@/types/pillars';
import { anthropicKey, observeWithVision, OBSERVER_PREAMBLE } from './anthropic';

const ASPECTS: ReviewAspect[] = [
  'cleanliness',
  'service',
  'location',
  'food',
  'value',
  'rooms',
  'amenities',
  'other',
];

function validateAspects(parsed: unknown): AspectSentiment[] | null {
  if (!Array.isArray(parsed)) return null;
  const out: AspectSentiment[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) return null;
    const a = item as Record<string, unknown>;
    if (
      !ASPECTS.includes(a.aspect as ReviewAspect) ||
      typeof a.mentions !== 'number' ||
      typeof a.positive !== 'number' ||
      typeof a.negative !== 'number' ||
      a.positive + a.negative > a.mentions
    ) {
      return null;
    }
    out.push({
      aspect: a.aspect as ReviewAspect,
      mentions: a.mentions,
      positive: a.positive,
      negative: a.negative,
    });
  }
  return out;
}

export async function extractAspectSentiment(
  reviewTexts: string[]
): Promise<{ ok: true; aspects: AspectSentiment[] } | { ok: false; error: string }> {
  if (reviewTexts.length < 5) {
    return { ok: false, error: `only ${reviewTexts.length} review texts — too thin for honest aspect sentiment (need 5+)` };
  }
  if (!anthropicKey()) return { ok: false, error: 'ANTHROPIC_API_KEY not set' };

  const corpus = reviewTexts
    .slice(0, 60)
    .map((t, i) => `--- review ${i + 1} ---\n${t.slice(0, 600)}`)
    .join('\n');

  const obs = await observeWithVision({
    system: OBSERVER_PREAMBLE,
    userText: `Read these guest reviews. Count aspect mentions and their polarity.
Return a JSON array; one object per aspect that is actually mentioned:
[{ "aspect": "cleanliness"|"service"|"location"|"food"|"value"|"rooms"|"amenities"|"other",
   "mentions": total mentions, "positive": count, "negative": count }]
(mentions >= positive + negative; the remainder is neutral.)

${corpus}`,
    validate: validateAspects,
    maxTokens: 1000,
  });

  if (!obs.ok) return { ok: false, error: obs.error };
  return { ok: true, aspects: obs.observations };
}
