import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// Map frontend status to database status
const statusToDb = (status: string): string => {
  switch (status) {
    case 'executed': return 'done';
    case 'abandoned': return 'killed';
    default: return status;
  }
};

export function useCreateChecklistItem() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ outcome_id, title, status }: { outcome_id: string; title: string; status?: string }) => {
      const { data, error } = await supabase
        .from('checklist_items')
        .insert({ outcome_id, title, status: status ? statusToDb(status) : 'todo' })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['outcomes'] });
      queryClient.invalidateQueries({ queryKey: ['outcome', variables.outcome_id] });
    },
  });
}

export function useUpdateChecklistItem() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ 
      id, 
      status, 
      title 
    }: { 
      id: string; 
      status?: string; 
      title?: string;
      outcome_id: string;
    }) => {
      const updates: { status?: string; title?: string } = {};
      if (status !== undefined) updates.status = statusToDb(status);
      if (title !== undefined) updates.title = title;
      
      const { data, error } = await supabase
        .from('checklist_items')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    // Optimistic update to prevent flicker
    onMutate: async (variables) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['outcomes'] });
      await queryClient.cancelQueries({ queryKey: ['outcome', variables.outcome_id] });
      
      // Snapshot the previous value
      const previousOutcomes = queryClient.getQueryData(['outcomes']);
      
      // Optimistically update ALL outcomes queries (including date-filtered ones)
      if (variables.status !== undefined) {
        queryClient.setQueriesData({ queryKey: ['outcomes'] }, (old: any) => {
          if (!old) return old;
          return old.map((outcome: any) => {
            if (outcome.id !== variables.outcome_id) return outcome;
            return {
              ...outcome,
              checklist_items: outcome.checklist_items?.map((item: any) =>
                item.id === variables.id
                  ? { ...item, status: variables.status }
                  : item
              ),
            };
          });
        });
      }
      
      return { previousOutcomes };
    },
    onError: (err, variables, context) => {
      // Rollback on error
      if (context?.previousOutcomes) {
        queryClient.setQueriesData({ queryKey: ['outcomes'] }, context.previousOutcomes);
      }
    },
    onSettled: (data, error, variables) => {
      // Refetch to sync with server
      queryClient.invalidateQueries({ queryKey: ['outcomes'] });
      queryClient.invalidateQueries({ queryKey: ['outcome', variables.outcome_id] });
    },
  });
}

export function useDeleteChecklistItem() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, outcome_id }: { id: string; outcome_id: string }) => {
      const { error } = await supabase
        .from('checklist_items')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['outcomes'] });
      queryClient.invalidateQueries({ queryKey: ['outcome', variables.outcome_id] });
    },
  });
}
