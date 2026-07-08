import { Outcome, ConstraintMarker, OutcomeSize, SIZE_CAPACITY, DependencyMode } from '@/types';
import { format, parseISO, addDays, isBefore, isSameDay, isWithinInterval, getDay } from 'date-fns';

/**
 * Normalize a bucket name to match an existing bucket, or return as-is.
 * This function tries to find a close match in the available buckets.
 * If no match is found, returns the input bucket name (allowing creation of new buckets).
 */
export function normalizeToStandardBucket(bucket: string, availableBuckets?: string[]): string {
  if (!bucket || !bucket.trim()) {
    // Return the first available bucket if provided, otherwise return as-is
    return availableBuckets && availableBuckets.length > 0 ? availableBuckets[0] : bucket;
  }

  const trimmed = bucket.trim();

  // If no buckets provided, return as-is
  if (!availableBuckets || availableBuckets.length === 0) {
    return trimmed;
  }

  // Exact match (case-insensitive)
  const exactMatch = availableBuckets.find(
    b => b.toLowerCase() === trimmed.toLowerCase()
  );
  if (exactMatch) return exactMatch;

  // Fuzzy match: check if bucket name contains key words from available buckets
  const lower = trimmed.toLowerCase();
  for (const available of availableBuckets) {
    const availableLower = available.toLowerCase();
    // Check if the input contains key words from the available bucket
    const words = availableLower.split(/[\s\-_()]+/).filter(w => w.length > 2);
    const matchedWords = words.filter(word => lower.includes(word));
    // If at least 2 significant words match, use this bucket
    if (matchedWords.length >= 2) {
      return available;
    }
  }

  // No match found - return as-is (will create new bucket)
  return trimmed;
}

/**
 * Check if a constraint applies to a specific date.
 * For weekly recurring constraints, checks if the date's weekday matches.
 */
function constraintAppliesToDate(
  dateObj: Date,
  marker: ConstraintMarker
): boolean {
  const start = parseISO(marker.start_date);
  const end = marker.end_date ? parseISO(marker.end_date) : start;

  // Check if date is within the constraint's date range
  const isInRange =
    isSameDay(dateObj, start) ||
    isSameDay(dateObj, end) ||
    isWithinInterval(dateObj, { start, end });

  if (!isInRange) return false;

  // For weekly recurring constraints, also check weekday
  if (marker.recurrence_type === 'weekly' && marker.recurrence_weekdays) {
    const dayOfWeek = getDay(dateObj); // 0=Sunday, 1=Monday, etc.
    return marker.recurrence_weekdays.includes(dayOfWeek);
  }

  // Non-recurring (continuous) constraints apply every day in range
  return true;
}

/**
 * Get effective capacity for a date after applying constraint markers.
 */
export function getEffectiveCapacity(
  date: Date | string,
  constraintMarkers: ConstraintMarker[]
): number {
  const dateObj = typeof date === 'string' ? parseISO(date) : date;

  const activeConstraints = constraintMarkers.filter((marker) =>
    constraintAppliesToDate(dateObj, marker)
  );

  if (activeConstraints.length === 0) {
    return 100;
  }

  return Math.min(...activeConstraints.map((c) => c.capacity_percent));
}

/**
 * Get used capacity for a date based on scheduled outcomes.
 */
export function getUsedCapacity(
  date: Date | string,
  outcomes: Outcome[]
): number {
  const dateStr = typeof date === 'string' ? date : format(date, 'yyyy-MM-dd');

  const dayOutcomes = outcomes.filter(
    (o) => o.date === dateStr && o.status === 'active'
  );

  return dayOutcomes.reduce((used, outcome) => {
    return used + SIZE_CAPACITY[outcome.size as OutcomeSize];
  }, 0);
}

/**
 * Normalize text for comparison (lowercase, trim, collapse spaces, strip punctuation)
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:'"]+$/g, '');
}

const normalizeDependencyMode = (mode?: DependencyMode): DependencyMode => {
  if (mode === 'sameOrAfter') return 'sameOrAfter';
  return 'after';
};

const normalizeDedupeKey = (value: string): string => {
  return normalizeText(value).replace(/\s+/g, '_');
};

/**
 * Create a uniqueness key for an outcome
 */
export function createOutcomeKey(title: string, date: string, bucket: string): string {
  return `${normalizeText(title)}|${date}|${normalizeText(bucket)}`;
}

