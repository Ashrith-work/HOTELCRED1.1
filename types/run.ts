// A credibility run: one hotel, one acquisition version, one report.

import type { HotelRef } from './index';
import type { AcquisitionVersion, PillarFailure, PillarSignal } from './pillars';
import type { CredibilityReport } from './report';

export type RunStatus =
  | 'pending'
  | 'collecting'
  | 'awaiting-human' // Version B: paused for CAPTCHA / screenshot upload
  | 'scoring'
  | 'complete'
  | 'failed';

export interface PendingInteraction {
  id: string;
  kind: 'captcha' | 'screenshot-upload' | 'confirm-page';
  pillar: string;
  instructions: string;
  artifactBase64?: string;
  createdAt: string;
}

export interface CredibilityRun {
  runId: string;
  hotel: HotelRef;
  version: AcquisitionVersion;
  status: RunStatus;
  startedAt: string;
  completedAt?: string;
  signals: PillarSignal[];
  failures: PillarFailure[];
  log: string[];
  pendingInteraction?: PendingInteraction;
  report?: CredibilityReport;
  error?: string;
}
