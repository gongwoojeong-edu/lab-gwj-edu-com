CREATE TABLE public.analysis_skip_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  sentence_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_note text
);

CREATE INDEX analysis_skip_requests_user_sentence_idx
  ON public.analysis_skip_requests(user_id, sentence_id, requested_at DESC);
CREATE INDEX analysis_skip_requests_status_requested_idx
  ON public.analysis_skip_requests(status, requested_at);
CREATE INDEX analysis_skip_requests_reviewed_by_idx
  ON public.analysis_skip_requests(reviewed_by);
CREATE UNIQUE INDEX analysis_skip_requests_one_pending_idx
  ON public.analysis_skip_requests(user_id, sentence_id) WHERE status = 'pending';

GRANT SELECT, INSERT, UPDATE ON public.analysis_skip_requests TO authenticated;
GRANT ALL ON public.analysis_skip_requests TO service_role;
ALTER TABLE public.analysis_skip_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY student_read_own_analysis_skip_requests ON public.analysis_skip_requests
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY staff_read_scoped_analysis_skip_requests ON public.analysis_skip_requests
  FOR SELECT TO authenticated USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR (public.has_role(auth.uid(), 'teacher'::public.app_role) AND public.can_read_learning_student(user_id))
  );
CREATE POLICY student_create_analysis_skip_request ON public.analysis_skip_requests
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL
  );
CREATE POLICY staff_review_scoped_analysis_skip_request ON public.analysis_skip_requests
  FOR UPDATE TO authenticated USING (
    status = 'pending' AND (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR (public.has_role(auth.uid(), 'teacher'::public.app_role) AND public.can_read_learning_student(user_id))
    )
  ) WITH CHECK (
    status IN ('approved', 'rejected')
    AND reviewed_by = auth.uid()
    AND reviewed_at IS NOT NULL
    AND (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR (public.has_role(auth.uid(), 'teacher'::public.app_role) AND public.can_read_learning_student(user_id))
    )
  );

CREATE OR REPLACE FUNCTION public.apply_analysis_skip_request_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    INSERT INTO public.skeleton_check_attempts (user_id, sentence_id, wrong_count, passed_at, updated_at)
    VALUES (NEW.user_id, NEW.sentence_id, 0, now(), now())
    ON CONFLICT (user_id, sentence_id) DO UPDATE
      SET passed_at = EXCLUDED.passed_at, updated_at = EXCLUDED.updated_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_analysis_skip_request_approval() FROM PUBLIC, anon;

CREATE TRIGGER analysis_skip_request_approval
  BEFORE UPDATE ON public.analysis_skip_requests
  FOR EACH ROW EXECUTE FUNCTION public.apply_analysis_skip_request_approval();