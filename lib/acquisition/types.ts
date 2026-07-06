// The pluggable data-acquisition layer.
// ONE shared scoring core; TWO acquisition implementations per pillar.

import type { HotelRef } from '@/types';
import type {
  AcquisitionVersion,
  PillarKey,
  PillarSignal,
} from '@/types/pillars';

/**
 * A pending human interaction during a manual (Version B) run —
 * e.g. "solve this CAPTCHA in the visible browser window" or
 * "upload a screenshot of the Instagram profile".
 */
export interface HumanInteractionRequest {
  id: string;
  kind: 'captcha' | 'screenshot-upload' | 'confirm-page';
  pillar: PillarKey;
  instructions: string;
  /** Optional artifact for the UI (e.g. screenshot of the CAPTCHA page, base64). */
  artifactBase64?: string;
  createdAt: string;
}

export interface HumanInteractionResponse {
  requestId: string;
  /** kind-specific payload: solved-confirmation, uploaded image base64, etc. */
  payload?: string;
  completedAt: string;
}

/**
 * Bridge between a long-running manual collection and the UI.
 * Implementations: in-process queue polled by the run-status API route.
 */
export interface ManualInteractionBridge {
  /** Ask the human for help; resolves when the UI posts a response (or times out). */
  request(req: Omit<HumanInteractionRequest, 'id' | 'createdAt'>): Promise<HumanInteractionResponse>;
}

/** Everything an adapter may need. Keys come from process.env inside adapters. */
export interface CollectContext {
  runId: string;
  version: AcquisitionVersion;
  log: (message: string) => void;
  /** Present only for manual (Version B) runs. */
  interaction?: ManualInteractionBridge;
}

/**
 * One pillar, one acquisition strategy.
 *
 * Returning null means NOT ASSESSED — missing API key, blocked source,
 * failed scrape. Adapters must never fabricate data to avoid a null;
 * a fabricated number is worse than an honest gap.
 */
export interface PillarDataSource<S extends PillarSignal = PillarSignal> {
  pillar: PillarKey;
  version: AcquisitionVersion;
  /** Short human-readable name shown in coverage, e.g. "Google Places API". */
  label: string;
  collect(hotel: HotelRef, ctx: CollectContext): Promise<S | null>;
}

/** Both strategies for one pillar. The run's version picks which one executes. */
export interface PillarSourcePair {
  apiSource: PillarDataSource;
  manualSource: PillarDataSource;
}
