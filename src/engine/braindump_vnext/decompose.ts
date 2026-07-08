import { DraftOutcome, EngineInput, EngineDebug, CanonicalSize } from './types';
import { WarningCode, addWarning } from './debug';
// Simple ID generator (crypto.randomUUID fallback)
function generateId(): string {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'draft_' + Math.random().toString(36).substr(2, 9);
}

function normalizeTitleForDependency(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function resolveDependencyHints(drafts: DraftOutcome[], debug: EngineDebug): DraftOutcome[] {
    const byTitle = new Map<string, string>();
    for (const draft of drafts) {
        byTitle.set(normalizeTitleForDependency(draft.title), draft.id);
    }

    return drafts.map((draft) => {
        const hints = draft.dependency_hints ?? [];
        if (hints.length === 0) return draft;

        const ids = hints
            .map((hint) => byTitle.get(normalizeTitleForDependency(hint)))
            .filter((id): id is string => Boolean(id) && id !== draft.id);

        if (ids.length === 0) {
            addWarning(debug, WarningCode.UNKNOWN_TYPE_FIELD, `Could not resolve dependency hints for '${draft.title}'`);
            return { ...draft, dependency_hints: hints };
        }

        return {
            ...draft,
            dependency_hints: hints,
            dependencies: { depends_on_ids: [...new Set(ids)] },
        };
    });
}

export function decomposePass(
    input: EngineInput,
    rawOutcomes: Partial<DraftOutcome>[],
    debug: EngineDebug
): DraftOutcome[] {
    const drafts: DraftOutcome[] = [];

    for (const raw of rawOutcomes) {
        if (!raw.title) continue;

        const id = generateId();
        const flags: string[] = [];

        // 1. Bucket Resolution
        let bucketId = input.buckets[0]?.id || 'default'; // Fallback
        let bucketName = input.buckets[0]?.name || 'Personal';

        const candidateBucketName = raw.bucket || 'Personal';

        const exactMatch = input.buckets.find(b => b.name.toLowerCase() === candidateBucketName.toLowerCase());
        if (exactMatch) {
            bucketId = exactMatch.id;
            bucketName = exactMatch.name;
        } else {
            // Fuzzy match or default
            const fuzzy = input.buckets.find(b => b.name.toLowerCase().includes(candidateBucketName.toLowerCase()));
            if (fuzzy) {
                bucketId = fuzzy.id;
                bucketName = fuzzy.name;
                addWarning(debug, WarningCode.BUCKET_AMBIGUOUS, `Fuzzy matched '${candidateBucketName}' to '${fuzzy.name}'`);
            } else {
                addWarning(debug, WarningCode.BUCKET_AMBIGUOUS, `Unknown bucket '${candidateBucketName}', using default`);
                // Use default bucket (already set)
            }
        }

        // 2. Priority Scoring
        let priority = 50;

        // Modifiers
        if (raw.title.toLowerCase().includes('deadline')) priority += 25;
        if (raw.effort_score && raw.effort_score > 0.8) priority -= 10; // Hard things slightly de-prioritized unless important?
        // Spec says: "+25 deadline", "+15 playbook priority", "+10 repeated", "-20 duplicate risk"

        // Determine priority based on effort/size?
        // Spec: "Sort by priority desc, size asc"
        // So smaller items of same priority get scheduled first (Pack pass).

        // 3. Flags
        if (raw.size === 50) flags.push('large_outcome');

        drafts.push({
            id,
            title: raw.title,
            bucket_id: bucketId,
            bucket: bucketName,
            size: raw.size as CanonicalSize || 25,
            recurrence: raw.recurrence,
            dependencies: raw.dependencies,
            effort_score: raw.effort_score || 0.5,
            priority_score: Math.max(0, Math.min(100, priority)),
            flags,
            notes: raw.notes,
            checklist: raw.checklist,
            dependency_hints: raw.dependency_hints,
            source_evidence: 'llm_proposal'
        });
    }

    return resolveDependencyHints(drafts, debug);
}
