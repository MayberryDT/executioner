-- Move billing and access-link state out of user-editable profiles.
-- account_access intentionally has no anon/authenticated RLS policies; Edge
-- Functions and private admin scripts use the service role for this table.

CREATE TABLE IF NOT EXISTS public.account_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  stripe_customer_id text,
  stripe_subscription_id text,
  subscription_status text NOT NULL DEFAULT 'active',
  subscription_type text NOT NULL CHECK (subscription_type IN ('monthly', 'annual', 'lifetime')),
  subscription_expires_at timestamptz,
  subscription_canceled_at timestamptz,
  access_key_hash text UNIQUE,
  access_key_created_at timestamptz,
  access_key_rotated_at timestamptz,
  last_access_key_login_at timestamptz,
  access_key_login_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_access ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.account_access FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_access TO service_role;

CREATE INDEX IF NOT EXISTS idx_account_access_access_key_hash
  ON public.account_access(access_key_hash);

CREATE INDEX IF NOT EXISTS idx_account_access_stripe_customer_id
  ON public.account_access(stripe_customer_id);

INSERT INTO public.account_access (
  user_id,
  email,
  stripe_customer_id,
  stripe_subscription_id,
  subscription_status,
  subscription_type,
  subscription_expires_at,
  subscription_canceled_at,
  access_key_hash,
  access_key_created_at,
  access_key_rotated_at,
  last_access_key_login_at,
  access_key_login_count,
  created_at,
  updated_at
)
SELECT
  id,
  email,
  stripe_customer_id,
  stripe_subscription_id,
  COALESCE(subscription_status, 'active'),
  COALESCE(subscription_type, 'lifetime'),
  subscription_expires_at,
  subscription_canceled_at,
  access_key_hash,
  access_key_created_at,
  access_key_rotated_at,
  last_access_key_login_at,
  COALESCE(access_key_login_count, 0),
  created_at,
  updated_at
FROM public.profiles
WHERE email IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- Existing UI and generated types expect recurrence exception dates.
ALTER TABLE public.constraint_markers
  ADD COLUMN IF NOT EXISTS excluded_dates text[] DEFAULT '{}'::text[];

-- Profiles remain user editable only for non-sensitive onboarding/display data.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, has_onboarded, onboarded_at, updated_at)
  ON public.profiles TO authenticated;