function createOutcomeMergeKey(outcome: {
  title: string;
  date: string;
  bucket: string;
  is_daily?: boolean;
  dedupe_key?: string | null;
  dependency_ids?: string[];
  dependency_mode?: DependencyMode;
}): string {
  const isDaily = outcome.is_daily ? 'daily' : 'not-daily';
  const dedupeKey = outcome.dedupe_key || normalizeDedupeKey(outcome.title);
  const dependencyMode = normalizeDependencyMode(outcome.dependency_mode);
  const dependencyIds = (outcome.dependency_ids || []).slice().sort().join(',');
  return [
    normalizeText(outcome.title),
    outcome.date,
    normalizeText(outcome.bucket),
    isDaily,
    dedupeKey,
    dependencyMode,
    dependencyIds,
  ].join('|');
}

interface DaySlot {
  date: string;
  effectiveCapacity: number;
  usedCapacity: number;
  remainingCapacity: number;
  outcomeCount: number;
  hasLarge: boolean;
}

/**
 * Calculate day slot info
 */
export function calculateDaySlot(
  date: string,
  outcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): DaySlot {
  const effectiveCapacity = getEffectiveCapacity(date, constraintMarkers);
  const dayOutcomes = outcomes.filter((o) => o.date === date && o.status === 'active');
  const usedCapacity = dayOutcomes.reduce((sum, o) => sum + SIZE_CAPACITY[o.size as OutcomeSize], 0);

  return {
    date,
    effectiveCapacity,
    usedCapacity,
    remainingCapacity: Math.max(0, effectiveCapacity - usedCapacity),
    outcomeCount: dayOutcomes.length,
    hasLarge: dayOutcomes.some((o) => o.size === 'L'),
  };
}

// Small epsilon for float comparison to handle capacity math edge cases
const CAPACITY_EPSILON = 0.01;

/**
 * Check if an outcome can be scheduled on a given day
 */
export function canScheduleOnDay(
  slot: DaySlot,
  size: OutcomeSize
): { allowed: boolean; reason?: string } {
  const sizeCapacity = SIZE_CAPACITY[size];

  // Use epsilon comparison for float safety
  if (slot.remainingCapacity + CAPACITY_EPSILON < sizeCapacity) {
    return { allowed: false, reason: 'Not enough capacity' };
  }

  if (slot.outcomeCount >= 10) {
    return { allowed: false, reason: 'Maximum 10 outcomes per day' };
  }

  if (size === 'L' && slot.hasLarge) {
    return { allowed: false, reason: 'Only 1 large outcome per day allowed' };
  }

  return { allowed: true };
}

/**
 * Find the earliest date that can fit an outcome
 */
export function findEarliestAvailableDate(
  size: OutcomeSize,
  startDate: Date,
  outcomes: Outcome[],
  constraintMarkers: ConstraintMarker[],
  options?: {
    maxDaysToSearch?: number;
    excludeDates?: string[];
  }
): string | null {
  const maxDays = options?.maxDaysToSearch ?? 365;
  const excludeSet = new Set(options?.excludeDates ?? []);

  for (let i = 0; i < maxDays; i++) {
    const nextDate = addDays(startDate, i);
    if (isNaN(nextDate.getTime())) {
      console.warn('Invalid start date in findEarliestAvailableDate', startDate);
      return null;
    }
    const date = format(nextDate, 'yyyy-MM-dd');

    // Skip excluded dates (e.g., the source date user is moving away from)
    if (excludeSet.has(date)) continue;

    const slot = calculateDaySlot(date, outcomes, constraintMarkers);

    // Skip days with 0 capacity entirely
    if (slot.effectiveCapacity === 0) continue;

    const { allowed } = canScheduleOnDay(slot, size);
    if (allowed) {
      return date;
    }
  }
  return null;
}

interface ReflowResult {
  outcomesToUpdate: { id: string; newDate: string }[];
  reflowedCount: number;
}

/**
 * Reflow outcomes to make room for new items on a specific date.
 * Returns outcomes that need to be moved and their new dates.
 */
