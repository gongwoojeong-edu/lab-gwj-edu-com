ALTER POLICY "staff read skeletons" ON public.sentence_skeletons
  USING ((select public.has_role((select auth.uid()), 'teacher')) OR (select public.has_role((select auth.uid()), 'admin')));
ALTER POLICY "own or staff read skeleton attempts" ON public.skeleton_check_attempts
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'teacher')) OR (select public.has_role((select auth.uid()), 'admin')));