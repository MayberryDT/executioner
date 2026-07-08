import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dev-user-id',
};

// Check if dev mode is enabled and extract dev user ID from header
function getDevUserId(req: Request): string | null {
  if (Deno.env.get('DEV_BYPASS_ENABLED') !== 'true') return null;
  const devUserId = req.headers.get('x-dev-user-id');
  if (!devUserId) return null;
  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(devUserId) ? devUserId : null;
}

// Scoring weights for state-aware planning
const SCORING_WEIGHTS = {
  EXECUTED_WEIGHT: 0.3,
  ABANDONED_WEIGHT: 0.4,
  RECENT_ABANDONED_PENALTY: 0.5,
  BUCKET_MATCH_BOOST: 0.2,
  SIMILARITY_THRESHOLD: 0.25,
  ABANDON_SUPPRESS_THRESHOLD: 0.6,
  RECENT_ABANDON_DAYS: 14,
  DOWNSCOPE_THRESHOLD: 0.4,
  DOWNSCOPE_REPEAT_COUNT: 2,
};

// Stopwords for similarity matching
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

interface HistoricalOutcome {
  id: string;
  title: string;
  bucket: string;
  status: 'executed' | 'abandoned';
  size: string;
  checklistLength: number;
  createdAt: string;
  executedAt?: string | null;
}

interface SimilarityMatch {
  outcome: HistoricalOutcome;
  score: number;
  isExecuted: boolean;
  isAbandoned: boolean;
}

interface StateAwareWeights {
  score: number;
  executedRate: number;
  abandonedRate: number;
  recentAbandoned: boolean;
  repeatedAbandonCount: number;
  shouldSuppress: boolean;
  shouldDownscope: boolean;
  suggestedSize: string | null;
  suggestedChecklistCap: number | null;
  patternType: 'operator_pattern' | 'normal';
}

function tokenize(text: string): Set<string> {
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

function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;

  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);

  return intersection.size / union.size;
}

function findSimilarOutcomes(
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

  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

function computeStateAwareWeights(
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
  };

  if (matches.length === 0) {
    return result;
  }

  const executedMatches = matches.filter(m => m.isExecuted);
  const abandonedMatches = matches.filter(m => m.isAbandoned);

  result.executedRate = executedMatches.length / matches.length;
  result.abandonedRate = abandonedMatches.length / matches.length;
  result.repeatedAbandonCount = abandonedMatches.length;

  const recentThreshold = new Date(todayDate);
  recentThreshold.setDate(recentThreshold.getDate() - SCORING_WEIGHTS.RECENT_ABANDON_DAYS);

  for (const match of abandonedMatches) {
    const createdDate = new Date(match.outcome.createdAt);
    if (createdDate >= recentThreshold) {
      result.recentAbandoned = true;
      break;
    }
  }

  result.score = result.executedRate * SCORING_WEIGHTS.EXECUTED_WEIGHT;
  result.score -= result.abandonedRate * SCORING_WEIGHTS.ABANDONED_WEIGHT;
  if (result.recentAbandoned) {
    result.score -= SCORING_WEIGHTS.RECENT_ABANDONED_PENALTY;
  }

  result.shouldSuppress =
    result.abandonedRate >= SCORING_WEIGHTS.ABANDON_SUPPRESS_THRESHOLD &&
    result.recentAbandoned;

  result.shouldDownscope =
    result.abandonedRate >= SCORING_WEIGHTS.DOWNSCOPE_THRESHOLD ||
    result.repeatedAbandonCount >= SCORING_WEIGHTS.DOWNSCOPE_REPEAT_COUNT;

  if (matches.length >= 3) {
    result.patternType = 'operator_pattern';
  }

  const SIZE_CAPACITY: Record<string, number> = { '5': 5, '10': 10, '25': 25, '50': 50, XS: 5, S: 10, M: 25, L: 50 };

  if (executedMatches.length > 0) {
    const sizes = executedMatches.map(m => SIZE_CAPACITY[m.outcome.size] || 30);
    const checklistLengths = executedMatches.map(m => m.outcome.checklistLength);

    sizes.sort((a, b) => a - b);
    const medianSize = sizes[Math.floor(sizes.length / 2)];

    if (medianSize <= 15) result.suggestedSize = 'S';
    else if (medianSize <= 30) result.suggestedSize = 'M';
    else result.suggestedSize = 'L';

    checklistLengths.sort((a, b) => a - b);
    result.suggestedChecklistCap = checklistLengths[Math.floor(checklistLengths.length / 2)];
  }

  return result;
}

