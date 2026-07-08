import { resolveOutcomeRules, rescheduleWithRules, SchedulableOutcome } from '../src/lib/outcomeRules';

const makeDaily = (id: string, date: string): SchedulableOutcome => ({
  id,
  title: 'Daily Review',
  date,
  size: 'S',
  is_daily: true,
  dedupe_key: 'daily_review',
  dependency_ids: [],
  dependency_mode: 'after',
});

const proposedOutcomes = Array.from({ length: 7 }, (_, i) =>
  makeDaily(`daily-${i + 1}`, '2025-01-05')
);

const result = resolveOutcomeRules({
  proposedOutcomes,
  existingScheduledOutcomes: [],
  constraintMarkers: [],
});

const seen = new Set<string>();
for (const outcome of result.outcomes) {
  const key = `${outcome.date}::${outcome.dedupe_key ?? outcome.title}`;
  if (seen.has(key)) {
    throw new Error(`Duplicate daily outcome detected for ${key}`);
  }
  seen.add(key);
}

console.log('outcomeRules daily dedupe test passed');

const rescheduleOutcomes = Array.from({ length: 7 }, (_, i) => ({
  id: `reschedule-${i + 1}`,
  title: 'Daily Review',
  date: `2025-01-${String(i + 1).padStart(2, '0')}`,
  bucket: 'Focus',
  size: 'S' as const,
  status: 'active' as const,
  notes: null,
  kill_reason: null,
  executed_at: null,
  created_at: new Date().toISOString(),
  is_daily: true,
  dedupe_key: 'daily_review',
  dependency_ids: [],
  dependency_mode: 'after' as const,
}));

const bulkUpdates = rescheduleOutcomes.map(outcome => ({
  id: outcome.id,
  newDate: '2025-01-05',
}));

const rescheduleResult = rescheduleWithRules({
  movedOutcomes: bulkUpdates,
  allOutcomes: rescheduleOutcomes,
  constraintMarkers: [],
});

const updatedById = new Map(rescheduleOutcomes.map(o => [o.id, o.date]));
for (const update of rescheduleResult) {
  updatedById.set(update.id, update.newDate);
}

const dailySeen = new Set<string>();
for (const outcome of rescheduleOutcomes) {
  const date = updatedById.get(outcome.id) || outcome.date;
  const key = `${date}::${outcome.dedupe_key}`;
  if (dailySeen.has(key)) {
    throw new Error(`Reschedule collision detected for ${key}`);
  }
  dailySeen.add(key);
}

console.log('outcomeRules reschedule dedupe test passed');

const executedDailyOutcome = {
  id: 'executed-daily',
  title: 'Daily X Post',
  date: '2025-01-05',
  bucket: 'Daily',
  size: 'S' as const,
  status: 'executed' as const,
  notes: null,
  kill_reason: null,
  executed_at: '2025-01-05T09:00:00.000Z',
  created_at: new Date().toISOString(),
  is_daily: true,
  dedupe_key: 'daily_x_post',
  dependency_ids: [],
  dependency_mode: 'after' as const,
};

const completionResult = resolveOutcomeRules({
  proposedOutcomes: [
    {
      id: 'daily-x-post-1',
      title: 'Daily X Post',
      date: '2025-01-05',
      size: 'S',
      is_daily: true,
      dedupe_key: 'daily_x_post',
      dependency_ids: [],
      dependency_mode: 'after',
    },
  ],
  existingScheduledOutcomes: [executedDailyOutcome],
  constraintMarkers: [],
});

if (completionResult.outcomes[0]?.date !== '2025-01-06') {
  throw new Error(
    `Expected completed daily to move to 2025-01-06, got ${completionResult.outcomes[0]?.date}`
  );
}

console.log('outcomeRules daily completion test passed');
