// Orchestrates a credibility run end-to-end:
// collecting (per-pillar isolated) → scoring (deterministic core) → complete.
// Any orchestration error marks the run failed with the reason — partial
// results are never silently presented as complete.

import { runAcquisition } from '@/lib/acquisition/run';
import { createInteractionBridge } from '@/lib/acquisition/interaction';
import { computeCredibility } from '@/lib/scoring/engine';
import { newRunId, saveRun } from '@/lib/run-store';
import type { HotelRef } from '@/types';
import type { AcquisitionVersion } from '@/types/pillars';
import type { CredibilityRun } from '@/types/run';

export function startRun(hotel: HotelRef, version: AcquisitionVersion): CredibilityRun {
  const run: CredibilityRun = {
    runId: newRunId(),
    hotel,
    version,
    status: 'pending',
    startedAt: new Date().toISOString(),
    signals: [],
    failures: [],
    log: [],
  };
  saveRun(run);

  // Fire-and-forget: the run advances server-side; UI polls /api/runs/[id].
  void executeRun(run);
  return run;
}

async function executeRun(run: CredibilityRun): Promise<void> {
  try {
    run.status = 'collecting';
    saveRun(run);

    const bridge = run.version === 'manual' ? createInteractionBridge(run) : undefined;

    const result = await runAcquisition(run.hotel, run.version, run.runId, bridge, (line) => {
      run.log.push(line);
      saveRun(run);
    });

    run.signals = result.signals;
    run.failures = result.failures;
    run.status = 'scoring';
    saveRun(run);

    run.report = computeCredibility({
      signals: result.signals,
      failures: result.failures,
      version: run.version,
    });
    run.status = 'complete';
    run.completedAt = new Date().toISOString();
    saveRun(run);
  } catch (err) {
    run.status = 'failed';
    run.error = err instanceof Error ? err.message : String(err);
    run.completedAt = new Date().toISOString();
    saveRun(run);
  }
}