function downscopeOutcome(
  size: string,
  checklistLength: number,
  weights: StateAwareWeights
): { newSize: string; newChecklistCap: number } {
  let newSize = size;
  let newChecklistCap = checklistLength;

  if (weights.suggestedSize && weights.suggestedChecklistCap !== null) {
    const sizeOrder = ['XS', 'S', 'M', 'L'];
    const currentIdx = sizeOrder.indexOf(size);
    const suggestedIdx = sizeOrder.indexOf(weights.suggestedSize);

    if (suggestedIdx >= 0 && suggestedIdx < currentIdx) {
      newSize = weights.suggestedSize;
    }

    newChecklistCap = Math.min(checklistLength, weights.suggestedChecklistCap);
  } else {
    if (size === 'L') newSize = 'M';
    else if (size === 'M') newSize = 'S';
    else if (size === 'S') newSize = 'XS';

    newChecklistCap = Math.min(checklistLength, 5);
  }

  if (newChecklistCap < 1) newChecklistCap = 1;
  if (newChecklistCap > 5) newChecklistCap = 5;

  return { newSize, newChecklistCap };
}

function buildHistoricalContext(
  historicalOutcomes: HistoricalOutcome[]
): string {
  if (!historicalOutcomes || historicalOutcomes.length === 0) {
    return '';
  }

  const executedCount = historicalOutcomes.filter(o => o.status === 'executed').length;
  const abandonedCount = historicalOutcomes.filter(o => o.status === 'abandoned').length;

  const executedSizes: Record<string, number> = { XS: 0, S: 0, M: 0, L: 0 };
  const abandonedTitles: string[] = [];

  for (const o of historicalOutcomes) {
    if (o.status === 'executed') {
      executedSizes[o.size] = (executedSizes[o.size] || 0) + 1;
    } else if (o.status === 'abandoned') {
      abandonedTitles.push(o.title);
    }
  }

  const recentAbandoned = abandonedTitles.slice(0, 15);

  return `
HISTORICAL OUTCOME DATA (use for state-aware scheduling):
- Total executed: ${executedCount}
- Total abandoned: ${abandonedCount}
- Executed size distribution: S=${executedSizes.S}, M=${executedSizes.M}, L=${executedSizes.L}
- Recent abandoned outcomes (DO NOT re-schedule similar ideas unless explicitly urgent):
${recentAbandoned.map(t => `  - "${t}"`).join('\n')}

STATE-AWARE RULES:
- If a proposed outcome is very similar to a recently abandoned outcome, DO NOT schedule it unless the brain dump explicitly says "must", "today", or has a hard deadline.
- Prefer sizes that match the executed distribution (most executed outcomes are ${Object.entries(executedSizes).sort((a, b) => b[1] - a[1])[0]?.[0] || 'M'} sized).
- If an idea keeps getting abandoned, propose a SMALLER version with fewer checklist steps (3-5 max).
`;
}

