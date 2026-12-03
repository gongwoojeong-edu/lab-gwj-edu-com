CREATE TABLE public.translation_ai_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_id uuid NOT NULL REFERENCES public.sentence_approvals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  source_submitted_at timestamp with time zone NOT NULL,
  status text NOT NULL CHECK (status IN ('needs_review', 'looks_good', 'uncertain', 'failed')),
  reason text,
  model text,
  reviewed_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (approval_id)
);
GRANT SELECT ON public.translation_ai_reviews TO authenticated;
GRANT ALL ON public.translation_ai_reviews TO service_role;
ALTER TABLE public.translation_ai_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read scoped translation ai reviews" ON public.translation_ai_reviews
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR (
    public.has_role(auth.uid(), 'teacher')
    AND EXISTS (
      SELECT 1 FROM public.student_profiles sp
      WHERE sp.user_id = translation_ai_reviews.user_id
        AND (sp.teacher_id = auth.uid() OR sp.teacher_id IS NULL)
    )
  )
);
CREATE TRIGGER translation_ai_reviews_updated
BEFORE UPDATE ON public.translation_ai_reviews
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();