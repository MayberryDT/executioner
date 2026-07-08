import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface Playbook {
  id: string;
  title: string;
  scope: 'global' | 'bucket_specific';
  bucket: string | null;
  content: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function usePlaybooks() {
  return useQuery({
    queryKey: ['playbooks'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('playbooks')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Playbook[];
    },
  });
}

export function useActivePlaybooks() {
  return useQuery({
    queryKey: ['playbooks', 'active'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('playbooks')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Playbook[];
    },
  });
}

export function useCreatePlaybook() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (playbook: {
      title: string;
      scope: 'global' | 'bucket_specific';
      bucket?: string | null;
      content: string;
      is_active?: boolean;
    }) => {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('playbooks')
        .insert({
          title: playbook.title,
          scope: playbook.scope,
          bucket: playbook.bucket || null,
          content: playbook.content,
          is_active: playbook.is_active ?? true,
          user_id: user.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playbooks'] });
    },
  });
}

export function useUpdatePlaybook() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Playbook> & { id: string }) => {
      const { data, error } = await supabase
        .from('playbooks')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playbooks'] });
    },
  });
}

export function useDeletePlaybook() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('playbooks')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['playbooks'] });
    },
  });
}
