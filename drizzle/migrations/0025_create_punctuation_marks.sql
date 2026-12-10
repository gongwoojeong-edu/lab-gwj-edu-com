CREATE TABLE public.punctuation_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  mark_index integer NOT NULL,
  mark text NOT NULL,
  kind text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, sentence_id, mark_index)
);
CREATE INDEX punctuation_marks_sentence_idx ON public.punctuation_marks (sentence_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.punctuation_marks TO authenticated;
GRANT ALL ON public.punctuation_marks TO service_role;
ALTER TABLE public.punctuation_marks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "punctuation_marks_own_all" ON public.punctuation_marks FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "punctuation_marks_staff_read" ON public.punctuation_marks FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'teacher'::app_role) OR public.has_role(auth.uid(), 'admin'::app_role));