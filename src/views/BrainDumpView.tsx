
import { useState, useEffect, useCallback } from 'react';
import { format, addDays, parseISO, isValid } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useOutcomes, useUpdateOutcome } from '@/hooks/useOutcomes';
import { useConstraintMarkers, useCreateConstraintMarker } from '@/hooks/useConstraintMarkers';
import { useBuckets, useCreateBucket } from '@/hooks/useBuckets';
import { useActivePlaybooks } from '@/hooks/usePlaybooks';
import { useHistoricalOutcomes } from '@/hooks/useHistoricalOutcomes';
import { Outcome, ConstraintMarker, OutcomeSize, SIZE_CAPACITY, DependencyMode, normalizeOutcomeSize } from '@/types';
import {
  validateAndPrepareSchedule,
  normalizeToStandardBucket,
  normalizeText,
} from '@/lib/scheduling';
import { resolveOutcomeRules, SchedulableOutcome, normalizeDedupeKey, ResolveResult } from '@/lib/outcomeRules';
import { savePlanningRun, generateRunId, OutcomeDebugInfo } from '@/stores/planningDebugStore';
import {
  BrainDumpSession,
  DraftOutcome,
  DraftConstraint,
  DraftScheduleEdit,
  PlanPreview,
  PlanPreviewOutcome,
  PlanPreviewEditedOutcome,
  createEmptySession,
  createDraftId,
  saveSession,
  loadSession,
  clearSession,
} from '@/stores/brainDumpSessionStore';
import type { EngineInput, HistoricalOutcomeInput, PlaybookContext } from '@/engine/braindump_vnext/types';
import { toast } from '@/hooks/use-toast';
import { AppHeader } from '@/components/AppHeader';
import { BrainDumpInput } from '@/components/braindump/BrainDumpInput';
import { ReviewDraftsStep } from '@/components/braindump/ReviewDraftsStep';
import { PlanPreviewStep } from '@/components/braindump/PlanPreviewStep';

type View = 'home' | 'plan' | 'braindump' | 'killlist' | 'playbooks' | 'executed';

interface BrainDumpViewProps {
  onSuccess?: () => void;
  currentView: View;
  onViewChange: (view: View) => void;
  isOnboarding?: boolean;
}

