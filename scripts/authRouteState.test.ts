import { strict as assert } from 'node:assert';
import { getAuthRouteDecision, shouldStartAutoCheckout } from '../src/lib/authRouteState';

assert.equal(
  getAuthRouteDecision({ isLoading: true, isAuthenticated: false, isCheckingAccess: false, hasAccess: false }),
  'checking',
);

assert.equal(
  getAuthRouteDecision({ isLoading: false, isAuthenticated: true, isCheckingAccess: true, hasAccess: false }),
  'checking',
);

assert.equal(
  getAuthRouteDecision({ isLoading: false, isAuthenticated: true, isCheckingAccess: false, hasAccess: true }),
  'redirectHome',
);

assert.equal(
  getAuthRouteDecision({ isLoading: false, isAuthenticated: true, isCheckingAccess: false, hasAccess: false }),
  'showAuth',
);

assert.equal(
  getAuthRouteDecision({ isLoading: false, isAuthenticated: false, isCheckingAccess: false, hasAccess: false }),
  'showAuth',
);

assert.equal(
  shouldStartAutoCheckout({
    checkoutParam: 'start',
    isAuthenticated: true,
    hasAccess: false,
    isCheckingAccess: false,
    attemptedAutoCheckout: false,
  }),
  true,
);

assert.equal(
  shouldStartAutoCheckout({
    checkoutParam: 'start',
    isAuthenticated: true,
    hasAccess: true,
    isCheckingAccess: false,
    attemptedAutoCheckout: false,
  }),
  false,
);

console.log('auth route state tests passed');
