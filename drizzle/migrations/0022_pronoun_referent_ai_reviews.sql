CREATE TABLE public.pronoun_referent_ai_reviews (
  approval_id uuid PRIMARY KEY REFERENCES public.sentence_approvals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  source_key text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  model text,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pronoun_referent_ai_reviews TO authenticated;
GRANT ALL ON public.pronoun_referent_ai_reviews TO service_role;
ALTER TABLE public.pronoun_referent_ai_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read referent AI reviews" ON public.pronoun_referent_ai_reviews
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher'));