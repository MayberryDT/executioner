-- Add fields for daily outcome rules and dependencies
ALTER TABLE public.outcomes 
ADD COLUMN is_daily boolean NOT NULL DEFAULT false,
ADD COLUMN dedupe_key text,
ADD COLUMN dependency_ids uuid[] DEFAULT '{}',
ADD COLUMN dependency_mode text DEFAULT 'after' CHECK (dependency_mode IN ('after', 'same_or_after'));

-- Create an index for faster daily outcome lookups
CREATE INDEX idx_outcomes_is_daily_date ON public.outcomes (is_daily, date) WHERE is_daily = true;

-- Create an index for dependency lookups
CREATE INDEX idx_outcomes_dependency_ids ON public.outcomes USING GIN (dependency_ids) WHERE dependency_ids != '{}';

COMMENT ON COLUMN public.outcomes.is_daily IS 'If true, only one outcome with same dedupe_key can be scheduled per day';
COMMENT ON COLUMN public.outcomes.dedupe_key IS 'Key for deduplicating daily outcomes (e.g., daily_x_post). If null, uses normalized title';
COMMENT ON COLUMN public.outcomes.dependency_ids IS 'Array of outcome IDs that must be completed before this outcome';
COMMENT ON COLUMN public.outcomes.dependency_mode IS 'after: must be scheduled after dependencies. same_or_after: can be same day or after';