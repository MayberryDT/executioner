import { OutcomeSize, SIZE_CAPACITY } from '@/types';

// Common stopwords to ignore in similarity matching
const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'must', 'shall', 'can', 'need', 'dare', 'ought', 'used',
  'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'up', 'about',
  'into', 'through', 'during', 'before', 'after', 'above', 'below', 'between',
  'under', 'again', 'further', 'then', 'once', 'and', 'but', 'or', 'nor',
  'so', 'yet', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
  'no', 'not', 'only', 'own', 'same', 'than', 'too', 'very', 's', 't', 'just',
  'now', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that',
]);

export interface HistoricalOutcome {
  id: string;
  title: string;
  bucket: string;
  status: 'active' | 'executed' | 'abandoned';
  size: OutcomeSize;
  checklistLength: number;
  createdAt: string;
  executedAt?: string | null;
}

export interface SimilarityMatch {
  outcome: HistoricalOutcome;
  score: number;
  isExecuted: boolean;
  isAbandoned: boolean;
}

export interface StateAwareWeights {
  score: number;
  executedRate: number;
  abandonedRate: number;
  recentAbandoned: boolean;
  repeatedAbandonCount: number;
  shouldSuppress: boolean;
  shouldDownscope: boolean;
  suggestedSize: OutcomeSize | null;
  suggestedChecklistCap: number | null;
  patternType: 'operator_pattern' | 'normal';
  patternConfidence: number;
}

// Weight constants for tuning
export const SCORING_WEIGHTS = {
  EXECUTED_WEIGHT: 0.3,
  ABANDONED_WEIGHT: 0.4,
  RECENT_ABANDONED_PENALTY: 0.5,
  BUCKET_MATCH_BOOST: 0.2,
  SIMILARITY_THRESHOLD: 0.25,
  ABANDON_SUPPRESS_THRESHOLD: 0.6,
  RECENT_ABANDON_DAYS: 14,
  OPERATOR_PATTERN_THRESHOLD: 3,
  DOWNSCOPE_THRESHOLD: 0.4,
  DOWNSCOPE_REPEAT_COUNT: 2,
} as const;

/**
 * Tokenize a title for comparison
 */
export function tokenize(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  
  const words = normalized.split(' ');
  const tokens = new Set<string>();
  
  for (const word of words) {
    if (word.length > 1 && !STOPWORDS.has(word)) {
      tokens.add(word);
    }
  }
  
  return tokens;
}

/**
 * Calculate Jaccard similarity between two token sets
 */
export function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;
  
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  
  return intersection.size / union.size;
}

/**
 * Find similar outcomes from historical data
 */
