-- Add user_id to playbooks
ALTER TABLE public.playbooks ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_playbooks_user_id ON public.playbooks(user_id);
-- Update RLS for playbooks
DROP POLICY IF EXISTS "Allow all access to playbooks" ON public.playbooks;
CREATE POLICY "Users can manage their own playbooks" ON public.playbooks USING (user_id = auth.uid());

-- Add user_id to outcomes
ALTER TABLE public.outcomes ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_outcomes_user_id ON public.outcomes(user_id);
-- Update RLS for outcomes
DROP POLICY IF EXISTS "Allow all access to outcomes" ON public.outcomes;
CREATE POLICY "Users can manage their own outcomes" ON public.outcomes USING (user_id = auth.uid());

-- Add user_id to constraint_markers
ALTER TABLE public.constraint_markers ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_constraint_markers_user_id ON public.constraint_markers(user_id);
-- Update RLS for constraint_markers
DROP POLICY IF EXISTS "Allow all access to constraint_markers" ON public.constraint_markers;
CREATE POLICY "Users can manage their own constraint_markers" ON public.constraint_markers USING (user_id = auth.uid());

-- Add user_id to checklist_items
ALTER TABLE public.checklist_items ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_checklist_items_user_id ON public.checklist_items(user_id);
-- Update RLS for checklist_items
DROP POLICY IF EXISTS "Allow all access to checklist_items" ON public.checklist_items;
CREATE POLICY "Users can manage their own checklist_items" ON public.checklist_items USING (user_id = auth.uid());
