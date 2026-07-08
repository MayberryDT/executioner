import { OutcomeSize, DependencyMode } from '@/types';

export interface DraftOutcome {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD or empty
  bucket: string; // name
  // vNext fields
  size: OutcomeSize;
  recurrence?: { kind: 'daily'; days?: string[] };
  dependencies?: { depends_on_ids: string[] };
  effort_score?: number;
  priority_score?: number;
  flags?: string[];

  // Legacy/UI fields (maintained for compatibility or computed)
  notes?: string;
  checklist?: string[];
  isPinned?: boolean;
  status: 'accepted' | 'discarded' | 'pending';

  // Deprecated but possibly used in UI components (map to new fields)
  is_daily: boolean;
  dedupe_key: string | null;
  dependency_ids: string[];
  dependency_mode: DependencyMode;
}

export interface DraftConstraint {
  id: string;
  title: string;
  start_date: string;
  end_date?: string;
  capacity_percent: number;
  recurrence_type?: 'weekly' | null;
  recurrence_weekdays?: number[] | null;
  status: 'accepted' | 'discarded' | 'deleted';
}

export interface DraftScheduleEdit {
  id: string;
  targetOutcomeId: string;
  title: string;
  currentDate: string;
  proposedDate: string;
  proposedSize?: OutcomeSize;
  proposedBucket?: string;
  proposedNotes?: string | null;
  proposedChecklist?: string[];
  status: 'accepted' | 'discarded' | 'pending';
}

export interface PlanPreviewOutcome extends DraftOutcome {
  scheduledDate: string;
  originalDate: string;
  wasRescheduled: boolean;
  rescheduledReason?: string;
}

export interface PlanPreviewEditedOutcome {
  id: string;
  title: string;
  currentDate: string;
  scheduledDate: string;
  proposedDate: string;
  size: OutcomeSize;
  bucket: string;
  notes?: string | null;
  checklist?: string[];
  wasRescheduled: boolean;
  rescheduledReason?: string;
}

export interface PlanPreview {
  outcomes: PlanPreviewOutcome[];
  editedOutcomes: PlanPreviewEditedOutcome[];
  outcomesToReflow: { id: string; newDate: string; title: string }[];
  duplicatesToMerge: { existingId: string; proposedTitle: string; proposedId: string | null }[];
  warnings: string[];
}

export type SessionStep = 'review' | 'preview' | 'committed';

export interface BrainDumpSession {
  id: string;
  createdAt: string;
  rawText: string;
  step: SessionStep;
  draftOutcomes: DraftOutcome[];
  draftConstraints: DraftConstraint[];
  draftScheduleEdits: DraftScheduleEdit[];
  planPreview: PlanPreview | null;
}

const STORAGE_KEY = 'braindump-session';

export function createSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveSession(session: BrainDumpSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch (e) {
    console.warn('Failed to save brain dump session:', e);
  }
}

export function loadSession(): BrainDumpSession | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.warn('Failed to load brain dump session:', e);
  }
  return null;
}

export function clearSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.warn('Failed to clear brain dump session:', e);
  }
}

export function createEmptySession(rawText: string): BrainDumpSession {
  return {
    id: createSessionId(),
    createdAt: new Date().toISOString(),
    rawText,
    step: 'review',
    draftOutcomes: [],
    draftConstraints: [],
    draftScheduleEdits: [],
    planPreview: null,
  };
}
