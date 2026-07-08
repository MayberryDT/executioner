import { config } from 'dotenv';
import path from 'path';

// Load env vars
config({ path: path.resolve(process.cwd(), '.env') });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

async function listModels() {
    if (!GEMINI_API_KEY) {
        console.error('Missing GEMINI_API_KEY. Add it to your local .env file before running this script.');
        process.exit(1);
    }

    console.log('Querying Google Generative AI for available models...');
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`);

        if (!response.ok) {
            throw new Error(`Failed to list models: ${response.status} ${response.statusText} - ${await response.text()}`);
        }

        const data = await response.json();
        console.log('\n--- Available Models ---');
        if (data.models) {
            data.models.forEach((model: any) => {
                console.log(`- ${model.name}`);
                console.log(`  Display Name: ${model.displayName}`);
                console.log(`  Description: ${model.description}`);
                console.log(`  Input Token Limit: ${model.inputTokenLimit}`);
                console.log(`  Output Token Limit: ${model.outputTokenLimit}`);
                console.log('-------------------------');
            });

            // Check for specific request
            const sought = 'gemini-2.5-pro';
            const found = data.models.find((m: any) => m.name.includes(sought));
            if (found) {
                console.log(`\nSUCCESS: Found ${sought}!`);
                console.log(`Full Name: ${found.name}`);
            } else {
                console.log(`\nWARNING: Could not find exact match for '${sought}'.`);
                console.log('Please check the exact model string from your provider dashboard.');
            }
        } else {
            console.log('No models returned.');
        }

    } catch (error) {
        console.error('Error:', error);
    }
}

listModels();
