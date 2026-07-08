import { Outcome, OutcomeSize, ConstraintMarker, DependencyMode, ChecklistItem } from '@/types';
import { calculateDaySlot, canScheduleOnDay, normalizeText } from './scheduling';
import { format, parseISO, addDays } from 'date-fns';

/**
 * Represents an outcome being scheduled (can be draft or real)
 */
export interface SchedulableOutcome {
  id: string;
  title: string;
  date: string;
  size: OutcomeSize;
  is_daily: boolean;
  dedupe_key: string | null;
  dependency_ids: string[];
  dependency_mode: DependencyMode;
  checklist_items?: ChecklistItem[];
}

/**
 * Result of resolving outcome rules
 */
export interface ResolveResult {
  outcomes: SchedulableOutcome[];
  adjustments: { id: string; oldDate: string; newDate: string; reason: string }[];
  warnings: string[];
}

interface ResolveInput {
  proposedOutcomes: SchedulableOutcome[];
  existingScheduledOutcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
  maxIterations?: number;
}

const MAX_DATE_ATTEMPTS = 365;

export function normalizeDedupeKey(value: string): string {
  return normalizeText(value).replace(/\s+/g, '_');
}

export function normalizeDateKey(date: string): string {
  return format(parseISO(date), 'yyyy-MM-dd');
}

function normalizeDependencyMode(mode?: DependencyMode | string): DependencyMode {
  if (mode === 'same_or_after' || mode === 'sameOrAfter') {
    return 'sameOrAfter';
  }
  return 'after';
}

function toSlotOutcome(outcome: SchedulableOutcome): Outcome {
  return {
    id: outcome.id,
    title: outcome.title,
    date: outcome.date,
    bucket: 'temp',
    size: outcome.size,
    status: 'active',
    notes: null,
    kill_reason: null,
    executed_at: null,
    created_at: new Date().toISOString(),
    is_daily: outcome.is_daily,
    dedupe_key: outcome.dedupe_key,
    dependency_ids: outcome.dependency_ids,
    dependency_mode: normalizeDependencyMode(outcome.dependency_mode),
  };
}

function getSlotForDate(
  date: string,
  outcomeId: string,
  proposedOutcomes: SchedulableOutcome[],
  existingScheduledOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
) {
  const otherProposed = proposedOutcomes
    .filter(o => o.id !== outcomeId)
    .map(toSlotOutcome);
  const activeExisting = existingScheduledOutcomes.filter(o => o.status === 'active');
  return calculateDaySlot(date, [...activeExisting, ...otherProposed], constraintMarkers);
}

/**
 * Get the deduplication key for a daily outcome
 */
export function getDedupeKey(outcome: SchedulableOutcome): string {
  if (outcome.dedupe_key) return outcome.dedupe_key;
  return normalizeDedupeKey(outcome.title);
}

function ensureDailyDedupeKey(outcome: SchedulableOutcome): SchedulableOutcome {
  if (!outcome.is_daily) return outcome;
  if (outcome.dedupe_key && outcome.dedupe_key.trim().length > 0) return outcome;
  return { ...outcome, dedupe_key: normalizeDedupeKey(outcome.title) };
}

/**
 * Build a dependency graph and return topological order
 * Ignores cycle edges and returns warnings
 */
