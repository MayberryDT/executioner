#!/usr/bin/env node

import 'dotenv/config';

function env(name, aliases = []) {
  for (const key of [name, ...aliases]) {
    const value = process.env[key];
    if (value && value.trim()) return value.trim();
  }
  return null;
}

const supabaseUrl = env('SUPABASE_URL', ['VITE_SUPABASE_URL']);
const publishableKey = env('SUPABASE_ANON_KEY', ['VITE_SUPABASE_PUBLISHABLE_KEY']);

if (!supabaseUrl) throw new Error('SUPABASE_URL or VITE_SUPABASE_URL is required');
if (!publishableKey) throw new Error('SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY is required');

async function postFunction(name, options = {}) {
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      'content-type': 'application/json',
      ...options.headers,
    },
    body: JSON.stringify(options.body ?? {}),
  });
  const text = await response.text();
  return { status: response.status, body: text.slice(0, 500) };
}

const checkout = await postFunction('create-checkout-session');
if (checkout.status !== 401) {
  throw new Error(`Expected unauthenticated checkout to return 401, got ${checkout.status}: ${checkout.body}`);
}

const access = await postFunction('check-access');
if (access.status !== 401) {
  throw new Error(`Expected unauthenticated check-access to return 401, got ${access.status}: ${access.body}`);
}

const devProvision = await postFunction('dev-provision');
if (![401, 404, 410].includes(devProvision.status)) {
  throw new Error(`Expected dev-provision to be unavailable or auth-protected, got ${devProvision.status}: ${devProvision.body}`);
}

console.log('funnel endpoint smoke passed');
