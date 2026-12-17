CREATE TABLE public.word_learning_skip_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  word text NOT NULL CHECK (btrim(word) <> ''),
  stage text NOT NULL CHECK (stage IN ('speak', 'meaning')),
  scope text NOT NULL CHECK (scope IN ('single', 'remaining')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text,
  CHECK (scope = 'single' OR stage = 'speak')
);

GRANT SELECT, INSERT, UPDATE ON public.word_learning_skip_requests TO authenticated;
GRANT ALL ON public.word_learning_skip_requests TO service_role;

ALTER TABLE public.word_learning_skip_requests ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX word_learning_skip_requests_one_pending
  ON public.word_learning_skip_requests (user_id, sentence_id, word, stage, scope)
  WHERE status = 'pending';
CREATE INDEX word_learning_skip_requests_student_latest
  ON public.word_learning_skip_requests (user_id, sentence_id, requested_at DESC, id DESC);
CREATE INDEX word_learning_skip_requests_pending_order
  ON public.word_learning_skip_requests (status, requested_at, id);
CREATE INDEX word_learning_skip_requests_reviewed_order
  ON public.word_learning_skip_requests (reviewed_at DESC, id DESC);
CREATE INDEX word_learning_skip_requests_reviewer
  ON public.word_learning_skip_requests (reviewed_by);

CREATE POLICY "read_word_learning_skip_requests"
ON public.word_learning_skip_requests FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'teacher'))
    AND public.can_read_learning_student(user_id)
  )
);

CREATE POLICY "student_create_word_learning_skip_request"
ON public.word_learning_skip_requests FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND status = 'pending'
  AND reviewed_at IS NULL
  AND reviewed_by IS NULL
);

CREATE POLICY "staff_review_scoped_word_learning_skip_request"
ON public.word_learning_skip_requests FOR UPDATE TO authenticated
USING (
  status = 'pending'
  AND (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    OR (
      (SELECT public.has_role((SELECT auth.uid()), 'teacher'))
      AND public.can_read_learning_student(user_id)
    )
  )
)
WITH CHECK (
  status IN ('approved', 'rejected')
  AND reviewed_by = (SELECT auth.uid())
  AND reviewed_at IS NOT NULL
  AND (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'))
    OR (
      (SELECT public.has_role((SELECT auth.uid()), 'teacher'))
      AND public.can_read_learning_student(user_id)
    )
  )
);

ALTER PUBLICATION supabase_realtime ADD TABLE public.word_learning_skip_requests;