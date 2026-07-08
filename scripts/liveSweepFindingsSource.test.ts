import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

function source(path: string) {
  return readFileSync(path, 'utf8');
}

function assertIncludes(path: string, needle: string, label: string) {
  assert.ok(source(path).includes(needle), `${label}: expected ${path} to include ${JSON.stringify(needle)}`);
}

function assertExcludes(path: string, needle: string, label: string) {
  assert.ok(!source(path).includes(needle), `${label}: expected ${path} not to include ${JSON.stringify(needle)}`);
}

function assertDoesNotMatch(path: string, pattern: RegExp, label: string) {
  assert.ok(!pattern.test(source(path)), `${label}: expected ${path} not to match ${pattern}`);
}

function assertMatches(path: string, pattern: RegExp, label: string) {
  assert.ok(pattern.test(source(path)), `${label}: expected ${path} to match ${pattern}`);
}

function assertMatchCount(path: string, pattern: RegExp, count: number, label: string) {
  const globalPattern = pattern.global ? pattern : new RegExp(pattern.source, `${pattern.flags}g`);
  const matches = source(path).match(globalPattern);

  assert.equal(matches?.length ?? 0, count, `${label}: expected ${path} to match ${pattern} ${count} times`);
}

const createOutcomeDialog = 'src/components/CreateOutcomeDialog.tsx';

