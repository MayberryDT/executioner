import { EngineInput, EngineOutput, EngineDebug } from './types';
import { createInitialDebug } from './debug';
import { preprocessInput } from './preprocess';
import { adaptProposal, BackendResponse } from './adapters/proposalAdapter';
import { decomposePass } from './decompose';
import { getBrainDumpFunctionErrorMessage } from './functionError';
import { packPass } from './pack';

export async function runBrainDumpEngineVNext(
    supabase: any,
    input: EngineInput
): Promise<EngineOutput> {
    const debug = createInitialDebug();

    // 1. Preprocess (Pass 0)
    const preprocessResult = preprocessInput(input);
    debug.pass_0_stats = {
        emotionalScore: preprocessResult.emotionalScore,
        warnings: preprocessResult.warnings
    };

    // 2. Fetch Proposal (Backend)
    // We call the edge function with the VNext contract
    // Note: We send the ORIGINAL input text, not preprocessed, 
    // because the LLM might need the raw nuance? Or use preprocessed?
    // Spec says Preprocess normalizes text.
    // We'll use the raw text for the LLM to be safe, but maybe normalized is better?
    // Let's use input.brain_dump_text but maybe stripped of weird chars?
    // preprocessResult.normalizedText is safer.

    // Construct payload for Edge Function
    const payload = {
        input: preprocessResult.normalizedText,
        existingOutcomes: input.existing_schedule,
        existingConstraints: input.constraints.map(c => ({
            start_date: c.date,
            end_date: c.date,
            capacity_percent: c.capacity_percent,
        })),
        historicalOutcomes: input.history.outcomes,
        availableBuckets: input.buckets.map(b => b.name),
        todayDate: input.today,
        playbooks: input.playbooks
    };

    let backendResponse: BackendResponse;
    try {
        const { data, error } = await supabase.functions.invoke('process-brain-dump', {
            body: payload
        });
        if (error) throw error;
        backendResponse = data;
        if (backendResponse.debug) {
            debug.backend_debug = backendResponse.debug;
        }
    } catch (err: unknown) {
        console.error('Engine VNext Backend Fail:', err);
        const message = await getBrainDumpFunctionErrorMessage(err);
        throw new Error(message);
    }

    // 3. Adapt (Adapter)
    const rawOutcomes = adaptProposal(backendResponse, debug);

    // 4. Decompose (Pass 1)
    const drafts = decomposePass(input, rawOutcomes, debug);
    debug.pass_1_stats = {
        draftCount: drafts.length
    };

    // 5. Pack (Pass 2)
    const packResult = packPass(input, drafts, debug);
    debug.pass_2_stats = {
        scheduled: packResult.scheduled.length,
        unscheduled: packResult.unscheduled.length,
        days: packResult.days.length
    };

    // 6. Constraints
    const draftConstraints = (backendResponse.constraints || []).map((c: any) => ({
        id: 'draft_c_' + Math.random().toString(36).substr(2, 9),
        title: c.title,
        start_date: c.start_date,
        end_date: c.end_date,
        capacity_percent: c.capacity_percent,
        recurrence_type: c.recurrence_type,
        recurrence_weekdays: c.recurrence_weekdays,
        status: 'accepted' as const
    }));

    return {
        draft_outcomes: drafts,
        draft_constraints: draftConstraints,
        scheduled_preview: packResult,
        debug
    };
}
