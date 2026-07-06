// Structured sentiment observation for independent mentions (threads pillar).
// The model labels each snippet positive/neutral/negative/mixed — an
// observation, not a score. Without an LLM key, labels stay 'neutral'
// (no bonus, no penalty) rather than being keyword-guessed.

import type { ThreadMention } from '@/types/pillars';
import { anthropicKey, observeWithVision, OBSERVER_PREAMBLE } from './anthropic';
import { validateMentionSentiments } from './validators';

export async function classifyMentionSentiments(
  hotelName: string,
  mentions: ThreadMention[]
): Promise<ThreadMention[]> {
  if (mentions.length === 0 || !anthropicKey()) return mentions;

  const list = mentions
    .map((m, i) => `${i + 1}. [${m.source}] ${m.snippet ?? m.url}`)
    .join('\n');

  const obs = await observeWithVision({
    system: OBSERVER_PREAMBLE,
    userText: `These are snippets of independent online mentions of the hotel "${hotelName}".
For EACH numbered snippet, label the sentiment toward the hotel.
Return a JSON array of exactly ${mentions.length} strings, each one of:
"positive" | "neutral" | "negative" | "mixed"
Use "neutral" when the snippet doesn't actually evaluate the hotel.`,
    validate: (parsed) => validateMentionSentiments(parsed, mentions.length),
    maxTokens: 500,
  });

  if (!obs.ok) return mentions; // keep honest neutral labels on failure
  return mentions.map((m, i) => ({ ...m, sentiment: obs.observations[i] }));
}
