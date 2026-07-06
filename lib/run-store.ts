// Run persistence: in-memory map for active runs (interaction bridge needs
// live objects) + file snapshots so completed runs survive dev-server restarts.
// Supabase can replace the file layer later without changing callers.

import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';
import type { CredibilityRun } from '@/types/run';

const RUNS_DIR = join(process.cwd(), '.cache', 'runs');

// Survives route-module reloads in dev via globalThis.
const g = globalThis as unknown as { __hotelcredRuns?: Map<string, CredibilityRun> };
const activeRuns: Map<string, CredibilityRun> = g.__hotelcredRuns ?? new Map();
g.__hotelcredRuns = activeRuns;

function fileFor(runId: string): string {
  return join(RUNS_DIR, `${runId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
}

export function saveRun(run: CredibilityRun): void {
  activeRuns.set(run.runId, run);
  try {
    mkdirSync(RUNS_DIR, { recursive: true });
    writeFileSync(fileFor(run.runId), JSON.stringify(run, null, 2), 'utf8');
  } catch {
    // persistence failure must not break the run; in-memory copy remains
  }
}

export function getRun(runId: string): CredibilityRun | null {
  const live = activeRuns.get(runId);
  if (live) return live;
  try {
    const file = fileFor(runId);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, 'utf8')) as CredibilityRun;
  } catch {
    return null;
  }
}

export function listRuns(): CredibilityRun[] {
  const seen = new Map<string, CredibilityRun>();
  try {
    if (existsSync(RUNS_DIR)) {
      for (const f of readdirSync(RUNS_DIR)) {
        if (!f.endsWith('.json')) continue;
        try {
          const run = JSON.parse(readFileSync(join(RUNS_DIR, f), 'utf8')) as CredibilityRun;
          seen.set(run.runId, run);
        } catch {
          // skip unreadable snapshot
        }
      }
    }
  } catch {
    // fall through to in-memory only
  }
  activeRuns.forEach((run, id) => seen.set(id, run));
  const all: CredibilityRun[] = [];
  seen.forEach((run) => all.push(run));
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function newRunId(): string {
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
