-- One evaluation per statement instead of one function call per row.
CREATE OR REPLACE FUNCTION public.learning_viewer_unrestricted()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (public.has_role(auth.uid(), 'admin'::public.app_role)
          OR NOT public.has_role(auth.uid(), 'teacher'::public.app_role))
$$;

CREATE OR REPLACE FUNCTION public.learning_viewer_student_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT sp.user_id FROM public.student_profiles sp WHERE sp.teacher_id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.learning_viewer_unrestricted() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_viewer_student_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.learning_viewer_unrestricted() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.learning_viewer_student_ids() TO anon, authenticated, service_role;

CREATE INDEX IF NOT EXISTS student_profiles_teacher_id_idx ON public.student_profiles (teacher_id);

-- Same rule as can_read_learning_student(user_id), written so the planner evaluates the viewer once.
DO $$
DECLARE
  p record;
  new_qual text;
  scope constant text := '(( SELECT public.learning_viewer_unrestricted()) OR (user_id = ( SELECT auth.uid())) OR (user_id IN ( SELECT public.learning_viewer_student_ids())))';
BEGIN
  FOR p IN
    SELECT tablename, policyname, qual FROM pg_policies
    WHERE schemaname = 'public' AND policyname = 'teacher_learning_scope'
      AND cmd = 'SELECT' AND qual LIKE '%can_read_learning_student(user_id)%'
  LOOP
    new_qual := replace(p.qual, 'can_read_learning_student(user_id)', scope);
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', p.policyname, p.tablename, new_qual);
  END LOOP;
END $$;

-- Staff/own read policies on the approval path: role lookups once per statement.
ALTER POLICY "students select own approvals" ON public.sentence_approvals
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'teacher'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
ALTER POLICY sp2_select ON public.sentence_progress
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'teacher'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
ALTER POLICY st2_select ON public.sentence_translations
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'teacher'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
ALTER POLICY sp_select_self_or_staff ON public.student_profiles
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'teacher'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));