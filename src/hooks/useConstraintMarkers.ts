import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { ConstraintMarker } from '@/types';

export function useConstraintMarkers(dateRange?: { start: string; end: string }) {
  return useQuery({
    queryKey: ['constraint_markers', dateRange],
    queryFn: async () => {
      let query = supabase
        .from('constraint_markers')
        .select('*')
        .order('start_date', { ascending: true });

      if (dateRange) {
        query = query
          .or(`start_date.lte.${dateRange.end},end_date.gte.${dateRange.start},and(start_date.lte.${dateRange.end},end_date.is.null)`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as ConstraintMarker[];
    },
  });
}

export function useCreateConstraintMarker() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (marker: {
      title: string;
      start_date: string;
      end_date?: string | null;
      capacity_percent: number;
      recurrence_type?: 'weekly' | null;
      recurrence_weekdays?: number[] | null;
    }) => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('constraint_markers')
        .insert({
          title: marker.title,
          start_date: marker.start_date,
          end_date: marker.end_date,
          capacity_percent: marker.capacity_percent,
          recurrence_type: marker.recurrence_type || null,
          recurrence_weekdays: marker.recurrence_weekdays || null,
          user_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['constraint_markers'] });
    },
  });
}

export function useUpdateConstraintMarker() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (marker: {
      id: string;
      title?: string;
      start_date?: string;
      end_date?: string | null;
      capacity_percent?: number;
      recurrence_type?: 'weekly' | null;
      recurrence_weekdays?: number[] | null;
      excluded_dates?: string[] | null;
    }) => {
      const { id, ...updates } = marker;
      const { data, error } = await supabase
        .from('constraint_markers')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['constraint_markers'] });
    },
  });
}

export function useDeleteConstraintMarker() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('constraint_markers')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['constraint_markers'] });
    },
  });
}