function topologicalSort(outcomes: SchedulableOutcome[]): { order: string[]; warnings: string[] } {
  const idToOutcome = new Map(outcomes.map(o => [o.id, o]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const sorted: string[] = [];
  const warnings: string[] = [];

  function visit(id: string): boolean {
    if (visited.has(id)) return true;
    if (visiting.has(id)) return false;

    visiting.add(id);
    const outcome = idToOutcome.get(id);
    if (outcome) {
      for (const depId of outcome.dependency_ids) {
        if (idToOutcome.has(depId)) {
          if (visiting.has(depId)) {
            warnings.push(`Dependency cycle detected involving ${id} and ${depId}. Ignoring cycle edge.`);
            continue;
          }
          if (!visit(depId)) return false;
        }
      }
    }
    visiting.delete(id);
    visited.add(id);
    sorted.push(id);
    return true;
  }

  for (const outcome of outcomes) {
    if (!visit(outcome.id)) {
      warnings.push('Dependency cycle detected - some dependencies may not be honored');
    }
  }

  return { order: sorted, warnings };
}

/**
 * Find all outcomes that depend (directly or indirectly) on a given outcome
 */
export function findDependentOutcomes(
  outcomeId: string,
  allOutcomes: SchedulableOutcome[]
): SchedulableOutcome[] {
  const dependents: SchedulableOutcome[] = [];
  const visited = new Set<string>();

  function collectDependents(id: string) {
    for (const outcome of allOutcomes) {
      if (!visited.has(outcome.id) && outcome.dependency_ids.includes(id)) {
        visited.add(outcome.id);
        dependents.push(outcome);
        collectDependents(outcome.id);
      }
    }
  }

  collectDependents(outcomeId);
  return dependents;
}

/**
 * Resolve daily deduplication: ensure only one outcome with same dedupe_key per day
 */
function resolveDailyDuplicates(
  outcomes: SchedulableOutcome[],
  existingScheduledOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): { outcomes: SchedulableOutcome[]; adjustments: ResolveResult['adjustments']; warnings: string[] } {
  const adjustments: ResolveResult['adjustments'] = [];
  const warnings: string[] = [];
  const result = outcomes.map(ensureDailyDedupeKey);

  // Track existing daily outcomes by date and dedupe key
  const existingDailyDates = new Set<string>();
  for (const outcome of existingScheduledOutcomes) {
    if (outcome.is_daily && (outcome.status === 'active' || outcome.status === 'executed')) {
      const dedupeKey = outcome.dedupe_key || normalizeDedupeKey(outcome.title);
      existingDailyDates.add(`${normalizeDateKey(outcome.date)}::${dedupeKey}`);
    }
  }

  const dailyOutcomes = result
    .filter(o => o.is_daily)
    .sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.id.localeCompare(b.id);
    });

  const taken = new Set(existingDailyDates);

  for (const outcome of dailyOutcomes) {
    const dedupeKey = getDedupeKey(outcome);
    let targetDate = normalizeDateKey(outcome.date);
    let attempts = 0;

    while (taken.has(`${targetDate}::${dedupeKey}`) && attempts < MAX_DATE_ATTEMPTS) {
      const nextDay = format(addDays(parseISO(targetDate), 1), 'yyyy-MM-dd');
      const slot = getSlotForDate(
        nextDay,
        outcome.id,
        result,
        existingScheduledOutcomes,
        constraintMarkers
      );
      if (slot.effectiveCapacity > 0) {
        const { allowed } = canScheduleOnDay(slot, outcome.size);
        if (allowed && !taken.has(`${nextDay}::${dedupeKey}`)) {
          targetDate = nextDay;
          break;
        }
      }
      targetDate = nextDay;
      attempts++;
    }

    if (attempts >= MAX_DATE_ATTEMPTS) {
      warnings.push(`Daily dedupe reached search cap for "${outcome.title}".`);
    }

    if (targetDate !== outcome.date) {
      adjustments.push({
        id: outcome.id,
        oldDate: outcome.date,
        newDate: targetDate,
        reason: 'Daily outcome - moved to avoid duplicate',
      });
      const idx = result.findIndex(o => o.id === outcome.id);
      if (idx >= 0) {
        result[idx] = { ...result[idx], date: targetDate };
      }
    }

    taken.add(`${targetDate}::${dedupeKey}`);
  }

  return { outcomes: result, adjustments, warnings };
}

/**
 * Resolve dependency ordering: ensure dependents are scheduled after prerequisites
 */
