import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { normalizeAccountAccessResponse, type AccountAccessSummary } from '@/lib/accountAccessResponse';

type AccessState = AccountAccessSummary & {
  isCheckingAccess: boolean;
  hasAccess: boolean;
  refreshAccess: () => Promise<void>;
};

type UseAccountAccessOptions = {
  isAuthenticated: boolean;
  session: Session | null;
  enabled?: boolean;
};

export function useAccountAccess({
  isAuthenticated,
  session,
  enabled = true,
}: UseAccountAccessOptions): AccessState {
  const shouldCheck = enabled && isAuthenticated && Boolean(session?.user?.id);

  const query = useQuery({
    queryKey: ['account-access', session?.user?.id],
    enabled: shouldCheck,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('check-access');
      if (error) {
        throw error;
      }
      return normalizeAccountAccessResponse(data);
    },
  });

  const refreshAccess = useCallback(async () => {
    if (!shouldCheck) {
      return;
    }
    await query.refetch();
  }, [query, shouldCheck]);

  const summary = query.data ?? {
    active: false,
    reason: shouldCheck ? null : 'Not signed in.',
    subscriptionType: null,
    subscriptionStatus: null,
    subscriptionExpiresAt: null,
  };

  const reason = query.isError ? 'Unable to check account access.' : summary.reason;

  return {
    ...summary,
    reason,
    isCheckingAccess: shouldCheck && query.isLoading,
    hasAccess: !query.isError && summary.active,
    refreshAccess,
  };
}
