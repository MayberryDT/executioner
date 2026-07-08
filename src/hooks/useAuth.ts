import { useState, useEffect, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

interface UseAuthReturn extends AuthState {
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  devLogin: () => Promise<void>;
}

export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Optional local development auth with a real backend session.
    const isDevAuth = import.meta.env.VITE_DEV_NO_AUTH === 'true';
    const devUserId = import.meta.env.VITE_DEV_USER_ID;

    // Prevent auto-login if we are on the logged-out page
    if (window.location.pathname === '/logged-out') {
      setIsLoading(false);
      return;
    }

    if (isDevAuth && devUserId) {
      console.log('DEV MODE: Attempting to fetch real backend session...');

      supabase.functions.invoke('dev-login', {
        headers: { 'x-dev-user-id': devUserId }
      }).then(async ({ data, error }) => {
        if (error || !data?.session) {
          console.error('Dev login failed:', error);
          setIsLoading(false);
          return;
        }

        console.log('DEV MODE: Real backend session acquired');
        const { error: sessionError } = await supabase.auth.setSession(data.session);

        if (!sessionError) {
          setSession(data.session);
          setUser(data.session.user);
        }
        setIsLoading(false);
      }).catch(err => {
        console.error('Dev mode crash:', err);
        setIsLoading(false);
      });

      return;
    }

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setIsLoading(false);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
    if (import.meta.env.VITE_DEV_NO_AUTH === 'true') {
      // Just clear local state and let the caller handle navigation
      setUser(null);
      setSession(null);
      return;
    }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (import.meta.env.VITE_DEV_NO_AUTH === 'true') return;
    const { data: { session } } = await supabase.auth.getSession();
    setSession(session);
    setUser(session?.user ?? null);
  }, []);

  const devLogin = useCallback(async () => {
    try {
      setIsLoading(true);
      const devUserId = import.meta.env.VITE_DEV_USER_ID;
      if (!devUserId) throw new Error('VITE_DEV_USER_ID is not configured');

      console.log('Invoking dev-login function...');
      const { data, error } = await supabase.functions.invoke('dev-login', {
        headers: {
          'x-dev-user-id': devUserId
        }
      });

      if (error) throw error;
      if (!data?.session) throw new Error('No session returned from dev-login');

      console.log('Dev login successful, setting session...');
      const { error: sessionError } = await supabase.auth.setSession(data.session);
      if (sessionError) throw sessionError;

      // refresh state
      const { data: { session } } = await supabase.auth.getSession();
      setSession(session);
      setUser(session?.user ?? null);
    } catch (err) {
      console.error('Dev login failed:', err);
      // maybe throw or handle UI error?
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    user,
    session,
    isLoading,
    isAuthenticated: !!session && !!user,
    signOut,
    refreshSession,
    devLogin,
  };
}

// Helper to get current user ID synchronously from cache (for mutations)
export async function getCurrentUserId(): Promise<string | null> {
  const isDevNoAuth = import.meta.env.VITE_DEV_NO_AUTH === 'true';
  const devUserId = import.meta.env.VITE_DEV_USER_ID;
  if (isDevNoAuth && devUserId) return devUserId;

  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}
