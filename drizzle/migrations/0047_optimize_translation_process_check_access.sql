ALTER POLICY translation_process_checks_read ON public.translation_process_checks USING (
 user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')) OR
 ((select public.has_role((select auth.uid()),'teacher')) AND (
 public.can_read_learning_student(user_id) OR EXISTS(SELECT 1 FROM public.sentence_approvals a WHERE a.id=approval_id AND a.held_teacher_id=(select auth.uid()))
 ))
);