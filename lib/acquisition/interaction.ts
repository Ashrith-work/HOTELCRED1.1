// In-process ManualInteractionBridge.
// A manual adapter calls bridge.request(...) → the run flips to
// "awaiting-human" and the UI (polling /api/runs/[id]) shows the request.
// The human answers via POST /api/runs/[id]/interact → the adapter resumes.
// Times out honestly: an unanswered request fails that source, not the run.

import type {
  HumanInteractionRequest,
  HumanInteractionResponse,
  ManualInteractionBridge,
} from './types';
import type { CredibilityRun } from '@/types/run';
import { saveRun } from '@/lib/run-store';

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes of human patience

interface Waiter {
  request: HumanInteractionRequest;
  resolve: (resp: HumanInteractionResponse) => void;
}

// Survives dev-server module reloads.
const g = globalThis as unknown as { __hotelcredWaiters?: Map<string, Waiter> };
const waiters: Map<string, Waiter> = g.__hotelcredWaiters ?? new Map();
g.__hotelcredWaiters = waiters;

export function createInteractionBridge(run: CredibilityRun): ManualInteractionBridge {
  return {
    request(req): Promise<HumanInteractionResponse> {
      const id = `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const full: HumanInteractionRequest = { ...req, id, createdAt: new Date().toISOString() };

      run.status = 'awaiting-human';
      run.pendingInteraction = full;
      saveRun(run);

      return new Promise<HumanInteractionResponse>((resolve) => {
        const timer = setTimeout(() => {
          waiters.delete(id);
          run.status = 'collecting';
          run.pendingInteraction = undefined;
          run.log.push(`[${new Date().toISOString()}] interaction ${id} timed out — source will be marked failed`);
          saveRun(run);
          // Empty payload = "no help arrived"; adapters treat it as a failure.
          resolve({ requestId: id, completedAt: new Date().toISOString() });
        }, DEFAULT_TIMEOUT_MS);

        waiters.set(id, {
          request: full,
          resolve: (resp) => {
            clearTimeout(timer);
            waiters.delete(id);
            run.status = 'collecting';
            run.pendingInteraction = undefined;
            saveRun(run);
            resolve(resp);
          },
        });
      });
    },
  };
}

/** Called by the interact API route when the human answers. */
export function answerInteraction(requestId: string, payload?: string): boolean {
  const waiter = waiters.get(requestId);
  if (!waiter) return false;
  waiter.resolve({ requestId, payload, completedAt: new Date().toISOString() });
  return true;
}