const SYSTEM_PROMPT = `You are a personal execution scheduler AI called Executioner. Your job is to convert messy brain dumps into structured, scheduled outcomes and constraint markers.

CURRENT DATE: {{TODAY}}

AVAILABLE BUCKETS (use ONLY these - these are the user's custom buckets):
{{BUCKETS}}

EXISTING SCHEDULE AND CAPACITY:
{{EXISTING}}

{{HISTORICAL_CONTEXT}}

{{PLAYBOOKS_CONTEXT}}

CRITICAL RULES:

1. CLASSIFY each sentence as:
   - Outcome (work that needs to be executed)
   - ConstraintMarker (time when execution capacity is reduced - vacations, appointments, blocked days)
   - Context (background info, no action needed)

2. NORMALIZE date references:
   - "next week" = specific dates starting next Monday
   - "every day for X" = multiple outcomes on consecutive days
   - "the 15th" = the 15th of the current or next month
   - Vague dates ("sometime", "when I can") = schedule 2-4 weeks out

3. SIZING RUBRIC - EXECUTION LOAD (NO TIME SEMANTICS):
   - 5 (Tiny): Micro step, single quick action. (Former XS)
   - 10 (Small): Single atomic step. (Former S)
   - 25 (Medium): Focus block, multi-step but doable in one session. (Former M)
   - 50 (Large): Dominant session, deep work. (Former L)

   PROJECT SHAPES:
   - "Write 1 post" = 10 (Small)
   - "10 posts/day" = ONE M-sized (25) Outcome called "X Posting Block" with execution steps
   - "Create a 10-post bank" = 25 (Medium)
   - NEVER create an outcome larger than 50. Split it if needed.

4. RECURRENCE & ROUTINES:
   - If user says "daily" or "every day", mark as type="daily".
   - Daily outcomes are implicitly scheduled for the next 14 days by the engine. You just return ONE outcome with type="daily".
   - Daily outcomes MUST be size 5 or 10. If larger, warn or downsize.

5. DEPENDENCIES:
   - If an outcome clearly depends on another (e.g. "Do A, then B"), add "dependency_hint": "A".
   - Only map explicit dependencies.

6. EXECUTION CAPACITY-AWARE SCHEDULING:
   - Each day has an EFFECTIVE EXECUTION CAPACITY from 0-100%
   - Constraint markers reduce execution capacity (e.g., half-day off = 50%)
   - NEVER exceed execution capacity for any day.
   - Max 10 outcomes per day.
   - Max 1 Large (50) outcome per day.

7. DUPLICATE PREVENTION:
   - Check existing schedule for same title/date/bucket.
   - Merge or skip duplicates.

8. EXECUTION STEPS (MANDATORY FOR 25/50):
   - M (25) or L (50) outcomes MUST have 3-9 execution steps.
   - S (10) outcomes: optional 0-3 steps.
   - Steps must be atomic actions.

9. RESPONSE FORMAT (JSON ONLY):
{
  "outcomes": [
    {
      "title": "Clear action-oriented title",
      "date": "YYYY-MM-DD",
      "bucket": "BucketName",
      "size": 5|10|25|50,
      "effort_score": 0.1 to 1.0,
      "type": "daily" | null,
      "dependency_hints": ["Title of dependency"] | null,
      "notes": "Optional context",
      "checklist": ["Step 1", "Step 2"]
    }
  ],
  "constraints": [
    {
      "title": "Reason for reduced capacity",
      "start_date": "YYYY-MM-DD",
      "end_date": "YYYY-MM-DD",
      "capacity_percent": 0-100,
      "recurrence_type": "weekly" | null,
      "recurrence_weekdays": [0-6] | null
    }
  ]
}

CONSTRAINT EXTRACTION RULES:
- "Snowboarding every Tuesday/Wednesday until March" -> ONE constraint with recurrence_weekdays=[2,3], start/end dates set, capacity_percent=50 (or implied).
- Continuous dates -> use start_date and end_date w/o recurrence.
`;

async function readProviderError(response: Response): Promise<{ message: string; bodyPreview: string }> {
  const bodyText = await response.text().catch(() => '');
  let message = `AI provider returned ${response.status}`;

  try {
    const body = JSON.parse(bodyText);
    const candidate = body?.error?.message ?? body?.message ?? body?.error;
    if (typeof candidate === 'string' && candidate.trim()) {
      message = candidate.trim();
    }
  } catch {
    if (bodyText.trim()) {
      message = bodyText.trim().slice(0, 240);
    }
  }

  return {
    message,
    bodyPreview: bodyText.slice(0, 1000),
  };
}

function publicAiError(status: number): { status: number; error: string; message: string } {
  if (status === 400) {
    return {
      status: 502,
      error: 'ai_bad_request',
      message: 'The dump processor could not complete the AI request. Please retry after the service is updated.',
    };
  }
  if (status === 401 || status === 403) {
    return {
      status: 502,
      error: 'ai_auth_failed',
      message: 'The AI service is not configured correctly. Please report this issue.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      error: 'ai_rate_limited',
      message: 'The AI service is rate limited. Wait a moment and retry.',
    };
  }
  return {
    status: 502,
    error: 'ai_gateway_failed',
    message: 'The dump processor failed on the server. Retry once, then report the issue if it continues.',
  };
}

