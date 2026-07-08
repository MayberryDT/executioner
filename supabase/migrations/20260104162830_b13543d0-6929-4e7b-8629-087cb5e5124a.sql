-- Add sort_order column to buckets table for drag-and-drop reordering
ALTER TABLE public.buckets ADD COLUMN sort_order integer NOT NULL DEFAULT 0;

-- Set initial sort order based on existing rows
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY is_default DESC, created_at ASC) - 1 AS new_order
  FROM public.buckets
)
UPDATE public.buckets b
SET sort_order = o.new_order
FROM ordered o
WHERE b.id = o.id;