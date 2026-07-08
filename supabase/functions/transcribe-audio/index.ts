import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const ALLOWED_AUDIO_TYPES = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/wav',
    'audio/ogg',
]);

function jsonResponse(body: Record<string, unknown>, status: number): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}

// Helper to avoid stack overflow when converting large Uint8Array to string
function uint8ArrayToString(u8: Uint8Array): string {
    const CHUNK_SIZE = 0x8000; // 32768
    const chunks: string[] = [];
    for (let i = 0; i < u8.length; i += CHUNK_SIZE) {
        chunks.push(String.fromCharCode.apply(null, Array.from(u8.subarray(i, i + CHUNK_SIZE))));
    }
    return chunks.join("");
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
        if (!GEMINI_API_KEY) {
            return jsonResponse({ error: 'Transcription is not configured' }, 503);
        }

        // Get the audio data from the request
        const contentType = req.headers.get('content-type') || '';

        let audioData: Uint8Array;
        let mimeType = 'audio/webm'; // Default

        if (contentType.includes('multipart/form-data')) {
            const formData = await req.formData();
            const file = formData.get('file');

            if (!file || !(file instanceof File)) {
                return jsonResponse({ error: 'No audio received' }, 400);
            }

            audioData = new Uint8Array(await file.arrayBuffer());
            mimeType = file.type || mimeType;
        } else {
            const buffer = await req.arrayBuffer();
            audioData = new Uint8Array(buffer);
            if (contentType) mimeType = contentType;
        }

        console.log(`Received audio data: ${audioData.length} bytes, type: ${mimeType}`);

        // Sanitize mime type (Gemini prefers generic types)
        if (mimeType.includes(';')) {
            mimeType = mimeType.split(';')[0];
        }

        if (audioData.length === 0) {
            return jsonResponse({ error: 'No audio received' }, 400);
        }

        if (audioData.length > MAX_AUDIO_BYTES) {
            return jsonResponse({ error: 'Audio file is too large' }, 413);
        }

        if (!ALLOWED_AUDIO_TYPES.has(mimeType)) {
            return jsonResponse({ error: 'Unsupported audio type' }, 415);
        }

        // Convert to base64 safely (chunked)
        const base64Audio = btoa(uint8ArrayToString(audioData));

        // Call Gemini API
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        inlineData: {
                            mimeType: mimeType,
                            data: base64Audio
                        }
                    }]
                }],
                systemInstruction: {
                    parts: [{ text: "You are a transcriber. Transcribe the user's audio exactly as spoken. Do not add any commentary, do not correct grammar unless it's an obvious stutter, and do not try to answer the user. Just return the text." }]
                }
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Gemini API error:', response.status, errorText);
            throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!text) {
            throw new Error('No transcription generated');
        }

        return new Response(JSON.stringify({ text }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });

    } catch (error) {
        console.error('Transcription error:', error);
        return jsonResponse({ error: 'Transcription failed' }, 500);
    }
});
