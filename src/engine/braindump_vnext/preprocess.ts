import { EngineInput, Warning } from './types';

// Simple text normalizer
export function normalizeText(text: string): string {
    return text
        .normalize('NFKD') // Normalize unicode
        .replace(/[\u0300-\u036f]/g, "") // Remove accents
        .replace(/\r\n/g, '\n')
        .replace(/\t/g, ' ')
        .trim();
}

export interface PreprocessOutput {
    normalizedText: string;
    emotionalScore: number; // 0..1, high means emotional/venting
    warnings: Warning[];
}

export function preprocessInput(input: EngineInput): PreprocessOutput {
    const normalized = normalizeText(input.brain_dump_text);

    // Basic heuristic for emotional density:
    // - Look for "!" usage
    // - Look for negative/emotional keywords (simple list)
    // - TODO: Use a proper classifier? For now, keep it simple/internal.

    const emotionalKeywords = [
        'hate', 'scared', 'fail', 'stupid', 'overwhelmed', 'anxious',
        'angry', 'upset', 'suck', 'worst', 'impossible', 'tired'
    ];

    const words = normalized.toLowerCase().split(/\s+/);
    const totalWords = words.length || 1;
    const matchCount = words.filter(w => emotionalKeywords.some(k => w.includes(k))).length;
    const bangCount = (normalized.match(/!/g) || []).length;

    // Score mostly based on keyword density + bangs
    let score = (matchCount * 2 + bangCount) / (totalWords * 0.1);
    // Normalize to 0-1
    score = Math.min(1, Math.max(0, score));

    return {
        normalizedText: normalized,
        emotionalScore: score,
        warnings: []
    };
}
