-- Create feedback table
CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('bug', 'friction', 'idea')),
  message text NOT NULL,
  route text NULL,
  app_version text NULL,
  context jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Create indexes
CREATE INDEX idx_feedback_created_at ON public.feedback(created_at DESC);
CREATE INDEX idx_feedback_type_created_at ON public.feedback(type, created_at DESC);
CREATE INDEX idx_feedback_user_id_created_at ON public.feedback(user_id, created_at DESC);

-- Enable RLS
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Insert-only policy for authenticated users
CREATE POLICY "Users can insert their own feedback"
ON public.feedback
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Trigger to enforce user_id = auth.uid() and prevent spoofing
CREATE OR REPLACE FUNCTION public.enforce_feedback_user_id()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit feedback';
  END IF;
  NEW.user_id := auth.uid();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER set_feedback_user_id
BEFORE INSERT ON public.feedback
FOR EACH ROW
EXECUTE FUNCTION public.enforce_feedback_user_id();