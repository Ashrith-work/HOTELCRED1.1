// Version-agnostic acquisition runner.
// Executes one adapter per pillar (chosen by version), isolating failures:
// a pillar that fails is marked "not assessed" — the run never crashes.

import type { HotelRef } from '@/types';
import type {
  AcquisitionVersion,
  PillarFailure,
  PillarKey,
  PillarSignal,
} from '@/types/pillars';
import type { CollectContext, ManualInteractionBridge, PillarSourcePair } from './types';
import { getRegistry } from './registry';

export interface AcquisitionResult {
  signals: PillarSignal[];
  failures: PillarFailure[];
  log: string[];
}

export async function runAcquisition(
  hotel: HotelRef,
  version: AcquisitionVersion,
  runId: string,
  interaction?: ManualInteractionBridge,
  onLog?: (line: string) => void
): Promise<AcquisitionResult> {
  const registry = getRegistry();
  const signals: PillarSignal[] = [];
  const failures: PillarFailure[] = [];
  const log: string[] = [];

  const ctx: CollectContext = {
    runId,
    version,
    interaction,
    log: (message: string) => {
      const line = `[${new Date().toISOString()}] ${message}`;
      log.push(line);
      onLog?.(line);
    },
  };

  for (const [pillar, pair] of Object.entries(registry) as [PillarKey, PillarSourcePair][]) {
    const source = version === 'api' ? pair.apiSource : pair.manualSource;
    ctx.log(`pillar=${pillar} adapter="${source.label}" starting`);
    try {
      const signal = await source.collect(hotel, ctx);
      if (signal) {
        signals.push(signal);
        ctx.log(`pillar=${pillar} collected ok`);
      } else {
        failures.push({
          pillar,
          reason: `${source.label}: not assessed (no usable data — missing key, blocked source, or unimplemented)`,
          at: new Date().toISOString(),
        });
        ctx.log(`pillar=${pillar} NOT ASSESSED`);
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      failures.push({
        pillar,
        reason: `${source.label}: ${reason}`,
        at: new Date().toISOString(),
      });
      ctx.log(`pillar=${pillar} FAILED: ${reason}`);
    }
  }

  return { signals, failures, log };
}
