import { DraftOutcome, CanonicalSize, EngineDebug, Recurrence } from '../types';
import { WarningCode, addWarning } from '../debug';

// Raw shape from backend (vNext)
export interface BackendOutcome {
    title: string;
    bucket?: string;
    size?: number | string; // Can be 'XS' or 5
    type?: 'daily' | null;
    effort_score?: number;
    dependency_hints?: string[];
    notes?: string;
    checklist?: string[];
}

export interface BackendResponse {
    proposal_meta?: any;
    outcomes: BackendOutcome[];
    constraints?: any[];
    debug?: any;
}

export function adaptProposal(
    response: BackendResponse,
    debug: EngineDebug
): Partial<DraftOutcome>[] {
    const adapted: Partial<DraftOutcome>[] = [];

    for (const raw of response.outcomes) {
        let size: CanonicalSize = 25; // Default Medium
        let isLegacySize = false;

        // Sizing Logic
        if (typeof raw.size === 'number') {
            if ([5, 10, 25, 50].includes(raw.size)) {
                size = raw.size as CanonicalSize;
            } else {
                // Coerce weird numbers
                addWarning(debug, WarningCode.SIZE_COERCED, `Coerced ${raw.size} to nearest`);
                if (raw.size <= 7.5) size = 5;
                else if (raw.size <= 15) size = 10;
                else if (raw.size <= 30) size = 25;
                else size = 50;
            }
        } else if (typeof raw.size === 'string') {
            // Legacy mapping
            isLegacySize = true;
            const map: Record<string, CanonicalSize> = {
                XS: 5, S: 10, M: 25, L: 50,
                '5': 5, '10': 10, '25': 25, '50': 50
            };
            if (map[raw.size]) {
                size = map[raw.size];
                if (['XS', 'S', 'M', 'L'].includes(raw.size)) {
                    addWarning(debug, WarningCode.LEGACY_SIZE_ENUM_USED, `Found ${raw.size}`);
                }
            } else {
                addWarning(debug, WarningCode.UNKNOWN_TYPE_FIELD, `Unknown size string: ${raw.size}`);
                size = 25;
            }
        }

        // Recurrence Logic
        let recurrence: Recurrence | undefined = undefined;
        if (raw.type === 'daily') {
            recurrence = { kind: 'daily' };
            // Daily size invariant
            if (size > 10) {
                addWarning(debug, WarningCode.DAILY_OVERSIZE_DOWNSIZED, `Downsized daily ${size} to 10`);
                size = 10;
            }
        }

        adapted.push({
            title: raw.title,
            // Pass raw bucket for Pass 1 resolution
            bucket: raw.bucket,
            notes: raw.notes,
            checklist: raw.checklist,
            size,
            recurrence,
            // Effort score fallback
            effort_score: raw.effort_score ?? (
                size === 5 ? 0.1 : size === 10 ? 0.2 : size === 25 ? 0.5 : 0.8
            ),
            dependency_hints: Array.isArray(raw.dependency_hints) ? raw.dependency_hints : undefined,
        });
    }

    return adapted;
}