function resolveDependencyOrder(
  outcomes: SchedulableOutcome[],
  existingScheduledOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): { outcomes: SchedulableOutcome[]; adjustments: ResolveResult['adjustments']; warnings: string[] } {
  const adjustments: ResolveResult['adjustments'] = [];
  const warnings: string[] = [];
  const result = [...outcomes];

  // Build map for quick lookup
  const idToOutcome = new Map<string, SchedulableOutcome>();
  for (const o of result) {
    idToOutcome.set(o.id, o);
  }

  // Also include existing outcomes for dependency resolution
  const existingById = new Map<string, Outcome>();
  for (const o of existingScheduledOutcomes) {
    if (o.status === 'active') {
      existingById.set(o.id, o);
    }
  }

  // Get topological order
  const { order, warnings: topoWarnings } = topologicalSort(result);
  warnings.push(...topoWarnings);

  // Process in topological order (dependencies first)
  for (const id of order) {
    const outcome = idToOutcome.get(id);
    if (!outcome || outcome.dependency_ids.length === 0) continue;

    // Find the latest date among all dependencies
    let latestDepDate: string | null = null;

    for (const depId of outcome.dependency_ids) {
      // Check in current scheduling batch
      const dep = idToOutcome.get(depId);
      if (dep) {
        if (!latestDepDate || dep.date > latestDepDate) {
          latestDepDate = dep.date;
        }
      } else {
        // Check in existing outcomes
        const existingDep = existingById.get(depId);
        if (existingDep) {
          if (!latestDepDate || existingDep.date > latestDepDate) {
            latestDepDate = existingDep.date;
          }
        }
      }
    }

    if (!latestDepDate) continue;

    // Calculate minimum allowed date based on dependency mode
    const normalizedMode = normalizeDependencyMode(outcome.dependency_mode);
    const minDate =
      normalizedMode === 'sameOrAfter'
        ? latestDepDate
        : format(addDays(parseISO(latestDepDate), 1), 'yyyy-MM-dd');

    // Check if current date violates dependency
    if (outcome.date < minDate) {
      // Need to reschedule
      let newDate = minDate;
      let attempts = 0;

      // Find first valid date starting from minDate
      while (attempts < MAX_DATE_ATTEMPTS) {
        const slot = getSlotForDate(
          newDate,
          outcome.id,
          result,
          existingScheduledOutcomes,
          constraintMarkers
        );
        if (slot.effectiveCapacity > 0) {
          const { allowed } = canScheduleOnDay(slot, outcome.size);
          if (allowed) break;
        }
        newDate = format(addDays(parseISO(newDate), 1), 'yyyy-MM-dd');
        attempts++;
      }

      if (attempts >= MAX_DATE_ATTEMPTS) {
        warnings.push(`Dependency push reached search cap for "${outcome.title}".`);
      }

      if (newDate !== outcome.date) {
        adjustments.push({
          id: outcome.id,
          oldDate: outcome.date,
          newDate,
          reason: 'Moved after dependency',
        });

        // Update in result array and map
        const idx = result.findIndex(o => o.id === outcome.id);
        if (idx >= 0) {
          result[idx] = { ...result[idx], date: newDate };
          idToOutcome.set(id, result[idx]);
        }
      }
    }
  }

  return { outcomes: result, adjustments, warnings };
}

/**
 * Main resolver function - resolves both daily and dependency rules
 * Used by Brain Dump planning and manual reschedule
 */
export function resolveOutcomeRules(
  input: ResolveInput
): ResolveResult {
  const {
    proposedOutcomes,
    existingScheduledOutcomes,
    constraintMarkers,
    maxIterations = 6,
  } = input;
  const allAdjustments: ResolveResult['adjustments'] = [];
  const allWarnings: string[] = [];
  let workingOutcomes = proposedOutcomes.map(ensureDailyDedupeKey);

  for (let pass = 0; pass < maxIterations; pass++) {
    const startingAdjustmentCount = allAdjustments.length;

    const depResult = resolveDependencyOrder(
      workingOutcomes,
      existingScheduledOutcomes,
      constraintMarkers
    );
    workingOutcomes = depResult.outcomes;
    allAdjustments.push(...depResult.adjustments);
    allWarnings.push(...depResult.warnings);

    const dailyResult = resolveDailyDuplicates(
      workingOutcomes,
      existingScheduledOutcomes,
      constraintMarkers
    );
    workingOutcomes = dailyResult.outcomes;
    allAdjustments.push(...dailyResult.adjustments);
    allWarnings.push(...dailyResult.warnings);

    if (allAdjustments.length === startingAdjustmentCount) {
      break;
    }
    if (pass === maxIterations - 1) {
      allWarnings.push('Rule resolver reached iteration cap; schedule may be partially adjusted.');
    }
  }

  return {
    outcomes: workingOutcomes,
    adjustments: allAdjustments,
    warnings: allWarnings,
  };
}

