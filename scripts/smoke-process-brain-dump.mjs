#!/usr/bin/env node

import 'dotenv/config';

function readArg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : null;
}

function env(name, aliases = []) {
  for (const key of [name, ...aliases]) {
    const value = process.env[key];
    if (value && value.trim()) return value.trim();
  }
  return null;
}

const supabaseUrl = env('SUPABASE_URL', ['VITE_SUPABASE_URL']);
const supabaseAnonKey = env('SUPABASE_ANON_KEY', ['VITE_SUPABASE_PUBLISHABLE_KEY']);
const devUserId = readArg('dev-user-id') || env('SUPABASE_TEST_DEV_USER_ID');
let accessToken = readArg('access-token') || env('SUPABASE_TEST_ACCESS_TOKEN');

if (!supabaseUrl) throw new Error('SUPABASE_URL or VITE_SUPABASE_URL is required');
if (!supabaseAnonKey) throw new Error('SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY is required');

async function getDevAccessToken() {
  if (!devUserId) return null;

  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/dev-login`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'x-dev-user-id': devUserId,
      'content-type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`dev-login returned ${response.status}: ${body.slice(0, 240)}`);
  }

  const body = await response.json();
  return body?.session?.access_token ?? null;
}

if (!accessToken) {
  accessToken = await getDevAccessToken();
}

if (!accessToken) {
  throw new Error('SUPABASE_TEST_ACCESS_TOKEN is required unless --dev-user-id or SUPABASE_TEST_DEV_USER_ID is provided');
}

const today = new Date().toISOString().slice(0, 10);
const payload = {
  input: 'Create a tiny outcome to verify the dump flow.',
  existingOutcomes: [],
  existingConstraints: [],
  historicalOutcomes: [],
  availableBuckets: ['Work'],
  todayDate: today,
  playbooks: [],
};

const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/process-brain-dump`, {
  method: 'POST',
  headers: {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    ...(devUserId ? { 'x-dev-user-id': devUserId } : {}),
  },
  body: JSON.stringify(payload),
});

const bodyText = await response.text();
let body;
try {
  body = JSON.parse(bodyText);
} catch {
  body = { raw: bodyText.slice(0, 1000) };
}

if (!response.ok) {
  console.error(JSON.stringify(body, null, 2));
  throw new Error(`process-brain-dump returned ${response.status}`);
}

if (!Array.isArray(body.outcomes)) {
  console.error(JSON.stringify(body, null, 2));
  throw new Error('process-brain-dump did not return an outcomes array');
}

console.log(`process-brain-dump smoke passed: ${body.outcomes.length} outcomes`);
