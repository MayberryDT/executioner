import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfDay } from 'date-fns';

/**
 * Sweep for outcomes scheduled before today that are still active.
 * Mark them as abandoned with reason "Missed".
 * Runs once on mount and at midnight boundary.
 */
export function useMissedOutcomesSweep() {
  const queryClient = useQueryClient();
  const lastSweepDate = useRef<string | null>(null);

  const sweepMutation = useMutation({
    mutationFn: async () => {
      const today = format(startOfDay(new Date()), 'yyyy-MM-dd');
      
      // Find active outcomes with date before today
      const { data: missedOutcomes, error: fetchError } = await supabase
        .from('outcomes')
        .select('id, title, date')
        .eq('status', 'active')
        .lt('date', today);

      if (fetchError) {
        console.error('Failed to fetch missed outcomes:', fetchError);
        throw fetchError;
      }

      if (!missedOutcomes || missedOutcomes.length === 0) {
        return { count: 0 };
      }

      console.log(`Found ${missedOutcomes.length} missed outcome(s) to auto-abandon`);

      // Update all missed outcomes to abandoned
      const { error: updateError } = await supabase
        .from('outcomes')
        .update({
          status: 'killed',
          kill_reason: 'Missed',
        })
        .in('id', missedOutcomes.map(o => o.id));

      if (updateError) {
        console.error('Failed to auto-abandon missed outcomes:', updateError);
        throw updateError;
      }

      return { count: missedOutcomes.length };
    },
    onSuccess: (result) => {
      if (result.count > 0) {
        // Invalidate outcomes queries to reflect changes
        queryClient.invalidateQueries({ queryKey: ['outcomes'] });
        queryClient.invalidateQueries({ queryKey: ['historical-outcomes'] });
      }
    },
  });

  useEffect(() => {
    const runSweep = () => {
      const today = format(startOfDay(new Date()), 'yyyy-MM-dd');
      
      // Only run if we haven't swept today
      if (lastSweepDate.current !== today) {
        lastSweepDate.current = today;
        sweepMutation.mutate();
      }
    };

    // Run immediately on mount
    runSweep();

    // Check every minute for day boundary crossing
    const interval = setInterval(() => {
      runSweep();
    }, 60000); // 1 minute

    return () => clearInterval(interval);
  }, []);

  return sweepMutation;
}