/**
 * Apply cascading adjustments after a single outcome is rescheduled
 * Returns the list of additional outcomes that need to be updated
 */
export function cascadeReschedule(
  rescheduledId: string,
  newDate: string,
  allOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): { id: string; newDate: string }[] {
  return rescheduleWithRules({
    movedOutcomes: [{ id: rescheduledId, newDate }],
    allOutcomes,
    constraintMarkers,
  }).map(({ id, newDate }) => ({ id, newDate }));
}

export function rescheduleWithRules(input: {
  movedOutcomes: { id: string; newDate: string }[];
  allOutcomes: Outcome[];
  constraintMarkers: ConstraintMarker[];
}): { id: string; newDate: string; dedupe_key?: string | null }[] {
  const { movedOutcomes, allOutcomes, constraintMarkers } = input;
  const updates: { id: string; newDate: string; dedupe_key?: string | null }[] = [];
  const activeOutcomes = allOutcomes.filter(o => o.status === 'active');
  const completedDailyOutcomes = allOutcomes.filter(
    o => o.is_daily && o.status === 'executed'
  );
  if (movedOutcomes.length === 0) return updates;

  const schedulableAll: SchedulableOutcome[] = activeOutcomes.map(o => ({
    id: o.id,
    title: o.title,
    date: o.date,
    size: o.size,
    is_daily: o.is_daily,
    dedupe_key: o.dedupe_key,
    dependency_ids: o.dependency_ids || [],
    dependency_mode: normalizeDependencyMode(o.dependency_mode),
  }));

  const movedById = new Map(movedOutcomes.map(u => [u.id, u.newDate]));
  const affectedIds = new Set<string>(movedOutcomes.map(u => u.id));

  for (const update of movedOutcomes) {
    const dependents = findDependentOutcomes(update.id, schedulableAll);
    dependents.forEach(dep => affectedIds.add(dep.id));
    const movedOutcome = schedulableAll.find(o => o.id === update.id);
    if (movedOutcome?.is_daily) {
      const key = getDedupeKey(movedOutcome);
      schedulableAll
        .filter(o => o.is_daily && getDedupeKey(o) === key)
        .forEach(o => affectedIds.add(o.id));
    }
  }

  const proposedOutcomes = schedulableAll
    .map(o =>
      affectedIds.has(o.id)
        ? ensureDailyDedupeKey({
          ...o,
          date: movedById.get(o.id) ?? o.date,
        })
        : o
    )
    .filter(o => affectedIds.has(o.id));

  const existingScheduledOutcomes = [
    ...activeOutcomes.filter(o => !affectedIds.has(o.id)),
    ...completedDailyOutcomes,
  ];

  const result = resolveOutcomeRules({
    proposedOutcomes,
    existingScheduledOutcomes,
    constraintMarkers,
  });

  const originalDates = new Map(activeOutcomes.map(o => [o.id, o.date]));
  const originalKeys = new Map(activeOutcomes.map(o => [o.id, o.dedupe_key]));

  for (const outcome of result.outcomes) {
    const originalDate = originalDates.get(outcome.id);
    const originalKey = originalKeys.get(outcome.id);
    const isMoved = movedById.has(outcome.id);
    if (!originalDate) continue;
    if (originalDate !== outcome.date || isMoved) {
      const update: { id: string; newDate: string; dedupe_key?: string | null } = {
        id: outcome.id,
        newDate: outcome.date,
      };
      if (outcome.is_daily && (!originalKey || originalKey.trim() === '')) {
        update.dedupe_key = getDedupeKey(outcome);
      }
      updates.push(update);
    }
  }

  return updates;
}