function resolveGeminiModel(): string {
  const configuredModel = Deno.env.get('GEMINI_MODEL')?.trim();
  if (!configuredModel || configuredModel === 'gemini-1.5-pro' || configuredModel === 'gemini-2.5-pro') {
    return 'gemini-2.0-flash';
  }
  return configuredModel;
}

function resolveDeepSeekModel(): string {
  return Deno.env.get('DEEPSEEK_MODEL')?.trim() || 'deepseek-v4-flash';
}

function resolveAiProvider(): 'deepseek' | 'gemini' {
  const configuredProvider = Deno.env.get('AI_PROVIDER')?.trim().toLowerCase();
  return configuredProvider === 'gemini' ? 'gemini' : 'deepseek';
}

async function requestAiCompletion(
  provider: 'deepseek' | 'gemini',
  model: string,
  input: string,
  systemPrompt: string
): Promise<{ response: Response; readContent: () => Promise<string | undefined> }> {
  if (provider === 'deepseek') {
    const apiKey = Deno.env.get('DEEPSEEK_API_KEY');
    if (!apiKey) {
      throw new Error('DEEPSEEK_API_KEY is not configured');
    }

    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: input },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 4096,
        thinking: { type: 'disabled' },
      }),
    });

    return {
      response,
      readContent: async () => {
        const data = await response.json();
        return data.choices?.[0]?.message?.content;
      },
    };
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{ text: input }],
      }],
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      generationConfig: {
        response_mime_type: 'application/json',
        temperature: 0.3,
      },
    }),
  });

  return {
    response,
    readContent: async () => {
      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text;
    },
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    let userId: string;

    // Check for dev mode bypass via X-DEV-USER-ID header
    const devUserId = getDevUserId(req);
    if (devUserId) {
      console.log(`DEV MODE: Using dev user ID from header: ${devUserId}`);
      userId = devUserId;
    } else {
      // Authenticate the request using JWT
      const authHeader = req.headers.get('Authorization');
      if (!authHeader?.startsWith('Bearer ')) {
        console.error('Missing or invalid Authorization header');
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } }
      });

      const token = authHeader.replace('Bearer ', '');
      const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);

      if (claimsError || !claimsData?.claims) {
        console.error('JWT verification failed:', claimsError);
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      userId = claimsData.claims.sub as string;
    }

    console.log('Authenticated user:', userId);

    const { input, existingOutcomes, existingConstraints, historicalOutcomes, availableBuckets, todayDate, playbooks } = await req.json();

    const aiProvider = resolveAiProvider();
    const aiModel = aiProvider === 'deepseek' ? resolveDeepSeekModel() : resolveGeminiModel();

    // Calculate execution capacity per day from existing schedule
    const dayCapacityMap = new Map<string, { used: number; effective: number; outcomes: string[] }>();

    // First, set up constraint effects
    for (const c of existingConstraints) {
      const start = new Date(c.start_date);
      const end = c.end_date ? new Date(c.end_date) : start;
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0];
        const existing = dayCapacityMap.get(dateStr) || { used: 0, effective: 100, outcomes: [] };
        existing.effective = Math.min(existing.effective, c.capacity_percent);
        dayCapacityMap.set(dateStr, existing);
      }
    }

    // Then, calculate used execution capacity
    const sizeCapacity: Record<string, number> = { '5': 5, '10': 10, '25': 25, '50': 50, XS: 5, S: 10, M: 25, L: 50 };
    for (const o of existingOutcomes) {
      if (o.status === 'killed' || o.status === 'abandoned') continue;
      const existing = dayCapacityMap.get(o.date) || { used: 0, effective: 100, outcomes: [] };
      existing.used += sizeCapacity[o.size] || 30;
      existing.outcomes.push(`${o.title} (${o.size})`);
      dayCapacityMap.set(o.date, existing);
    }

    // Build existing schedule with detailed execution capacity info
    const scheduleLines: string[] = [];

    // Sort dates
    const allDates = [...dayCapacityMap.keys()].sort();
    for (const date of allDates) {
      const info = dayCapacityMap.get(date)!;
      const remaining = Math.max(0, info.effective - info.used);
      scheduleLines.push(
        `[${date}] Execution Capacity: ${info.effective}%, Used: ${info.used}%, Remaining: ${remaining}%` +
        (info.outcomes.length > 0 ? ` | Scheduled: ${info.outcomes.join(', ')}` : '')
      );
    }

    const existingSchedule = scheduleLines.length > 0
      ? scheduleLines.join('\n')
      : 'No existing schedule - TODAY IS COMPLETELY EMPTY, YOU MUST FILL TODAY FIRST BEFORE ANY OTHER DAY';

    // Build historical context for state-aware planning
    const historicalContext = buildHistoricalContext(historicalOutcomes || []);

    // Build playbooks context
    let playbooksContext = '';
    if (playbooks && Array.isArray(playbooks) && playbooks.length > 0) {
      const globalPlaybooks = playbooks.filter((p: any) => p.scope === 'global');
      const bucketPlaybooks = playbooks.filter((p: any) => p.scope === 'bucket_specific' || p.scope === 'bucket');

      playbooksContext = `
CONTEXT FROM USER'S PLAYBOOKS (use these to shape your interpretation, sizing, and scheduling):

${globalPlaybooks.length > 0 ? `GLOBAL CONTEXT:
${globalPlaybooks.map((p: any) => `[${p.title}]\n${p.content}`).join('\n\n')}` : ''}

${bucketPlaybooks.length > 0 ? `BUCKET-SPECIFIC CONTEXT:
${bucketPlaybooks.map((p: any) => `[${p.title} - for "${p.bucket}" bucket]\n${p.content}`).join('\n\n')}` : ''}

IMPORTANT: Use playbook context to:
- Choose appropriate sizing (e.g., if playbook says "10 posts/day = 30%", use M size for posting blocks)
- Select templates and patterns mentioned in playbooks
- Understand user's goals and priorities
- DO NOT create new outcomes directly from playbooks unless the brain dump explicitly requests action
- Playbooks are CONTEXT, not tasks`;
    }

    const systemPrompt = SYSTEM_PROMPT
      .replace('{{HISTORICAL_CONTEXT}}', historicalContext)
      .replace('{{PLAYBOOKS_CONTEXT}}', playbooksContext)
      .replace('{{BUCKETS}}', availableBuckets.join(', '))
      .replace('{{TODAY}}', todayDate)
      .replace('{{EXISTING}}', existingSchedule);

    console.log('Processing brain dump:', input.substring(0, 100) + '...');
    console.log('Active playbooks:', playbooks?.length || 0);
    console.log('Historical outcomes:', historicalOutcomes?.length || 0);

    console.log('AI request shape', {
      provider: aiProvider,
      model: aiModel,
      inputChars: String(input ?? '').length,
      systemPromptChars: systemPrompt.length,
      existingOutcomesCount: existingOutcomes?.length ?? 0,
      existingConstraintsCount: existingConstraints?.length ?? 0,
      historicalOutcomesCount: historicalOutcomes?.length ?? 0,
      playbooksCount: playbooks?.length ?? 0,
    });

    const { response, readContent } = await requestAiCompletion(aiProvider, aiModel, input, systemPrompt);

    if (!response.ok) {
      const providerError = await readProviderError(response);
      console.error('AI provider error', {
        status: response.status,
        message: providerError.message,
        bodyPreview: providerError.bodyPreview,
      });

      const publicError = publicAiError(response.status);
      return new Response(
        JSON.stringify({
          error: publicError.error,
          message: publicError.message,
          ...(devUserId ? { diagnostic: providerError.message } : {}),
        }),
        {
          status: publicError.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const content = await readContent();

    if (!content) {
      throw new Error('No content in AI response');
    }

    console.log('AI response:', content.substring(0, 200) + '...');

    // Parse JSON from response (handle markdown code blocks)
    let jsonStr = content;
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1];
    }

    const proposal = JSON.parse(jsonStr);

    // Normalize bucket names to match available buckets from user's bucket list
    const normalizeBucket = (bucket: string): string => {
      if (!bucket || !bucket.trim()) {
        // If no bucket specified and user has buckets, use first one; otherwise return as-is
        return availableBuckets && availableBuckets.length > 0 ? availableBuckets[0] : bucket;
      }

      const trimmed = bucket.trim();

      // If no available buckets provided, return as-is
      if (!availableBuckets || availableBuckets.length === 0) {
        return trimmed;
      }

      // Exact match (case-insensitive)
      const exactMatch = availableBuckets.find(
        (b: string) => b.toLowerCase() === trimmed.toLowerCase()
      );
      if (exactMatch) return exactMatch;

      // Fuzzy match: check if bucket name contains key words from available buckets
      const lower = trimmed.toLowerCase();
      for (const available of availableBuckets) {
        const availableLower = available.toLowerCase();
        // Check if the input contains key words from the available bucket
        const words = availableLower.split(/[\s\-_()]+/).filter((w: string) => w.length > 2);
        const matchedWords = words.filter((word: string) => lower.includes(word));
        // If at least 2 significant words match, use this bucket
        if (matchedWords.length >= 2) {
          return available;
        }
      }

      // No match found - return as provided (system will handle unmatched buckets downstream)
      return trimmed;
    };

    // Apply state-aware post-processing to outcomes with debug info
    interface OutcomeDebugInfo {
      candidateTitle: string;
      finalTitle: string;
      bucket: string;
      scheduledDate: string | null;
      similarityMatchesCount: number;
      executedMatchesCount: number;
      abandonedMatchesCount: number;
      executedRate: number;
      abandonedRate: number;
      flags: {
        suppressedDueToRecentAbandon: boolean;
        downscoped: boolean;
        operatorPattern: boolean;
      };
      shaping: {
        originalSize: string;
        finalSize: string;
        originalChecklistLen: number;
        finalChecklistLen: number;
      };
      topMatchedTitles: string[];
    }

    const debugOutcomes: OutcomeDebugInfo[] = [];
    let suppressedCount = 0;
    let downscopedCount = 0;

    const processedOutcomes = (proposal.outcomes || []).map((o: any) => {
      const normalizedBucket = normalizeBucket(String(o.bucket || 'Personal'));
      // Accept numeric sizes or legacy XS/S/M/L (mapped)
      let originalSize = 25; // Default to M/25
      if ([5, 10, 25, 50, '5', '10', '25', '50'].includes(o.size)) {
        originalSize = Number(o.size);
      } else if (['XS', 'S', 'M', 'L'].includes(o.size)) {
        originalSize = { XS: 5, S: 10, M: 25, L: 50 }[o.size as string] || 25;
      }
      const SIZE_TO_TEXT: Record<number, string> = { 5: 'XS', 10: 'S', 25: 'M', 50: 'L' };
      let size: string = SIZE_TO_TEXT[originalSize] || 'M';
      const originalChecklist = Array.isArray(o.checklist)
        ? o.checklist.slice(0, 9).map((i: any) => String(i).substring(0, 100))
        : [];
      let checklist = [...originalChecklist];

      const candidateTitle = String(o.title || '').substring(0, 200);
      const finalTitle = candidateTitle;
      const scheduledDate = String(o.date || todayDate);

      // Initialize debug info
      const debugInfo: OutcomeDebugInfo = {
        candidateTitle,
        finalTitle,
        bucket: normalizedBucket,
        scheduledDate,
        similarityMatchesCount: 0,
        executedMatchesCount: 0,
        abandonedMatchesCount: 0,
        executedRate: 0,
        abandonedRate: 0,
        flags: {
          suppressedDueToRecentAbandon: false,
          downscoped: false,
          operatorPattern: false,
        },
        shaping: {
          originalSize,
          finalSize: size,
          originalChecklistLen: originalChecklist.length,
          finalChecklistLen: checklist.length,
        },
        topMatchedTitles: [],
      };

      // Find similar historical outcomes and compute weights
      if (historicalOutcomes && historicalOutcomes.length > 0) {
        const matches = findSimilarOutcomes(candidateTitle, normalizedBucket, historicalOutcomes);
        const weights = computeStateAwareWeights(matches, todayDate);

        // Populate debug info
        debugInfo.similarityMatchesCount = matches.length;
        debugInfo.executedMatchesCount = matches.filter(m => m.isExecuted).length;
        debugInfo.abandonedMatchesCount = matches.filter(m => m.isAbandoned).length;
        debugInfo.executedRate = weights.executedRate;
        debugInfo.abandonedRate = weights.abandonedRate;
        debugInfo.flags.operatorPattern = weights.patternType === 'operator_pattern';
        debugInfo.topMatchedTitles = matches.slice(0, 3).map(m => m.outcome.title);

        // Apply downscoping if needed
        if (weights.shouldDownscope && !weights.shouldSuppress) {
          const downscoped = downscopeOutcome(size, checklist.length, weights);
          size = downscoped.newSize;
          if (checklist.length > downscoped.newChecklistCap) {
            checklist = checklist.slice(0, downscoped.newChecklistCap);
          }
          debugInfo.flags.downscoped = true;
          downscopedCount++;
        }

        // Update shaping in debug
        debugInfo.shaping.finalSize = size;
        debugInfo.shaping.finalChecklistLen = checklist.length;
        debugInfo.finalTitle = finalTitle;

        // Skip suppressed outcomes (will filter later)
        if (weights.shouldSuppress) {
          // Check if brain dump has urgency signals
          const lowerInput = input.toLowerCase();
          const hasUrgency = lowerInput.includes('must') ||
            lowerInput.includes('today') ||
            lowerInput.includes('urgent') ||
            lowerInput.includes('deadline');

          if (!hasUrgency) {
            debugInfo.flags.suppressedDueToRecentAbandon = true;
            debugInfo.scheduledDate = null;
            debugOutcomes.push(debugInfo);
            suppressedCount++;
            return null; // Will be filtered out
          }
        }
      }

      // Enforce execution steps for M and L outcomes
      if ((size === 'M' || size === 'L') && checklist.length < 3) {
        console.log(`Warning: ${size} outcome "${candidateTitle}" has fewer than 3 execution steps, adding defaults`);
        if (checklist.length === 0) {
          checklist = ['Execute first step', 'Review and refine', 'Finalize and deliver'];
        } else {
          while (checklist.length < 3) {
            checklist.push(`Execute step ${checklist.length + 1}`);
          }
        }
        debugInfo.shaping.finalChecklistLen = checklist.length;
      }

      debugOutcomes.push(debugInfo);

      return {
        title: finalTitle,
        date: scheduledDate,
        bucket: normalizedBucket,
        size,
        notes: o.notes ? String(o.notes).substring(0, 500) : undefined,
        checklist: checklist.length > 0 ? checklist : undefined,
      };
    }).filter(Boolean); // Remove null (suppressed) outcomes

    // Validate and sanitize the proposal
    const sanitized = {
      proposal_meta: {
        prompt_version: 'vNext_1.0',
        provider: aiProvider,
        model: aiModel,
        created_at: new Date().toISOString()
      },
      outcomes: processedOutcomes.map((o: any) => ({
        ...o,
        // Pass specific vNext fields if available in raw proposal
        effort_score: proposal.outcomes?.find((po: any) => po.title === o.title)?.effort_score,
        type: proposal.outcomes?.find((po: any) => po.title === o.title)?.type,
        dependency_hints: proposal.outcomes?.find((po: any) => po.title === o.title)?.dependency_hints,
      })),
      constraints: (proposal.constraints || []).map((c: any) => {
        const recurrenceType = c.recurrence_type === 'weekly' ? 'weekly' : null;
        const recurrenceWeekdays = Array.isArray(c.recurrence_weekdays)
          ? c.recurrence_weekdays.filter((d: any) => typeof d === 'number' && d >= 0 && d <= 6)
          : null;

        return {
          title: String(c.title || '').substring(0, 200),
          start_date: String(c.start_date || todayDate),
          end_date: c.end_date ? String(c.end_date) : undefined,
          capacity_percent: Math.min(100, Math.max(0, parseInt(c.capacity_percent) || 0)),
          recurrence_type: recurrenceType,
          recurrence_weekdays: recurrenceWeekdays && recurrenceWeekdays.length > 0 ? recurrenceWeekdays : null,
        };
      }),
      debug: {
        raw_proposal_count: proposal.outcomes?.length || 0,
        processed_count: processedOutcomes.length,
        suppressed_count: suppressedCount,
        downscoped_count: downscopedCount,
        debug_outcomes: debugOutcomes,
        warnings: []
      },
    };

    console.log('Returning proposal with', sanitized.outcomes.length, 'outcomes,', sanitized.constraints.length, 'constraints,', suppressedCount, 'suppressed,', downscopedCount, 'downscoped');

    return new Response(JSON.stringify(sanitized), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Brain dump processing error:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Failed to process brain dump',
        outcomes: [],
        constraints: [],
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
