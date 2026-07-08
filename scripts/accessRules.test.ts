import { strict as assert } from 'node:assert';
import { isAccountAccessActive } from '../supabase/functions/_shared/access';

const now = new Date('2026-07-01T12:00:00.000Z');

assert.equal(
  isAccountAccessActive({ subscription_type: 'lifetime', subscription_status: 'expired', subscription_expires_at: null }, now).active,
  true,
  'lifetime access stays active regardless of Stripe status',
);

assert.deepEqual(
  isAccountAccessActive({ subscription_type: 'monthly', subscription_status: 'active', subscription_expires_at: '2026-07-15T00:00:00.000Z' }, now),
  { active: true },
  'active monthly access is allowed',
);

assert.deepEqual(
  isAccountAccessActive({ subscription_type: 'monthly', subscription_status: 'canceled', subscription_expires_at: '2026-07-02T00:00:00.000Z' }, now),
  { active: true },
  'canceled monthly access remains allowed inside the paid period plus grace period',
);

assert.deepEqual(
  isAccountAccessActive({ subscription_type: 'monthly', subscription_status: 'canceled', subscription_expires_at: '2026-06-20T00:00:00.000Z' }, now),
  { active: false, reason: 'Your subscription has expired. Please renew to continue.' },
  'canceled monthly access expires after paid period plus grace period',
);

assert.deepEqual(
  isAccountAccessActive({ subscription_type: 'monthly', subscription_status: 'expired', subscription_expires_at: null }, now),
  { active: false, reason: 'Your subscription has expired. Please renew to continue.' },
  'expired monthly access is blocked',
);

assert.deepEqual(
  isAccountAccessActive(null, now),
  { active: false, reason: 'No active subscription found.' },
  'missing access row is blocked',
);

console.log('access rules tests passed');
