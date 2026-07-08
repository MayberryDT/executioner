import { strict as assert } from 'node:assert';
import { normalizeAccountAccessResponse } from '../src/lib/accountAccessResponse';

assert.deepEqual(
  normalizeAccountAccessResponse({
    active: true,
    reason: null,
    subscriptionType: 'monthly',
    subscriptionStatus: 'active',
    subscriptionExpiresAt: '2026-08-01T00:00:00.000Z',
  }),
  {
    active: true,
    reason: null,
    subscriptionType: 'monthly',
    subscriptionStatus: 'active',
    subscriptionExpiresAt: '2026-08-01T00:00:00.000Z',
  },
);

assert.deepEqual(
  normalizeAccountAccessResponse({ active: false, reason: 'No active subscription found.' }),
  {
    active: false,
    reason: 'No active subscription found.',
    subscriptionType: null,
    subscriptionStatus: null,
    subscriptionExpiresAt: null,
  },
);

assert.deepEqual(
  normalizeAccountAccessResponse(null),
  {
    active: false,
    reason: null,
    subscriptionType: null,
    subscriptionStatus: null,
    subscriptionExpiresAt: null,
  },
);

console.log('account access response tests passed');
