-- Enable pgcrypto extension for hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Add access key columns to profiles table
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS access_key_hash TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS access_key_created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS access_key_rotated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_access_key_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS access_key_login_count INT DEFAULT 0;

-- Create index on access_key_hash for fast lookups
CREATE INDEX IF NOT EXISTS idx_profiles_access_key_hash ON public.profiles(access_key_hash);

-- Add policy for service role to update profile access key stats
-- (service role bypasses RLS by default, but let's be explicit)