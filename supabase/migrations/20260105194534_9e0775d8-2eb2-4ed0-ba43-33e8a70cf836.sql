-- Add recurrence columns to constraint_markers table for weekly recurring constraints
ALTER TABLE public.constraint_markers 
ADD COLUMN recurrence_type text DEFAULT NULL,
ADD COLUMN recurrence_weekdays integer[] DEFAULT NULL;

-- Add comment explaining the columns
COMMENT ON COLUMN public.constraint_markers.recurrence_type IS 'Type of recurrence: null for continuous daily range, "weekly" for weekday-specific';
COMMENT ON COLUMN public.constraint_markers.recurrence_weekdays IS 'Array of weekday numbers (0=Sunday, 1=Monday, ..., 6=Saturday) when recurrence_type is weekly';