export function reflowOutcomes(
  targetDate: string,
  requiredCapacity: number,
  existingOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): ReflowResult {
  const slot = calculateDaySlot(targetDate, existingOutcomes, constraintMarkers);

  // If we already have room, no reflow needed (use epsilon for float safety)
  if (slot.remainingCapacity + CAPACITY_EPSILON >= requiredCapacity) {
    return { outcomesToUpdate: [], reflowedCount: 0 };
  }

  // Get movable outcomes for this day (sorted by created_at - oldest first)
  // Only include real outcomes with valid UUIDs, not temp ones
  const dayOutcomes = existingOutcomes
    .filter((o) => o.date === targetDate && o.status === 'active' && !o.id.startsWith('temp-'))
    .sort((a, b) => {
      // Oldest outcomes get moved first (can be overridden later if needed)
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

  const outcomesToUpdate: { id: string; newDate: string }[] = [];
  let freedCapacity = 0;
  const neededCapacity = requiredCapacity - slot.remainingCapacity;

  // Temporarily track outcomes as if they're moving
  const tempOutcomes = [...existingOutcomes];

  for (const outcome of dayOutcomes) {
    if (freedCapacity >= neededCapacity) break;

    // Find a new date for this outcome
    const outcomeSize = outcome.size as OutcomeSize;

    // Remove this outcome from temp outcomes to calculate new slots
    const outcomeIdx = tempOutcomes.findIndex((o) => o.id === outcome.id);
    if (outcomeIdx >= 0) {
      tempOutcomes.splice(outcomeIdx, 1);
    }

    const newDate = findEarliestAvailableDate(
      outcomeSize,
      addDays(parseISO(targetDate), 1), // Start from tomorrow
      tempOutcomes,
      constraintMarkers
    );

    if (newDate) {
      outcomesToUpdate.push({ id: outcome.id, newDate });
      freedCapacity += SIZE_CAPACITY[outcomeSize];

      // Update temp outcomes with new date
      tempOutcomes.push({ ...outcome, date: newDate });
    }
  }

  return {
    outcomesToUpdate,
    reflowedCount: outcomesToUpdate.length,
  };
}

interface ProposedOutcome {
  id?: string;
  title: string;
  date: string;
  bucket: string;
  size: OutcomeSize;
  notes?: string;
  checklist?: string[];
  isPinned?: boolean; // True if explicitly requested for "today"
  is_daily?: boolean;
  dedupe_key?: string | null;
  dependency_ids?: string[];
  dependency_mode?: DependencyMode;
}

interface ScheduleValidationResult {
  valid: boolean;
  outcomesToCreate: ProposedOutcome[];
  outcomesToReflow: { id: string; newDate: string }[];
  duplicatesToMerge: { existingId: string; proposed: ProposedOutcome }[];
  errors: string[];
  warnings: string[];
}

/**
 * Validate and prepare outcomes for scheduling.
 * Handles deduplication, capacity checking, and reflow planning.
 */
export function validateAndPrepareSchedule(
  proposedOutcomes: ProposedOutcome[],
  existingOutcomes: Outcome[],
  constraintMarkers: ConstraintMarker[],
  availableBuckets?: string[]
): ScheduleValidationResult {
  const result: ScheduleValidationResult = {
    valid: true,
    outcomesToCreate: [],
    outcomesToReflow: [],
    duplicatesToMerge: [],
    errors: [],
    warnings: [],
  };

  // Build existing outcome keys for deduplication (only real outcomes with valid UUIDs)
  const existingKeys = new Map<string, Outcome>();
  for (const outcome of existingOutcomes) {
    // Skip temp outcomes and abandoned ones
    if (outcome.status !== 'abandoned' && !outcome.id.startsWith('temp-')) {
      const key = createOutcomeMergeKey(outcome);
      existingKeys.set(key, outcome);
    }
  }

  // Track what we're adding to avoid duplicates within the proposal (keys only, no IDs)
  const proposedKeys = new Set<string>();

  // Work through each proposed outcome
  const tempOutcomes = [...existingOutcomes];
  const totalReflowOperations: { id: string; newDate: string }[] = [];

  for (const proposed of proposedOutcomes) {
    // Normalize bucket (pass available buckets for matching)
    const normalizedBucket = normalizeToStandardBucket(proposed.bucket, availableBuckets);
    const normalizedProposed = { ...proposed, bucket: normalizedBucket };

    if (normalizedProposed.is_daily && !normalizedProposed.dedupe_key) {
      normalizedProposed.dedupe_key = normalizeDedupeKey(normalizedProposed.title);
    }

    // Check for duplicates
    const key = createOutcomeMergeKey({
      ...proposed,
      bucket: normalizedBucket,
    });

    // Duplicate within existing
    if (existingKeys.has(key)) {
      result.duplicatesToMerge.push({
        existingId: existingKeys.get(key)!.id,
        proposed: normalizedProposed,
      });
      result.warnings.push(`"${proposed.title}" already exists on ${proposed.date}, will merge`);
      continue;
    }

    // Duplicate within proposal
    if (proposedKeys.has(key)) {
      result.warnings.push(`"${proposed.title}" appears multiple times, skipping duplicate`);
      continue;
    }

    // Check capacity and reflow if needed
    const slot = calculateDaySlot(normalizedProposed.date, tempOutcomes, constraintMarkers);
    const sizeCapacity = SIZE_CAPACITY[normalizedProposed.size];
    const { allowed, reason } = canScheduleOnDay(slot, normalizedProposed.size);

    if (!allowed) {
      if (slot.effectiveCapacity === 0) {
        // Zero capacity day - must move to another day
        const newDate = findEarliestAvailableDate(
          normalizedProposed.size,
          parseISO(normalizedProposed.date),
          tempOutcomes,
          constraintMarkers
        );

        if (newDate) {
          normalizedProposed.date = newDate;
          result.warnings.push(`Moved "${proposed.title}" to ${newDate} (${normalizedProposed.date} has 0% capacity)`);
        } else {
          result.errors.push(`Cannot schedule "${proposed.title}" - no available slots in next 30 days`);
          result.valid = false;
          continue;
        }
      } else if (normalizedProposed.isPinned) {
        // Pinned to today - need to reflow others
        const reflowResult = reflowOutcomes(
          normalizedProposed.date,
          sizeCapacity,
          tempOutcomes,
          constraintMarkers
        );

        if (reflowResult.reflowedCount > 0) {
          totalReflowOperations.push(...reflowResult.outcomesToUpdate);
          result.warnings.push(`Will reflow ${reflowResult.reflowedCount} item(s) to fit "${proposed.title}" on ${normalizedProposed.date}`);

          // Update temp outcomes with reflow
          for (const update of reflowResult.outcomesToUpdate) {
            const idx = tempOutcomes.findIndex((o) => o.id === update.id);
            if (idx >= 0) {
              tempOutcomes[idx] = { ...tempOutcomes[idx], date: update.newDate };
            }
          }
        } else {
          // Can't reflow enough - find alternative date
          const newDate = findEarliestAvailableDate(
            normalizedProposed.size,
            addDays(parseISO(normalizedProposed.date), 1),
            tempOutcomes,
            constraintMarkers
          );

          if (newDate) {
            normalizedProposed.date = newDate;
            result.warnings.push(`Couldn't fit "${proposed.title}" on today, moved to ${newDate}`);
          } else {
            result.errors.push(`Cannot schedule "${proposed.title}" - ${reason}`);
            result.valid = false;
            continue;
          }
        }
      } else {
        // Not pinned - just find a new date
        const newDate = findEarliestAvailableDate(
          normalizedProposed.size,
          parseISO(normalizedProposed.date),
          tempOutcomes,
          constraintMarkers
        );

        if (newDate) {
          normalizedProposed.date = newDate;
          result.warnings.push(`Rescheduled "${proposed.title}" to ${newDate} due to capacity`);
        } else {
          result.errors.push(`Cannot schedule "${proposed.title}" - no available slots`);
          result.valid = false;
          continue;
        }
      }
    }

    // Add to our tracking
    proposedKeys.add(createOutcomeMergeKey(normalizedProposed));
    result.outcomesToCreate.push(normalizedProposed);

    // Add to temp outcomes for subsequent calculations
    tempOutcomes.push({
      id: `temp-${Date.now()}-${Math.random()}`,
      title: normalizedProposed.title,
      date: normalizedProposed.date,
      bucket: normalizedProposed.bucket,
      size: normalizedProposed.size,
      status: 'active',
      notes: normalizedProposed.notes || null,
      kill_reason: null,
      created_at: new Date().toISOString(),
    } as Outcome);
  }

  // Deduplicate reflow operations and filter out temp IDs (can't reflow what doesn't exist yet)
  const reflowMap = new Map<string, string>();
  for (const op of totalReflowOperations) {
    // Only reflow real outcomes with valid UUIDs, not temp ones
    if (!reflowMap.has(op.id) && !op.id.startsWith('temp-')) {
      reflowMap.set(op.id, op.newDate);
    }
  }
  result.outcomesToReflow = Array.from(reflowMap.entries()).map(([id, newDate]) => ({ id, newDate }));

  return result;
}

/**
 * Calculate projected capacity for display
 */
export function getProjectedDayCapacity(
  date: string,
  existingOutcomes: Outcome[],
  proposedOutcomes: ProposedOutcome[],
  constraintMarkers: ConstraintMarker[]
): { used: number; effective: number; wouldOverflow: boolean } {
  const effective = getEffectiveCapacity(date, constraintMarkers);

  const existingUsed = existingOutcomes
    .filter((o) => o.date === date && o.status === 'active')
    .reduce((sum, o) => sum + SIZE_CAPACITY[o.size as OutcomeSize], 0);

  const proposedUsed = proposedOutcomes
    .filter((o) => o.date === date)
    .reduce((sum, o) => sum + SIZE_CAPACITY[o.size], 0);

  const totalUsed = existingUsed + proposedUsed;

  return {
    used: totalUsed,
    effective,
    // Use epsilon for float comparison
    wouldOverflow: totalUsed > effective + CAPACITY_EPSILON,
  };
}
