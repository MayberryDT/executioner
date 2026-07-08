-- Ensure there's a default "Uncategorized" bucket for orphaned outcomes
INSERT INTO public.buckets (name, is_default, sort_order)
VALUES ('Uncategorized', true, -1)
ON CONFLICT DO NOTHING;

-- If the bucket already exists but isn't marked as default, update it
UPDATE public.buckets
SET is_default = true
WHERE name = 'Uncategorized';