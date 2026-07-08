-- Add user_id to buckets table which was missing
ALTER TABLE public.buckets 
ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Update RLS to be user specific
DROP POLICY IF EXISTS "Allow all access to buckets" ON public.buckets;

CREATE POLICY "Users can view own buckets" ON public.buckets
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own buckets" ON public.buckets
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own buckets" ON public.buckets
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own buckets" ON public.buckets
    FOR DELETE USING (auth.uid() = user_id);
