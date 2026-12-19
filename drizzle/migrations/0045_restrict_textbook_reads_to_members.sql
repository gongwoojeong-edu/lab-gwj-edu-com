DROP POLICY IF EXISTS textbooks_select_authenticated ON public.textbooks;
CREATE POLICY textbooks_select_members ON public.textbooks
  FOR SELECT TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'student'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'teacher'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS textbook_series_select_authenticated ON public.textbook_series;
CREATE POLICY textbook_series_select_members ON public.textbook_series
  FOR SELECT TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'student'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'teacher'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );