import { Outcome, ConstraintMarker, DayCapacity, SIZE_CAPACITY, OutcomeSize } from '@/types';
import { format, parseISO, isWithinInterval, isSameDay, getDay } from 'date-fns';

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

  // Check if date is in excluded_dates (exceptions)
  if (marker.excluded_dates && marker.excluded_dates.includes(format(dateObj, 'yyyy-MM-dd'))) {
    return false;
  }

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
 * Takes the minimum capacity_percent from any active constraints.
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

  // Calculate effective capacity using additive logic (sum of blocked percentages)
  const totalBlocked = activeConstraints.reduce((sum, c) => sum + (100 - c.capacity_percent), 0);
  return Math.max(0, 100 - totalBlocked);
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
 * Get remaining capacity for a date.
 */
export function getRemainingCapacity(
  date: Date | string,
  outcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): number {
  const effective = getEffectiveCapacity(date, constraintMarkers);
  const used = getUsedCapacity(date, outcomes);
  return Math.max(0, effective - used);
}

/**
 * Calculate full day capacity info including outcomes and constraints.
 */
export function calculateDayCapacity(
  date: Date | string,
  outcomes: Outcome[],
  constraintMarkers: ConstraintMarker[]
): DayCapacity {
  const dateStr = typeof date === 'string' ? date : format(date, 'yyyy-MM-dd');
  const dateObj = typeof date === 'string' ? parseISO(date) : date;

  // Find constraint markers affecting this day (respecting weekday recurrence)
  const activeConstraints = constraintMarkers.filter((marker) =>
    constraintAppliesToDate(dateObj, marker)
  );

  // Calculate base capacity using minimum constraint (most restrictive)
  // Calculate base capacity using additive logic (sum of blocked percentages)
  const totalBlocked = activeConstraints.reduce((sum, c) => sum + (100 - c.capacity_percent), 0);
  const baseCapacity = Math.max(0, 100 - totalBlocked);

  // Get outcomes for this day (only active, not executed/abandoned)
  const dayOutcomes = outcomes.filter(
    (o) => o.date === dateStr && o.status === 'active'
  );

  // Calculate used capacity
  const usedCapacity = dayOutcomes.reduce((used, outcome) => {
    return used + SIZE_CAPACITY[outcome.size as OutcomeSize];
  }, 0);

  return {
    date: dateStr,
    baseCapacity,
    usedCapacity,
    remainingCapacity: Math.max(0, baseCapacity - usedCapacity),
    outcomes: dayOutcomes,
    constraintMarkers: activeConstraints,
  };
}

export function canScheduleOutcome(
  dayCapacity: DayCapacity,
  size: OutcomeSize,
  existingOutcomes: Outcome[]
): { allowed: boolean; reason?: string } {
  const sizeCapacity = SIZE_CAPACITY[size];

  // Check total capacity
  if (dayCapacity.remainingCapacity < sizeCapacity) {
    return { allowed: false, reason: 'Not enough capacity' };
  }

  // Check max 10 outcomes per day
  if (existingOutcomes.length >= 10) {
    return { allowed: false, reason: 'Maximum 10 outcomes per day' };
  }

  // Check max 1 large per day
  if (size === 'L' && existingOutcomes.some((o) => o.size === 'L')) {
    return { allowed: false, reason: 'Only 1 large outcome per day allowed' };
  }

  return { allowed: true };
}
