import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Outcome, OutcomeSize, OutcomeStatus, DependencyMode } from '@/types';
import { normalizeDedupeKey } from '@/lib/outcomeRules';

// Map frontend status to database status
const statusToDb = (status: OutcomeStatus): string => {
  switch (status) {
    case 'executed': return 'done';
    case 'abandoned': return 'killed';
    default: return status;
  }
};

// Map database status to frontend status
const statusFromDb = (status: string): OutcomeStatus => {
  switch (status) {
    case 'done': return 'executed';
    case 'killed': return 'abandoned';
    default: return status as OutcomeStatus;
  }
};

const sortChecklistItems = (items: any[] | null | undefined) => {
  if (!items) return items;
  // Keep a stable checklist order (created_at + id) to avoid UI jumps on status updates.
  return [...items].sort((a, b) => {
    const createdDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (createdDiff !== 0) return createdDiff;
    return String(a.id).localeCompare(String(b.id));
  });
};

const normalizeDependencyMode = (mode?: string | null): DependencyMode => {
  if (mode === 'same_or_after' || mode === 'sameOrAfter') return 'sameOrAfter';
  return 'after';
};

const toDbDependencyMode = (mode?: DependencyMode | string | null): string | undefined => {
  if (!mode) return undefined;
  return mode === 'sameOrAfter' ? 'same_or_after' : 'after';
};

// Transform outcome from DB format
const transformOutcome = (outcome: any): Outcome => ({
  ...outcome,
  status: statusFromDb(outcome.status),
  checklist_items: sortChecklistItems(outcome.checklist_items)?.map((item: any) => ({
    ...item,
    status: item.status === 'done' ? 'executed' : item.status === 'killed' ? 'abandoned' : item.status,
  })),
  // Ensure daily/dependency fields have defaults
  is_daily: outcome.is_daily ?? false,
  dedupe_key: outcome.dedupe_key ?? null,
  dependency_ids: outcome.dependency_ids ?? [],
  dependency_mode: normalizeDependencyMode(outcome.dependency_mode),
  recurrence_weekdays: outcome.recurrence_weekdays ?? null,
});

export function useOutcomes(dateRange?: { start: string; end: string }) {
  return useQuery({
    queryKey: ['outcomes', dateRange],
    queryFn: async () => {
      let query = supabase
        .from('outcomes')
        .select('*, checklist_items(*)')
        .order('date', { ascending: true });

      if (dateRange) {
        query = query.gte('date', dateRange.start).lte('date', dateRange.end);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(transformOutcome) as Outcome[];
    },
  });
}

export function useOutcome(id: string) {
  return useQuery({
    queryKey: ['outcome', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('outcomes')
        .select('*, checklist_items(*)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return transformOutcome(data) as Outcome;
    },
    enabled: !!id,
  });
}

export function useCreateOutcome() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (outcome: {
      title: string;
      date: string;
      bucket: string;
      size: OutcomeSize;
      notes?: string;
    }) => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('outcomes')
        .insert({ ...outcome, user_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outcomes'] });
    },
  });
}

export function useUpdateOutcome() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, ...updates }: Partial<Outcome> & { id: string }) => {
      const dbUpdates: any = { ...updates };
      if (status) {
        dbUpdates.status = statusToDb(status);
      }
      if (dbUpdates.is_daily && (!dbUpdates.dedupe_key || dbUpdates.dedupe_key.trim() === '')) {
        const titleForKey = dbUpdates.title;
        if (titleForKey) {
          dbUpdates.dedupe_key = normalizeDedupeKey(titleForKey);
        }
      }
      if (dbUpdates.dependency_mode) {
        dbUpdates.dependency_mode = toDbDependencyMode(dbUpdates.dependency_mode);
      }
      const { data, error } = await supabase
        .from('outcomes')
        .update(dbUpdates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['outcomes'] });
      queryClient.invalidateQueries({ queryKey: ['outcome', variables.id] });
    },
  });
}

export function useAbandonedOutcomes() {
  return useQuery({
    queryKey: ['outcomes', 'abandoned'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('outcomes')
        .select('*, checklist_items(*)')
        .eq('status', 'killed') // DB still uses 'killed'
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(transformOutcome) as Outcome[];
    },
  });
}

export function useExecutedOutcomes() {
  return useQuery({
    queryKey: ['outcomes', 'executed'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('outcomes')
        .select('*, checklist_items(*)')
        .eq('status', 'done') // DB uses 'done' for executed
        .order('executed_at', { ascending: false, nullsFirst: false });
      if (error) throw error;
      return (data || []).map(transformOutcome) as Outcome[];
    },
  });
}

// Legacy alias
export const useKilledOutcomes = useAbandonedOutcomes;
