CREATE TABLE public.sentence_skeletons (
  sentence_id text PRIMARY KEY,
  english text NOT NULL,
  items jsonb NOT NULL,
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sentence_skeletons TO authenticated;
GRANT ALL ON public.sentence_skeletons TO service_role;
ALTER TABLE public.sentence_skeletons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read skeletons" ON public.sentence_skeletons FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.skeleton_check_attempts (
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  wrong_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, sentence_id)
);
GRANT SELECT ON public.skeleton_check_attempts TO authenticated;
GRANT ALL ON public.skeleton_check_attempts TO service_role;
ALTER TABLE public.skeleton_check_attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or staff read skeleton attempts" ON public.skeleton_check_attempts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin'));