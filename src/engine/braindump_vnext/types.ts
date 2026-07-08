export type CanonicalSize = 5 | 10 | 25 | 50;

export interface Recurrence {
    kind: 'daily';
    // Future: 'weekly' | 'monthly' etc.
}

export interface Dependencies {
    depends_on_ids: string[];
}

export interface DraftOutcome {
    id: string;
    title: string;
    bucket_id: string;
    bucket: string; // Resolved bucket name for UI
    size: CanonicalSize;
    recurrence?: Recurrence;
    dependencies?: Dependencies;
    dependency_hints?: string[];
    effort_score: number;      // 0.0–1.0
    priority_score: number;    // 0–100
    flags: string[];
    notes?: string;
    checklist?: string[];
    // Provenance / Debug
    source_evidence?: string;
}

export interface PlaybookContext {
    id: string;
    title: string;
    scope: 'global' | 'bucket_specific';
    bucket?: string | null;
    content: string;
}

export interface ConstraintInput {
    date: string;
    capacity_percent: number;
}

export interface HistoryContext {
    outcomes: HistoricalOutcomeInput[];
}

export interface HistoricalOutcomeInput {
    id: string;
    title: string;
    bucket: string;
    status: 'executed' | 'abandoned';
    size: string;
    checklistLength: number;
    createdAt: string;
    executedAt?: string | null;
}

export interface ExistingScheduleItem {
    id: string;
    title: string;
    date: string;
    size: CanonicalSize;
    status: string;
    bucket: string;
}

export interface EngineInput {
    brain_dump_text: string;
    buckets: { id: string; name: string }[];
    playbooks: PlaybookContext[];
    constraints: ConstraintInput[];
    existing_schedule: ExistingScheduleItem[];
    history: HistoryContext;
    today: string;
}

export interface Warning {
    code: string;
    message: string;
    count?: number;
}

export interface EngineDebug {
    engine_version: string;
    warnings: Warning[];
    pass_0_stats?: any;
    pass_1_stats?: any;
    pass_2_stats?: any;
    backend_debug?: any;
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

export interface EngineOutput {
    draft_outcomes: DraftOutcome[];
    draft_constraints: DraftConstraint[];
    scheduled_preview: any; // Define strict schedule preview type if needed
    debug: EngineDebug;
}

// Re-export common types if necessary
