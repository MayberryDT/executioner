export type AccountAccessSummary = {
  active: boolean;
  reason: string | null;
  subscriptionType: string | null;
  subscriptionStatus: string | null;
  subscriptionExpiresAt: string | null;
};

export function normalizeAccountAccessResponse(data: unknown): AccountAccessSummary {
  const record = data && typeof data === 'object' ? data as Record<string, unknown> : {};

  return {
    active: Boolean(record.active),
    reason: typeof record.reason === 'string' ? record.reason : null,
    subscriptionType: typeof record.subscriptionType === 'string' ? record.subscriptionType : null,
    subscriptionStatus: typeof record.subscriptionStatus === 'string' ? record.subscriptionStatus : null,
    subscriptionExpiresAt: typeof record.subscriptionExpiresAt === 'string' ? record.subscriptionExpiresAt : null,
  };
}
