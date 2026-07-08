-- Drop the existing check constraint
ALTER TABLE public.outcomes DROP CONSTRAINT IF EXISTS outcomes_size_check;

-- Add new check constraint that includes XS
ALTER TABLE public.outcomes ADD CONSTRAINT outcomes_size_check CHECK (size IN ('XS', 'S', 'M', 'L'));