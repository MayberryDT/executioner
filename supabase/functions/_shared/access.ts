export type AccountAccessRecord = {
  subscription_type: string | null;
  subscription_status: string | null;
  subscription_expires_at: string | null;
};

export type AccessDecision = {
  active: boolean;
  reason?: string;
};

const GRACE_PERIOD_MS = 3 * 24 * 60 * 60 * 1000;

export function isAccountAccessActive(
  record: AccountAccessRecord | null,
  now = new Date(),
): AccessDecision {
  if (!record) {
    return { active: false, reason: 'No active subscription found.' };
  }

  if (record.subscription_type === 'lifetime' || !record.subscription_type) {
    return { active: true };
  }

  if (record.subscription_status === 'expired') {
    return { active: false, reason: 'Your subscription has expired. Please renew to continue.' };
  }

  if (
    record.subscription_status === 'active' ||
    record.subscription_status === 'canceled' ||
    record.subscription_status === 'past_due'
  ) {
    if (record.subscription_expires_at) {
      const expiresAt = new Date(record.subscription_expires_at);
      const gracePeriodEnd = new Date(expiresAt.getTime() + GRACE_PERIOD_MS);

      if (now > gracePeriodEnd) {
        return { active: false, reason: 'Your subscription has expired. Please renew to continue.' };
      }
    }

    return { active: true };
  }

  return { active: false, reason: 'Subscription is not active.' };
}