assertMatches(
  createOutcomeDialog,
  /import\s*\{[^}]*\buseCreateOutcome\b[^}]*\}\s*from\s*['"]@\/hooks\/useOutcomes['"]/,
  'CreateOutcomeDialog must use the shared create mutation so all outcomes queries invalidate',
);
assertExcludes(
  createOutcomeDialog,
  'useOutcomes()',
  'CreateOutcomeDialog must not own a separate outcomes query for post-create refresh',
);
assertDoesNotMatch(
  createOutcomeDialog,
  /import\s*\{[^}]*\buseOutcomes\b[^}]*\}\s*from\s*['"]@\/hooks\/useOutcomes['"]/,
  'CreateOutcomeDialog must not import the useOutcomes query hook',
);
assertExcludes(
  createOutcomeDialog,
  'refetchOutcomes',
  'CreateOutcomeDialog must not refetch only its local query',
);
assertDoesNotMatch(
  createOutcomeDialog,
  /\.from\(['"]outcomes['"]\)\s*\.insert/,
  'CreateOutcomeDialog must not bypass the shared mutation with a direct insert',
);

const dialogDescriptionCases = [
  {
    path: 'src/components/CreateOutcomeDialog.tsx',
    text: 'Create a scheduled outcome for the selected day.',
  },
  {
    path: 'src/components/UnifiedConstraintDialog.tsx',
    text: 'Block execution capacity for a day or date range.',
  },
  {
    path: 'src/components/FeedbackDialog.tsx',
    text: 'Send feedback about a bug, friction, or idea in Executioner.',
  },
  {
    path: 'src/components/OutcomeQuickMenu.tsx',
    text: 'Update this outcome title.',
  },
  {
    path: 'src/components/OutcomeQuickMenu.tsx',
    text: 'Change this outcome execution load.',
  },
  {
    path: 'src/views/PlanView.tsx',
    text: 'Create an outcome on the selected schedule date.',
  },
];

for (const { path, text } of dialogDescriptionCases) {
  assertIncludes(path, 'DialogDescription', `${path} must import/render DialogDescription`);
  assertIncludes(path, text, `${path} must include stable dialog description copy`);
}

const homeView = 'src/views/HomeView.tsx';
assertIncludes(homeView, 'aria-label="Previous 3 days"', 'previous date navigation needs an accessible name');
assertIncludes(homeView, 'aria-label="Open date picker"', 'date picker trigger needs an accessible name');
assertIncludes(homeView, 'aria-label="Next 3 days"', 'next date navigation needs an accessible name');
assertIncludes(homeView, 'aria-label="Open add menu"', 'Today add menu trigger needs an accessible name');

const quickMenu = 'src/components/OutcomeQuickMenu.tsx';
assertIncludes(quickMenu, 'aria-label="Open outcome quick actions"', 'outcome quick action trigger needs an accessible name');

const blockDialog = 'src/components/UnifiedConstraintDialog.tsx';
assertIncludes(blockDialog, 'aria-label="Delete block"', 'block delete icon button needs an accessible name');
assertIncludes(blockDialog, 'aria-label={`Toggle recurring ${day.label}`}', 'weekday toggles need distinct accessible names');

const bucketsManager = 'src/components/BucketsManager.tsx';
assertExcludes(
  bucketsManager,
  "mutateAsync('New Bucket')",
  'Add Bucket must not create a durable generic New Bucket immediately',
);
assertIncludes(
  bucketsManager,
  'placeholder="New bucket name..."',
  'Add Bucket should open an explicit draft name input',
);
assertIncludes(
  bucketsManager,
  'Create bucket',
  'Add Bucket draft flow should have an explicit create action',
);
assertIncludes(
  bucketsManager,
  'Cancel bucket creation',
  'Add Bucket draft flow should have an explicit cancel action',
);
assertMatches(
  bucketsManager,
  /const createInFlightRef = useRef\(false\);/,
  'Add Bucket create flow needs a synchronous in-flight ref for same-render duplicate submits',
);
assertMatches(
  bucketsManager,
  /const saveCreate = async \(\) => \{\s*if \(createInFlightRef\.current \|\| createBucket\.isPending\) return;/,
  'Add Bucket saveCreate must synchronously ignore duplicate submits before React re-renders pending state',
);
assertMatches(
  bucketsManager,
  /const name = newBucketName\.trim\(\);\s*if \(!name\) \{\s*cancelCreate\(\);\s*return;\s*\}\s*try\s*\{\s*createInFlightRef\.current = true;\s*await createBucket\.mutateAsync\(name\);/,
  'Add Bucket saveCreate must trim blank names and return before creating a bucket',
);
assertMatches(
  bucketsManager,
  /createInFlightRef\.current = true;\s*await createBucket\.mutateAsync\(name\);[\s\S]*finally\s*\{\s*createInFlightRef\.current = false;/,
  'Add Bucket saveCreate must clear the synchronous in-flight guard in a finally block',
);
assertMatches(
  bucketsManager,
  /const cancelCreate = \(\) => \{\s*if \(createInFlightRef\.current \|\| createBucket\.isPending\) return;/,
  'Add Bucket cancellation must be blocked while the create mutation is pending',
);
assertDoesNotMatch(
  bucketsManager,
  /const cancelCreate = \(\) => \{(?:(?!^\s*\};)[\s\S])*createBucket\.mutateAsync/m,
  'Add Bucket cancelCreate must not call the create mutation',
);
assertMatchCount(
  bucketsManager,
  /createBucket\.mutateAsync\(name\)/,
  1,
  'Add Bucket saveCreate must call createBucket.mutateAsync(name) exactly once',
);
assertDoesNotMatch(
  bucketsManager,
  /setEditingId\(id\)/,
  'Successful Add Bucket create must not enter edit mode for the new row',
);
assertDoesNotMatch(
  bucketsManager,
  /setEditValue\(name\)/,
  'Successful Add Bucket create must not seed edit state with the newly created name',
);
assertMatches(
  bucketsManager,
  /const startEdit = \(bucket: Bucket\) => \{\s*if \(isCreating\) return;/,
  'Bucket edit must not start while the Add Bucket draft input is active',
);
assertMatches(
  bucketsManager,
  /const startCreate = \(\) => \{\s*setEditingId\(null\);\s*setEditValue\(''\);\s*setIsCreating\(true\);/,
  'Starting Add Bucket must clear any active bucket edit before opening the draft input',
);
assertIncludes(
  bucketsManager,
  'draggable={!editingId && !isCreating}',
  'Bucket rows must not be draggable while editing or creating',
);
assertIncludes(
  bucketsManager,
  '{!editingId && !isCreating && (',
  'Bucket delete actions must stay hidden while editing or creating',
);

const planView = 'src/views/PlanView.tsx';
assertExcludes(
  planView,
  "console.log('PlanView Capacity Render:'",
  'Schedule calendar render must not log per-day capacity on every render',
);
assertIncludes(
  planView,
  'const weekdayLabels = [',
  'Schedule calendar should keep full weekday labels for accessibility',
);
assertIncludes(
  planView,
  'const outcomeSummary = dayData.outcomes',
  'Schedule calendar should expose scheduled outcome names for each day',
);
assertIncludes(
  planView,
  'aria-label={dayAriaLabel}',
  'Schedule calendar day buttons need descriptive accessible labels',
);
assertIncludes(
  planView,
  'title={dayTitle}',
  'Schedule calendar day buttons need hover/inspection titles',
);

console.log('live sweep source tests passed');
