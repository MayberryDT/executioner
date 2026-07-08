export type OutcomeSize = 'XS' | 'S' | 'M' | 'L';
export type ExecutionLoad = 5 | 10 | 25 | 50;
export type OutcomeStatus = 'active' | 'executed' | 'abandoned';
export type ChecklistStatus = 'todo' | 'executed' | 'abandoned';

export type AbandonReason =
  | 'Not aligned'
  | 'Low ROI'
  | 'Not now'
  | 'Too complex'
  | 'Missing dependency';

export type DependencyMode = 'after' | 'sameOrAfter';

export interface Outcome {
  id: string;
  title: string;
  date: string;
  bucket: string;
  size: OutcomeSize;
  status: OutcomeStatus;
  notes: string | null;
  kill_reason: string | null; // kept for DB compatibility
  executed_at: string | null;
  created_at: string;
  checklist_items?: ChecklistItem[];
  // Daily + dependency fields
  is_daily: boolean;
  dedupe_key: string | null;
  dependency_ids: string[];
  dependency_mode: DependencyMode;
  recurrence_weekdays?: number[] | null;
}

export interface ChecklistItem {
  id: string;
  outcome_id: string;
  title: string;
  status: ChecklistStatus;
  created_at: string;
}

export interface ConstraintMarker {
  id: string;
  title: string;
  start_date: string;
  end_date: string | null;
  capacity_percent: number;
  recurrence_type?: 'weekly' | null;
  recurrence_weekdays?: number[] | null; // 0=Sun, 1=Mon, ..., 6=Sat
  excluded_dates?: string[] | null; // YYYY-MM-DD
  created_at: string;
}

export interface Bucket {
  id: string;
  name: string;
  is_default: boolean;
  sort_order: number;
  created_at: string;
}

export interface DayCapacity {
  date: string;
  baseCapacity: number;
  usedCapacity: number;
  remainingCapacity: number;
  outcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
}

export interface AIProposal {
  outcomes: Omit<Outcome, 'id' | 'created_at' | 'status'>[];
  constraintMarkers: Omit<ConstraintMarker, 'id' | 'created_at'>[];
}

export const SIZE_CAPACITY: Record<OutcomeSize, ExecutionLoad> = {
  XS: 5,
  S: 10,
  M: 25,
  L: 50,
};

export const SIZE_DESCRIPTIONS: Record<OutcomeSize, string> = {
  XS: '5-15 min',
  S: '15-30 min',
  M: '30-90 min',
  L: '2-4 hours',
};

export const LOAD_TO_SIZE: Record<ExecutionLoad, OutcomeSize> = {
  5: 'XS',
  10: 'S',
  25: 'M',
  50: 'L',
};

export function normalizeOutcomeSize(value: OutcomeSize | ExecutionLoad | string | number | null | undefined): OutcomeSize {
  if (value === 5 || value === '5') return 'XS';
  if (value === 10 || value === '10') return 'S';
  if (value === 25 || value === '25') return 'M';
  if (value === 50 || value === '50') return 'L';
  if (value === 'XS' || value === 'S' || value === 'M' || value === 'L') return value;
  return 'M';
}

export const ABANDON_REASONS: AbandonReason[] = [
  'Not aligned',
  'Low ROI',
  'Not now',
  'Too complex',
  'Missing dependency',
];

// Legacy alias for backward compatibility
export const KILL_REASONS = ABANDON_REASONS;
export type KillReason = AbandonReason;
