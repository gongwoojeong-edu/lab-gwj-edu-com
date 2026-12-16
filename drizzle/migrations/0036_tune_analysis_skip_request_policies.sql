DROP POLICY student_read_own_analysis_skip_requests ON public.analysis_skip_requests;
DROP POLICY staff_read_scoped_analysis_skip_requests ON public.analysis_skip_requests;
CREATE POLICY read_analysis_skip_requests ON public.analysis_skip_requests
  FOR SELECT TO authenticated USING (
    user_id = (select auth.uid())
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR ((select public.has_role((select auth.uid()), 'teacher'::public.app_role)) AND public.can_read_learning_student(user_id))
  );

DROP POLICY student_create_analysis_skip_request ON public.analysis_skip_requests;
CREATE POLICY student_create_analysis_skip_request ON public.analysis_skip_requests
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (select auth.uid()) AND status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL
  );

DROP POLICY staff_review_scoped_analysis_skip_request ON public.analysis_skip_requests;
CREATE POLICY staff_review_scoped_analysis_skip_request ON public.analysis_skip_requests
  FOR UPDATE TO authenticated USING (
    status = 'pending' AND (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR ((select public.has_role((select auth.uid()), 'teacher'::public.app_role)) AND public.can_read_learning_student(user_id))
    )
  ) WITH CHECK (
    status IN ('approved', 'rejected')
    AND reviewed_by = (select auth.uid())
    AND reviewed_at IS NOT NULL
    AND (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR ((select public.has_role((select auth.uid()), 'teacher'::public.app_role)) AND public.can_read_learning_student(user_id))
    )
  );