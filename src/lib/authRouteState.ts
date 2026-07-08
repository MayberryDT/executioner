export type AuthRouteDecision = 'checking' | 'redirectHome' | 'showAuth';

export type AuthRouteStateInput = {
  isLoading: boolean;
  isAuthenticated: boolean;
  isCheckingAccess: boolean;
  hasAccess: boolean;
};

export function getAuthRouteDecision(input: AuthRouteStateInput): AuthRouteDecision {
  if (input.isLoading || (input.isAuthenticated && input.isCheckingAccess)) {
    return 'checking';
  }

  if (input.isAuthenticated && input.hasAccess) {
    return 'redirectHome';
  }

  return 'showAuth';
}

export type AutoCheckoutInput = {
  checkoutParam: string | null;
  isAuthenticated: boolean;
  hasAccess: boolean;
  isCheckingAccess: boolean;
  attemptedAutoCheckout: boolean;
};

export function shouldStartAutoCheckout(input: AutoCheckoutInput): boolean {
  return (
    input.checkoutParam === 'start' &&
    input.isAuthenticated &&
    !input.hasAccess &&
    !input.isCheckingAccess &&
    !input.attemptedAutoCheckout
  );
}
