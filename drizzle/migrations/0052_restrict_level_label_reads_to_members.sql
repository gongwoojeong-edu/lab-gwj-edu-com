DROP POLICY IF EXISTS level_labels_select_authenticated ON public.level_labels;

CREATE POLICY level_labels_select_members ON public.level_labels
  FOR SELECT
  TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'student'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'teacher'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );