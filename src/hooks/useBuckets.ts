import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Bucket } from '@/types';

export function useBuckets() {
  return useQuery({
    queryKey: ['buckets'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('buckets')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data as Bucket[];
    },
  });
}

export function useCreateBucket() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (name: string) => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      // Get max sort_order
      const { data: existing } = await supabase
        .from('buckets')
        .select('sort_order')
        .order('sort_order', { ascending: false })
        .limit(1);
      
      const nextOrder = existing && existing.length > 0 ? existing[0].sort_order + 1 : 0;
      
      const { data, error } = await supabase
        .from('buckets')
        .insert({ name, is_default: false, sort_order: nextOrder, user_id: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['buckets'] });
    },
  });
}

export function useRenameBucket() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('buckets')
        .update({ name })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['buckets'] });
    },
  });
}

export function useReorderBuckets() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (buckets: { id: string; sort_order: number }[]) => {
      // Update each bucket's sort_order
      for (const bucket of buckets) {
        const { error } = await supabase
          .from('buckets')
          .update({ sort_order: bucket.sort_order })
          .eq('id', bucket.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['buckets'] });
    },
  });
}

export function useDeleteBucket() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      // Get the bucket to find its name
      const { data: bucket } = await supabase
        .from('buckets')
        .select('name')
        .eq('id', id)
        .single();
      
      if (!bucket) {
        throw new Error('Bucket not found');
      }
      
      // Check if there are any outcomes using this bucket
      const { count: outcomeCount } = await supabase
        .from('outcomes')
        .select('*', { count: 'exact', head: true })
        .eq('bucket', bucket.name);
      
      if (outcomeCount && outcomeCount > 0) {
        throw new Error(`Cannot delete bucket: ${outcomeCount} outcome(s) still use this bucket. Please reassign them first.`);
      }
      
      // Check if there are any playbooks using this bucket
      const { count: playbookCount } = await supabase
        .from('playbooks')
        .select('*', { count: 'exact', head: true })
        .eq('bucket', bucket.name);
      
      if (playbookCount && playbookCount > 0) {
        throw new Error(`Cannot delete bucket: ${playbookCount} playbook(s) still use this bucket. Please reassign them first.`);
      }
      
      const { error } = await supabase
        .from('buckets')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['buckets'] });
    },
  });
}
