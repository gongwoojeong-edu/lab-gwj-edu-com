DROP POLICY "punctuation_marks_own_all" ON public.punctuation_marks;
DROP POLICY "punctuation_marks_staff_read" ON public.punctuation_marks;
CREATE POLICY "punctuation_marks_select" ON public.punctuation_marks FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'teacher'::app_role)) OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "punctuation_marks_insert" ON public.punctuation_marks FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "punctuation_marks_update" ON public.punctuation_marks FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "punctuation_marks_delete" ON public.punctuation_marks FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));