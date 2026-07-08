import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { HistoricalOutcome } from '@/lib/similarity';
import { OutcomeSize } from '@/types';

/**
 * Fetch historical outcomes (executed and abandoned) for similarity analysis.
 * Returns the most recent N outcomes.
 */
export function useHistoricalOutcomes(limit: number = 300) {
  return useQuery({
    queryKey: ['historical-outcomes', limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('outcomes')
        .select('id, title, bucket, status, size, created_at, executed_at, checklist_items(id)')
        .in('status', ['done', 'killed'])
        .order('created_at', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      
      // Transform to HistoricalOutcome format
      return (data || []).map((o): HistoricalOutcome => ({
        id: o.id,
        title: o.title,
        bucket: o.bucket,
        status: o.status === 'done' ? 'executed' : 'abandoned',
        size: o.size as OutcomeSize,
        checklistLength: o.checklist_items?.length || 0,
        createdAt: o.created_at,
        executedAt: o.executed_at,
      }));
    },
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
  });
}
