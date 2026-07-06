// Anthropic vision/text client for STRUCTURED OBSERVATIONS.
// The model returns typed JSON observations; deterministic code computes all
// scores. A response that fails validation is retried once, then the source
// FAILS (not assessed) — invalid model output never becomes data.

import { fetchJson } from '../api/http';

const API_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = process.env.VISION_MODEL || 'claude-sonnet-4-6';

interface AnthropicResponse {
  content?: { type: string; text?: string }[];
  error?: { message?: string };
}

export interface VisionImage {
  base64: string;
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp';
  label?: string;
}

export function anthropicKey(): string | null {
  return process.env.ANTHROPIC_API_KEY || null;
}

/**
 * Ask the model for observations as strict JSON. `validate` must throw (or
 * return null) on schema mismatch; we retry once with the error appended.
 */
export async function observeWithVision<T>(opts: {
  system: string;
  userText: string;
  images?: VisionImage[];
  validate: (parsed: unknown) => T | null;
  maxTokens?: number;
}): Promise<{ ok: true; observations: T } | { ok: false; error: string }> {
  const key = anthropicKey();
  if (!key) return { ok: false, error: 'ANTHROPIC_API_KEY not set' };

  const imageBlocks = (opts.images ?? []).flatMap((img) => {
    const blocks: unknown[] = [];
    if (img.label) blocks.push({ type: 'text', text: `[Image: ${img.label}]` });
    blocks.push({
      type: 'image',
      source: { type: 'base64', media_type: img.mediaType, data: img.base64 },
    });
    return blocks;
  });

  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const userText =
      attempt === 0
        ? opts.userText
        : `${opts.userText}\n\nYour previous response was invalid: ${lastError}\nRespond with ONLY the corrected JSON object.`;

    const res = await fetchJson<AnthropicResponse>(
      API_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: DEFAULT_MODEL,
          max_tokens: opts.maxTokens ?? 2000,
          system: opts.system,
          messages: [{ role: 'user', content: [...imageBlocks, { type: 'text', text: userText }] }],
        }),
      },
      90000
    );

    if (!res.ok) {
      lastError = res.error ?? 'API call failed';
      continue;
    }
    const text = res.data?.content?.find((c) => c.type === 'text')?.text ?? '';
    try {
      const stripped = text.replace(/^```(?:json)?\s*/m, '').replace(/```\s*$/m, '').trim();
      const parsed = JSON.parse(stripped);
      const validated = opts.validate(parsed);
      if (validated !== null) return { ok: true, observations: validated };
      lastError = 'JSON did not match the required observation schema';
    } catch (err) {
      lastError = `not valid JSON: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return { ok: false, error: `model observations invalid after retry: ${lastError}` };
}

/** Shared system-prompt preamble enforcing observe-then-score. */
export const OBSERVER_PREAMBLE = `You are a meticulous visual auditor. You return ONLY a single JSON object matching the requested schema — no prose, no markdown fences.
You report OBSERVATIONS, never scores or grades out of 100. Where a field is an integer 1-5, treat it as a calibrated observation level (1 = clearly poor, 3 = unremarkable, 5 = exceptional) and justify nothing — the JSON is the entire answer.
If something cannot be observed in the provided image(s), use the schema's explicit unknown/absent value rather than guessing.`;
