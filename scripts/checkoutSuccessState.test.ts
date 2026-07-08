import { strict as assert } from 'node:assert';
import {
  getCheckoutSuccessContent,
  isLikelyStripeCheckoutSessionId,
} from '../src/lib/checkoutSuccessState';

assert.equal(isLikelyStripeCheckoutSessionId('cs_test_abc123'), true);
assert.equal(isLikelyStripeCheckoutSessionId('cs_live_abc123'), true);
assert.equal(isLikelyStripeCheckoutSessionId('check'), false);
assert.equal(isLikelyStripeCheckoutSessionId(null), false);

assert.deepEqual(getCheckoutSuccessContent('checking', 'cs_test_abc123'), {
  heading: 'Payment received',
  body: 'Activating your account...',
  showSuccessIcon: false,
});

assert.deepEqual(getCheckoutSuccessContent('active', 'cs_test_abc123'), {
  heading: 'Payment received',
  body: 'Your account is active. Opening Executioner...',
  showSuccessIcon: true,
});

assert.deepEqual(getCheckoutSuccessContent('checking', 'check'), {
  heading: 'Checking account access',
  body: 'Checking your account status...',
  showSuccessIcon: false,
});

assert.deepEqual(getCheckoutSuccessContent('active', 'check'), {
  heading: 'Account active',
  body: 'Opening Executioner...',
  showSuccessIcon: true,
});

assert.deepEqual(getCheckoutSuccessContent('delayed', 'cs_test_abc123'), {
  heading: 'Payment received',
  body: 'Stripe is still confirming your subscription. Try opening the app again in a minute.',
  showSuccessIcon: false,
});

assert.deepEqual(getCheckoutSuccessContent('delayed', null), {
  heading: 'Account access pending',
  body: 'Your account access is still being confirmed. Try opening the app again in a minute.',
  showSuccessIcon: false,
});

assert.deepEqual(getCheckoutSuccessContent('delayed', 'check'), {
  heading: 'Account access pending',
  body: 'Your account access is still being confirmed. Try opening the app again in a minute.',
  showSuccessIcon: false,
});

console.log('checkout success state tests passed');
