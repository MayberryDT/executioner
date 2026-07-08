-- Drop the existing global unique constraint on name
ALTER TABLE public.buckets DROP CONSTRAINT IF EXISTS buckets_name_key;

-- Add composite unique constraint (user can't have duplicate bucket names, but different users can)
ALTER TABLE public.buckets ADD CONSTRAINT buckets_user_id_name_key UNIQUE (user_id, name);