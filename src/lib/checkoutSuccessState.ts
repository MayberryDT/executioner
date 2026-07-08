export type CheckoutSuccessStatus = 'checking' | 'active' | 'delayed';

export interface CheckoutSuccessContent {
  heading: string;
  body: string;
  showSuccessIcon: boolean;
}

export function isLikelyStripeCheckoutSessionId(sessionId: string | null): boolean {
  return /^cs_(test|live)_[A-Za-z0-9]/.test(sessionId ?? '');
}

export function getCheckoutSuccessContent(
  status: CheckoutSuccessStatus,
  sessionId: string | null,
): CheckoutSuccessContent {
  const fromStripeCheckout = isLikelyStripeCheckoutSessionId(sessionId);

  if (status === 'active') {
    return {
      heading: fromStripeCheckout ? 'Payment received' : 'Account active',
      body: fromStripeCheckout ? 'Your account is active. Opening Executioner...' : 'Opening Executioner...',
      showSuccessIcon: true,
    };
  }

  if (status === 'delayed') {
    return {
      heading: fromStripeCheckout ? 'Payment received' : 'Account access pending',
      body: fromStripeCheckout
        ? 'Stripe is still confirming your subscription. Try opening the app again in a minute.'
        : 'Your account access is still being confirmed. Try opening the app again in a minute.',
      showSuccessIcon: false,
    };
  }

  return {
    heading: fromStripeCheckout ? 'Payment received' : 'Checking account access',
    body: fromStripeCheckout ? 'Activating your account...' : 'Checking your account status...',
    showSuccessIcon: false,
  };
}
