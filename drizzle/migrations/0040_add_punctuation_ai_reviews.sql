CREATE TABLE public.punctuation_ai_reviews (
  approval_id uuid PRIMARY KEY REFERENCES public.sentence_approvals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  source_key text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX punctuation_ai_reviews_student_sentence_idx ON public.punctuation_ai_reviews (user_id, sentence_id, reviewed_at DESC);
GRANT SELECT ON public.punctuation_ai_reviews TO authenticated;
GRANT ALL ON public.punctuation_ai_reviews TO service_role;
ALTER TABLE public.punctuation_ai_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read punctuation AI reviews"
ON public.punctuation_ai_reviews FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'teacher'::public.app_role));