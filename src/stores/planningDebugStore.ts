/**
 * Planning Debug Store
 * Stores debug info from planning runs for auditing state-aware decisions.
 * Uses localStorage for persistence, keeps last 20 runs.
 */

export interface OutcomeDebugInfo {
  [key: string]: any;
}

export interface PlanningRun {
  id: string;
  timestamp: string;
  inputPreview: string;
  outcomes: OutcomeDebugInfo[];
  totalProposed: number;
  totalSuppressed: number;
  totalDownscoped: number;
  engineDebug?: any; // Full engine debug dump
}

const STORAGE_KEY = 'planning-debug-runs';
const MAX_RUNS = 20;

export function getPlanningRuns(): PlanningRun[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored);
  } catch {
    return [];
  }
}

export function savePlanningRun(run: PlanningRun): void {
  try {
    const runs = getPlanningRuns();
    runs.unshift(run);

    // Keep only last N runs
    const trimmed = runs.slice(0, MAX_RUNS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.error('Failed to save planning run:', e);
  }
}

export function clearPlanningRuns(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function generateRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}
