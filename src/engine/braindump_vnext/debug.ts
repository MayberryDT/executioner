import { EngineDebug, Warning } from './types';

export const ENGINE_VERSION = 'vNext_1.0.0';

export enum WarningCode {
    LEGACY_SIZE_ENUM_USED = 'LEGACY_SIZE_ENUM_USED',
    LEGACY_PERCENT_VALUES_FOUND = 'LEGACY_PERCENT_VALUES_FOUND',
    UNKNOWN_TYPE_FIELD = 'UNKNOWN_TYPE_FIELD',
    SEQUENTIAL_SUGGESTED_WITHOUT_DEPS = 'SEQUENTIAL_SUGGESTED_WITHOUT_DEPS',
    DAILY_OVERSIZE_DOWNSIZED = 'DAILY_OVERSIZE_DOWNSIZED',
    SIZE_COERCED = 'SIZE_COERCED',
    BUCKET_AMBIGUOUS = 'BUCKET_AMBIGUOUS',
    NO_CAPACITY_IN_HORIZON = 'NO_CAPACITY_IN_HORIZON',
    HARD_INVARIANT_FAIL = 'HARD_INVARIANT_FAIL'
}

export function createInitialDebug(): EngineDebug {
    return {
        engine_version: ENGINE_VERSION,
        warnings: [],
    };
}

export function addWarning(debug: EngineDebug, code: string, message: string) {
    const existing = debug.warnings.find(w => w.code === code);
    if (existing) {
        existing.count = (existing.count || 1) + 1;
        // Append message if unique? For now just count.
    } else {
        debug.warnings.push({ code, message, count: 1 });
    }
}