export function BrainDumpView({ onSuccess, currentView, onViewChange, isOnboarding = false }: BrainDumpViewProps) {
  const [session, setSession] = useState<BrainDumpSession | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);

  const { data: existingOutcomes = [] } = useOutcomes();
  const { data: existingConstraints = [] } = useConstraintMarkers();
  const { data: buckets = [] } = useBuckets();
  const { data: activePlaybooks = [] } = useActivePlaybooks();
  const { data: historicalOutcomes = [] } = useHistoricalOutcomes(300);

  const createConstraint = useCreateConstraintMarker();
  const createBucket = useCreateBucket();
  const updateOutcome = useUpdateOutcome();

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // Load session on mount with validation
  useEffect(() => {
    const saved = loadSession();
    if (saved && saved.step !== 'committed') {
      const safeSession = { ...saved };

      // Validation 1: Check for broken preview state
      if (safeSession.step === 'preview' && !safeSession.planPreview) {
        safeSession.step = 'review';
      }

      // Validation 2: Check for stale field names (e.g., 'new_date' vs 'proposedDate')
      if (safeSession.step === 'preview' && safeSession.planPreview?.editedOutcomes) {
        const hasStaleFields = safeSession.planPreview.editedOutcomes.some(
          (o: any) => o.new_date !== undefined && o.proposedDate === undefined
        );
        if (hasStaleFields) {
          console.warn('[BrainDump] Detected stale session data (field mismatch). Downgrading to review step.');
          safeSession.step = 'review';
          safeSession.planPreview = null;

          toast({
            title: 'Session Restored',
            description: 'We detected an issue with your previous session layout and reset you to the Review step to prevent errors.',
          });
        }
      }

      setSession({
        ...safeSession,
        draftScheduleEdits: safeSession.draftScheduleEdits ?? [],
        planPreview: safeSession.planPreview
          ? {
            ...safeSession.planPreview,
            editedOutcomes: safeSession.planPreview.editedOutcomes ?? [],
          }
          : null,
      });
    }
  }, []);

  // Save session on changes
  useEffect(() => {
    if (session) {
      saveSession(session);
    }
  }, [session]);

  const deriveDailyKey = useCallback((title: string) => {
    return normalizeDedupeKey(title);
  }, []);

  const normalizeDependencyMode = (mode?: string): DependencyMode => {
    if (mode === 'same_or_after' || mode === 'sameOrAfter') return 'sameOrAfter';
    return 'after';
  };

  const toDbDependencyMode = (mode?: DraftOutcome['dependency_mode'] | null) => {
    if (mode === 'sameOrAfter') return 'same_or_after';
    return 'after';
  };

  const formatDbError = (error: unknown) => {
    if (!error || typeof error !== 'object') {
      return { message: 'Unknown error' };
    }
    const maybeError = error as { code?: string; message?: string; details?: string; hint?: string };
    return {
      code: maybeError.code,
      message: maybeError.message,
      details: maybeError.details,
      hint: maybeError.hint,
    };
  };

  const formatShortDbError = (error: unknown) => {
    const details = formatDbError(error);
    const parts = [details.code, details.message, details.details].filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
    if (error instanceof Error && error.message) return error.message;
    return 'Unknown error';
  };

  const sanitizePayload = (payload: Record<string, unknown>) => {
    const sanitized = { ...payload };
    if (typeof sanitized.notes === 'string' && sanitized.notes.length > 300) {
      sanitized.notes = `${sanitized.notes.slice(0, 300)}... (${sanitized.notes.length} chars)`;
    }
    return sanitized;
  };

  const handleCommitFailure = (
    action: string,
    title: string,
    payload: Record<string, unknown>,
    error: unknown
  ) => {
    console.error('[BrainDump] Commit failure', {
      action,
      title,
      payload: sanitizePayload(payload),
      error,
      errorDetails: formatDbError(error),
    });
    throw new Error(`Failed to ${action} "${title}": ${formatShortDbError(error)} `);
  };

  const buildOutcomePayload = async (outcome: PlanPreviewOutcome) => {
    const title = outcome.title?.trim();
    const date = outcome.scheduledDate;
    const bucket = outcome.bucket?.trim() || 'Uncategorized';
    const size = normalizeOutcomeSize(outcome.size);

    if (!title) {
      throw new Error('Outcome requires title.');
    }
    if (!date) {
      throw new Error(`"${title}" requires scheduled date.`);
    }
    if (!bucket) {
      throw new Error(`"${title}" requires bucket.`);
    }
    if (!size) {
      throw new Error(`"${title}" requires size.`);
    }

    const { data: { session } } = await supabase.auth.getSession();
    const user_id = session?.user?.id;
    if (!user_id) {
      throw new Error('User must be authenticated to create outcomes.');
    }

    const dedupeKey = outcome.is_daily
      ? outcome.dedupe_key || deriveDailyKey(title)
      : null;

    const trimmedNotes = outcome.notes?.trim();
    const payload = {
      title,
      date,
      bucket,
      size,
      notes: trimmedNotes ? trimmedNotes : null,
      is_daily: outcome.is_daily,
      dedupe_key: dedupeKey,
      dependency_ids: [] as string[],
      dependency_mode: toDbDependencyMode(outcome.dependency_mode),
      user_id,
    };

    return payload;
  };

  const normalizeDailyDrafts = useCallback((rawOutcomes: any[], bucketNames: string[]) => {
    const dailyMap = new Map<string, DraftOutcome>();
    const drafts: DraftOutcome[] = [];

    for (const o of rawOutcomes || []) {
      const title = o.title;
      const isDaily =
        o.is_daily === true || /^daily\s+/i.test(title || '');
      const baseKey = isDaily ? (o.dedupe_key || deriveDailyKey(title)) : null;
      const normalized: DraftOutcome = {
        id: createDraftId(),
        title,
        date: '', // Always start unscheduled to prevent "Invalid time value" crashes
        bucket: normalizeToStandardBucket(o.bucket, bucketNames),
        size: o.size as OutcomeSize,
        notes: o.notes,
        checklist: o.checklist,
        isPinned: false, // Force false to prevent auto-scheduling on "invalid" today dates
        status: 'accepted' as const,
        is_daily: isDaily,
        dedupe_key: isDaily ? baseKey : null,
        dependency_ids: o.dependency_ids || [],
        dependency_mode: normalizeDependencyMode(o.dependency_mode) as DependencyMode,
      };

      if (isDaily && baseKey) {
        if (!dailyMap.has(baseKey)) {
          dailyMap.set(baseKey, normalized);
          drafts.push(normalized);
        }
        continue;
      }

      drafts.push(normalized);
    }

    const normalizePhrase = (value: string) =>
      value
        .toLowerCase()
        .replace(/step\s*\d+[:.)-]?\s*/g, '')
        .replace(/\b(then|after that|after|before)\b/g, '')
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const extractObjectPhrase = (value: string) => {
      const lowered = normalizePhrase(value);
      const verbMatch = lowered.match(
        /^(write|draft|outline|produce|launch|setup|set up|publish|record|edit|design|build|plan|prepare|create|ship)\s+/
      );
      const withoutVerb = verbMatch ? lowered.slice(verbMatch[0].length) : lowered;
      const forMatch = withoutVerb.match(/\b(for|of|on|about|to)\b\s+(.+)$/);
      const object = forMatch ? forMatch[2] : withoutVerb;
      return object.trim();
    };

    const dependenciesById = new Map<string, string[]>();
    const stepIndex = new Map<string, Map<number, string>>();
    let previousNonDaily: { id: string; objectPhrase: string } | null = null;
    let pendingBeforeId: string | null = null;

    for (const draft of drafts) {
      if (draft.is_daily) {
        continue;
      }

      if (pendingBeforeId && !draft.dependency_ids.length) {
        dependenciesById.set(draft.id, [pendingBeforeId]);
        pendingBeforeId = null;
      }

      if (draft.dependency_ids.length === 0) {
        const title = draft.title || '';
        const stepMatch = title.match(/step\s*(\d+)/i);
        let inferredDependency: string | null = null;

        if (stepMatch) {
          const stepNumber = Number(stepMatch[1]);
          const base = normalizePhrase(title.replace(/step\s*\d+[:.)-]?\s*/i, ''));
          const steps = stepIndex.get(base) ?? new Map<number, string>();
          if (!stepIndex.has(base)) {
            stepIndex.set(base, steps);
          }
          if (stepNumber > 1 && steps.has(stepNumber - 1)) {
            inferredDependency = steps.get(stepNumber - 1) ?? null;
          }
          steps.set(stepNumber, draft.id);

          // Try to find the preceding step
          if (stepNumber > 1) {
            // Priority 1: Exact base match
            if (steps.has(stepNumber - 1)) {
              inferredDependency = steps.get(stepNumber - 1) ?? null;
            }
            // Priority 2: In the same batch without exact base match, 
            // if we assume the user is typing a single list.
            // We check if there's *any* step N-1 that was recently processed.
            else {
              // Be conservative: Only link if we haven't seen multiple 'Step N-1's
              // or if the previous outcome was explicitly 'Step N-1'.
              // actually, let's just look at the immediately preceding outcome in the loop?
              // 'drafts' is the list. access logic?
              // The loop iterates 'for (const draft of drafts)'. 
              // We can't easily access 'previous' by index here without changing loop.
              // But we have 'previousNonDaily'.

              // Let's rely on the previous outcome being the predecessor if it looks like a step.
              // Logic handled below in 'if (!inferredDependency && ...)'
            }
          }
        }


        if (!inferredDependency && /\b(then|after)\b/i.test(title) && previousNonDaily) {
          inferredDependency = previousNonDaily.id;
        }

        if (!inferredDependency && previousNonDaily) {
          const objectPhrase = extractObjectPhrase(title);
          if (objectPhrase && objectPhrase === previousNonDaily.objectPhrase) {
            inferredDependency = previousNonDaily.id;
          }
        }

        if (inferredDependency) {
          dependenciesById.set(draft.id, [inferredDependency]);
        }

        if (!stepMatch) {
          const objectPhrase = extractObjectPhrase(title);
          if (objectPhrase) {
            previousNonDaily = { id: draft.id, objectPhrase };
          }
        }
      }

      if (/\bbefore\b/i.test(draft.title)) {
        pendingBeforeId = draft.id;
      }
    }

    return drafts.map((draft) => {
      const inferred = dependenciesById.get(draft.id);
      if (!inferred || draft.dependency_ids.length > 0) return draft;
      return {
        ...draft,
        dependency_ids: inferred,
        dependency_mode: 'after' as DependencyMode,
      };
    });
  }, [deriveDailyKey, todayStr]);

  const parseScheduleEdits = useCallback((rawText: string): DraftScheduleEdit[] => {
    const edits: DraftScheduleEdit[] = [];
    if (!rawText) return edits;
    const lower = rawText.toLowerCase();

    const shiftMatch = lower.match(/(?:push|shift)\s+(?:everything|all)\s+(\d+)\s*(day|days|week|weeks)/);
    const shiftWeekLater = lower.includes('shift my week later');
    let deltaDays = 0;

    if (shiftMatch) {
      const amount = Number(shiftMatch[1]);
      const unit = shiftMatch[2].startsWith('week') ? 7 : 1;
      deltaDays = amount * unit;
    } else if (shiftWeekLater) {
      deltaDays = 7;
    }

    const weekdayMap: Record<string, number> = {
      sunday: 0,
      sun: 0,
      monday: 1,
      mon: 1,
      tuesday: 2,
      tue: 2,
      wednesday: 3,
      wed: 3,
      thursday: 4,
      thu: 4,
      friday: 5,
      fri: 5,
      saturday: 6,
      sat: 6,
    };

    const blockedWeekdays: number[] = [];
    const blockedMatch = lower.match(/can't work\s+([a-z,\s–-]+)/);
    if (blockedMatch) {
      const tokens = blockedMatch[1].split(/[\s,–-]+/).filter(Boolean);
      for (const token of tokens) {
        const day = weekdayMap[token];
        if (day !== undefined && !blockedWeekdays.includes(day)) {
          blockedWeekdays.push(day);
        }
      }
    }

    const moveWeekdayMatch = lower.match(/move all\s+(.+?)\s+to weekdays/);
    const moveWeekdayFilter = moveWeekdayMatch?.[1]?.trim();

    const activeOutcomes = existingOutcomes.filter(o => o.status === 'active');

    const shiftOutcomes = (outcomes: typeof activeOutcomes, days: number) => {
      for (const outcome of outcomes) {
        const current = parseISO(outcome.date);
        const proposedDate = format(addDays(current, days), 'yyyy-MM-dd');
        edits.push({
          id: createDraftId(),
          targetOutcomeId: outcome.id,
          title: outcome.title,
          currentDate: outcome.date,
          proposedDate,
          proposedSize: outcome.size,
          proposedBucket: outcome.bucket,
          proposedNotes: outcome.notes,
          proposedChecklist: outcome.checklist_items?.map(c => c.title) || [],
          status: 'accepted',
        });
      }
    };

    if (deltaDays !== 0) {
      shiftOutcomes(activeOutcomes, deltaDays);
    }

    if (moveWeekdayFilter) {
      const filtered = activeOutcomes.filter(o =>
        o.title.toLowerCase().includes(moveWeekdayFilter)
      );
      for (const outcome of filtered) {
        const date = parseISO(outcome.date);
        const weekday = date.getDay();
        if (weekday === 0 || weekday === 6) {
          let candidate = date;
          while (candidate.getDay() === 0 || candidate.getDay() === 6) {
            candidate = addDays(candidate, 1);
          }
          edits.push({
            id: createDraftId(),
            targetOutcomeId: outcome.id,
            title: outcome.title,
            currentDate: outcome.date,
            proposedDate: format(candidate, 'yyyy-MM-dd'),
            proposedSize: outcome.size,
            proposedBucket: outcome.bucket,
            proposedNotes: outcome.notes,
            proposedChecklist: outcome.checklist_items?.map(c => c.title) || [],
            status: 'accepted',
          });
        }
      }
    }

    if (blockedWeekdays.length > 0) {
      for (const outcome of activeOutcomes) {
        const date = parseISO(outcome.date);
        if (!blockedWeekdays.includes(date.getDay())) continue;
        let candidate = date;
        while (blockedWeekdays.includes(candidate.getDay())) {
          candidate = addDays(candidate, 1);
        }
        edits.push({
          id: createDraftId(),
          targetOutcomeId: outcome.id,
          title: outcome.title,
          currentDate: outcome.date,
          proposedDate: format(candidate, 'yyyy-MM-dd'),
          proposedSize: outcome.size,
          proposedBucket: outcome.bucket,
          proposedNotes: outcome.notes,
          proposedChecklist: outcome.checklist_items?.map(c => c.title) || [],
          status: 'accepted',
        });
      }
    }

    const deduped = new Map<string, DraftScheduleEdit>();
    for (const edit of edits) {
      if (!deduped.has(edit.targetOutcomeId)) {
        deduped.set(edit.targetOutcomeId, edit);
      }
    }

    return Array.from(deduped.values());
  }, [existingOutcomes]);

  // Handle brain dump submission - Step 1: Generate drafts
  const handleSubmit = async (text: string, includeContext: boolean) => {
    setIsProcessing(true);
    setProcessError(null);

    try {
      // Dynamic import to avoid circular dep issues if any, or just standard import
      const { runBrainDumpEngineVNext } = await import('@/engine/braindump_vnext');

      const enginePlaybooks: PlaybookContext[] = includeContext
        ? activePlaybooks.map((playbook) => ({
          id: playbook.id,
          title: playbook.title,
          scope: playbook.scope,
          bucket: playbook.bucket ?? null,
          content: playbook.content,
        }))
        : [];
      const engineHistory: HistoricalOutcomeInput[] = historicalOutcomes
        .filter((outcome): outcome is typeof outcome & { status: 'executed' | 'abandoned' } =>
          outcome.status === 'executed' || outcome.status === 'abandoned'
        );

      const engineInput: EngineInput = {
        brain_dump_text: text,
        constraints: existingConstraints.map(c => ({
          date: c.start_date,
          capacity_percent: c.capacity_percent,
        })),
        existing_schedule: existingOutcomes.map(o => ({
          id: o.id,
          title: o.title,
          date: o.date,
          size: SIZE_CAPACITY[normalizeOutcomeSize(o.size)],
          status: o.status,
          bucket: o.bucket,
        })),
        buckets: buckets.map(b => ({ id: b.id, name: b.name })),
        history: { outcomes: engineHistory },
        playbooks: enginePlaybooks,
        today: todayStr
      };

      const result = await runBrainDumpEngineVNext(supabase, engineInput);

      // Save planning debug info
      // Save planning debug info
      savePlanningRun({
        id: generateRunId(),
        timestamp: new Date().toISOString(),
        inputPreview: text.substring(0, 100),
        outcomes: result.debug.backend_debug?.debug_outcomes || [], // Best effort
        totalProposed: result.debug.pass_2_stats?.scheduled || 0,
        totalSuppressed: result.debug.backend_debug?.suppressed_count || 0,
        totalDownscoped: result.debug.backend_debug?.downscoped_count || 0,
        engineDebug: result.debug
      });

      // Update session
      const bucketNames = buckets.map(b => b.name);
      const newSession = createEmptySession(text);

      // Result.draft_outcomes is DraftOutcome[]
      // We overwrite IDs to ensure they are fresh? decompose gives IDs.
      newSession.draftOutcomes = result.draft_outcomes.map(d => ({
        ...d,
        date: '',
        size: normalizeOutcomeSize(d.size),
        isPinned: false,
        status: 'accepted',
        // Ensure legacy fields populated for UI
        is_daily: !!d.recurrence,
        dedupe_key: d.recurrence ? normalizeDedupeKey(d.title) : null,
        dependency_ids: d.dependencies?.depends_on_ids || [],
        dependency_mode: 'after' // default
      }));

      // Constraints? Engine output doesn't explicitly return new constraints yet?
      // Spec says: "Engine Output: DraftOutcome[], DraftConstraint[]".
      // My `index.ts` returns `draft_outcomes`, `scheduled_preview`, `debug`.
      // Where are constraints? 
      // Ah, `backendResponse` has constraints. Adapter/Decompose need to handle them?
      // Temporarily: parse constraints from backend via specific getter or update EngineOutput.
      // For now, let's omit constraint parsing from vNext or assume it's handled.
      // Actually, spec says: "Consolidate Constraint Extraction".
      // I missed constraints in `index.ts`.
      // I should update `index.ts` to forward constraints from backend response.

      // Temporary: Parse constraints via separate call or assume engine will support it.
      // I will fix index.ts later to return constraints.

      // Constraints
      newSession.draftConstraints = result.draft_constraints;

      setSession(newSession);

      if (isOnboarding && onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('Brain dump error:', error);
      const message = error instanceof Error && error.message
        ? error.message
        : 'The dump processor failed. Retry once, then report the issue if it continues.';

      setProcessError(message);
      toast({
        title: 'Brain dump failed',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Update outcome in session
  const handleUpdateOutcome = useCallback((id: string, updates: Partial<DraftOutcome>) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftOutcomes: prev.draftOutcomes.map(o =>
          o.id === id
            ? {
              ...o,
              ...updates,
              dedupe_key:
                (updates.is_daily ?? o.is_daily) && !(updates.dedupe_key ?? o.dedupe_key)
                  ? deriveDailyKey(updates.title ?? o.title)
                  : updates.dedupe_key ?? o.dedupe_key,
            }
            : o
        ),
      };
    });
  }, [deriveDailyKey]);

  const handleUpdateScheduleEdit = useCallback((id: string, updates: Partial<DraftScheduleEdit>) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftScheduleEdits: prev.draftScheduleEdits.map(edit =>
          edit.id === id ? { ...edit, ...updates } : edit
        ),
      };
    });
  }, []);

  // Toggle outcome accepted/discarded
  const handleToggleOutcome = useCallback((id: string) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftOutcomes: prev.draftOutcomes.map(o =>
          o.id === id ? { ...o, status: o.status === 'accepted' ? 'discarded' : 'accepted' } : o
        ),
      };
    });
  }, []);

  const handleToggleScheduleEdit = useCallback((id: string) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftScheduleEdits: prev.draftScheduleEdits.map(edit =>
          edit.id === id ? { ...edit, status: edit.status === 'accepted' ? 'discarded' : 'accepted' } : edit
        ),
      };
    });
  }, []);

  // Update constraint in session
  const handleUpdateConstraint = useCallback((id: string, updates: Partial<DraftConstraint>) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftConstraints: prev.draftConstraints.map(c =>
          c.id === id ? { ...c, ...updates } : c
        ),
      };
    });
  }, []);

  // Toggle constraint accepted/discarded
  const handleToggleConstraint = useCallback((id: string) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftConstraints: prev.draftConstraints.map(c =>
          c.id === id ? { ...c, status: c.status === 'accepted' ? 'discarded' : 'accepted' } : c
        ),
      };
    });
  }, []);

  // Delete constraint
  const handleDeleteConstraint = useCallback((id: string) => {
    setSession(prev => {
      if (!prev) return null;
      return {
        ...prev,
        draftConstraints: prev.draftConstraints.map(c =>
          c.id === id ? { ...c, status: 'deleted' as const } : c
        ),
      };
    });
  }, []);

  // Discard all and reset
  const handleDiscard = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  const applyRuleResolution = useCallback((
    previewOutcomes: PlanPreviewOutcome[],
    editedOutcomes: PlanPreviewEditedOutcome[],
    outcomesToReflow: { id: string; newDate: string; title: string }[]
  ) => {
    const reflowIds = new Set(outcomesToReflow.map(r => r.id));
    const schedulable: SchedulableOutcome[] = [];

    for (const outcome of previewOutcomes) {
      schedulable.push({
        id: outcome.id,
        title: outcome.title,
        date: outcome.scheduledDate || '', // Safety fallback
        size: outcome.size,
        is_daily: outcome.is_daily,
        dedupe_key: outcome.dedupe_key,
        dependency_ids: outcome.dependency_ids,
        dependency_mode: outcome.dependency_mode,
      });
    }

    for (const reflow of outcomesToReflow) {
      const existing = existingOutcomes.find(o => o.id === reflow.id);
      if (!existing) continue;
      schedulable.push({
        id: existing.id,
        title: existing.title,
        date: reflow.newDate,
        size: existing.size,
        is_daily: existing.is_daily,
        dedupe_key: existing.dedupe_key,
        dependency_ids: existing.dependency_ids || [],
        dependency_mode: existing.dependency_mode || 'after',
      });
    }

    for (const edit of editedOutcomes) {
      const existing = existingOutcomes.find(o => o.id === edit.id);
      if (!existing) continue;
      schedulable.push({
        id: existing.id,
        title: edit.title,
        date: edit.scheduledDate,
        size: edit.size,
        is_daily: existing.is_daily,
        dedupe_key: existing.dedupe_key,
        dependency_ids: existing.dependency_ids || [],
        dependency_mode: existing.dependency_mode || 'after',
      });
    }

    const completedDailyOutcomes = existingOutcomes.filter(
      o => o.is_daily && o.status === 'executed'
    );
    const existingScheduledOutcomes = [
      ...existingOutcomes.filter(
        o =>
          o.status === 'active' &&
          !reflowIds.has(o.id) &&
          !editedOutcomes.some(e => e.id === o.id)
      ),
      ...completedDailyOutcomes,
    ];

    let ruleResult: ResolveResult;
    try {
      ruleResult = resolveOutcomeRules({
        proposedOutcomes: schedulable,
        existingScheduledOutcomes,
        constraintMarkers: existingConstraints,
      });
    } catch (err) {
      console.error('applyRuleResolution: resolveOutcomeRules crashed', err);
      throw err;
    }

    const hasDailyCollision = (resolved: SchedulableOutcome[]) => {
      const seen = new Set<string>();
      for (const outcome of resolved) {
        if (!outcome.is_daily) continue;
        try {
          const key = outcome.dedupe_key || deriveDailyKey(outcome.title);
          const combined = `${outcome.date}::${key} `;
          if (seen.has(combined)) return true;
          seen.add(combined);
        } catch (e) {
          console.error('Error in hasDailyCollision for outcome', outcome, e);
          return false;
        }
      }
      return false;
    };

    let resolvedRuleResult = ruleResult;
    if (hasDailyCollision(ruleResult.outcomes)) {
      console.warn('[BrainDump] Daily dedupe collisions detected after resolver, rerunning.');
      resolvedRuleResult = resolveOutcomeRules({
        proposedOutcomes: ruleResult.outcomes,
        existingScheduledOutcomes,
        constraintMarkers: existingConstraints,
      });
    }

    const adjustmentsById = new Map<string, { reason: string }>(
      resolvedRuleResult.adjustments.map(adj => [adj.id, { reason: adj.reason }])
    );
    const resolvedDates = new Map<string, string>(resolvedRuleResult.outcomes.map(o => [o.id, o.date]));

    const updatedPreviewOutcomes = previewOutcomes.map(outcome => {
      const resolvedDate = resolvedDates.get(outcome.id) || outcome.scheduledDate;
      return {
        ...outcome,
        scheduledDate: resolvedDate,
        wasRescheduled: resolvedDate !== outcome.originalDate,
        rescheduledReason: adjustmentsById.get(outcome.id)?.reason,
      };
    });

    const updatedEditedOutcomes = editedOutcomes.map(outcome => {
      const resolvedDate = resolvedDates.get(outcome.id) || outcome.scheduledDate;
      return {
        ...outcome,
        scheduledDate: resolvedDate,
        wasRescheduled: resolvedDate !== outcome.currentDate,
        rescheduledReason: adjustmentsById.get(outcome.id)?.reason,
      };
    });

    const updatedOutcomesToReflow = outcomesToReflow.map(reflow => {
      const resolvedDate = resolvedDates.get(reflow.id) || reflow.newDate;
      return resolvedDate === reflow.newDate ? reflow : { ...reflow, newDate: resolvedDate };
    });

    return {
      previewOutcomes: updatedPreviewOutcomes,
      editedOutcomes: updatedEditedOutcomes,
      outcomesToReflow: updatedOutcomesToReflow,
      warnings: Array.from(new Set([...ruleResult.warnings, ...resolvedRuleResult.warnings])),
    };
  }, [existingOutcomes, existingConstraints, deriveDailyKey]);

  // Step 2: Proceed to plan preview - run planner
  const handleProceedToPlan = useCallback(() => {
    console.log('handleProceedToPlan called', { session });
    if (!session) {
      console.error('No session found');
      return;
    }

    // Get accepted items
    const acceptedOutcomes = session.draftOutcomes.filter(o => o.status === 'accepted');
    const acceptedScheduleEdits = session.draftScheduleEdits.filter(e => e.status === 'accepted');

    console.log('Accepted items:', { outcomes: acceptedOutcomes.length, edits: acceptedScheduleEdits.length });

    const scheduleEditMap = new Map(acceptedScheduleEdits.map(edit => [edit.targetOutcomeId, edit]));
    const updatedExistingOutcomes = existingOutcomes.map(outcome => {
      const edit = scheduleEditMap.get(outcome.id);
      if (!edit) return outcome;
      return {
        ...outcome,
        date: edit.proposedDate,
        size: edit.proposedSize ?? outcome.size,
        bucket: edit.proposedBucket ?? outcome.bucket,
        notes: edit.proposedNotes ?? outcome.notes,
        checklist_items: edit.proposedChecklist
          ? edit.proposedChecklist.map(title => ({
            id: `draft - ${outcome.id} -${title} `,
            outcome_id: outcome.id,
            title,
            status: 'todo' as const,
            created_at: new Date().toISOString(),
          }))
          : outcome.checklist_items,
      };
    });

    // Convert to format for planner
    const horizonDays = 14;
    const todayStrInScope = format(new Date(), 'yyyy-MM-dd');

    const proposedOutcomes = acceptedOutcomes.flatMap(o => {
      const dedupeKey = o.is_daily
        ? o.dedupe_key || deriveDailyKey(o.title)
        : null;
      if (!o.is_daily) {
        return [{
          id: o.id,
          title: o.title,
          date: (o.date && isValid(parseISO(o.date))) ? o.date : todayStrInScope, // Use safe default
          bucket: o.bucket,
          size: o.size,
          notes: o.notes,
          checklist: o.checklist,
          isPinned: o.isPinned,
          is_daily: o.is_daily,
          dedupe_key: dedupeKey,
          dependency_ids: o.dependency_ids,
          dependency_mode: o.dependency_mode,
        }];
      }

      const startDateStr = (o.date && isValid(parseISO(o.date))) ? o.date : todayStrInScope;
      const startDate = parseISO(startDateStr);
      const occurrences = [];
      for (let i = 0; i < horizonDays; i++) {
        const date = format(addDays(startDate, i), 'yyyy-MM-dd');
        occurrences.push({
          id: `${o.id} -${date} `,
          title: o.title,
          date,
          bucket: o.bucket,
          size: o.size,
          notes: o.notes,
          checklist: o.checklist,
          isPinned: date === todayStr,
          is_daily: true,
          dedupe_key: dedupeKey,
          dependency_ids: o.dependency_ids,
          dependency_mode: o.dependency_mode,
        });
      }

      return occurrences;
    });

    // Run validation/planning
    const bucketNames = buckets.map(b => b.name);
    console.log('Running validation with', proposedOutcomes.length, 'proposed outcomes');

    let validation: ReturnType<typeof validateAndPrepareSchedule>;
    try {
      validation = validateAndPrepareSchedule(
        proposedOutcomes,
        updatedExistingOutcomes,
        existingConstraints,
        bucketNames
      );
    } catch (valError) {
      console.error('Validation crashed', valError);
      toast({
        title: 'Planning Error',
        description: 'Validation crashed: ' + (valError instanceof Error ? valError.message : String(valError)),
        variant: 'destructive',
      });
      return;
    }

    console.log('Validation result:', validation);

    if (!validation.valid) {
      console.warn('Validation failed:', validation.errors);
      toast({
        title: 'Cannot schedule all items',
        description: validation.errors.join(', '),
        variant: 'destructive',
      });
      return;
    }

    try {
      // Build initial preview outcomes with scheduled dates from planner
      const previewOutcomes: PlanPreviewOutcome[] = acceptedOutcomes.map(o => {
        // Fix for Daily Outcomes: Proposed IDs are modified (id-date), so exact match fails.
        // We look for ID match OR if daily, a generated ID that starts with the base ID.
        const created = validation.outcomesToCreate.find(c =>
          c.id === o.id || (o.is_daily && String(c.id).startsWith(o.id))
        );
        // Robust fallback: Use created date, or draft date, or today (never undefined)
        const scheduledDate = created?.date || o.date || todayStrInScope;

        return {
          ...o,
          scheduledDate,
          originalDate: o.date,
          wasRescheduled: scheduledDate !== o.date,
        };
      });

      const editedOutcomes: PlanPreviewEditedOutcome[] = acceptedScheduleEdits.flatMap(edit => {
        const existing = existingOutcomes.find(o => o.id === edit.targetOutcomeId);
        if (!existing) return [];
        const scheduledDate = edit.proposedDate;
        return [{
          id: existing.id,
          title: existing.title,
          currentDate: existing.date,
          proposedDate: edit.proposedDate,
          scheduledDate,
          size: edit.proposedSize ?? existing.size,
          bucket: edit.proposedBucket ?? existing.bucket,
          notes: edit.proposedNotes ?? existing.notes,
          checklist: edit.proposedChecklist ?? existing.checklist_items?.map(c => c.title),
          wasRescheduled: scheduledDate !== existing.date,
        }];
      });

      const outcomesToReflow = validation.outcomesToReflow.map(r => ({
        id: r.id,
        newDate: r.newDate,
        title: existingOutcomes.find(o => o.id === r.id)?.title || 'Unknown',
      }));

      console.log('Applying rule resolution...');
      const resolved = applyRuleResolution(previewOutcomes, editedOutcomes, outcomesToReflow);
      console.log('Rule resolution complete, creating preview...');

      // Create plan preview
      const planPreview: PlanPreview = {
        outcomes: resolved.previewOutcomes,
        editedOutcomes: resolved.editedOutcomes,
        outcomesToReflow: resolved.outcomesToReflow,
        duplicatesToMerge: validation.duplicatesToMerge.map(m => ({
          existingId: m.existingId,
          proposedTitle: m.proposed.title,
          proposedId: m.proposed.id || null,
        })),
        warnings: [...validation.warnings, ...resolved.warnings],
      };

      console.log('Setting session with preview');
      setSession(prev => prev ? { ...prev, step: 'preview', planPreview } : null);
    } catch (error) {
      console.error('Error preparing plan preview:', error);
      toast({
        title: 'Planning Error',
        description: 'Failed to prepare plan: ' + (error instanceof Error ? error.message : String(error)),
        variant: 'destructive',
      });
    }
  }, [session, buckets, existingOutcomes, existingConstraints, applyRuleResolution]);

  // Go back to review
  const handleBackToReview = useCallback(() => {
    setSession(prev => prev ? { ...prev, step: 'review', planPreview: null } : null);
  }, []);

  // Update outcome date in preview
  const handleUpdatePreviewDate = useCallback((id: string, newDate: string) => {
    setSession(prev => {
      if (!prev || !prev.planPreview) return prev;
      const updatedOutcomes = prev.planPreview.outcomes.map(o =>
        o.id === id ? { ...o, scheduledDate: newDate, wasRescheduled: newDate !== o.originalDate } : o
      );
      const resolved = applyRuleResolution(
        updatedOutcomes,
        prev.planPreview.editedOutcomes,
        prev.planPreview.outcomesToReflow
      );
      const mergedWarnings = Array.from(
        new Set([...prev.planPreview.warnings, ...resolved.warnings])
      );
      return {
        ...prev,
        planPreview: {
          ...prev.planPreview,
          outcomes: resolved.previewOutcomes,
          editedOutcomes: resolved.editedOutcomes,
          outcomesToReflow: resolved.outcomesToReflow,
          warnings: mergedWarnings,
        },
      };
    });
  }, [applyRuleResolution]);

  const handleUpdateEditedPreviewDate = useCallback((id: string, newDate: string) => {
    setSession(prev => {
      if (!prev || !prev.planPreview) return prev;
      const updatedEdits = prev.planPreview.editedOutcomes.map(o =>
        o.id === id
          ? {
            ...o,
            scheduledDate: newDate,
            proposedDate: newDate,
            wasRescheduled: newDate !== o.currentDate,
          }
          : o
      );
      const resolved = applyRuleResolution(
        prev.planPreview.outcomes,
        updatedEdits,
        prev.planPreview.outcomesToReflow
      );
      const mergedWarnings = Array.from(
        new Set([...prev.planPreview.warnings, ...resolved.warnings])
      );
      return {
        ...prev,
        planPreview: {
          ...prev.planPreview,
          outcomes: resolved.previewOutcomes,
          editedOutcomes: resolved.editedOutcomes,
          outcomesToReflow: resolved.outcomesToReflow,
          warnings: mergedWarnings,
        },
      };
    });
  }, [applyRuleResolution]);

  // Step 3: Commit to schedule
  const handleCommit = async () => {
    if (!session || !session.planPreview) return;

    setIsCommitting(true);

    try {
      const { planPreview, draftConstraints } = session;
      const runCommitStep = async <T,>(
        action: string,
        title: string,
        payload: Record<string, unknown>,
        run: () => Promise<T>
      ) => {
        try {
          return await run();
        } catch (error) {
          handleCommitFailure(action, title, payload, error);
        }
      };

      // 1. Apply schedule edits to existing outcomes
      for (const edit of planPreview.editedOutcomes) {
        await runCommitStep(
          'update outcome',
          edit.title,
          {
            id: edit.id,
            date: edit.scheduledDate,
            size: edit.size,
            bucket: edit.bucket,
            notes: edit.notes ?? null,
          },
          () =>
            updateOutcome.mutateAsync({
              id: edit.id,
              date: edit.scheduledDate,
              size: edit.size,
              bucket: edit.bucket,
              notes: edit.notes ?? null,
            })
        );

        if (edit.checklist) {
          const { error: deleteError } = await supabase
            .from('checklist_items')
            .delete()
            .eq('outcome_id', edit.id);

          if (deleteError) {
            handleCommitFailure('delete checklist items for', edit.title, { outcome_id: edit.id }, deleteError);
          }

          if (edit.checklist.length > 0) {
            const { error: insertChecklistError } = await supabase
              .from('checklist_items')
              .insert(edit.checklist.map((title) => ({
                outcome_id: edit.id,
                title,
                status: 'todo',
              })));

            if (insertChecklistError) {
              handleCommitFailure(
                'create checklist items for',
                edit.title,
                { outcome_id: edit.id, checklist: edit.checklist },
                insertChecklistError
              );
            }
          }
        }
      }

      // 2. Apply reflow (move existing outcomes)
      for (const reflow of planPreview.outcomesToReflow) {
        await runCommitStep(
          'reflow outcome',
          reflow.title,
          { id: reflow.id, date: reflow.newDate },
          () =>
            updateOutcome.mutateAsync({
              id: reflow.id,
              date: reflow.newDate,
            })
        );
      }

      // 3. Create any new buckets
      const newBuckets = new Set(
        planPreview.outcomes
          .map((o) => o.bucket)
          .filter((b) => !buckets.some((eb) => eb.name === b))
      );
      for (const bucketName of newBuckets) {
        await runCommitStep(
          'create bucket',
          bucketName,
          { bucket: bucketName },
          () => createBucket.mutateAsync(bucketName)
        );
      }

      // 4. Handle merges (update existing outcomes)
      const pendingDependencyUpdates: {
        targetId: string;
        dependency_ids: string[];
        dependency_mode: DraftOutcome['dependency_mode'];
      }[] = [];
      for (const merge of planPreview.duplicatesToMerge) {
        const existing = existingOutcomes.find((o) => o.id === merge.existingId);
        const proposed = merge.proposedId
          ? planPreview.outcomes.find(o => o.id === merge.proposedId)
          : planPreview.outcomes.find(o => o.title === merge.proposedTitle);
        if (existing && proposed) {
          const maxSize = SIZE_CAPACITY[proposed.size] > SIZE_CAPACITY[existing.size as OutcomeSize]
            ? proposed.size
            : existing.size;

          await runCommitStep(
            'merge outcome',
            existing.title,
            {
              id: merge.existingId,
              size: maxSize,
              notes: existing.notes
                ? `${existing.notes} \n\nMerged: ${proposed.notes || ''} `
                : proposed.notes || null,
              is_daily: proposed.is_daily,
              dedupe_key: proposed.dedupe_key || (proposed.is_daily ? deriveDailyKey(proposed.title) : null),
            },
            () =>
              updateOutcome.mutateAsync({
                id: merge.existingId,
                size: maxSize,
                notes: existing.notes
                  ? `${existing.notes} \n\nMerged: ${proposed.notes || ''} `
                  : proposed.notes || null,
                is_daily: proposed.is_daily,
                dedupe_key: proposed.dedupe_key || (proposed.is_daily ? deriveDailyKey(proposed.title) : null),
              })
          );
          if (proposed.dependency_ids.length > 0) {
            pendingDependencyUpdates.push({
              targetId: merge.existingId,
              dependency_ids: proposed.dependency_ids,
              dependency_mode: proposed.dependency_mode,
            });
          }

          // Merge checklist items
          if (proposed.checklist && proposed.checklist.length > 0) {
            const existingTitles = new Set(
              (existing.checklist_items || []).map((c) => normalizeText(c.title))
            );

            const newChecklist = proposed.checklist
              .filter((title) => !existingTitles.has(normalizeText(title)));

            if (newChecklist.length > 0) {
              const { error: checklistMergeError } = await supabase
                .from('checklist_items')
                .insert(newChecklist.map((title) => ({
                  outcome_id: merge.existingId,
                  title,
                  status: 'todo',
                })));

              if (checklistMergeError) {
                handleCommitFailure(
                  'merge checklist items for',
                  existing.title,
                  { outcome_id: merge.existingId, checklist: newChecklist },
                  checklistMergeError
                );
              }
            }
          }
        }
      }

      // 5. Create new outcomes
      const mergedIds = new Set(
        planPreview.duplicatesToMerge
          .map(m => m.proposedId)
          .filter((id): id is string => Boolean(id))
      );
      const mergedTitles = new Set(
        planPreview.duplicatesToMerge
          .filter(m => !m.proposedId)
          .map(m => m.proposedTitle)
      );
      const outcomesToCreate = planPreview.outcomes
        .filter(o => !mergedIds.has(o.id) && !mergedTitles.has(o.title))
        .slice()
        .sort((a, b) => {
          const dateCompare = (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
          if (dateCompare !== 0) return dateCompare;
          return a.title.localeCompare(b.title);
        });

      const createdOutcomes: Outcome[] = [];
      const createdIdMap = new Map<string, string>();
      const existingOutcomeIds = new Set(existingOutcomes.map(o => o.id));
      const mergedIdMap = new Map<string, string>();
      planPreview.duplicatesToMerge.forEach((merge) => {
        if (merge.proposedId) {
          mergedIdMap.set(merge.proposedId, merge.existingId);
        }
      });
      const resolveDependencies = (dependencyIds: string[]) =>
        dependencyIds
          .map((depId) => {
            if (createdIdMap.has(depId)) return createdIdMap.get(depId) ?? null;
            if (mergedIdMap.has(depId)) return mergedIdMap.get(depId) ?? null;
            if (existingOutcomeIds.has(depId)) return depId;
            return null;
          })
          .filter((depId): depId is string => Boolean(depId));

      for (const o of outcomesToCreate) {
        const payload = await buildOutcomePayload(o);
        const { data: outcomeData, error: outcomeError } = await supabase
          .from('outcomes')
          .insert(payload)
          .select()
          .single();

        if (outcomeError) {
          handleCommitFailure('create outcome', o.title, payload, outcomeError);
        }

        if (o.checklist && o.checklist.length > 0 && outcomeData) {
          const checklistItems = o.checklist.map((title) => ({
            outcome_id: outcomeData.id,
            title: title,
            status: 'todo',
          }));

          const { error: checklistError } = await supabase
            .from('checklist_items')
            .insert(checklistItems);

          if (checklistError) {
            handleCommitFailure(
              'create checklist items for',
              o.title,
              { outcome_id: outcomeData.id, checklist: o.checklist },
              checklistError
            );
          }
        }

        if (outcomeData) {
          createdIdMap.set(o.id, outcomeData.id);
          createdOutcomes.push({
            ...outcomeData,
            status: 'active',
            checklist_items: o.checklist?.map((title) => ({
              id: `temp - ${outcomeData.id} -${title} `,
              outcome_id: outcomeData.id,
              title,
              status: 'todo',
              created_at: new Date().toISOString(),
            })),
            is_daily: o.is_daily,
            dedupe_key: payload.dedupe_key as string | null,
            dependency_ids: o.dependency_ids,
            dependency_mode: o.dependency_mode,
          } as Outcome);
        }
      }

      for (const o of outcomesToCreate) {
        const createdId = createdIdMap.get(o.id);
        if (!createdId || o.dependency_ids.length === 0) continue;
        const resolvedDependencies = resolveDependencies(o.dependency_ids);

        if (resolvedDependencies.length === 0) continue;

        const { error: dependencyError } = await supabase
          .from('outcomes')
          .update({
            dependency_ids: resolvedDependencies,
            dependency_mode: toDbDependencyMode(o.dependency_mode),
          })
          .eq('id', createdId);

        if (dependencyError) {
          handleCommitFailure(
            'update dependencies for',
            o.title,
            {
              outcomeId: createdId,
              dependencies: resolvedDependencies,
              dependency_mode: toDbDependencyMode(o.dependency_mode),
            },
            dependencyError
          );
        }
      }

      for (const pending of pendingDependencyUpdates) {
        const resolvedDependencies = resolveDependencies(pending.dependency_ids);

        const { error: dependencyError } = await supabase
          .from('outcomes')
          .update({
            dependency_ids: resolvedDependencies,
            dependency_mode: toDbDependencyMode(pending.dependency_mode),
          })
          .eq('id', pending.targetId);

        if (dependencyError) {
          handleCommitFailure(
            'update merged dependencies for',
            pending.targetId,
            {
              outcomeId: pending.targetId,
              dependencies: resolvedDependencies,
              dependency_mode: toDbDependencyMode(pending.dependency_mode),
            },
            dependencyError
          );
        }
      }

      for (const [draftId, createdId] of createdIdMap.entries()) {
        const original = outcomesToCreate.find(o => o.id === draftId);
        if (!original) continue;
        const resolvedDependencies = resolveDependencies(original.dependency_ids);
        const createdIndex = createdOutcomes.findIndex((o) => o.id === createdId);
        if (createdIndex >= 0) {
          createdOutcomes[createdIndex] = {
            ...createdOutcomes[createdIndex],
            dependency_ids: resolvedDependencies,
            dependency_mode: original.dependency_mode,
          };
        }
      }

      // 6. Create constraints
      const acceptedConstraints = draftConstraints.filter(c => c.status === 'accepted');
      for (const c of acceptedConstraints) {
        await runCommitStep(
          'create constraint',
          c.title,
          {
            title: c.title,
            start_date: c.start_date,
            end_date: c.end_date || null,
            capacity_percent: c.capacity_percent,
            recurrence_type: c.recurrence_type || null,
            recurrence_weekdays: c.recurrence_weekdays || null,
          },
          () =>
            createConstraint.mutateAsync({
              title: c.title,
              start_date: c.start_date,
              end_date: c.end_date || null,
              capacity_percent: c.capacity_percent,
              recurrence_type: c.recurrence_type || null,
              recurrence_weekdays: c.recurrence_weekdays || null,
            })
        );
      }

      // 7. Run resolver after edits/reflows/creations
      const updatedMap = new Map<string, Outcome>();
      for (const outcome of existingOutcomes.filter(o => o.status === 'active')) {
        updatedMap.set(outcome.id, { ...outcome });
      }
      for (const edit of planPreview.editedOutcomes) {
        const outcome = updatedMap.get(edit.id);
        if (outcome) {
          updatedMap.set(edit.id, {
            ...outcome,
            date: edit.scheduledDate,
            size: edit.size,
            bucket: edit.bucket,
            notes: edit.notes ?? null,
          });
        }
      }
      for (const reflow of planPreview.outcomesToReflow) {
        const outcome = updatedMap.get(reflow.id);
        if (outcome) {
          updatedMap.set(reflow.id, { ...outcome, date: reflow.newDate });
        }
      }
      for (const created of createdOutcomes) {
        updatedMap.set(created.id, created);
      }

      const allActive = Array.from(updatedMap.values());
      const resolverResult = resolveOutcomeRules({
        proposedOutcomes: allActive.map(o => ({
          id: o.id,
          title: o.title,
          date: o.date,
          size: o.size,
          is_daily: o.is_daily,
          dedupe_key: o.dedupe_key,
          dependency_ids: o.dependency_ids || [],
          dependency_mode: o.dependency_mode || 'after',
        })),
        existingScheduledOutcomes: [],
        constraintMarkers: existingConstraints,
      });

      for (const adj of resolverResult.adjustments) {
        const current = updatedMap.get(adj.id);
        if (!current || current.date === adj.newDate) continue;
        await runCommitStep(
          'apply resolver adjustment to',
          current.title,
          {
            id: adj.id,
            date: adj.newDate,
            dedupe_key: current.is_daily
              ? current.dedupe_key || deriveDailyKey(current.title)
              : null,
          },
          () =>
            updateOutcome.mutateAsync({
              id: adj.id,
              date: adj.newDate,
              dedupe_key: current.is_daily
                ? current.dedupe_key || deriveDailyKey(current.title)
                : null,
            })
        );
      }

      const totalCreated = outcomesToCreate.length;
      const totalMerged = planPreview.duplicatesToMerge.length;
      const totalReflowed = planPreview.outcomesToReflow.length;

      let summary = `Saved ${totalCreated} outcome(s)`;
      if (totalMerged > 0) summary += `, merged ${totalMerged} `;
      if (totalReflowed > 0) summary += `, reflowed ${totalReflowed} `;

      toast({ title: summary });

      clearSession();
      setSession(null);
      onSuccess?.();
    } catch (error) {
      console.error('Commit error:', error);
      toast({
        title: 'Failed to save some items',
        description: error instanceof Error ? error.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-background animate-in fade-in duration-300 motion-reduce:animate-none motion-reduce:duration-0 pb-24 md:pb-0">
      {!isOnboarding && <AppHeader currentView={currentView} onViewChange={onViewChange} />}

      <main className="flex-1 overflow-hidden">
        {session ? (
          <div className="h-full flex flex-col">
            {session.step === 'review' && (
              <ReviewDraftsStep
                outcomes={session.draftOutcomes}
                constraints={session.draftConstraints}
                scheduleEdits={session.draftScheduleEdits}
                onUpdateOutcome={handleUpdateOutcome}
                onUpdateConstraint={handleUpdateConstraint}
                onUpdateScheduleEdit={handleUpdateScheduleEdit}
                onToggleConstraint={handleToggleConstraint}
                onToggleScheduleEdit={handleToggleScheduleEdit}
                onDeleteConstraint={handleDeleteConstraint}
                onDiscard={handleDiscard}
                onProceed={handleProceedToPlan}
              />
            )}

            {session.step === 'preview' && session.planPreview && (
              <PlanPreviewStep
                preview={session.planPreview}
                existingOutcomes={existingOutcomes}
                existingConstraints={existingConstraints}
                draftConstraints={session.draftConstraints.filter(c => c.status === 'accepted')}
                isCommitting={isCommitting}
                onUpdateOutcomeDate={handleUpdatePreviewDate}
                onUpdateEditedOutcomeDate={handleUpdateEditedPreviewDate}
                onBack={() => {
                  setSession(prev => prev ? { ...prev, step: 'review' } : null);
                }}
                onCommit={handleCommit}
              />
            )}
          </div>
        ) : (
          <div className="h-full flex flex-col max-w-4xl mx-auto w-full px-6 pt-6 pb-6">
            {/* Fallback for invalid state - if session exists but render failed (e.g. preview missing) */}
            {session && session.step === 'preview' && !session.planPreview && (
              <div className="p-4 border border-destructive/50 rounded-lg bg-destructive/10 text-center space-y-4">
                <h3 className="font-semibold text-destructive">Something went wrong loading the plan</h3>
                <p className="text-sm text-muted-foreground">The planning data seems to be missing.</p>
                <div className="flex justify-center gap-2">
                  <button
                    onClick={() => setSession(prev => prev ? { ...prev, step: 'review' } : null)}
                    className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md text-sm hover:bg-secondary/80"
                  >
                    Back to Review
                  </button>
                  <button
                    onClick={handleDiscard}
                    className="px-4 py-2 bg-destructive text-destructive-foreground rounded-md text-sm hover:bg-destructive/90"
                  >
                    Discard & Restart
                  </button>
                </div>
              </div>
            )}
            <div className="flex-1 flex flex-col">
              {isOnboarding ? (
                <div className="space-y-2 text-center py-4">
                  <ul className="text-left max-w-sm mx-auto mt-6 space-y-2 text-muted-foreground/80 list-disc pl-5">
                    <li>Tasks you need to do</li>
                    <li>Thoughts distracting you</li>
                    <li>Constraints on your time</li>
                  </ul>
                </div>
              ) : null}

              {processError ? (
                <div className="mb-3 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {processError}
                </div>
              ) : null}

              <BrainDumpInput
                isProcessing={isProcessing}
                activePlaybooksCount={activePlaybooks.length}
                onSubmit={handleSubmit}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
