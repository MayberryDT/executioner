import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

const STORAGE_KEY = 'executionr_has_onboarded';

interface OnboardingContextType {
    isOnboarded: boolean | null;
    isLoading: boolean;
    completeOnboarding: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(undefined);

export function OnboardingProvider({ children }: { children: React.ReactNode }) {
    const { user, isLoading: isAuthLoading } = useAuth();
    const [isOnboarded, setIsOnboarded] = useState<boolean | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const checkOnboardingStatus = useCallback(async () => {
        if (isAuthLoading) {
            return;
        }

        if (!user) {
            setIsOnboarded(false);
            setIsLoading(false);
            return;
        }

        // 1. Check Backend (Profile)
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('has_onboarded')
                .eq('id', user.id)
                .single();

            if (!error && data && 'has_onboarded' in data) {
                // @ts-ignore
                setIsOnboarded(!!data.has_onboarded);
                setIsLoading(false);
                return;
            }
        } catch (err) {
            // Ignore backend errors
        }

        // 2. Fallback to LocalStorage
        const local = localStorage.getItem(STORAGE_KEY);
        setIsOnboarded(local === 'true');
        setIsLoading(false);
    }, [user, isAuthLoading]);

    useEffect(() => {
        checkOnboardingStatus();
    }, [checkOnboardingStatus, isAuthLoading]);

    const completeOnboarding = useCallback(() => {
        // 1. Update LocalStorage immediately
        localStorage.setItem(STORAGE_KEY, 'true');

        // 2. Update React State immediately (triggers UI updates everywhere)
        setIsOnboarded(true);

        // 3. Update Backend in background
        if (user) {
            supabase
                .from('profiles')
                .update({ has_onboarded: true } as any)
                .eq('id', user.id)
                .then(({ error }) => {
                    if (error) console.warn('Background onboarding update failed:', error);
                });
        }
    }, [user]);

    return (
        <OnboardingContext.Provider value={{ isOnboarded, isLoading, completeOnboarding }}>
            {children}
        </OnboardingContext.Provider>
    );
}

export function useOnboarding() {
    const context = useContext(OnboardingContext);
    if (context === undefined) {
        throw new Error('useOnboarding must be used within an OnboardingProvider');
    }
    return context;
}
