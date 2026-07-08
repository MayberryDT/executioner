import { strict as assert } from 'node:assert';
import { getBrainDumpFunctionErrorMessage } from '../src/engine/braindump_vnext/functionError';

assert.equal(
    await getBrainDumpFunctionErrorMessage({
        context: new Response(JSON.stringify({ error: 'Rate limit exceeded. Please try again in a moment.' }), { status: 429 }),
    }),
    'Rate limit exceeded. Please try again in a moment.',
);

assert.equal(
    await getBrainDumpFunctionErrorMessage({
        context: new Response(JSON.stringify({ error: 'GEMINI_API_KEY is not configured' }), { status: 500 }),
    }),
    'The dump processor failed on the server. Retry once, then report the issue if it continues.',
);

assert.equal(
    await getBrainDumpFunctionErrorMessage({
        context: new Response(JSON.stringify({
            error: 'ai_bad_request',
            message: 'The dump processor could not complete the AI request. Please retry after the service is updated.',
        }), { status: 502 }),
    }),
    'The dump processor could not complete the AI request. Please retry after the service is updated.',
);

assert.equal(
    await getBrainDumpFunctionErrorMessage({
        context: new Response(JSON.stringify({ error: 'ai_bad_request' }), { status: 502 }),
    }),
    'The dump processor failed on the server. Retry once, then report the issue if it continues.',
);

assert.equal(
    await getBrainDumpFunctionErrorMessage({
        context: new Response('', { status: 401 }),
    }),
    'Your session expired. Sign in again and retry the dump.',
);

assert.equal(
    await getBrainDumpFunctionErrorMessage(new Error('Network request failed')),
    'Network request failed',
);

console.log('brain dump function error tests passed');
