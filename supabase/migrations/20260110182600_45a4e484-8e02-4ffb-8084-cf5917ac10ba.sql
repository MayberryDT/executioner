-- Add onboarding tracking columns to profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS has_onboarded boolean NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS onboarded_at timestamp with time zone;

-- Ensure RLS policy exists for users to update their own profile
-- First drop existing update policy if it exists, then recreate with explicit column access
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);