import { strict as assert } from 'node:assert';
import { getAuthCallbackUrl, getOAuthNextUrl } from '../src/lib/authRedirects';

assert.equal(
  getAuthCallbackUrl('https://executionr.app', '/auth?checkout=start'),
  'https://executionr.app/auth/callback?next=%2Fauth%3Fcheckout%3Dstart',
);

assert.equal(
  getAuthCallbackUrl('https://executionr.app/', '/'),
  'https://executionr.app/auth/callback?next=%2F',
);

assert.equal(
  getOAuthNextUrl('?next=%2Fauth%3Fcheckout%3Dstart'),
  '/auth?checkout=start',
);

assert.equal(
  getOAuthNextUrl('?next=https%3A%2F%2Fevil.example'),
  '/auth',
);

assert.equal(
  getOAuthNextUrl(''),
  '/auth',
);

console.log('auth redirect tests passed');