export function findSimilarOutcomes(
  candidateTitle: string,
  candidateBucket: string,
  historicalOutcomes: HistoricalOutcome[],
  topN: number = 10
): SimilarityMatch[] {
  const candidateTokens = tokenize(candidateTitle);
  const candidateBucketNorm = candidateBucket.toLowerCase().trim();
  
  const matches: SimilarityMatch[] = [];
  
  for (const outcome of historicalOutcomes) {
    const outcomeTokens = tokenize(outcome.title);
    let score = jaccardSimilarity(candidateTokens, outcomeTokens);
    
    // Boost for bucket match
    if (outcome.bucket.toLowerCase().trim() === candidateBucketNorm) {
      score += SCORING_WEIGHTS.BUCKET_MATCH_BOOST;
    }
    
    if (score >= SCORING_WEIGHTS.SIMILARITY_THRESHOLD) {
      matches.push({
        outcome,
        score,
        isExecuted: outcome.status === 'executed',
        isAbandoned: outcome.status === 'abandoned',
      });
    }
  }
  
  // Sort by score descending and take top N
  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

/**
 * Compute state-aware weights based on similar historical outcomes
 */
export function computeStateAwareWeights(
  matches: SimilarityMatch[],
  todayDate: string
): StateAwareWeights {
  const result: StateAwareWeights = {
    score: 0,
    executedRate: 0,
    abandonedRate: 0,
    recentAbandoned: false,
    repeatedAbandonCount: 0,
    shouldSuppress: false,
    shouldDownscope: false,
    suggestedSize: null,
    suggestedChecklistCap: null,
    patternType: 'normal',
    patternConfidence: 0,
  };
  
  if (matches.length === 0) {
    return result;
  }
  
  const executedMatches = matches.filter(m => m.isExecuted);
  const abandonedMatches = matches.filter(m => m.isAbandoned);
  
  result.executedRate = executedMatches.length / matches.length;
  result.abandonedRate = abandonedMatches.length / matches.length;
  result.repeatedAbandonCount = abandonedMatches.length;
  
  // Check for recent abandonments
  const recentThreshold = new Date(todayDate);
  recentThreshold.setDate(recentThreshold.getDate() - SCORING_WEIGHTS.RECENT_ABANDON_DAYS);
  
  for (const match of abandonedMatches) {
    const createdDate = new Date(match.outcome.createdAt);
    if (createdDate >= recentThreshold) {
      result.recentAbandoned = true;
      break;
    }
  }
  
  // Calculate score adjustment
  result.score = result.executedRate * SCORING_WEIGHTS.EXECUTED_WEIGHT;
  result.score -= result.abandonedRate * SCORING_WEIGHTS.ABANDONED_WEIGHT;
  if (result.recentAbandoned) {
    result.score -= SCORING_WEIGHTS.RECENT_ABANDONED_PENALTY;
  }
  
  // Determine suppression (high abandon rate + recent abandonment)
  result.shouldSuppress = 
    result.abandonedRate >= SCORING_WEIGHTS.ABANDON_SUPPRESS_THRESHOLD && 
    result.recentAbandoned;
  
  // Determine downscoping
  result.shouldDownscope = 
    result.abandonedRate >= SCORING_WEIGHTS.DOWNSCOPE_THRESHOLD ||
    result.repeatedAbandonCount >= SCORING_WEIGHTS.DOWNSCOPE_REPEAT_COUNT;
  
  // Operator pattern detection
  if (matches.length >= SCORING_WEIGHTS.OPERATOR_PATTERN_THRESHOLD) {
    result.patternType = 'operator_pattern';
    result.patternConfidence = Math.min(1, matches.length / 10);
  }
  
  // Learn from executed outcomes (format prior)
  if (executedMatches.length > 0) {
    const sizes = executedMatches.map(m => SIZE_CAPACITY[m.outcome.size]);
    const checklistLengths = executedMatches.map(m => m.outcome.checklistLength);
    
    // Median size
    sizes.sort((a, b) => a - b);
    const medianSize = sizes[Math.floor(sizes.length / 2)];
    
    // Map back to size
    if (medianSize <= 15) result.suggestedSize = 'S';
    else if (medianSize <= 30) result.suggestedSize = 'M';
    else result.suggestedSize = 'L';
    
    // Median checklist length
    checklistLengths.sort((a, b) => a - b);
    result.suggestedChecklistCap = checklistLengths[Math.floor(checklistLengths.length / 2)];
  }
  
  return result;
}

/**
 * Downscope an outcome based on abandonment patterns
 */
export function downscopeOutcome(
  size: OutcomeSize,
  checklistLength: number,
  weights: StateAwareWeights
): { newSize: OutcomeSize; newChecklistCap: number } {
  let newSize = size;
  let newChecklistCap = checklistLength;
  
  // If we have executed data to learn from, use that
  if (weights.suggestedSize && weights.suggestedChecklistCap !== null) {
    // Clamp to suggested or smaller
    const sizeOrder: OutcomeSize[] = ['S', 'M', 'L'];
    const currentIdx = sizeOrder.indexOf(size);
    const suggestedIdx = sizeOrder.indexOf(weights.suggestedSize);
    
    if (suggestedIdx < currentIdx) {
      newSize = weights.suggestedSize;
    }
    
    newChecklistCap = Math.min(checklistLength, weights.suggestedChecklistCap);
  } else {
    // Default downscoping: reduce by one tier
    if (size === 'L') newSize = 'M';
    else if (size === 'M') newSize = 'S';
    
    // Cap checklist to 3-5 items
    newChecklistCap = Math.min(checklistLength, 5);
  }
  
  // Ensure minimum viable next step
  if (newChecklistCap < 1) newChecklistCap = 1;
  if (newChecklistCap > 5) newChecklistCap = 5;
  
  return { newSize, newChecklistCap };
}
